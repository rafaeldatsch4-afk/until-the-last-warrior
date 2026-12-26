import Phaser from "phaser";
import { Fighter } from "./base/Fighter";
import type { AttackParams, AttackResult } from "./base/FighterTypes";
import type BattleScene from "../scenes/BattleScene";
import { getAttackSocket } from "../sprites/CombatPoses";
import { comboSlot, inPlantedReach, strikeProperties } from "../sprites/PlantedCombat";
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

export class KashimoFighter extends Fighter {
  readonly key = "kashimo";
  readonly specialName = kashimoMoveNames(0).special;
  readonly superName = kashimoMoveNames(0).superMove;
  readonly specialColor = 0x38bdf8;
  private kiToken: [number, number] = [0, 0];
  private chargeStacks: [number, number] = [0, 0];
  private chargeAura: [Phaser.GameObjects.Image | undefined, Phaser.GameObjects.Image | undefined] = [undefined, undefined];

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

  private markPositiveCharge(scene: BattleScene, playerIdx: number, defender: Phaser.GameObjects.Sprite) {
    const next = advanceKashimoCharge(this.chargeStacks[playerIdx], 1);
    this.chargeStacks[playerIdx] = next;
    if (next >= KASHIMO_LIMITS.maxCharges && this.hasVfx(scene, KASHIMO_LIGHTNING_VFX)) {
      if (this.chargeAura[playerIdx]?.active) this.chargeAura[playerIdx]?.destroy();
      const pos = this.torsoCenter(defender);
      const orb = scene.add
        .image(pos.x, pos.y - 12, KASHIMO_LIGHTNING_VFX, KASHIMO_VFX_FRAMES.lightning.chargeOrb2)
        .setName("kashimo-charge-ready")
        .setDepth(defender.depth + 2)
        .setScale(0.45)
        .setAlpha(0.88);
      this.chargeAura[playerIdx] = orb;
      scene.tweens.add({
        targets: orb,
        scale: 0.72,
        alpha: 0,
        duration: 420,
        ease: "Cubic.Out",
        onComplete: () => {
          orb.destroy();
          if (this.chargeAura[playerIdx] === orb) this.chargeAura[playerIdx] = undefined;
        },
      });
    }
  }

  /** Synced Nyoi staff lightning arc / Amber plasma claw ribbon for melee combos. */
  private attachComboVfx(
    scene: BattleScene,
    attacker: Phaser.GameObjects.Sprite,
    defender: Phaser.GameObjects.Sprite,
    isPlayer: boolean,
    transformLevel: number,
    slot: 0 | 1 | 2,
  ) {
    const vfx = kashimoComboVfxFrame(transformLevel, slot);
    const hasTex = this.hasVfx(scene, vfx.texture);
    const playerIdx = isPlayer ? 0 : 1;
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
        const facing: -1 | 1 = attacker.flipX ? -1 : 1;
        const formKey = transformLevel > 0 ? "kashimo_ssj" : "kashimo";
        const stats = strikeProperties(formKey, slot, attacker.scaleX);
        if (inPlantedReach(defender.x - attacker.x, defender.y - attacker.y, facing, stats.reach)) {
          this.markPositiveCharge(scene, playerIdx, defender);
        }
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

    if (attackType === "melee") {
      scene.playPlantedMelee(isPlayer, transformLevel, params.comboCount);
      this.attachComboVfx(scene, attacker, defender, isPlayer, transformLevel, slot);
      return null as any;
    }

    // 3-stage lightning / electromagnetic Ki Blast combo (0 KI cost, grants KI on hit)
    const spec = kashimoKiBlastSpec(transformLevel, slot);
    const isAmber = transformLevel > 0;
    const facing: -1 | 1 = defender.x < attacker.x ? -1 : 1;
    attacker.setFlipX(facing < 0);

    const playerIdx = isPlayer ? 0 : 1;
    const token = ++this.kiToken[playerIdx];
    const isCurrent = () => this.kiToken[playerIdx] === token;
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
      const endY = Phaser.Math.Clamp(
        targetCenter.y + wave.yOffset * 0.4,
        startY - KASHIMO_LIMITS.kiBlastMaxHomY,
        startY + KASHIMO_LIMITS.kiBlastMaxHomY,
      );
      const endX = Phaser.Math.Clamp(
        startX + facing * KASHIMO_LIMITS.kiBlastRange,
        KASHIMO_LIMITS.arenaMinX,
        KASHIMO_LIMITS.arenaMaxX,
      );
      const dmg = Math.floor(wave.damage * scene.getDamageMultiplier(transformLevel));

      if (this.hasVfx(scene, spec.texture)) {
        const muzzle = scene.add
          .image(startX - facing * 6, startY, spec.texture, spec.muzzleFrame)
          .setName(isAmber ? "kashimo-amber-ki-muzzle" : "kashimo-bolt-ki-muzzle")
          .setFlipX(facing < 0)
          .setAngle(facing * wave.angleDeg)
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
          .setAngle(facing * wave.angleDeg)
          .setScale(wave.scale)
          .setAlpha(0.98)
          .setDepth(attacker.depth + 2);
      } else {
        projectile = scene.add.circle(startX, startY, 12, isAmber ? 0xa855f7 : 0x38bdf8).setDepth(attacker.depth + 2);
      }

      let hit = false;
      const cleanup = () => {
        scene.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
        if (projectile.active) {
          scene.tweens.killTweensOf(projectile);
          projectile.destroy();
        }
      };
      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);

      scene.tweens.add({
        targets: projectile,
        x: endX,
        y: endY,
        duration: wave.durationMs,
        ease: "Linear",
        onUpdate: () => {
          if (hit || !this.isAlive(scene, attacker)) return;
          const dc = this.torsoCenter(defender);
          if (kashimoProjectileHits(projectile.x, projectile.y, dc.x, dc.y)) {
            hit = true;
            scene.tweens.killTweensOf(projectile);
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
              scene.takeRangedDamage(!isPlayer, dmg);
              scene.modifyKi(isPlayer, wave.kiGain);
              this.markPositiveCharge(scene, playerIdx, defender);
            }
            cleanup();
          }
        },
        onComplete: () => {
          cleanup();
          if (isLastWave && isCurrent() && acting() && this.isAlive(scene, attacker)) {
            const idle = scene.getAnimKey(this.key, transformLevel, "idle");
            if (scene.anims.exists(idle)) attacker.play(idle, true);
          }
        },
      });
    };

    spec.waves.forEach((wave, idx) => {
      scene.time.delayedCall(wave.delayMs, () => spawnWave(wave, idx === spec.waves.length - 1));
    });

    scene.time.delayedCall(spec.recoveryMs, () => {
      if (isCurrent() && acting() && this.isAlive(scene, attacker)) {
        scene.setActionState(isPlayer, false);
      }
    });

    return null as any;
  }

  performSpecial(params: AttackParams): AttackResult {
    const scene = params.scene as BattleScene;
    const { attacker, defender, isPlayer, transformLevel } = params;
    const playerIdx = isPlayer ? 0 : 1;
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
      const consumed = consumeKashimoChargeBonus(this.chargeStacks[playerIdx], KASHIMO_LIMITS.dischargeBaseDamage);
      this.chargeStacks[playerIdx] = consumed.remainingCharges;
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
        if (this.isAlive(scene, attacker)) scene.setActionState(isPlayer, false);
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
      const endX = Phaser.Math.Clamp(origin.x + facing * KASHIMO_LIMITS.emWaveReach, KASHIMO_LIMITS.arenaMinX, KASHIMO_LIMITS.arenaMaxX);
      const dmg = Math.floor(KASHIMO_LIMITS.emWaveDamage * scene.getDamageMultiplier(1));

      if (this.hasVfx(scene, KASHIMO_AMBER_VFX)) {
        const cone = scene.add
          .image(origin.x + facing * 66, origin.y, KASHIMO_AMBER_VFX, KASHIMO_VFX_FRAMES.amber.sonicRoar3)
          .setName("kashimo-sonic-cone")
          .setFlipX(facing < 0)
          .setDepth(attacker.depth + 3)
          .setScale(0.95);
        activeObjects.push(cone);
        scene.tweens.add({ targets: cone, x: cone.x + facing * 48, scale: 1.45, alpha: 0, duration: 240, onComplete: () => cone.destroy() });

        const wave = scene.add
          .image(origin.x + facing * 28, origin.y, KASHIMO_AMBER_VFX, KASHIMO_VFX_FRAMES.amber.emWave)
          .setName("kashimo-em-super")
          .setFlipX(facing < 0)
          .setDepth(attacker.depth + 4)
          .setScale(1.38);
        activeObjects.push(wave);

        let hit = false;
        scene.tweens.add({
          targets: wave,
          x: endX,
          duration: 300,
          ease: "Quad.Out",
          onUpdate: () => {
            if (hit || !this.isAlive(scene, attacker)) return;
            const dc = this.torsoCenter(defender);
            if (kashimoProjectileHits(wave.x, wave.y, dc.x, dc.y, 70, 84)) {
              hit = true;
              if (authoritative) scene.takeRangedDamage(!isPlayer, dmg);
              const nova = scene.add
                .image(dc.x, dc.y, KASHIMO_AMBER_VFX, KASHIMO_VFX_FRAMES.amber.amberBurst1)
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
      if (this.isAlive(scene, attacker)) scene.setActionState(isPlayer, false);
    });
    return null as any;
  }

  performSuper(params: AttackParams): AttackResult {
    const scene = params.scene as BattleScene;
    const { attacker, defender, isPlayer, transformLevel } = params;
    const playerIdx = isPlayer ? 0 : 1;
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
      const consumed = consumeKashimoChargeBonus(this.chargeStacks[playerIdx], KASHIMO_LIMITS.nyoiStormHitDamage, 4);
      this.chargeStacks[playerIdx] = consumed.remainingCharges;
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
        if (this.isAlive(scene, attacker)) scene.setActionState(isPlayer, false);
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
      const beamY = origin.y - 6;

      if (this.hasVfx(scene, KASHIMO_AMBER_VFX)) {
        const beam = scene.add
          .image(origin.x + facing * 190, beamY, KASHIMO_AMBER_VFX, KASHIMO_VFX_FRAMES.amber.railgunBeam)
          .setName("kashimo-railgun-beam")
          .setFlipX(facing < 0)
          .setDepth(attacker.depth + 3)
          .setScale(2.4, 1.35);
        const head = scene.add
          .image(origin.x + facing * 260, beamY, KASHIMO_AMBER_VFX, KASHIMO_VFX_FRAMES.amber.railgunHead)
          .setName("kashimo-railgun-head")
          .setFlipX(facing < 0)
          .setDepth(attacker.depth + 4)
          .setScale(1.6);
        activeObjects.push(beam, head);

        scene.tweens.add({
          targets: head,
          x: Phaser.Math.Clamp(origin.x + facing * 520, KASHIMO_LIMITS.arenaMinX, KASHIMO_LIMITS.arenaMaxX),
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
          const dc = this.torsoCenter(defender);
          if (kashimoStrikeHits(attacker.x, attacker.y, defender.x, defender.y, facing, KASHIMO_LIMITS.narukamiRange)) {
            if (authoritative) scene.takeRangedDamage(!isPlayer, idx === 2 ? hitDmg + 9 : hitDmg);
            if (this.hasVfx(scene, KASHIMO_AMBER_VFX)) {
              const nova = scene.add
                .image(dc.x, dc.y, KASHIMO_AMBER_VFX, KASHIMO_VFX_FRAMES.amber.plasmaNova)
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
      cleanup();
      if (this.isAlive(scene, attacker)) scene.setActionState(isPlayer, false);
    });
    return null as any;
  }
}
