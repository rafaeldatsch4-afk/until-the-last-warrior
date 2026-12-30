import Phaser from "phaser";
import { Fighter } from "./base/Fighter";
import type { AttackParams, AttackResult } from "./base/FighterTypes";
import type BattleScene from "../scenes/BattleScene";
import { getAttackSocket } from "../sprites/CombatPoses";
import { comboSlot } from "../sprites/PlantedCombat";
import { arenaFighterEnvelope } from "../battle/FighterFootprint";
import {
  computeProjectileTrajectory,
  isFighterAirborneForAim,
  sweptCircleHitsEnvelope,
} from "../utils/AerialProjectile";
import {
  BATMAN_GADGET_VFX,
  BATMAN_KNIGHT_VFX,
  BATMAN_LIMITS,
  BATMAN_VFX_FRAMES,
  batmanComboVfxFrame,
  batmanKiBlastSpec,
  batmanMoveNames,
  batmanProjectileHitsSweep,
} from "../utils/BatmanTechniques";

interface BatmanState {
  kiToken: number;
}

export class BatmanFighter extends Fighter {
  readonly key = "batman";
  readonly specialName = batmanMoveNames(0).special;
  readonly superName = batmanMoveNames(0).superMove;
  readonly specialColor = 0xfacc15;
  private readonly fighters = new WeakMap<Phaser.GameObjects.Sprite, BatmanState>();

  private stateFor(attacker: Phaser.GameObjects.Sprite): BatmanState {
    let state = this.fighters.get(attacker);
    if (!state) {
      state = { kiToken: 0 };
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

  private torsoCenter(sprite: Phaser.GameObjects.Sprite): { x: number; y: number } {
    return getAttackSocket(sprite, [96, 90]);
  }

  private isAuthoritative(scene: BattleScene, isPlayer: boolean): boolean {
    return (
      !scene.gameState ||
      (scene.gameState.gameMode !== "online_pvp" && scene.gameState.gameMode !== "ranked_pvp") ||
      isPlayer === (scene.localPlayerIndex === 1)
    );
  }

  /** Synced gauntlet/cape slash arc (Classic) or electric shock-gauntlet arc (Armored) for melee combos. */
  private attachComboVfx(
    scene: BattleScene,
    attacker: Phaser.GameObjects.Sprite,
    transformLevel: number,
    slot: 0 | 1 | 2,
  ) {
    const vfx = batmanComboVfxFrame(transformLevel, slot);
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

    const spawnShockPulse = () => {
      if (transformLevel <= 0 || !this.hasVfx(scene, BATMAN_KNIGHT_VFX) || !this.isAlive(scene, attacker)) return;
      const fist = getAttackSocket(attacker);
      const pulse = scene.add
        .image(fist.x, fist.y, BATMAN_KNIGHT_VFX, BATMAN_VFX_FRAMES.knight.empRing)
        .setName("batman-shock-punch-ring")
        .setDepth(attacker.depth + 3)
        .setScale(0.32)
        .setAlpha(0.92);
      scene.tweens.add({
        targets: pulse,
        scale: 0.72,
        alpha: 0,
        duration: 165,
        ease: "Cubic.Out",
        onComplete: () => pulse.destroy(),
      });
    };

    const ensureSlash = (offsetX: number, offsetY: number, scale: number, alpha: number) => {
      if (!hasTex || !this.isAlive(scene, attacker)) return;
      const facing = attacker.flipX ? -1 : 1;
      const center = this.torsoCenter(attacker);
      if (!slash?.active) {
        slash = scene.add
          .image(center.x + facing * offsetX, center.y + offsetY, vfx.texture, vfx.frame)
          .setName(transformLevel > 0 ? "batman-shock-slash" : "batman-gauntlet-slash")
          .setDepth(attacker.depth + 2)
          .setFlipX(facing < 0)
          .setAngle(facing * vfx.angleDeg)
          .setScale(scale)
          .setAlpha(alpha);
      } else {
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
        ensureSlash(62, -6, 0.84, 0.84);
      } else if ((/^combo-[1-3]-3$/.test(name) || /^(punch|kick)-3$/.test(name)) && phase < 2) {
        phase = 2;
        ensureSlash(88, -8, 1.18, 0.96);
        spawnShockPulse();
      } else if ((/^combo-[1-3]-4$/.test(name) || /^(punch|kick)-4$/.test(name)) && phase < 3) {
        phase = 3;
        if (slash?.active) {
          const facing = attacker.flipX ? -1 : 1;
          scene.tweens.add({
            targets: slash,
            x: slash.x + facing * 22,
            scaleX: 1.32,
            scaleY: 1.22,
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
      });
      this.attachComboVfx(scene, attacker, transformLevel, slot);
      return null as any;
    }

    // 3-stage spinning Batarang / Plasma-Batarang Ki Blast combo (0 KI cost, grants KI on hit)
    const spec = batmanKiBlastSpec(transformLevel, slot);
    const isArmored = transformLevel > 0;
    const facing: -1 | 1 = defender.x < attacker.x ? -1 : 1;
    attacker.setFlipX(facing < 0);

    const token = ++state.kiToken;
    const isCurrent = () => state.kiToken === token;
    const acting = () => (isPlayer ? scene.p1ActionActive : scene.p2ActionActive);

    const throwAnim = isArmored ? "batman_ssj_batemp" : "batman_batarang";
    if (scene.anims.exists(throwAnim)) attacker.play({ key: throwAnim, repeat: 0 });
    else scene.playFighterAnimation(attacker, transformLevel, "punch");

    const authoritative = this.isAuthoritative(scene, isPlayer);

    const spawnWave = (wave: (typeof spec.waves)[number], isLastWave: boolean) => {
      if (!this.isAlive(scene, attacker)) return;
      scene.soundManager?.playBeamFire();

      const origin = getAttackSocket(attacker);
      const torso = this.torsoCenter(attacker);
      const startX = origin.x + facing * 10;
      const startY = Phaser.Math.Clamp(
        Math.max(origin.y, torso.y - 10) + wave.yOffset,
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
            maxDistance: BATMAN_LIMITS.kiBlastRange,
            groundY: scene.arenaGroundY(),
            pitchOffsetRad: wave.angleDeg * (Math.PI / 180) * 0.4,
          })
        : null;
      const endY = traj
        ? traj.endY
        : Phaser.Math.Clamp(
            targetCenter.y + wave.yOffset * 0.4,
            startY - BATMAN_LIMITS.kiBlastMaxHomY,
            startY + BATMAN_LIMITS.kiBlastMaxHomY,
          );
      const endX = traj
        ? traj.endX
        : Phaser.Math.Clamp(
            startX + facing * BATMAN_LIMITS.kiBlastRange,
            BATMAN_LIMITS.arenaMinX,
            BATMAN_LIMITS.arenaMaxX,
          );
      const dmg = Math.floor(wave.damage * scene.getDamageMultiplier(transformLevel));
      const side = isPlayer ? 0 : 1;
      if (scene.effects && traj) {
        scene.effects.lastProjectileBySide[side] = { ...traj, hitApplied: false, moveTag: isArmored ? "batman_plasma_batarang_ki" : "batman_batarang_ki" };
      } else if (scene.effects) {
        const dx = endX - startX, dy = endY - startY;
        const dist = Math.hypot(dx, dy) || 1;
        scene.effects.lastProjectileBySide[side] = {
          originX: startX, originY: startY, endX, endY,
          dx: dx / dist, dy: dy / dist, distance: dist,
          pitchRad: Math.atan2(dy, Math.abs(dx)), bodyTiltRad: 0,
          direction: facing, isDiagonal: false, visualAngleRad: Math.atan2(dy, dx),
          hitApplied: false, moveTag: isArmored ? "batman_plasma_batarang_ki" : "batman_batarang_ki",
        };
      }

      if (this.hasVfx(scene, spec.texture)) {
        const muzzle = scene.add
          .image(startX - facing * 4, startY, spec.texture, spec.muzzleFrame)
          .setName(isArmored ? "batman-emp-muzzle" : "batman-throw-flash")
          .setFlipX(facing < 0)
          .setAngle(facing * wave.angleDeg)
          .setScale(0.56)
          .setAlpha(0.92)
          .setDepth(attacker.depth + 2);
        scene.tweens.add({
          targets: muzzle,
          scale: 0.9,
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
          .setName(isArmored ? "batman-plasma-batarang" : "batman-batarang")
          .setScale(wave.scale)
          .setAlpha(0.98)
          .setDepth(attacker.depth + 2);
      } else {
        projectile = scene.add
          .circle(startX, startY, 10, isArmored ? 0x38bdf8 : 0xfacc15)
          .setDepth(attacker.depth + 2);
      }

      let hit = false;
      let prevX = startX;
      let prevY = startY;
      scene.tweens.add({
        targets: projectile,
        x: endX,
        y: endY,
        angle: facing * wave.spinDeg,
        duration: wave.durationMs,
        ease: "Linear",
        onUpdate: (tween: Phaser.Tweens.Tween) => {
          if (hit || !projectile.active || !this.isAlive(scene, attacker)) return;
          const dc = this.torsoCenter(defender);
          const sweptHit = traj
            ? sweptCircleHitsEnvelope(prevX, prevY, projectile.x, projectile.y, 24, arenaFighterEnvelope(defender)).hit
            : batmanProjectileHitsSweep(prevX, prevY, projectile.x, projectile.y, dc.x, dc.y);
          prevX = projectile.x;
          prevY = projectile.y;
          if (sweptHit) {
            hit = true;
            if (scene.effects?.lastProjectileBySide[side]) scene.effects.lastProjectileBySide[side]!.hitApplied = true;
            tween.stop();
            if (this.hasVfx(scene, spec.texture)) {
              const burst = scene.add
                .image(dc.x, dc.y, spec.texture, spec.hitFrame)
                .setName("batman-batarang-hit")
                .setDepth(defender.depth + 3)
                .setScale(0.62)
                .setAlpha(0.95);
              scene.tweens.add({
                targets: burst,
                scale: 1.04,
                alpha: 0,
                duration: 170,
                ease: "Cubic.Out",
                onComplete: () => burst.destroy(),
              });
            }
            if (authoritative) {
              scene.takeRangedDamage(!isPlayer, dmg, () => {
                scene.modifyKi(isPlayer, wave.kiGain);
              });
            }
          }
        },
        onStop: () => {
          if (projectile.active) projectile.destroy();
        },
        onComplete: () => {
          if (hit) return;
          if (projectile.active) projectile.destroy();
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
    const isArmored = transformLevel > 0;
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

    const animKey = isArmored ? "batman_ssj_batemp" : "batman_batarang";
    if (scene.anims.exists(animKey)) attacker.play({ key: animKey, repeat: 0 });
    else scene.playFighterAnimation(attacker, transformLevel, "special");

    const vfxKey = isArmored ? BATMAN_KNIGHT_VFX : BATMAN_GADGET_VFX;
    const hasTex = this.hasVfx(scene, vfxKey);
    const bladeFrame = isArmored ? BATMAN_VFX_FRAMES.knight.plasmaBatarang : BATMAN_VFX_FRAMES.gadget.batarangSpin;
    const ringFrame = isArmored ? BATMAN_VFX_FRAMES.knight.empRing : BATMAN_VFX_FRAMES.gadget.shockRing;
    const burstFrame = isArmored ? BATMAN_VFX_FRAMES.knight.armorBurst1 : BATMAN_VFX_FRAMES.gadget.batExplode;
    const count = BATMAN_LIMITS.batarangSpecialCount;
    const totalDmg = Math.floor(
      (isArmored ? BATMAN_LIMITS.empSpecialDamage : BATMAN_LIMITS.batarangSpecialDamage) *
        scene.getDamageMultiplier(transformLevel),
    );
    const perBladeDmg = Math.max(1, Math.floor(totalDmg / count));

    if (authoritative) {
      scene.battleUI?.showLog(isArmored ? "EMP BATARANG STORM!" : "BATARANG BARRAGE!");
    }

    if (hasTex && !isArmored) {
      const origin = this.torsoCenter(attacker);
      const smoke = scene.add
        .image(origin.x + facing * 12, origin.y + 8, BATMAN_GADGET_VFX, BATMAN_VFX_FRAMES.gadget.smokeCloud)
        .setName("batman-smoke-toss")
        .setDepth(attacker.depth + 2)
        .setScale(0.7)
        .setAlpha(0.8);
      activeObjects.push(smoke);
      scene.tweens.add({ targets: smoke, scale: 1.25, alpha: 0, duration: 320, onComplete: () => smoke.destroy() });
    }

    for (let i = 0; i < count; i++) {
      scene.time.delayedCall(i * 95, () => {
        if (!this.isAlive(scene, attacker)) return cleanup();
        scene.soundManager?.playBeamFire();
        const origin = getAttackSocket(attacker);
        const aerialState = isPlayer ? scene.p1Aerial : scene.p2Aerial;
        const startPosY = isPlayer ? scene.p1StartPos.y : scene.p2StartPos.y;
        const isAirborne = isFighterAirborneForAim(aerialState, attacker.y, startPosY);
        const dc = this.torsoCenter(defender);
        const traj = computeProjectileTrajectory(origin.x + facing * 10, origin.y, facing, arenaFighterEnvelope(defender), {
          isAirborne,
          maxDistance: BATMAN_LIMITS.kiBlastRange,
          groundY: scene.arenaGroundY(),
          pitchOffsetRad: (i - 1.5) * 0.035,
        });
        const destX = isAirborne ? traj.endX : dc.x + facing * 24;
        const destY = isAirborne ? traj.endY : dc.y + (i - 1.5) * 18;
        const side = isPlayer ? 0 : 1;
        if (scene.effects) scene.effects.lastProjectileBySide[side] = { ...traj, hitApplied: false, moveTag: isArmored ? "batman_emp_storm" : "batman_barrage" };
        const proj = hasTex
          ? scene.add
              .image(origin.x + facing * 10, origin.y, vfxKey, bladeFrame)
              .setName(isArmored ? "batman-emp-blade" : "batman-barrage-blade")
              .setDepth(attacker.depth + 4)
              .setScale(isArmored ? 0.68 : 0.62)
          : scene.add.circle(origin.x, origin.y, 10, isArmored ? 0x38bdf8 : 0xfacc15).setDepth(attacker.depth + 4);
        activeObjects.push(proj);

        let hit = false;
        let prevX = proj.x;
        let prevY = proj.y;
        scene.tweens.add({
          targets: proj,
          x: destX,
          y: destY,
          angle: facing * 1080,
          duration: 240,
          ease: "Quad.Out",
          onUpdate: (tween: Phaser.Tweens.Tween) => {
            if (hit || !proj.active || !this.isAlive(scene, attacker)) return;
            const cur = this.torsoCenter(defender);
            const sweptHit = isAirborne
              ? sweptCircleHitsEnvelope(prevX, prevY, proj.x, proj.y, 26, arenaFighterEnvelope(defender)).hit
              : batmanProjectileHitsSweep(prevX, prevY, proj.x, proj.y, cur.x, cur.y, 58, 78);
            prevX = proj.x;
            prevY = proj.y;
            if (sweptHit) {
              hit = true;
              if (scene.effects?.lastProjectileBySide[side]) scene.effects.lastProjectileBySide[side]!.hitApplied = true;
              tween.stop();
              scene.soundManager?.playPunchImpact(i === count - 1);
              if (hasTex) {
                const ring = scene.add
                  .image(cur.x, cur.y, vfxKey, i === count - 1 ? burstFrame : ringFrame)
                  .setDepth(defender.depth + 4)
                  .setScale(i === count - 1 ? 0.95 : 0.62);
                activeObjects.push(ring);
                scene.tweens.add({ targets: ring, scale: i === count - 1 ? 1.48 : 1.05, alpha: 0, duration: 220, onComplete: () => ring.destroy() });
              }
              if (authoritative) {
                scene.takeRangedDamage(!isPlayer, i === count - 1 ? totalDmg - perBladeDmg * (count - 1) : perBladeDmg);
              }
            }
          },
          onStop: () => {
            if (proj.active) proj.destroy();
          },
          onComplete: () => {
            if (proj.active) proj.destroy();
          },
        });
      });
    }

    scene.time.delayedCall(count * 95 + 390, () => {
      cleanup();
      if (this.isAlive(scene, attacker)) {
        scene.onSpecialComplete(isPlayer);
      }
    });
    return null as any;
  }

  performSuper(params: AttackParams): AttackResult {
    const scene = params.scene as BattleScene;
    const { attacker, defender, isPlayer, transformLevel } = params;
    const isArmored = transformLevel > 0;
    const startX = attacker.x;
    const startY = attacker.y;
    const facing: -1 | 1 = defender.x < attacker.x ? -1 : 1;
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

    const animKey = isArmored ? "batman_ssj_batknight" : "batman_darkknight";
    if (scene.anims.exists(animKey)) attacker.play({ key: animKey, repeat: 0 });
    else scene.playFighterAnimation(attacker, transformLevel, "dash");

    const vfxKey = isArmored ? BATMAN_KNIGHT_VFX : BATMAN_GADGET_VFX;
    const hasTex = this.hasVfx(scene, vfxKey);
    const maxStrikes = isArmored ? BATMAN_LIMITS.knightfallStrikes : BATMAN_LIMITS.darkKnightStrikes;
    const perHit = isArmored ? BATMAN_LIMITS.knightfallHitDamage : BATMAN_LIMITS.darkKnightHitDamage;

    if (hasTex && !isArmored) {
      const origin = this.torsoCenter(attacker);
      const smokeRing = scene.add
        .image(origin.x, origin.y, BATMAN_GADGET_VFX, BATMAN_VFX_FRAMES.gadget.smokeRing)
        .setName("batman-vanish-smoke")
        .setDepth(attacker.depth + 2)
        .setScale(0.95);
      activeObjects.push(smokeRing);
      scene.tweens.add({ targets: smokeRing, scale: 1.65, alpha: 0, duration: 290, onComplete: () => smokeRing.destroy() });
    }

    if (authoritative) {
      scene.battleUI?.showLog(isArmored ? "KNIGHTFALL PROTOCOL!" : "THE DARK KNIGHT!");
    }

    let strikes = 0;

    const performStrike = () => {
      if (!this.isAlive(scene, attacker)) return cleanup();

      if (strikes >= maxStrikes) {
        const dc = this.torsoCenter(defender);
        if (hasTex) {
          if (isArmored) {
            const beam = scene.add
              .image(dc.x - facing * 42, dc.y, BATMAN_KNIGHT_VFX, BATMAN_VFX_FRAMES.knight.knightBeamHead)
              .setName("batman-knightfall-beam")
              .setFlipX(facing < 0)
              .setDepth(defender.depth + 4)
              .setScale(1.42);
            const nova = scene.add
              .image(dc.x, dc.y, BATMAN_KNIGHT_VFX, BATMAN_VFX_FRAMES.knight.goldBatNova)
              .setName("batman-knightfall-nova")
              .setDepth(defender.depth + 5)
              .setScale(1.3);
            activeObjects.push(beam, nova);
            scene.tweens.add({ targets: beam, alpha: 0, scaleX: 1.85, duration: 250, onComplete: () => beam.destroy() });
            scene.tweens.add({ targets: nova, alpha: 0, scale: 1.95, duration: 280, onComplete: () => nova.destroy() });
          } else {
            const crest = scene.add
              .image(dc.x, dc.y, BATMAN_GADGET_VFX, BATMAN_VFX_FRAMES.gadget.batEmblemBurst)
              .setName("batman-darkknight-crest")
              .setDepth(defender.depth + 5)
              .setScale(1.22);
            const boom = scene.add
              .image(dc.x, dc.y, BATMAN_GADGET_VFX, BATMAN_VFX_FRAMES.gadget.batExplode)
              .setName("batman-darkknight-explode")
              .setDepth(defender.depth + 4)
              .setScale(1.1);
            activeObjects.push(crest, boom);
            scene.tweens.add({ targets: crest, alpha: 0, scale: 1.85, duration: 290, onComplete: () => crest.destroy() });
            scene.tweens.add({ targets: boom, alpha: 0, scale: 1.6, duration: 250, onComplete: () => boom.destroy() });
          }
        }
        attacker.setFlipX(startX < attacker.x);
        scene.playFighterAnimation(attacker, transformLevel, "dash");
        scene.tweens.add({
          targets: attacker,
          x: startX,
          y: startY,
          duration: 180,
          ease: "Sine.easeOut",
          onComplete: () => {
            cleanup();
            if (this.isAlive(scene, attacker)) {
              attacker.setFlipX(attacker.x > defender.x);
              scene.playFighterAnimation(attacker, transformLevel, "idle");
              scene.onSpecialComplete(isPlayer);
            }
          },
        });
        return;
      }

      const dir = strikes % 2 === 0 ? facing : -facing;
      const toX = Phaser.Math.Clamp(defender.x + dir * 56, 66, 1934);
      const liftY = strikes % 2 === 0 ? -14 : 0;
      attacker.setFlipX(dir < 0);

      if (hasTex) {
        const dc = this.torsoCenter(defender);
        const frame = isArmored
          ? strikes % 2 === 0
            ? BATMAN_VFX_FRAMES.knight.knightSlashCross
            : BATMAN_VFX_FRAMES.knight.shockSlam3
          : strikes % 2 === 0
            ? BATMAN_VFX_FRAMES.gadget.shadowSlash1
            : BATMAN_VFX_FRAMES.gadget.shadowSlash2;
        const slash = scene.add
          .image(dc.x, dc.y + liftY * 0.5, vfxKey, frame)
          .setName(isArmored ? "batman-knight-blitz" : "batman-shadow-blitz")
          .setFlipX(dir < 0)
          .setAngle(dir * (((strikes * 21) % 44) - 20))
          .setDepth(defender.depth + 3)
          .setScale(0.95 + (strikes % 2) * 0.16)
          .setAlpha(0.94);
        activeObjects.push(slash);
        scene.tweens.add({ targets: slash, alpha: 0, scale: 1.4, duration: 180, onComplete: () => slash.destroy() });
      }

      scene.tweens.add({
        targets: attacker,
        x: toX,
        y: startY + liftY,
        duration: 88,
        ease: "Linear",
        onComplete: () => {
          if (!this.isAlive(scene, attacker)) return cleanup();
          scene.soundManager?.playPunchImpact(true);
          if (authoritative) {
            scene.takeDamage(!isPlayer, Math.floor(perHit * scene.getDamageMultiplier(transformLevel)));
          }
          strikes++;
          performStrike();
        },
      });
    };

    performStrike();
    return null as any;
  }
}
