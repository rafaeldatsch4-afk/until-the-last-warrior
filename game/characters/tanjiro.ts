import Phaser from "phaser";
import { Fighter } from "./base/Fighter";
import type { AttackParams, AttackResult } from "./base/FighterTypes";
import type BattleScene from "../scenes/BattleScene";
import { getAttackSocket } from "../sprites/CombatPoses";
import { comboSlot } from "../sprites/PlantedCombat";
import {
  TANJIRO_HINOKAMI_VFX,
  TANJIRO_LIMITS,
  TANJIRO_VFX_FRAMES,
  TANJIRO_WATER_VFX,
  tanjiroBoundedAdvance,
  tanjiroComboVfxFrame,
  tanjiroKiProjectileHits,
  tanjiroMoveNames,
  tanjiroSlashHits,
} from "../utils/TanjiroTechniques";

export class TanjiroFighter extends Fighter {
  readonly key = "tanjiro";
  readonly specialName = tanjiroMoveNames(0).special;
  readonly superName = tanjiroMoveNames(0).superMove;
  readonly specialColor = 0x1ca3ec;

  performTransform() {}

  private hasVfx(scene: BattleScene, key: string): boolean {
    return scene.textures.exists(key);
  }

  private isAlive(scene: BattleScene, sprite: Phaser.GameObjects.Sprite): boolean {
    return scene.scene.isActive() && !scene.isBattleOver && sprite.active;
  }

  private torsoCenter(attacker: Phaser.GameObjects.Sprite): { x: number; y: number } {
    return getAttackSocket(attacker, [96, 92]);
  }

  /** Show a crisp water/solar slash ribbon strictly while the katana is moving. */
  private attachComboSlashVfx(
    scene: BattleScene,
    attacker: Phaser.GameObjects.Sprite,
    transformLevel: number,
    slot: 0 | 1 | 2,
  ) {
    const vfx = tanjiroComboVfxFrame(transformLevel, slot);
    if (!this.hasVfx(scene, vfx.texture)) return;
    const events = Phaser.Animations.Events;
    let slash: Phaser.GameObjects.Image | undefined;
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

    const spawn = () => {
      if (slash || !this.isAlive(scene, attacker)) return;
      const facing = attacker.flipX ? -1 : 1;
      const center = this.torsoCenter(attacker);
      slash = scene.add
        .image(center.x + facing * 66, center.y - 4, vfx.texture, vfx.frame)
        .setName(transformLevel > 0 ? "tanjiro-solar-slash" : "tanjiro-water-slash")
        .setDepth(attacker.depth + 2)
        .setFlipX(facing < 0)
        .setAngle(facing * vfx.angleDeg)
        .setScale(1.18)
        .setAlpha(0.95);
      scene.tweens.add({
        targets: slash,
        x: slash.x + facing * 28,
        scaleX: 1.38,
        scaleY: 1.32,
        alpha: 0.08,
        duration: 240,
        ease: "Cubic.Out",
        onComplete: () => slash?.destroy(),
      });
    };

    const onFrame = (_anim: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
      if (!this.isAlive(scene, attacker)) return cleanup();
      const name = String(frame.frame.name);
      // Spawn only on active sword motion frames (never during idle/anticipation)
      if (/^combo-[1-3]-[34]$/.test(name) || /^(punch|kick)-[34]$/.test(name)) {
        spawn();
      }
    };

    attacker.on(events.ANIMATION_UPDATE, onFrame);
    attacker.once(events.ANIMATION_COMPLETE, cleanup);
    attacker.once(events.ANIMATION_STOP, cleanup);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
  }

  performAttack(params: AttackParams): AttackResult {
    const scene = params.scene as BattleScene;
    const { attacker, defender, isPlayer, attackType, isComboFinisher, transformLevel } = params;

    if (attackType === "melee") {
      const slot = comboSlot(params.comboCount);
      scene.playPlantedMelee(isPlayer, transformLevel, params.comboCount);
      this.attachComboSlashVfx(scene, attacker, transformLevel, slot);
      return null as any;
    }

    // Basic KI attack: crescent wave originating from the katana socket (never bare hands)
    const isSolar = transformLevel > 0;
    const vfxKey = isSolar ? TANJIRO_HINOKAMI_VFX : TANJIRO_WATER_VFX;
    const vfxFrame = isSolar ? TANJIRO_VFX_FRAMES.hinokami.kiWave : TANJIRO_VFX_FRAMES.water.kiWave;
    const facing: -1 | 1 = defender.x < attacker.x ? -1 : 1;
    attacker.setFlipX(facing < 0);

    const cutAnim = scene.getAnimKey(this.key, transformLevel, "combo1");
    if (scene.anims.exists(cutAnim)) attacker.play(cutAnim);
    else scene.playFighterAnimation(attacker, transformLevel, "punch");

    const baseDamage = isComboFinisher ? TANJIRO_LIMITS.kiFinisherDamage : TANJIRO_LIMITS.kiBlastDamage;
    const dmg = Math.floor(baseDamage * scene.getDamageMultiplier(transformLevel));

    scene.time.delayedCall(95, () => {
      if (!this.isAlive(scene, attacker)) {
        if (scene.scene.isActive() && !scene.isBattleOver) scene.setActionState(isPlayer, false);
        return;
      }

      scene.soundManager?.playSwordSlash(isSolar);
      const origin = getAttackSocket(attacker);
      const startX = origin.x + facing * 14;
      const startY = Math.max(origin.y, this.torsoCenter(attacker).y - 6);
      const endX = Phaser.Math.Clamp(
        startX + facing * TANJIRO_LIMITS.kiBlastRange,
        TANJIRO_LIMITS.arenaMinX,
        TANJIRO_LIMITS.arenaMaxX,
      );

      let projectile: Phaser.GameObjects.Image | Phaser.GameObjects.Arc;
      if (this.hasVfx(scene, vfxKey)) {
        projectile = scene.add
          .image(startX, startY, vfxKey, vfxFrame)
          .setName(isSolar ? "tanjiro-solar-wave" : "tanjiro-water-wave")
          .setFlipX(facing < 0)
          .setScale(isComboFinisher ? 0.92 : 0.78)
          .setAlpha(0.96)
          .setDepth(attacker.depth + 2);
      } else {
        projectile = scene.add
          .circle(startX, startY, 12, isSolar ? 0xff7b00 : 0x1ca3ec)
          .setDepth(attacker.depth + 2);
      }

      let hit = false;
      const authoritative =
        !scene.gameState ||
        (scene.gameState.gameMode !== "online_pvp" && scene.gameState.gameMode !== "ranked_pvp") ||
        isPlayer === (scene.localPlayerIndex === 1);

      scene.tweens.add({
        targets: projectile,
        x: endX,
        duration: TANJIRO_LIMITS.kiBlastSpeedMs + 80,
        ease: "Linear",
        onUpdate: () => {
          if (hit || !this.isAlive(scene, defender) || !projectile.active) return;
          const targetCenter = getAttackSocket(defender, [96, 92]);
          if (!tanjiroKiProjectileHits(projectile.x, projectile.y, targetCenter.x, targetCenter.y, 56, 76)) return;
          hit = true;
          const color = isSolar ? 0xff8c1a : 0x38bdf8;
          scene.createImpactEffect(targetCenter.x, targetCenter.y, color);
          if (authoritative) scene.takeRangedDamage(!isPlayer, dmg);
          projectile.destroy();
        },
        onComplete: () => {
          if (projectile.active) projectile.destroy();
        },
      });

      scene.time.delayedCall(260, () => {
        if (!this.isAlive(scene, attacker)) return;
        const idle = scene.getAnimKey(this.key, transformLevel, "idle");
        if (scene.anims.exists(idle)) attacker.play(idle);
        scene.setActionState(isPlayer, false);
      });
    });

    return null as any;
  }

  performSpecial(params: AttackParams): AttackResult {
    const scene = params.scene as BattleScene;
    if (params.transformLevel > 0) {
      this.performDance(scene, params);
    } else {
      this.performWaterWheel(scene, params);
    }
    return null as any;
  }

  performSuper(params: AttackParams): AttackResult {
    const scene = params.scene as BattleScene;
    if (params.transformLevel > 0) {
      this.performSolarDragon(scene, params);
    } else {
      this.performConstantFlux(scene, params);
    }
    return null as any;
  }

  /** Base 50 KI — Roda d'Água: short jump + spinning blade rotation + water wheel ring VFX. */
  private performWaterWheel(scene: BattleScene, p: AttackParams) {
    const { attacker, defender, isPlayer, transformLevel } = p;
    const facing: -1 | 1 = defender.x < attacker.x ? -1 : 1;
    attacker.setFlipX(facing < 0);
    const startY = attacker.y;
    const goalX = tanjiroBoundedAdvance(attacker.x, defender.x, facing, TANJIRO_LIMITS.waterWheelAdvance, 78);
    const dmg = Math.floor(TANJIRO_LIMITS.waterWheelDamage * scene.getDamageMultiplier(transformLevel));
    const animKey = `${this.key}_wheel`;
    if (scene.anims.exists(animKey)) attacker.play(animKey);

    let ring: Phaser.GameObjects.Image | undefined;
    const cleanup = () => {
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      if (ring?.active) ring.destroy();
      if (attacker.active) attacker.y = startY;
    };
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);

    const startCenter = this.torsoCenter(attacker);
    if (this.hasVfx(scene, TANJIRO_WATER_VFX)) {
      ring = scene.add
        .image(startCenter.x, startCenter.y, TANJIRO_WATER_VFX, TANJIRO_VFX_FRAMES.water.wheel0)
        .setName("tanjiro-water-wheel")
        .setScale(1.62)
        .setAlpha(0.96)
        .setDepth(attacker.depth + 2);
    }

    const progress = { t: 0 };
    let hit = false;
    const startX = attacker.x;
    scene.soundManager?.playSwordSlash(false);

    scene.tweens.add({
      targets: progress,
      t: 1,
      duration: TANJIRO_LIMITS.waterWheelDurationMs,
      ease: "Linear",
      onUpdate: () => {
        if (!this.isAlive(scene, attacker)) return cleanup();
        const t = progress.t;
        attacker.x = Phaser.Math.Linear(startX, goalX, Math.min(1, t * 1.12));
        // Smooth controlled hop peaking mid-spin below the HUD and returning cleanly to startY
        const lift = Math.sin(Math.PI * Math.min(1, t * 1.08)) * TANJIRO_LIMITS.waterWheelLiftY;
        attacker.y = startY - Math.max(0, lift);
        const center = this.torsoCenter(attacker);

        if (ring?.active) {
          const frameIdx =
            t < 0.25 ? TANJIRO_VFX_FRAMES.water.wheel0
              : t < 0.50 ? TANJIRO_VFX_FRAMES.water.wheel1
                : t < 0.78 ? TANJIRO_VFX_FRAMES.water.wheel2
                  : TANJIRO_VFX_FRAMES.water.wheel3;
          ring.setFrame(frameIdx)
            .setPosition(center.x + facing * 6, center.y - 6)
            .setAngle(facing * t * 320)
            .setAlpha(t > 0.78 ? Math.max(0, (1 - t) / 0.22) * 0.96 : 0.96);
        }

        // Hit only during the active spinning blade arc (never on anticipation or landing)
        if (!hit && t >= 0.28 && t <= 0.68 && this.isAlive(scene, defender)) {
          if (tanjiroSlashHits(attacker.x, attacker.y, defender.x, defender.y, facing, TANJIRO_LIMITS.waterWheelReach, 128)) {
            hit = true;
            const targetCenter = getAttackSocket(defender, [96, 92]);
            scene.createImpactEffect(targetCenter.x, targetCenter.y, 0x38bdf8, "super");
            scene.soundManager?.playSwordSlash(true);
            scene.takeDamage(!isPlayer, dmg);
          }
        }
      },
      onComplete: () => {
        cleanup();
        if (!this.isAlive(scene, attacker)) return;
        const idle = scene.getAnimKey(this.key, transformLevel, "idle");
        if (scene.anims.exists(idle)) attacker.play(idle);
        scene.onSpecialComplete(isPlayer);
      },
    });
  }

  /** Hinokami 50 KI — Dança: short forward lunge + wide blazing arc + visible recovery. */
  private performDance(scene: BattleScene, p: AttackParams) {
    const { attacker, defender, isPlayer, transformLevel } = p;
    const facing: -1 | 1 = defender.x < attacker.x ? -1 : 1;
    attacker.setFlipX(facing < 0);
    const startX = attacker.x;
    const goalX = tanjiroBoundedAdvance(startX, defender.x, facing, TANJIRO_LIMITS.danceAdvance, 82);
    const dmg = Math.floor(TANJIRO_LIMITS.danceDamage * scene.getDamageMultiplier(transformLevel));
    const animKey = `${this.key}_ssj_waltz`;
    if (scene.anims.exists(animKey)) attacker.play(animKey);

    let arc: Phaser.GameObjects.Image | undefined;
    const cleanup = () => {
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      if (arc?.active) arc.destroy();
    };
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);

    const progress = { t: 0 };
    let hit = false;

    scene.tweens.add({
      targets: progress,
      t: 1,
      duration: TANJIRO_LIMITS.danceDurationMs,
      ease: "Linear",
      onUpdate: () => {
        if (!this.isAlive(scene, attacker)) return cleanup();
        const t = progress.t;
        // Brief anticipation (0..0.22), fast controlled lunge (0.22..0.52), recovery hold (0.52..1)
        const moveT = t < 0.22 ? 0 : Math.min(1, (t - 0.22) / 0.30);
        attacker.x = Phaser.Math.Linear(startX, goalX, moveT * moveT * (3 - 2 * moveT));
        const center = this.torsoCenter(attacker);

        if (t >= 0.20 && !arc && this.hasVfx(scene, TANJIRO_HINOKAMI_VFX)) {
          scene.soundManager?.playSwordSlash(true);
          arc = scene.add
            .image(center.x + facing * 62, center.y - 8, TANJIRO_HINOKAMI_VFX, TANJIRO_VFX_FRAMES.hinokami.dance0)
            .setName("tanjiro-dance-arc")
            .setFlipX(facing < 0)
            .setScale(1.48)
            .setDepth(attacker.depth + 2);
        }

        if (arc?.active) {
          const f =
            t < 0.36 ? TANJIRO_VFX_FRAMES.hinokami.dance0
              : t < 0.66 ? TANJIRO_VFX_FRAMES.hinokami.dance1
                : TANJIRO_VFX_FRAMES.hinokami.dance2;
          arc.setFrame(f)
            .setPosition(center.x + facing * 68, center.y - 8)
            .setAlpha(t > 0.74 ? Math.max(0, (1 - t) / 0.26) : 0.96);
        }

        if (!hit && t >= 0.34 && t <= 0.62 && this.isAlive(scene, defender)) {
          if (tanjiroSlashHits(attacker.x, attacker.y, defender.x, defender.y, facing, TANJIRO_LIMITS.danceReach, 120)) {
            hit = true;
            const targetCenter = getAttackSocket(defender, [96, 92]);
            scene.createImpactEffect(targetCenter.x, targetCenter.y, 0xff7b00, "super");
            scene.takeDamage(!isPlayer, dmg);
          }
        }
      },
      onComplete: () => {
        cleanup();
        if (!this.isAlive(scene, attacker)) return;
        const idle = scene.getAnimKey(this.key, transformLevel, "idle");
        if (scene.anims.exists(idle)) attacker.play(idle);
        scene.onSpecialComplete(isPlayer);
      },
    });
  }

  /** Shared dragon-rush sequence for Fluxo Constante (water) and Dança do Dragão Solar (fire). */
  private performDragonSuper(scene: BattleScene, p: AttackParams, isSolar: boolean) {
    const { attacker, defender, isPlayer, transformLevel } = p;
    scene.events.emit("super_activated", isPlayer);

    const facing: -1 | 1 = defender.x < attacker.x ? -1 : 1;
    attacker.setFlipX(facing < 0);
    const vfxKey = isSolar ? TANJIRO_HINOKAMI_VFX : TANJIRO_WATER_VFX;
    const headFrame = isSolar ? TANJIRO_VFX_FRAMES.hinokami.dragonHead : TANJIRO_VFX_FRAMES.water.dragonHead;
    const bodyFrame = isSolar ? TANJIRO_VFX_FRAMES.hinokami.dragonBody : TANJIRO_VFX_FRAMES.water.dragonBody;
    const burstFrame = isSolar ? TANJIRO_VFX_FRAMES.hinokami.solarBurst : TANJIRO_VFX_FRAMES.water.splash;
    const slashFrame = isSolar ? TANJIRO_VFX_FRAMES.hinokami.slashWide : TANJIRO_VFX_FRAMES.water.slashRev;
    const hitDamages = isSolar ? TANJIRO_LIMITS.solarDragonHits : TANJIRO_LIMITS.constantFluxHits;
    const finishDmg = isSolar ? TANJIRO_LIMITS.solarDragonFinisher : TANJIRO_LIMITS.constantFluxFinisher;
    const reach = isSolar ? TANJIRO_LIMITS.solarDragonReach : TANJIRO_LIMITS.constantFluxReach;
    const step = isSolar ? TANJIRO_LIMITS.solarDragonStep : TANJIRO_LIMITS.constantFluxStep;
    const animKey = isSolar ? `${this.key}_ssj_sundragon` : `${this.key}_flux`;
    const color = isSolar ? 0xff7b00 : 0x38bdf8;
    const mult = scene.getDamageMultiplier(transformLevel);

    if (scene.anims.exists(animKey)) attacker.play(animKey);

    const objs: Phaser.GameObjects.GameObject[] = [];
    const trail: Array<{ x: number; y: number }> = [];
    let head: Phaser.GameObjects.Image | undefined;
    const segments: Phaser.GameObjects.Image[] = [];
    let cleaned = false;

    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      for (const obj of objs) {
        if (obj.active) obj.destroy();
      }
      objs.length = 0;
    };
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);

    const initCenter = this.torsoCenter(attacker);
    if (this.hasVfx(scene, vfxKey)) {
      for (let i = 0; i < 3; i++) {
        const seg = scene.add
          .image(initCenter.x, initCenter.y, vfxKey, bodyFrame)
          .setName(isSolar ? "tanjiro-solar-dragon-body" : "tanjiro-water-dragon-body")
          .setFlipX(facing < 0)
          .setScale(0.95 - i * 0.10)
          .setAlpha(0)
          .setDepth(attacker.depth + 1);
        segments.push(seg);
        objs.push(seg);
      }
      head = scene.add
        .image(initCenter.x + facing * 52, initCenter.y - 16, vfxKey, headFrame)
        .setName(isSolar ? "tanjiro-solar-dragon-head" : "tanjiro-water-dragon-head")
        .setFlipX(facing < 0)
        .setScale(0.98)
        .setAlpha(0)
        .setDepth(attacker.depth + 2);
      objs.push(head);
    }

    const totalDuration = isSolar ? 1080 : 1180;
    const startX = attacker.x;
    const goalX = tanjiroBoundedAdvance(startX, defender.x, facing, step * 3.0, 82);
    const struck = [false, false, false, false];
    const hitBeats = [0.22, 0.44, 0.66, 0.86];
    const progress = { t: 0 };

    scene.tweens.add({
      targets: progress,
      t: 1,
      duration: totalDuration,
      ease: "Linear",
      onUpdate: () => {
        if (!this.isAlive(scene, attacker)) return cleanup();
        const t = progress.t;
        // Continuous forward advance without random teleports
        attacker.x = Phaser.Math.Linear(startX, goalX, Math.min(1, t * 1.04));
        const center = this.torsoCenter(attacker);
        const waveY = center.y - 16 + Math.sin(t * Math.PI * 6) * 28;
        const headX = center.x + facing * (64 + t * 28);
        trail.unshift({ x: headX, y: waveY });
        if (trail.length > 26) trail.pop();

        // Dragon forms progressively and never hides fighters or HUD
        const formAlpha = Math.min(0.92, t * 3.4);
        const fadeOut = t > 0.88 ? Math.max(0, (1 - t) / 0.12) : 1;
        if (head?.active) {
          head.setPosition(headX, waveY)
            .setAngle(facing * Math.cos(t * Math.PI * 6) * 14)
            .setAlpha(formAlpha * fadeOut);
        }
        segments.forEach((seg, idx) => {
          if (!seg.active) return;
          const pt = trail[Math.min(trail.length - 1, (idx + 1) * 5)];
          if (pt) {
            seg.setPosition(pt.x - facing * (54 + idx * 46), pt.y + Math.sin(t * Math.PI * 6 - idx) * 12)
              .setAlpha(t > 0.06 * (idx + 1) ? formAlpha * (0.85 - idx * 0.12) * fadeOut : 0);
          }
        });

        hitBeats.forEach((beat, idx) => {
          if (struck[idx] || t < beat) return;
          struck[idx] = true;
          const isFinal = idx === 3;
          scene.soundManager?.playSwordSlash(isFinal || isSolar);

          if (this.hasVfx(scene, vfxKey)) {
            const targetCenter = this.isAlive(scene, defender) ? getAttackSocket(defender, [96, 92]) : { x: center.x + facing * 90, y: center.y };
            const burst = scene.add
              .image(
                isFinal ? targetCenter.x : center.x + facing * 70,
                isFinal ? targetCenter.y : center.y - 8,
                vfxKey,
                isFinal ? burstFrame : slashFrame,
              )
              .setFlipX(facing < 0)
              .setScale(isFinal ? 1.42 : 1.08)
              .setAlpha(0.96)
              .setDepth(attacker.depth + 3);
            scene.tweens.add({
              targets: burst,
              scale: isFinal ? 1.72 : 1.28,
              alpha: 0,
              duration: isFinal ? 320 : 200,
              ease: "Cubic.Out",
              onComplete: () => burst.destroy(),
            });
          }

          if (this.isAlive(scene, defender) && tanjiroSlashHits(attacker.x, attacker.y, defender.x, defender.y, facing, reach, 128)) {
            const raw = isFinal ? finishDmg : hitDamages[idx];
            const targetCenter = getAttackSocket(defender, [96, 92]);
            scene.createImpactEffect(targetCenter.x, targetCenter.y, color, isFinal ? "super" : undefined);
            scene.takeDamage(!isPlayer, Math.floor(raw * mult));
          }
        });
      },
      onComplete: () => {
        cleanup();
        if (!this.isAlive(scene, attacker)) return;
        const idle = scene.getAnimKey(this.key, transformLevel, "idle");
        if (scene.anims.exists(idle)) attacker.play(idle);
        scene.onSpecialComplete(isPlayer);
      },
    });
  }

  private performConstantFlux(scene: BattleScene, p: AttackParams) {
    this.performDragonSuper(scene, p, false);
  }

  private performSolarDragon(scene: BattleScene, p: AttackParams) {
    this.performDragonSuper(scene, p, true);
  }
}
