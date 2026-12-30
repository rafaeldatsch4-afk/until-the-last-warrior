import Phaser from "phaser";
import { Fighter } from "./base/Fighter";
import type { AttackParams, AttackResult } from "./base/FighterTypes";
import type BattleScene from "../scenes/BattleScene";
import { getAttackSocket } from "../sprites/CombatPoses";
import { comboSlot } from "../sprites/PlantedCombat";
import { arenaFighterEnvelope } from "../battle/FighterFootprint";
import { beamSegmentIntersectsEnvelope, computeBeamTrajectory } from "../utils/AerialHitbox";
import {
  computeProjectileTrajectory,
  isFighterAirborneForAim,
  spriteAngleForDirection,
  sweptCircleHitsEnvelope,
} from "../utils/AerialProjectile";
import {
  KASHIMO_AMBER_VFX,
  KASHIMO_LIGHTNING_VFX,
  KASHIMO_LIMITS,
  KASHIMO_VFX_FRAMES,
  advanceKashimoCharge,
  consumeKashimoChargeBonus,
  kashimoBoundedAdvance,
  kashimoComboVfxFrame,
  kashimoKiBlastSpec,
  kashimoMoveNames,
  kashimoProjectileHits,
  kashimoStrikeHits,
} from "../utils/KashimoTechniques";

interface KashimoState {
  kiToken: number;
  charges: number;
  aura?: Phaser.GameObjects.Image;
}

export class KashimoFighter extends Fighter {
  readonly key = "kashimo";
  readonly specialName = kashimoMoveNames(0).special;
  readonly superName = kashimoMoveNames(0).superMove;
  readonly specialColor = 0x38bdf8;
  private readonly fighters = new WeakMap<Phaser.GameObjects.Sprite, KashimoState>();

  private stateFor(attacker: Phaser.GameObjects.Sprite): KashimoState {
    let state = this.fighters.get(attacker);
    if (!state) {
      state = { kiToken: 0, charges: 0 };
      this.fighters.set(attacker, state);
    }
    return state;
  }

  performTransform() {}

  private hasVfx(scene: BattleScene, key: string): boolean {
    return scene.textures.exists(key);
  }

  private isAlive(scene: BattleScene, sprite: Phaser.GameObjects.Sprite): boolean {
    return scene.scene.isActive() && !scene.isBattleOver && sprite.active;
  }

  private torsoCenter(attacker: Phaser.GameObjects.Sprite): { x: number; y: number } {
    return getAttackSocket(attacker, [96, 90]);
  }

  private isAuthoritative(scene: BattleScene, isPlayer: boolean): boolean {
    return (
      !scene.gameState ||
      (scene.gameState.gameMode !== "online_pvp" && scene.gameState.gameMode !== "ranked_pvp") ||
      isPlayer === (scene.localPlayerIndex === 1)
    );
  }

  private markPositiveCharge(scene: BattleScene, state: KashimoState, defender: Phaser.GameObjects.Sprite) {
    state.charges = advanceKashimoCharge(state.charges);
    if (state.charges >= KASHIMO_LIMITS.maxCharges && this.hasVfx(scene, KASHIMO_LIGHTNING_VFX)) {
      if (state.aura?.active) state.aura.destroy();
      const pos = this.torsoCenter(defender);
      const orb = scene.add
        .image(pos.x, pos.y - 12, KASHIMO_LIGHTNING_VFX, KASHIMO_VFX_FRAMES.lightning.chargeOrb2)
        .setName("kashimo-charge-ready")
        .setDepth(defender.depth + 2)
        .setScale(0.45)
        .setAlpha(0.88);
      state.aura = orb;
      scene.tweens.add({
        targets: orb,
        scale: 0.72,
        alpha: 0,
        duration: 420,
        ease: "Cubic.Out",
        onComplete: () => {
          orb.destroy();
          if (state.aura === orb) state.aura = undefined;
        },
      });
    }
  }

  /** Synced Nyoi staff lightning arc / Amber plasma claw ribbon for melee combos. */
  private attachComboVfx(
    scene: BattleScene,
    attacker: Phaser.GameObjects.Sprite,
    transformLevel: number,
    slot: 0 | 1 | 2,
  ) {
    const vfx = kashimoComboVfxFrame(transformLevel, slot);
    const hasTex = this.hasVfx(scene, vfx.texture);
    const events = Phaser.Animations.Events;
    let slash: Phaser.GameObjects.Image | undefined;
    let phase = 0;
    let cleaned = false;

    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      attacker.off(events.ANIMATION_UPDATE, onFrame);
      attacker.off(events.ANIMATION_COMPLETE, cleanup);
      attacker.off(events.ANIMATION_STOP, cleanup);
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      if (slash?.active) {
        scene.tweens.add({
          targets: slash,
          alpha: 0,
          duration: 110,
          onComplete: () => slash?.destroy(),
        });
      }
    };

    const ensureSlash = (offsetX: number, offsetY: number, scale: number, alpha: number) => {
      if (!hasTex || !this.isAlive(scene, attacker)) return;
      const facing = attacker.flipX ? -1 : 1;
      const center = this.torsoCenter(attacker);
      if (!slash?.active) {
        slash = scene.add
          .image(center.x + facing * offsetX, center.y + offsetY, vfx.texture, vfx.frame)
          .setName(transformLevel > 0 ? "kashimo-amber-slash" : "kashimo-lightning-slash")
          .setDepth(attacker.depth + 2)
          .setFlipX(facing < 0)
          .setAngle(facing * vfx.angleDeg)
          .setScale(scale)
          .setAlpha(alpha);
      } else {
        scene.tweens.killTweensOf(slash);
        slash
          .setPosition(center.x + facing * offsetX, center.y + offsetY)
          .setFlipX(facing < 0)
          .setAngle(facing * vfx.angleDeg)
          .setScale(scale)
          .setAlpha(alpha);
      }
    };

    const onFrame = (_anim: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
      if (!this.isAlive(scene, attacker)) return cleanup();
      const name = String(frame.frame.name);
      if ((/^combo-[1-3]-2$/.test(name) || /^(punch|kick)-2$/.test(name)) && phase < 1) {
        phase = 1;
        ensureSlash(66, -4, 0.85, 0.82);
      } else if ((/^combo-[1-3]-3$/.test(name) || /^(punch|kick)-3$/.test(name)) && phase < 2) {
        phase = 2;
        ensureSlash(92, -6, 1.18, 0.96);
      } else if ((/^combo-[1-3]-4$/.test(name) || /^(punch|kick)-4$/.test(name)) && phase < 3) {
        phase = 3;
        if (slash?.active) {
          const facing = attacker.flipX ? -1 : 1;
          scene.tweens.add({
            targets: slash,
            x: slash.x + facing * 24,
            scaleX: 1.34,
            scaleY: 1.24,
            alpha: 0,
            duration: 120,
            ease: "Cubic.Out",
            onComplete: () => slash?.destroy(),
          });
        }
      }
    };

    attacker.on(events.ANIMATION_UPDATE, onFrame);
    attacker.once(events.ANIMATION_COMPLETE, cleanup);
    attacker.once(events.ANIMATION_STOP, cleanup);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
  }

  performAttack(params: AttackParams): AttackResult {
    const scene = params.scene as BattleScene;
    const { attacker, defender, isPlayer, attackType, transformLevel } = params;
    const slot = comboSlot(params.comboCount);
    const state = this.stateFor(attacker);

    if (attackType === "melee") {
      scene.playPlantedMelee(isPlayer, transformLevel, params.comboCount, (ki) => {
        scene.modifyKi(isPlayer, ki);
        this.markPositiveCharge(scene, state, defender);
      });
      this.attachComboVfx(scene, attacker, transformLevel, slot);
      return null as any;
    }

    // 3-stage lightning / electromagnetic Ki Blast combo (0 KI cost, grants KI on hit)
    const spec = kashimoKiBlastSpec(transformLevel, slot);
    const isAmber = transformLevel > 0;
    const facing: -1 | 1 = defender.x < attacker.x ? -1 : 1;
    attacker.setFlipX(facing < 0);

    const token = ++state.kiToken;
    const isCurrent = () => state.kiToken === token;
    const acting = () => (isPlayer ? scene.p1ActionActive : scene.p2ActionActive);

    const cutAnim = scene.getAnimKey(this.key, transformLevel, spec.animAction);
    if (scene.anims.exists(cutAnim)) attacker.play({ key: cutAnim, repeat: 0 });
    else scene.playFighterAnimation(attacker, transformLevel, "punch");

    const authoritative = this.isAuthoritative(scene, isPlayer);

    const spawnWave = (wave: (typeof spec.waves)[number], isLastWave: boolean) => {
      if (!this.isAlive(scene, attacker)) return;
      scene.soundManager?.playBeamFire();

      const origin = getAttackSocket(attacker);
      const torso = this.torsoCenter(attacker);
      const startX = origin.x + facing * 14;
      const startY = Phaser.Math.Clamp(
        Math.max(origin.y, torso.y - 8) + wave.yOffset,
        torso.y - 44,
        torso.y + 34,
      );
      const targetCenter = getAttackSocket(defender, [96, 90]);
      const aerialState = isPlayer ? scene.p1Aerial : scene.p2Aerial;
      const startPosY = isPlayer ? scene.p1StartPos.y : scene.p2StartPos.y;
      const isAirborne = isFighterAirborneForAim(aerialState, attacker.y, startPosY);
      const traj = isAirborne
        ? computeProjectileTrajectory(startX, startY, facing, arenaFighterEnvelope(defender), {
            isAirborne: true,
            maxDistance: KASHIMO_LIMITS.kiBlastRange,
            groundY: scene.arenaGroundY(),
            pitchOffsetRad: wave.angleDeg * (Math.PI / 180) * 0.4,
          })
        : null;
      const endY = traj
        ? traj.endY
        : Phaser.Math.Clamp(
            targetCenter.y + wave.yOffset * 0.4,
            startY - KASHIMO_LIMITS.kiBlastMaxHomY,
            startY + KASHIMO_LIMITS.kiBlastMaxHomY,
          );
      const endX = traj
        ? traj.endX
        : Phaser.Math.Clamp(
            startX + facing * KASHIMO_LIMITS.kiBlastRange,
            KASHIMO_LIMITS.arenaMinX,
            KASHIMO_LIMITS.arenaMaxX,
          );
      const angleRad = traj ? spriteAngleForDirection(traj.dx, traj.dy, facing < 0) : 0;
      const dmg = Math.floor(wave.damage * scene.getDamageMultiplier(transformLevel));
      const side = isPlayer ? 0 : 1;
      if (scene.effects && traj) {
        scene.effects.lastProjectileBySide[side] = { ...traj, hitApplied: false, moveTag: isAmber ? "kashimo_amber_ki" : "kashimo_base_ki" };
      } else if (scene.effects) {
        const dx = endX - startX, dy = endY - startY;
        const dist = Math.hypot(dx, dy) || 1;
        scene.effects.lastProjectileBySide[side] = {
          originX: startX, originY: startY, endX, endY,
          dx: dx / dist, dy: dy / dist, distance: dist,
          pitchRad: Math.atan2(dy, Math.abs(dx)), bodyTiltRad: 0,
          direction: facing, isDiagonal: false, visualAngleRad: Math.atan2(dy, dx),
          hitApplied: false, moveTag: isAmber ? "kashimo_amber_ki" : "kashimo_base_ki",
        };
      }

      if (this.hasVfx(scene, spec.texture)) {
        const muzzle = scene.add
          .image(startX - facing * 6, startY, spec.texture, spec.muzzleFrame)
          .setName(isAmber ? "kashimo-amber-ki-muzzle" : "kashimo-bolt-ki-muzzle")
          .setFlipX(facing < 0)
          .setAngle(facing * wave.angleDeg + Phaser.Math.RadToDeg(angleRad))
          .setScale(0.62)
          .setAlpha(0.92)
          .setDepth(attacker.depth + 2);
        scene.tweens.add({
          targets: muzzle,
          scale: 0.95,
          alpha: 0,
          duration: 120,
          ease: "Quad.Out",
          onComplete: () => muzzle.destroy(),
        });
      }

      let projectile: Phaser.GameObjects.Image | Phaser.GameObjects.Arc;
      if (this.hasVfx(scene, spec.texture)) {
        projectile = scene.add
          .image(startX, startY, spec.texture, spec.waveFrame)
          .setName(isAmber ? "kashimo-em-wave" : "kashimo-ki-bolt")
          .setFlipX(facing < 0)
          .setAngle(facing * wave.angleDeg + Phaser.Math.RadToDeg(angleRad))
          .setScale(wave.scale)
          .setAlpha(0.98)
          .setDepth(attacker.depth + 2);
      } else {
        projectile = scene.add.circle(startX, startY, 12, isAmber ? 0xa855f7 : 0x38bdf8).setDepth(attacker.depth + 2);
      }

      let hit = false;
      let prevX = startX;
      let prevY = startY;
      scene.tweens.add({
        targets: projectile,
        x: endX,
        y: endY,
        duration: wave.durationMs,
        ease: "Linear",
        onUpdate: (tween: Phaser.Tweens.Tween) => {
          if (hit || !this.isAlive(scene, attacker)) return;
          const dc = this.torsoCenter(defender);
          const hitNow = traj
            ? sweptCircleHitsEnvelope(prevX, prevY, projectile.x, projectile.y, 24, arenaFighterEnvelope(defender)).hit
            : kashimoProjectileHits(projectile.x, projectile.y, dc.x, dc.y);
          prevX = projectile.x;
          prevY = projectile.y;
          if (hitNow) {
            hit = true;
            if (scene.effects?.lastProjectileBySide[side]) scene.effects.lastProjectileBySide[side]!.hitApplied = true;
            tween.stop();
            if (this.hasVfx(scene, spec.texture)) {
              const burst = scene.add
                .image(dc.x, dc.y, spec.texture, spec.hitFrame)
                .setName("kashimo-ki-hit")
                .setDepth(defender.depth + 3)
                .setScale(0.65)
                .setAlpha(0.95);
              scene.tweens.add({
                targets: burst,
                scale: 1.05,
                alpha: 0,
                duration: 170,
                ease: "Cubic.Out",
                onComplete: () => burst.destroy(),
              });
            }
            if (authoritative) {
              scene.takeRangedDamage(!isPlayer, dmg, () => {
                scene.modifyKi(isPlayer, wave.kiGain);
                this.markPositiveCharge(scene, state, defender);
              });
            }
          }
        },
        onStop: () => projectile.destroy(),
        onComplete: () => {
          if (hit) return;
          projectile.destroy();
          if (isLastWave && isCurrent() && acting() && this.isAlive(scene, attacker)) {
            scene.finishKiRecovery(isPlayer, transformLevel);
          }
        },
      });
    };

    spec.waves.forEach((wave, idx) => {
      scene.time.delayedCall(wave.delayMs, () => spawnWave(wave, idx === spec.waves.length - 1));
    });

    scene.time.delayedCall(spec.recoveryMs, () => {
      if (isCurrent() && acting() && this.isAlive(scene, attacker)) {
        scene.finishKiRecovery(isPlayer, transformLevel);
      }
    });

    return null as any;
  }

  performSpecial(params: AttackParams): AttackResult {
    const scene = params.scene as BattleScene;
    const { attacker, defender, isPlayer, transformLevel } = params;
    const facing: -1 | 1 = defender.x < attacker.x ? -1 : 1;
    attacker.setFlipX(facing < 0);

    const authoritative = this.isAuthoritative(scene, isPlayer);
    const activeObjects: Phaser.GameObjects.GameObject[] = [];
    let cleaned = false;

    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      for (const obj of activeObjects) {
        if (obj.active) {
          scene.tweens.killTweensOf(obj);
          obj.destroy();
        }
      }
      activeObjects.length = 0;
    };
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);

    if (transformLevel === 0) {
      // BASE 50 KI: DESCARGA DE RAIO (consumes accumulated + charges for sure-hit lightning burst!)
      const anim = "kashimo_discharge";
      if (scene.anims.exists(anim)) attacker.play({ key: anim, repeat: 0 });
      const state = this.stateFor(attacker);
      const consumed = consumeKashimoChargeBonus(state.charges, KASHIMO_LIMITS.dischargeBaseDamage);
      state.charges = consumed.remainingCharges;
      const dmg = Math.floor(consumed.totalDamage * scene.getDamageMultiplier(0));

      const advanceX = kashimoBoundedAdvance(attacker.x, defender.x, facing, 110, 80);
      scene.tweens.add({ targets: attacker, x: advanceX, duration: 180, ease: "Cubic.Out" });

      scene.time.delayedCall(210, () => {
        if (!this.isAlive(scene, attacker)) return cleanup();
        scene.soundManager?.playBeamFire();
        const origin = this.torsoCenter(attacker);
        const targetPos = this.torsoCenter(defender);
        const inRange = consumed.sureHitTriggered || kashimoStrikeHits(attacker.x, attacker.y, defender.x, defender.y, facing, KASHIMO_LIMITS.dischargeReach);

        if (this.hasVfx(scene, KASHIMO_LIGHTNING_VFX)) {
          const midX = inRange ? (origin.x + targetPos.x) * 0.5 : origin.x + facing * 200;
          const beam = scene.add
            .image(midX, targetPos.y, KASHIMO_LIGHTNING_VFX, KASHIMO_VFX_FRAMES.lightning.returnStroke)
            .setName("kashimo-discharge-bolt")
            .setFlipX(facing < 0)
            .setDepth(attacker.depth + 3)
            .setScale(Math.max(1.1, Math.min(2.6, Math.abs((inRange ? targetPos.x : origin.x + facing * 340) - origin.x) / 160)), 1.05)
            .setAlpha(0.98);
          activeObjects.push(beam);
          scene.tweens.add({ targets: beam, alpha: 0, scaleY: 0.4, duration: 240, onComplete: () => beam.destroy() });

          if (inRange) {
            const spark = scene.add
              .image(targetPos.x, targetPos.y, KASHIMO_LIGHTNING_VFX, KASHIMO_VFX_FRAMES.lightning.hitSpark)
              .setName("kashimo-discharge-hit")
              .setDepth(defender.depth + 4)
              .setScale(consumed.sureHitTriggered ? 1.45 : 1.08);
            activeObjects.push(spark);
            scene.tweens.add({ targets: spark, scale: 1.7, alpha: 0, duration: 240, onComplete: () => spark.destroy() });
          }
        }
        if (inRange && authoritative) {
          scene.battleUI?.showLog(consumed.sureHitTriggered ? "DESCARGA CERTEIRA!" : "DESCARGA DE RAIO!");
          scene.takeRangedDamage(!isPlayer, dmg);
        }
      });

      scene.time.delayedCall(630, () => {
        cleanup();
        if (this.isAlive(scene, attacker)) scene.onSpecialComplete(isPlayer);
      });
      return null as any;
    }

    // AMBER 50 KI: ONDAS ELETROMAGNÉTICAS
    const anim = "kashimo_ssj_emwave";
    if (scene.anims.exists(anim)) attacker.play({ key: anim, repeat: 0 });
    const advanceX = kashimoBoundedAdvance(attacker.x, defender.x, facing, 130, 82);
    scene.tweens.add({ targets: attacker, x: advanceX, duration: 170, ease: "Cubic.Out" });

    scene.time.delayedCall(190, () => {
      if (!this.isAlive(scene, attacker)) return cleanup();
      scene.soundManager?.playBeamFire();
      const origin = this.torsoCenter(attacker);
      const aerialState = isPlayer ? scene.p1Aerial : scene.p2Aerial;
      const startPosY = isPlayer ? scene.p1StartPos.y : scene.p2StartPos.y;
      const isAirborne = isFighterAirborneForAim(aerialState, attacker.y, startPosY);
      const traj = computeProjectileTrajectory(origin.x, origin.y, facing, arenaFighterEnvelope(defender), {
        isAirborne,
        maxDistance: KASHIMO_LIMITS.emWaveReach,
        groundY: scene.arenaGroundY(),
      });
      const angleDeg = Phaser.Math.RadToDeg(spriteAngleForDirection(traj.dx, traj.dy, facing < 0));
      const dmg = Math.floor(KASHIMO_LIMITS.emWaveDamage * scene.getDamageMultiplier(1));
      const side = isPlayer ? 0 : 1;
      if (scene.effects) scene.effects.lastProjectileBySide[side] = { ...traj, hitApplied: false, moveTag: "kashimo_amber_emwave" };

      if (this.hasVfx(scene, KASHIMO_AMBER_VFX)) {
        const cone = scene.add
          .image(origin.x + traj.dx * 66, origin.y + traj.dy * 66, KASHIMO_AMBER_VFX, KASHIMO_VFX_FRAMES.amber.sonicRoar3)
          .setName("kashimo-sonic-cone")
          .setFlipX(facing < 0)
          .setAngle(angleDeg)
          .setDepth(attacker.depth + 3)
          .setScale(0.95);
        activeObjects.push(cone);
        scene.tweens.add({ targets: cone, x: cone.x + traj.dx * 48, y: cone.y + traj.dy * 48, scale: 1.45, alpha: 0, duration: 240, onComplete: () => cone.destroy() });

        const waveStartX = origin.x + traj.dx * 28;
        const waveStartY = origin.y + traj.dy * 28;
        const wave = scene.add
          .image(waveStartX, waveStartY, KASHIMO_AMBER_VFX, KASHIMO_VFX_FRAMES.amber.emWave)
          .setName("kashimo-em-super")
          .setFlipX(facing < 0)
          .setAngle(angleDeg)
          .setDepth(attacker.depth + 4)
          .setScale(1.38);
        activeObjects.push(wave);

        let hit = false;
        let prevX = waveStartX;
        let prevY = waveStartY;
        scene.tweens.add({
          targets: wave,
          x: traj.endX,
          y: traj.endY,
          duration: 300,
          ease: "Quad.Out",
          onUpdate: () => {
            if (hit || !this.isAlive(scene, attacker)) return;
            const check = sweptCircleHitsEnvelope(prevX, prevY, wave.x, wave.y, 44, arenaFighterEnvelope(defender));
            prevX = wave.x;
            prevY = wave.y;
            if (check.hit) {
              hit = true;
              if (scene.effects?.lastProjectileBySide[side]) scene.effects.lastProjectileBySide[side]!.hitApplied = true;
              if (authoritative) scene.takeRangedDamage(!isPlayer, dmg);
              const nova = scene.add
                .image(check.impactX, check.impactY, KASHIMO_AMBER_VFX, KASHIMO_VFX_FRAMES.amber.amberBurst1)
                .setDepth(defender.depth + 4)
                .setScale(1.1);
              activeObjects.push(nova);
              scene.tweens.add({ targets: nova, scale: 1.55, alpha: 0, duration: 220, onComplete: () => nova.destroy() });
            }
          },
          onComplete: () => wave.destroy(),
        });
      }
    });

    scene.time.delayedCall(680, () => {
      cleanup();
      if (this.isAlive(scene, attacker)) scene.onSpecialComplete(isPlayer);
    });
    return null as any;
  }

  performSuper(params: AttackParams): AttackResult {
    const scene = params.scene as BattleScene;
    const { attacker, defender, isPlayer, transformLevel } = params;
    const facing: -1 | 1 = defender.x < attacker.x ? -1 : 1;
    attacker.setFlipX(facing < 0);

    const authoritative = this.isAuthoritative(scene, isPlayer);
    const activeObjects: Phaser.GameObjects.GameObject[] = [];
    let cleaned = false;

    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      for (const obj of activeObjects) {
        if (obj.active) {
          scene.tweens.killTweensOf(obj);
          obj.destroy();
        }
      }
      activeObjects.length = 0;
    };
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);

    if (transformLevel === 0) {
      // BASE 100 KI: TROVÃO DO BASTÃO NYOI (planted staff -> horizontal return stroke -> vertical thunder pillar!)
      const anim = "kashimo_nyoistorm";
      if (scene.anims.exists(anim)) attacker.play({ key: anim, repeat: 0 });
      const state = this.stateFor(attacker);
      const consumed = consumeKashimoChargeBonus(state.charges, KASHIMO_LIMITS.nyoiStormHitDamage, 4);
      state.charges = consumed.remainingCharges;
      const hitDmg = Math.floor(consumed.totalDamage * scene.getDamageMultiplier(0));

      const strikeX = Phaser.Math.Clamp(defender.x, KASHIMO_LIMITS.arenaMinX + 40, KASHIMO_LIMITS.arenaMaxX - 40);
      const floorY = this.torsoCenter(defender).y;

      scene.time.delayedCall(210, () => {
        if (!this.isAlive(scene, attacker)) return cleanup();
        if (this.hasVfx(scene, KASHIMO_LIGHTNING_VFX)) {
          const rod = scene.add
            .image(strikeX + facing * 34, floorY + 28, KASHIMO_LIGHTNING_VFX, KASHIMO_VFX_FRAMES.lightning.nyoiRod)
            .setName("kashimo-nyoi-rod")
            .setDepth(defender.depth + 2)
            .setScale(1.05);
          activeObjects.push(rod);
          scene.tweens.add({ targets: rod, alpha: 0, duration: 640, delay: 420, onComplete: () => rod.destroy() });
        }
      });

      const ticks = [340, 500, 660];
      ticks.forEach((delay, idx) => {
        scene.time.delayedCall(delay, () => {
          if (!this.isAlive(scene, attacker)) return cleanup();
          scene.soundManager?.playBeamFire();
          const dc = this.torsoCenter(defender);
          const inRange = consumed.sureHitTriggered || Math.abs(dc.x - attacker.x) <= KASHIMO_LIMITS.nyoiStormRange;

          if (this.hasVfx(scene, KASHIMO_LIGHTNING_VFX)) {
            const top = scene.add
              .image(strikeX, dc.y - 165, KASHIMO_LIGHTNING_VFX, KASHIMO_VFX_FRAMES.lightning.thunderPillarTop)
              .setName("kashimo-thunder-pillar")
              .setDepth(defender.depth + 3)
              .setScale(1.35, 1.8);
            const base = scene.add
              .image(strikeX, dc.y + 4, KASHIMO_LIGHTNING_VFX, KASHIMO_VFX_FRAMES.lightning.thunderPillarBase)
              .setName("kashimo-thunder-base")
              .setDepth(defender.depth + 4)
              .setScale(1.55);
            activeObjects.push(top, base);
            scene.tweens.add({ targets: [top, base], alpha: 0, scaleX: 1.85, duration: 220, onComplete: () => { top.destroy(); base.destroy(); } });
          }

          if (inRange && authoritative) {
            scene.takeRangedDamage(!isPlayer, idx === ticks.length - 1 ? hitDmg + 8 : hitDmg);
          }
        });
      });

      scene.time.delayedCall(1000, () => {
        cleanup();
        if (this.isAlive(scene, attacker)) scene.onSpecialComplete(isPlayer);
      });
      return null as any;
    }

    // AMBER 100 KI: NARUKAMI: BESTA MÍTICA ÂMBAR (electromagnetic dragon-head railgun beam!)
    const anim = "kashimo_ssj_narukami";
    if (scene.anims.exists(anim)) attacker.play({ key: anim, repeat: 0 });
    const hitDmg = Math.floor(KASHIMO_LIMITS.narukamiHitDamage * scene.getDamageMultiplier(1));

    scene.time.delayedCall(260, () => {
      if (!this.isAlive(scene, attacker)) return cleanup();
      scene.soundManager?.playBeamFire();
      const origin = this.torsoCenter(attacker);
      const beamOrigin = { x: origin.x + facing * 24, y: origin.y - 6 };
      const aerialState = isPlayer ? scene.p1Aerial : scene.p2Aerial;
      const startPosY = isPlayer ? scene.p1StartPos.y : scene.p2StartPos.y;
      const isAirborne = isFighterAirborneForAim(aerialState, attacker.y, startPosY);
      const traj = computeBeamTrajectory(beamOrigin.x, beamOrigin.y, facing, arenaFighterEnvelope(defender), {
        isAirborne,
        halfHeight: 42,
        reach: 120,
        groundY: scene.arenaGroundY(),
        targetCenterX: defender.x,
      });
      const angleDeg = Phaser.Math.RadToDeg(spriteAngleForDirection(traj.dx, traj.dy, facing < 0));
      const side = isPlayer ? 0 : 1;
      if (scene.effects) scene.effects.lastBeamBySide[side] = { ...traj, hitApplied: false, moveTag: "kashimo_amber_narukami" };
      if (traj.isDiagonal && attacker.active) {
        attacker.setRotation(facing * Math.min(0.28, traj.bodyTiltRad));
      }

      if (this.hasVfx(scene, KASHIMO_AMBER_VFX)) {
        const beam = scene.add
          .image(beamOrigin.x + traj.dx * 170, beamOrigin.y + traj.dy * 170, KASHIMO_AMBER_VFX, KASHIMO_VFX_FRAMES.amber.railgunBeam)
          .setName("kashimo-railgun-beam")
          .setFlipX(facing < 0)
          .setAngle(angleDeg)
          .setDepth(attacker.depth + 3)
          .setScale(2.4, 1.35);
        const headStart = Math.min(traj.length, 240);
        const headEnd = Math.min(traj.length, 540);
        const head = scene.add
          .image(beamOrigin.x + traj.dx * headStart, beamOrigin.y + traj.dy * headStart, KASHIMO_AMBER_VFX, KASHIMO_VFX_FRAMES.amber.railgunHead)
          .setName("kashimo-railgun-head")
          .setFlipX(facing < 0)
          .setAngle(angleDeg)
          .setDepth(attacker.depth + 4)
          .setScale(1.6);
        activeObjects.push(beam, head);

        scene.tweens.add({
          targets: head,
          x: beamOrigin.x + traj.dx * headEnd,
          y: beamOrigin.y + traj.dy * headEnd,
          duration: 500,
          ease: "Quad.Out",
        });
        scene.tweens.add({
          targets: beam,
          scaleX: 3.1,
          duration: 500,
          ease: "Quad.Out",
        });
        scene.tweens.add({
          targets: [beam, head],
          alpha: 0,
          delay: 460,
          duration: 210,
          onComplete: () => { beam.destroy(); head.destroy(); },
        });
      }

      [80, 220, 380].forEach((offset, idx) => {
        scene.time.delayedCall(offset, () => {
          if (!this.isAlive(scene, attacker)) return;
          const check = beamSegmentIntersectsEnvelope(
            traj.originX, traj.originY, traj.dx, traj.dy, 42, 0, traj.length, arenaFighterEnvelope(defender),
          );
          if (check.hit) {
            if (scene.effects?.lastBeamBySide[side]) scene.effects.lastBeamBySide[side]!.hitApplied = true;
            if (authoritative) scene.takeRangedDamage(!isPlayer, idx === 2 ? hitDmg + 9 : hitDmg);
            if (this.hasVfx(scene, KASHIMO_AMBER_VFX)) {
              const nova = scene.add
                .image(check.impactX, check.impactY, KASHIMO_AMBER_VFX, KASHIMO_VFX_FRAMES.amber.plasmaNova)
                .setName("kashimo-plasma-nova")
                .setDepth(defender.depth + 5)
                .setScale(idx === 2 ? 1.7 : 1.15);
              activeObjects.push(nova);
              scene.tweens.add({ targets: nova, scale: 2.0, alpha: 0, duration: 220, onComplete: () => nova.destroy() });
            }
          }
        });
      });
    });

    scene.time.delayedCall(1040, () => {
      if (attacker.active && attacker.rotation !== 0) attacker.setRotation(0);
      cleanup();
      if (this.isAlive(scene, attacker)) scene.onSpecialComplete(isPlayer);
    });
    return null as any;
  }
}
