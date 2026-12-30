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
  CHAPOLIM_LIMITS,
  CHAPOLIM_VFX,
  CHAPOLIM_VFX_FRAMES,
  chapolimComboVfxFrame,
  chapolimKiBlastSpec,
  chapolimMoveNames,
  chapolimProjectileHitsSweep,
} from "../utils/ChapolimTechniques";

interface ChapolimState {
  kiToken: number;
}

export class ChapolimFighter extends Fighter {
  readonly key = "chapolim";
  readonly specialName = chapolimMoveNames().special;
  readonly superName = chapolimMoveNames().superMove;
  readonly specialColor = 0xef4444;
  private readonly fighters = new WeakMap<Phaser.GameObjects.Sprite, ChapolimState>();

  private stateFor(attacker: Phaser.GameObjects.Sprite): ChapolimState {
    let state = this.fighters.get(attacker);
    if (!state) {
      state = { kiToken: 0 };
      this.fighters.set(attacker, state);
    }
    return state;
  }

  performTransform(): void {}

  private hasVfx(scene: BattleScene): boolean {
    return scene.textures.exists(CHAPOLIM_VFX);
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

  /** Synced punch/mallet arc VFX for Chapolin's 3-hit native pixel-art melee chain. */
  private attachComboVfx(
    scene: BattleScene,
    attacker: Phaser.GameObjects.Sprite,
    slot: 0 | 1 | 2,
  ) {
    const vfx = chapolimComboVfxFrame(slot);
    const hasTex = this.hasVfx(scene);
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

    const spawnBonkPop = () => {
      if (!hasTex || !this.isAlive(scene, attacker)) return;
      const tip = getAttackSocket(attacker);
      const pop = scene.add
        .image(
          tip.x,
          tip.y,
          CHAPOLIM_VFX,
          slot === 2 ? CHAPOLIM_VFX_FRAMES.bonkBurst : CHAPOLIM_VFX_FRAMES.hitSpark,
        )
        .setName("chapolim-combo-bonk")
        .setDepth(attacker.depth + 3)
        .setScale(slot === 2 ? 0.56 : 0.42)
        .setAlpha(0.95);
      scene.tweens.add({
        targets: pop,
        scale: slot === 2 ? 0.94 : 0.72,
        alpha: 0,
        duration: 170,
        ease: "Cubic.Out",
        onComplete: () => pop.destroy(),
      });
    };

    const ensureSlash = (offsetX: number, offsetY: number, scale: number, alpha: number) => {
      if (!hasTex || !this.isAlive(scene, attacker)) return;
      const facing = attacker.flipX ? -1 : 1;
      const center = this.torsoCenter(attacker);
      if (!slash?.active) {
        slash = scene.add
          .image(center.x + facing * offsetX, center.y + offsetY, vfx.texture, vfx.frame)
          .setName("chapolim-mallet-slash")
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
        ensureSlash(62, slot === 2 ? -18 : -6, slot === 2 ? 0.86 : 0.78, 0.84);
      } else if ((/^combo-[1-3]-3$/.test(name) || /^(punch|kick)-3$/.test(name)) && phase < 2) {
        phase = 2;
        ensureSlash(88, slot === 2 ? 6 : -6, slot === 2 ? 1.18 : 1.04, 0.96);
        spawnBonkPop();
      } else if ((/^combo-[1-3]-4$/.test(name) || /^(punch|kick)-4$/.test(name)) && phase < 3) {
        phase = 3;
        if (slash?.active) {
          const facing = attacker.flipX ? -1 : 1;
          scene.tweens.add({
            targets: slash,
            x: slash.x + facing * 20,
            scaleX: 1.28,
            scaleY: 1.18,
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
      this.attachComboVfx(scene, attacker, slot);
      return null as any;
    }

    // 3-stage CH Heart Bolt Ki Blast combo (0 KI cost, grants KI on hit)
    const spec = chapolimKiBlastSpec(slot);
    const facing: -1 | 1 = defender.x < attacker.x ? -1 : 1;
    attacker.setFlipX(facing < 0);

    const token = ++state.kiToken;
    const isCurrent = () => state.kiToken === token;
    const acting = () => (isPlayer ? scene.p1ActionActive : scene.p2ActionActive);

    if (scene.anims.exists("chapolim_chblast")) {
      attacker.play({ key: "chapolim_chblast", repeat: 0 });
    } else {
      scene.playFighterAnimation(attacker, transformLevel, "punch");
    }

    const authoritative = this.isAuthoritative(scene, isPlayer);
    const hasTex = this.hasVfx(scene);

    const spawnWave = (wave: (typeof spec.waves)[number], isLastWave: boolean) => {
      if (!this.isAlive(scene, attacker)) return;
      scene.soundManager?.playBeamFire();

      const origin = getAttackSocket(attacker);
      const torso = this.torsoCenter(attacker);
      const startX = origin.x + facing * 12;
      const startY = Phaser.Math.Clamp(
        Math.max(origin.y, torso.y - 12) + wave.yOffset,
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
            maxDistance: CHAPOLIM_LIMITS.kiBlastRange,
            groundY: scene.arenaGroundY(),
            pitchOffsetRad: wave.angleDeg * (Math.PI / 180) * 0.4,
          })
        : null;
      const endY = traj
        ? traj.endY
        : Phaser.Math.Clamp(
            targetCenter.y + wave.yOffset * 0.4,
            startY - CHAPOLIM_LIMITS.kiBlastMaxHomY,
            startY + CHAPOLIM_LIMITS.kiBlastMaxHomY,
          );
      const endX = traj
        ? traj.endX
        : Phaser.Math.Clamp(
            startX + facing * CHAPOLIM_LIMITS.kiBlastRange,
            CHAPOLIM_LIMITS.arenaMinX,
            CHAPOLIM_LIMITS.arenaMaxX,
          );
      const dmg = Math.floor(wave.damage * scene.getDamageMultiplier(transformLevel));
      const side = isPlayer ? 0 : 1;
      if (scene.effects && traj) {
        scene.effects.lastProjectileBySide[side] = { ...traj, hitApplied: false, moveTag: "chapolim_heart_ki" };
      } else if (scene.effects) {
        const dx = endX - startX, dy = endY - startY;
        const dist = Math.hypot(dx, dy) || 1;
        scene.effects.lastProjectileBySide[side] = {
          originX: startX, originY: startY, endX, endY,
          dx: dx / dist, dy: dy / dist, distance: dist,
          pitchRad: Math.atan2(dy, Math.abs(dx)), bodyTiltRad: 0,
          direction: facing, isDiagonal: false, visualAngleRad: Math.atan2(dy, dx),
          hitApplied: false, moveTag: "chapolim_heart_ki",
        };
      }

      if (hasTex) {
        const muzzle = scene.add
          .image(startX - facing * 4, startY, spec.texture, spec.muzzleFrame)
          .setName("chapolim-ch-muzzle")
          .setFlipX(facing < 0)
          .setAngle(facing * wave.angleDeg)
          .setScale(0.56)
          .setAlpha(0.94)
          .setDepth(attacker.depth + 2);
        scene.tweens.add({
          targets: muzzle,
          scale: 0.92,
          alpha: 0,
          duration: 130,
          ease: "Quad.Out",
          onComplete: () => muzzle.destroy(),
        });
      }

      const projectile: Phaser.GameObjects.Image | Phaser.GameObjects.Arc = hasTex
        ? scene.add
            .image(startX, startY, spec.texture, spec.waveFrame)
            .setName("chapolim-ch-heart")
            .setFlipX(facing < 0)
            .setAngle(facing * wave.angleDeg)
            .setScale(wave.scale)
            .setAlpha(0.98)
            .setDepth(attacker.depth + 2)
        : scene.add
            .circle(startX, startY, 10, 0xef4444)
            .setDepth(attacker.depth + 2);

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
          if (hit || !projectile.active || !this.isAlive(scene, attacker)) return;
          const dc = this.torsoCenter(defender);
          const sweptHit = traj
            ? sweptCircleHitsEnvelope(prevX, prevY, projectile.x, projectile.y, 24, arenaFighterEnvelope(defender)).hit
            : chapolimProjectileHitsSweep(prevX, prevY, projectile.x, projectile.y, dc.x, dc.y);
          prevX = projectile.x;
          prevY = projectile.y;
          if (sweptHit) {
            hit = true;
            if (scene.effects?.lastProjectileBySide[side]) scene.effects.lastProjectileBySide[side]!.hitApplied = true;
            tween.stop();
            if (hasTex) {
              const burst = scene.add
                .image(dc.x, dc.y, spec.texture, spec.hitFrame)
                .setName("chapolim-ch-hit")
                .setDepth(defender.depth + 3)
                .setScale(0.64)
                .setAlpha(0.96);
              scene.tweens.add({
                targets: burst,
                scale: 1.06,
                alpha: 0,
                duration: 185,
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
    const facing: -1 | 1 = defender.x < attacker.x ? -1 : 1;
    attacker.setFlipX(facing < 0);

    const authoritative = this.isAuthoritative(scene, isPlayer);
    const hasTex = this.hasVfx(scene);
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

    if (scene.anims.exists("chapolim_chipote")) {
      attacker.play({ key: "chapolim_chipote", repeat: 0 });
    } else {
      scene.playFighterAnimation(attacker, transformLevel, "special");
    }

    if (authoritative) {
      scene.battleUI?.showLog("CHIPOTE CHILLÓN!");
    }

    // Playful Vinil antenna alert pulse before hurling the boomerang mallet
    if (hasTex) {
      const head = getAttackSocket(attacker, [96, 62]);
      const antenna = scene.add
        .image(head.x, head.y - 20, CHAPOLIM_VFX, CHAPOLIM_VFX_FRAMES.antennaSpark)
        .setName("chapolim-antenna-alert")
        .setDepth(attacker.depth + 3)
        .setScale(0.45)
        .setAlpha(0.95);
      activeObjects.push(antenna);
      scene.tweens.add({
        targets: antenna,
        scale: 0.92,
        alpha: 0,
        duration: 210,
        ease: "Cubic.Out",
        onComplete: () => antenna.destroy(),
      });
    }

    const totalDmg = Math.floor(
      CHAPOLIM_LIMITS.chipoteSpecialDamage * scene.getDamageMultiplier(transformLevel),
    );

    const launchChipote = () => {
      if (!this.isAlive(scene, attacker)) {
        cleanup();
        return;
      }
      scene.soundManager?.playBeamFire();

      const hand = getAttackSocket(attacker);
      const startX = hand.x + facing * 14;
      const startY = hand.y - 6;
      const initialTarget = this.torsoCenter(defender);
      const aerialState = isPlayer ? scene.p1Aerial : scene.p2Aerial;
      const startPosY = isPlayer ? scene.p1StartPos.y : scene.p2StartPos.y;
      const isAirborne = isFighterAirborneForAim(aerialState, attacker.y, startPosY);
      const maxX = Phaser.Math.Clamp(
        initialTarget.x + facing * 36,
        CHAPOLIM_LIMITS.arenaMinX,
        CHAPOLIM_LIMITS.arenaMaxX,
      );
      const lockedOutY = initialTarget.y;
      const side = isPlayer ? 0 : 1;
      if (scene.effects) {
        const dx = maxX - startX, dy = lockedOutY - startY;
        const dist = Math.hypot(dx, dy) || 1;
        scene.effects.lastProjectileBySide[side] = {
          originX: startX, originY: startY, endX: maxX, endY: lockedOutY,
          dx: dx / dist, dy: dy / dist, distance: dist,
          pitchRad: Math.atan2(dy, Math.abs(dx)), bodyTiltRad: 0,
          direction: facing, isDiagonal: isAirborne && lockedOutY - startY >= 56,
          visualAngleRad: Math.atan2(dy, dx), hitApplied: false, moveTag: "chapolim_chipote",
        };
      }

      const chipote: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle = hasTex
        ? scene.add
            .image(startX, startY, CHAPOLIM_VFX, CHAPOLIM_VFX_FRAMES.chipoteSpin)
            .setName("chapolim-chipote")
            .setDepth(attacker.depth + 5)
            .setScale(0.68)
        : scene.add
            .rectangle(startX, startY, 34, 22, 0xef4444)
            .setDepth(attacker.depth + 5);
      activeObjects.push(chipote);

      let impacted = false;
      let returning = false;
      let prevX = startX;
      let prevY = startY;

      const returnToHand = (fromX: number, fromY: number) => {
        if (returning) return;
        returning = true;
        if (!this.isAlive(scene, attacker) || !chipote.active) {
          cleanup();
          if (this.isAlive(scene, attacker)) {
            scene.onSpecialComplete(isPlayer);
          }
          return;
        }
        const progress = { t: 0 };
        scene.tweens.add({
          targets: progress,
          t: 1,
          duration: 280,
          ease: "Sine.easeInOut",
          onUpdate: () => {
            if (!chipote.active || !this.isAlive(scene, attacker)) return;
            const catchHand = getAttackSocket(attacker);
            const t = progress.t;
            chipote.setPosition(
              Phaser.Math.Linear(fromX, catchHand.x, t),
              Phaser.Math.Linear(fromY, catchHand.y, t) - Math.sin(Math.PI * t) * 28,
            );
            chipote.setAngle(-facing * t * 720);
          },
          onComplete: () => {
            cleanup();
            if (this.isAlive(scene, attacker)) {
              scene.onSpecialComplete(isPlayer);
            }
          },
        });
      };

      const spawnBonk = (hx: number, hy: number) => {
        scene.soundManager?.playPunchImpact(false);
        scene.createImpactEffect(hx, hy, 0xfacc15, "melee");
        if (hasTex) {
          const bonk = scene.add
            .image(hx, hy, CHAPOLIM_VFX, CHAPOLIM_VFX_FRAMES.bonkBurst)
            .setName("chapolim-chipote-bonk")
            .setDepth(defender.depth + 5)
            .setScale(0.84)
            .setAlpha(0.98);
          activeObjects.push(bonk);
          scene.tweens.add({
            targets: bonk,
            scale: 1.38,
            alpha: 0,
            duration: 220,
            ease: "Cubic.Out",
            onComplete: () => bonk.destroy(),
          });
        }
        if (authoritative) {
          scene.takeDamage(!isPlayer, totalDmg);
        }
      };

      const out = { t: 0 };
      scene.tweens.add({
        targets: out,
        t: 1,
        duration: 390,
        ease: "Sine.easeInOut",
        onUpdate: (tween: Phaser.Tweens.Tween) => {
          if (impacted || returning || !chipote.active || !this.isAlive(scene, attacker)) return;
          // Outbound trajectory locked at release (no homing mid-flight); return still tracks live hand.
          const nextX = Phaser.Math.Linear(startX, maxX, out.t);
          const nextY = Phaser.Math.Linear(startY, lockedOutY, out.t) - Math.sin(Math.PI * out.t) * 34;
          chipote.setPosition(nextX, nextY);
          chipote.setAngle(facing * out.t * 900);
          const dc = this.torsoCenter(defender);
          const sweptHit = isAirborne
            ? sweptCircleHitsEnvelope(prevX, prevY, nextX, nextY, 34, arenaFighterEnvelope(defender)).hit
            : chapolimProjectileHitsSweep(prevX, prevY, nextX, nextY, dc.x, dc.y, 62, 82);
          prevX = nextX;
          prevY = nextY;
          if (sweptHit) {
            impacted = true;
            if (scene.effects?.lastProjectileBySide[side]) scene.effects.lastProjectileBySide[side]!.hitApplied = true;
            tween.stop();
            spawnBonk(dc.x, dc.y);
          }
        },
        onStop: () => {
          returnToHand(chipote.x, chipote.y);
        },
        onComplete: () => {
          if (!impacted && this.isAlive(scene, attacker)) {
            const check = sweptCircleHitsEnvelope(chipote.x, chipote.y, chipote.x, chipote.y, 44, arenaFighterEnvelope(defender));
            if (check.hit) {
              impacted = true;
              if (scene.effects?.lastProjectileBySide[side]) scene.effects.lastProjectileBySide[side]!.hitApplied = true;
              spawnBonk(check.impactX, check.impactY);
            }
          }
          returnToHand(chipote.x, chipote.y);
        },
      });
    };

    scene.time.delayedCall(145, launchChipote);
    return null as any;
  }

  performSuper(params: AttackParams): AttackResult {
    const scene = params.scene as BattleScene;
    const { attacker, defender, isPlayer, transformLevel } = params;
    const startX = attacker.x;
    const startY = attacker.y;
    let facing: -1 | 1 = defender.x < attacker.x ? -1 : 1;
    attacker.setFlipX(facing < 0);

    const authoritative = this.isAuthoritative(scene, isPlayer);
    const hasTex = this.hasVfx(scene);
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

    if (scene.anims.exists("chapolim_megamarreta")) {
      attacker.play({ key: "chapolim_megamarreta", repeat: 0 });
    } else {
      scene.playFighterAnimation(attacker, transformLevel, "special");
    }

    if (authoritative) {
      scene.battleUI?.showLog("MEGA MARRETA!");
    }

    // Pixel-measured pommel-base grip on mega-mallet (44, 119) in 192x128 VFX cel.
    const megaHandSocket = (): [number, number] => {
      const fn = String(attacker.frame?.name ?? "");
      if (fn === "megamarreta-0") return [81, 66];
      if (fn === "megamarreta-1") return [81, 54];
      if (fn === "megamarreta-2") return [81, 51];
      if (fn === "megamarreta-3" || fn === "megamarreta-4") return [112, 112];
      return [106, 94];
    };
    const gripOriginX = facing < 0 ? 0.77 : 0.23;
    const initGrip = getAttackSocket(attacker, megaHandSocket());
    const giant: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle = hasTex
      ? scene.add
          .image(initGrip.x, initGrip.y, CHAPOLIM_VFX, CHAPOLIM_VFX_FRAMES.megaMallet)
          .setName("chapolim-mega-marreta")
          .setOrigin(gripOriginX, 0.93)
          .setFlipX(facing < 0)
          .setDepth(attacker.depth + 5)
          .setScale(0.44)
          .setAlpha(0.15)
          .setAngle(facing * -162)
      : scene.add
          .rectangle(initGrip.x, initGrip.y, 92, 64, 0xef4444)
          .setDepth(attacker.depth + 5);
    activeObjects.push(giant);

    if (hasTex) {
      const head = getAttackSocket(attacker, [96, 60]);
      const sparks = scene.add
        .image(head.x, head.y - 18, CHAPOLIM_VFX, CHAPOLIM_VFX_FRAMES.antennaSpark)
        .setName("chapolim-mega-antenna")
        .setDepth(attacker.depth + 6)
        .setScale(0.75)
        .setAlpha(0.95);
      activeObjects.push(sparks);
      scene.tweens.add({
        targets: sparks,
        scale: 1.45,
        alpha: 0,
        duration: 360,
        ease: "Cubic.Out",
        onComplete: () => sparks.destroy(),
      });
    }

    const totalDmg = Math.floor(
      CHAPOLIM_LIMITS.megaMarretaDamage * scene.getDamageMultiplier(transformLevel),
    );

    const raisePhase = { p: 0 };
    scene.tweens.add({
      targets: raisePhase,
      p: 1,
      duration: 410,
      ease: "Sine.easeInOut",
      onUpdate: () => {
        if (!this.isAlive(scene, attacker) || !giant.active) return;
        const gap = Math.abs(defender.x - startX);
        if (gap > CHAPOLIM_LIMITS.megaCloseGap) {
          attacker.x = Phaser.Math.Clamp(
            startX + facing * (gap - CHAPOLIM_LIMITS.megaCloseGap) * raisePhase.p,
            66,
            1934,
          );
        }
        const grip = getAttackSocket(attacker, megaHandSocket());
        giant
          .setPosition(grip.x, grip.y)
          .setScale(Phaser.Math.Linear(0.44, 1.55, raisePhase.p))
          .setAlpha(Math.min(1, raisePhase.p * 4))
          .setAngle(facing * Phaser.Math.Linear(-162, -156, raisePhase.p));
      },
      onComplete: () => {
        if (!this.isAlive(scene, attacker)) {
          cleanup();
          return;
        }
        facing = attacker.x > defender.x ? -1 : 1;
        attacker.setFlipX(facing < 0);
        if (giant instanceof Phaser.GameObjects.Image) {
          giant.setFlipX(facing < 0).setOrigin(facing < 0 ? 0.77 : 0.23, 0.93);
        }

        const swingPhase = { p: 0 };
        scene.tweens.add({
          targets: swingPhase,
          p: 1,
          duration: 300,
          ease: "Cubic.easeIn",
          onUpdate: () => {
            if (!this.isAlive(scene, attacker) || !giant.active) return;
            const p = swingPhase.p;
            const grip = getAttackSocket(attacker, megaHandSocket());
            giant
              .setPosition(grip.x, grip.y)
              .setScale(Phaser.Math.Linear(1.55, 1.72, p))
              .setAngle(facing * Phaser.Math.Linear(-156, 59, p));
            attacker.y = startY - Math.sin(Math.PI * p) * 26;
          },
          onComplete: () => {
            if (!this.isAlive(scene, attacker)) {
              cleanup();
              return;
            }
            const dc = this.torsoCenter(defender);
            attacker.y = startY;
            scene.soundManager?.playPunchImpact(true);
            scene.createImpactEffect(dc.x, dc.y, 0xffbb48, "melee");
            scene.cameras?.main?.shake?.(220, 0.012);

            if (hasTex) {
              const crater = scene.add
                .image(dc.x, defender.y + 120, CHAPOLIM_VFX, CHAPOLIM_VFX_FRAMES.craterWave)
                .setName("chapolim-mega-crater")
                .setDepth(defender.depth + 2)
                .setScale(0.95)
                .setAlpha(0.98);
              const slam = scene.add
                .image(dc.x - facing * 18, dc.y - 24, CHAPOLIM_VFX, CHAPOLIM_VFX_FRAMES.malletSlam3)
                .setName("chapolim-mega-slam")
                .setFlipX(facing < 0)
                .setDepth(defender.depth + 4)
                .setScale(1.18)
                .setAlpha(0.96);
              const bonk = scene.add
                .image(dc.x, dc.y, CHAPOLIM_VFX, CHAPOLIM_VFX_FRAMES.bonkBurst)
                .setName("chapolim-mega-bonk")
                .setDepth(defender.depth + 6)
                .setScale(1.22)
                .setAlpha(1);
              activeObjects.push(crater, slam, bonk);
              scene.tweens.add({ targets: crater, scale: 1.55, alpha: 0, duration: 420, ease: "Cubic.Out", onComplete: () => crater.destroy() });
              scene.tweens.add({ targets: slam, scale: 1.58, alpha: 0, duration: 290, ease: "Cubic.Out", onComplete: () => slam.destroy() });
              scene.tweens.add({ targets: bonk, scale: 1.88, alpha: 0, duration: 310, ease: "Cubic.Out", onComplete: () => bonk.destroy() });
            }

            if (authoritative) {
              scene.takeRangedDamage(!isPlayer, totalDmg);
            }

            const recovery = { p: 0 };
            const impactX = attacker.x;
            scene.tweens.add({
              targets: recovery,
              p: 1,
              duration: 420,
              ease: "Sine.easeInOut",
              onUpdate: () => {
                if (!this.isAlive(scene, attacker)) return;
                const p = recovery.p;
                if (p > 0.25) {
                  attacker.x = Phaser.Math.Linear(impactX, startX, (p - 0.25) / 0.75);
                }
                if (giant.active) {
                  const grip = getAttackSocket(attacker, megaHandSocket());
                  giant
                    .setPosition(grip.x, grip.y)
                    .setAlpha(1 - Phaser.Math.Clamp((p - 0.15) / 0.5, 0, 1));
                }
              },
              onComplete: () => {
                cleanup();
                if (this.isAlive(scene, attacker)) {
                  attacker.x = startX;
                  attacker.y = startY;
                  attacker.setFlipX(attacker.x > defender.x);
                  scene.playFighterAnimation(attacker, transformLevel, "idle");
                  scene.onSpecialComplete(isPlayer);
                }
              },
            });
          },
        });
      },
    });

    return null as any;
  }
}
