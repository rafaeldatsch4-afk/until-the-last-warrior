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
  spriteAngleForDirection,
  sweptCircleHitsEnvelope,
} from "../utils/AerialProjectile";
import {
  SPIDERMAN_IRON_VFX,
  SPIDERMAN_LIMITS,
  SPIDERMAN_VFX_FRAMES,
  SPIDERMAN_WEB_VFX,
  spidermanComboVfxFrame,
  spidermanKiBlastSpec,
  spidermanMoveNames,
  spidermanProjectileHitsSweep,
} from "../utils/SpidermanTechniques";

interface SpidermanState {
  kiToken: number;
}

export class SpidermanFighter extends Fighter {
  readonly key = "spiderman";
  readonly specialName = spidermanMoveNames(0).special;
  readonly superName = spidermanMoveNames(0).superMove;
  readonly specialColor = 0xe62429;
  private readonly fighters = new WeakMap<Phaser.GameObjects.Sprite, SpidermanState>();

  private stateFor(attacker: Phaser.GameObjects.Sprite): SpidermanState {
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

  /** Synced silk web slash / crimson-gold pincer ribbon for melee combos. */
  private attachComboVfx(
    scene: BattleScene,
    attacker: Phaser.GameObjects.Sprite,
    transformLevel: number,
    slot: 0 | 1 | 2,
  ) {
    const vfx = spidermanComboVfxFrame(transformLevel, slot);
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
          .setName(transformLevel > 0 ? "spiderman-iron-slash" : "spiderman-web-slash")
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
        ensureSlash(62, -6, 0.82, 0.82);
      } else if ((/^combo-[1-3]-3$/.test(name) || /^(punch|kick)-3$/.test(name)) && phase < 2) {
        phase = 2;
        ensureSlash(88, -8, 1.16, 0.96);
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

    // 3-stage Web Ball / Iron Nano-Lance Ki Blast combo (0 KI cost, grants KI on hit)
    const spec = spidermanKiBlastSpec(transformLevel, slot);
    const isIron = transformLevel > 0;
    const facing: -1 | 1 = defender.x < attacker.x ? -1 : 1;
    attacker.setFlipX(facing < 0);

    const token = ++state.kiToken;
    const isCurrent = () => state.kiToken === token;
    const acting = () => (isPlayer ? scene.p1ActionActive : scene.p2ActionActive);

    const thwipAnim = isIron ? "spiderman_ssj_thwip" : "spiderman_thwip";
    if (scene.anims.exists(thwipAnim)) attacker.play({ key: thwipAnim, repeat: 0 });
    else scene.playFighterAnimation(attacker, transformLevel, "punch");

    const authoritative = this.isAuthoritative(scene, isPlayer);

    const spawnWave = (wave: (typeof spec.waves)[number], isLastWave: boolean) => {
      if (!this.isAlive(scene, attacker)) return;
      scene.soundManager?.playBeamFire();

      const origin = getAttackSocket(attacker);
      const torso = this.torsoCenter(attacker);
      // Shoot web directly from the under-wrist launcher slightly behind the extended 🤟 fingers
      const startX = origin.x - facing * 4;
      const startY = Phaser.Math.Clamp(
        origin.y + 4 + wave.yOffset,
        torso.y - 38,
        torso.y + 28,
      );
      const targetCenter = getAttackSocket(defender, [96, 90]);
      const aerialState = isPlayer ? scene.p1Aerial : scene.p2Aerial;
      const startPosY = isPlayer ? scene.p1StartPos.y : scene.p2StartPos.y;
      const isAirborne = isFighterAirborneForAim(aerialState, attacker.y, startPosY);
      const traj = isAirborne
        ? computeProjectileTrajectory(startX, startY, facing, arenaFighterEnvelope(defender), {
            isAirborne: true,
            maxDistance: SPIDERMAN_LIMITS.kiBlastRange,
            groundY: scene.arenaGroundY(),
            pitchOffsetRad: wave.angleDeg * (Math.PI / 180) * 0.4,
          })
        : null;
      const endY = traj
        ? traj.endY
        : Phaser.Math.Clamp(
            targetCenter.y + wave.yOffset * 0.4,
            startY - SPIDERMAN_LIMITS.kiBlastMaxHomY,
            startY + SPIDERMAN_LIMITS.kiBlastMaxHomY,
          );
      const endX = traj
        ? traj.endX
        : Phaser.Math.Clamp(
            startX + facing * SPIDERMAN_LIMITS.kiBlastRange,
            SPIDERMAN_LIMITS.arenaMinX,
            SPIDERMAN_LIMITS.arenaMaxX,
          );
      const aimAngleDeg = traj
        ? Phaser.Math.RadToDeg(spriteAngleForDirection(traj.dx, traj.dy, facing < 0))
        : facing * wave.angleDeg;
      const dmg = Math.floor(wave.damage * scene.getDamageMultiplier(transformLevel));
      const side = isPlayer ? 0 : 1;
      if (scene.effects && traj) {
        scene.effects.lastProjectileBySide[side] = { ...traj, hitApplied: false, moveTag: isIron ? "spiderman_nano_lance_ki" : "spiderman_web_ball_ki" };
      } else if (scene.effects) {
        const dx = endX - startX, dy = endY - startY;
        const dist = Math.hypot(dx, dy) || 1;
        scene.effects.lastProjectileBySide[side] = {
          originX: startX, originY: startY, endX, endY,
          dx: dx / dist, dy: dy / dist, distance: dist,
          pitchRad: Math.atan2(dy, Math.abs(dx)), bodyTiltRad: 0,
          direction: facing, isDiagonal: false, visualAngleRad: Math.atan2(dy, dx),
          hitApplied: false, moveTag: isIron ? "spiderman_nano_lance_ki" : "spiderman_web_ball_ki",
        };
      }

      if (this.hasVfx(scene, spec.texture)) {
        const muzzle = scene.add
          .image(startX, startY, spec.texture, spec.muzzleFrame)
          .setName(isIron ? "spiderman-iron-muzzle" : "spiderman-web-muzzle")
          .setFlipX(facing < 0)
          .setAngle(aimAngleDeg)
          .setScale(0.56)
          .setAlpha(0.95)
          .setDepth(attacker.depth + 2);
        scene.tweens.add({
          targets: muzzle,
          scale: 0.9,
          alpha: 0,
          duration: 135,
          ease: "Quad.Out",
          onComplete: () => muzzle.destroy(),
        });

        // Brief taut silk strand shooting straight out of the wrist launcher behind the bolt
        const strandFrame = isIron
          ? SPIDERMAN_VFX_FRAMES.iron.sparkTrail
          : SPIDERMAN_VFX_FRAMES.web.webLineSegment;
        const strand = scene.add
          .image(startX, startY, spec.texture, strandFrame)
          .setName(isIron ? "spiderman-iron-wrist-strand" : "spiderman-web-wrist-strand")
          .setOrigin(facing < 0 ? 1 : 0, 0.5)
          .setFlipX(facing < 0)
          .setAngle(aimAngleDeg)
          .setDisplaySize(54, isIron ? 18 : 14)
          .setAlpha(0.94)
          .setDepth(attacker.depth + 1);
        scene.tweens.add({
          targets: strand,
          displayWidth: 145,
          alpha: 0,
          duration: 130,
          ease: "Quad.Out",
          onComplete: () => strand.destroy(),
        });
      }

      let projectile: Phaser.GameObjects.Image | Phaser.GameObjects.Arc;
      if (this.hasVfx(scene, spec.texture)) {
        projectile = scene.add
          .image(startX, startY, spec.texture, spec.waveFrame)
          .setName(isIron ? "spiderman-iron-bolt" : "spiderman-web-bolt")
          .setFlipX(facing < 0)
          .setAngle(aimAngleDeg)
          .setScale(wave.scale)
          .setAlpha(0.98)
          .setDepth(attacker.depth + 2);
      } else {
        projectile = scene.add
          .circle(startX, startY, 10, isIron ? 0xfacc15 : 0xe4f8ff)
          .setDepth(attacker.depth + 2);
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
          if (hit || !projectile.active || !this.isAlive(scene, attacker)) return;
          const dc = this.torsoCenter(defender);
          const sweptHit = traj
            ? sweptCircleHitsEnvelope(prevX, prevY, projectile.x, projectile.y, 24, arenaFighterEnvelope(defender)).hit
            : spidermanProjectileHitsSweep(prevX, prevY, projectile.x, projectile.y, dc.x, dc.y);
          prevX = projectile.x;
          prevY = projectile.y;
          if (sweptHit) {
            hit = true;
            if (scene.effects?.lastProjectileBySide[side]) scene.effects.lastProjectileBySide[side]!.hitApplied = true;
            tween.stop();
            if (this.hasVfx(scene, spec.texture)) {
              const burst = scene.add
                .image(dc.x, dc.y, spec.texture, spec.hitFrame)
                .setName("spiderman-ki-hit")
                .setDepth(defender.depth + 3)
                .setScale(0.62)
                .setAlpha(0.95);
              scene.tweens.add({
                targets: burst,
                scale: 1.02,
                alpha: 0,
                duration: 165,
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
    const isIron = transformLevel > 0;
    const facing: -1 | 1 = defender.x < attacker.x ? -1 : 1;
    attacker.setFlipX(facing < 0);

    const authoritative = this.isAuthoritative(scene, isPlayer);
    const activeObjects: Phaser.GameObjects.GameObject[] = [];
    let cleaned = false;

    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      scene.events.off(Phaser.Scenes.Events.POST_UPDATE, updateLine);
      for (const obj of activeObjects) {
        if (obj.active) {
          scene.tweens.killTweensOf(obj);
          obj.destroy();
        }
      }
      activeObjects.length = 0;
    };

    const animKey = isIron ? "spiderman_ssj_ironweb" : "spiderman_webpull";
    if (scene.anims.exists(animKey)) attacker.play({ key: animKey, repeat: 0 });
    else scene.playFighterAnimation(attacker, transformLevel, "special");

    const vfxKey = isIron ? SPIDERMAN_IRON_VFX : SPIDERMAN_WEB_VFX;
    const hasTex = this.hasVfx(scene, vfxKey);
    const lineFrame = isIron ? SPIDERMAN_VFX_FRAMES.iron.sparkTrail : SPIDERMAN_VFX_FRAMES.web.webLineSegment;
    const splatFrame = isIron ? SPIDERMAN_VFX_FRAMES.iron.ironRing : SPIDERMAN_VFX_FRAMES.web.webSplat;
    const impactFrame = isIron ? SPIDERMAN_VFX_FRAMES.iron.ironPincerX : SPIDERMAN_VFX_FRAMES.web.hitSpark;
    const novaFrame = isIron ? SPIDERMAN_VFX_FRAMES.iron.goldNova : SPIDERMAN_VFX_FRAMES.web.webRing;

    const tether = hasTex
      ? scene.add
          .image(attacker.x, attacker.y, vfxKey, lineFrame)
          .setName(isIron ? "spiderman-iron-tether" : "spiderman-web-tether")
          .setOrigin(0, 0.5)
          .setDepth(attacker.depth + 1)
          .setAlpha(0.95)
      : scene.add.graphics().setDepth(attacker.depth + 1).setName("spider-web-line");
    activeObjects.push(tether);

    const launch = { progress: 0 };
    const valid = () => this.isAlive(scene, attacker) && defender.active;

    const updateLine = () => {
      if (!valid() || !tether.active) return;
      const wrist = getAttackSocket(attacker);
      const dc = this.torsoCenter(defender);
      const dx = (dc.x - wrist.x) * launch.progress;
      const dy = (dc.y - wrist.y) * launch.progress;
      const len = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      if (tether instanceof Phaser.GameObjects.Image) {
        tether
          .setPosition(wrist.x, wrist.y)
          .setRotation(angle)
          .setDisplaySize(Math.max(12, len), isIron ? 34 : 26);
      } else {
        tether
          .clear()
          .lineStyle(4, isIron ? 0xfacc15 : 0x4e667e, 0.85)
          .lineBetween(wrist.x, wrist.y, wrist.x + dx, wrist.y + dy)
          .lineStyle(2, isIron ? 0x38bdf8 : 0xe4f8ff, 0.98)
          .lineBetween(wrist.x, wrist.y, wrist.x + dx, wrist.y + dy);
      }
    };
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, updateLine);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);

    scene.tweens.add({
      targets: launch,
      progress: 1,
      duration: 145,
      ease: "Quad.Out",
      onComplete: () => {
        if (!valid()) return cleanup();
        scene.soundManager?.playBeamFire();
        const dc = this.torsoCenter(defender);
        if (hasTex) {
          const splat = scene.add
            .image(dc.x, dc.y, vfxKey, splatFrame)
            .setName(isIron ? "spiderman-iron-grapple-ring" : "spiderman-web-splat")
            .setDepth(defender.depth + 3)
            .setScale(0.75)
            .setAlpha(0.95);
          activeObjects.push(splat);
          scene.tweens.add({
            targets: splat,
            scale: 1.18,
            alpha: 0,
            duration: 240,
            onComplete: () => splat.destroy(),
          });
        }

        const pullTargetX = Phaser.Math.Clamp(
          attacker.x + (attacker.x < defender.x ? 68 : -68),
          SPIDERMAN_LIMITS.arenaMinX,
          SPIDERMAN_LIMITS.arenaMaxX,
        );
        scene.tweens.add({
          targets: defender,
          x: pullTargetX,
          duration: 195,
          ease: "Sine.easeInOut",
          onComplete: () => {
            if (!valid()) return cleanup();
            if (tether.active) {
              scene.tweens.add({
                targets: tether,
                alpha: 0,
                duration: 95,
                onComplete: () => tether.destroy(),
              });
            }
            scene.soundManager?.playPunchImpact(true);
            const hitPos = this.torsoCenter(defender);
            if (hasTex) {
              const burst = scene.add
                .image(hitPos.x, hitPos.y, vfxKey, impactFrame)
                .setName("spiderman-pull-impact")
                .setDepth(defender.depth + 4)
                .setScale(0.95);
              const ring = scene.add
                .image(hitPos.x, hitPos.y, vfxKey, novaFrame)
                .setName("spiderman-pull-ring")
                .setDepth(defender.depth + 3)
                .setScale(0.65)
                .setAlpha(0.9);
              activeObjects.push(burst, ring);
              scene.tweens.add({
                targets: burst,
                scale: 1.38,
                alpha: 0,
                duration: 230,
                onComplete: () => burst.destroy(),
              });
              scene.tweens.add({
                targets: ring,
                scale: 1.35,
                alpha: 0,
                duration: 260,
                onComplete: () => ring.destroy(),
              });
            } else {
              scene.createImpactEffect(hitPos.x, hitPos.y, isIron ? 0xfacc15 : 0xe62429);
            }

            if (authoritative) {
              const dmg = Math.floor(
                (isIron ? SPIDERMAN_LIMITS.ironWebDamage : SPIDERMAN_LIMITS.webPullDamage) *
                  scene.getDamageMultiplier(transformLevel),
              );
              scene.battleUI?.showLog(isIron ? "IRON WEB GRAPPLE!" : "WEB PULL PUNCH!");
              scene.takeDamage(!isPlayer, dmg);
            }

            scene.tweens.add({
              targets: defender,
              x: Phaser.Math.Clamp(defender.x + facing * 150, 66, 1934),
              duration: 200,
              ease: "Quad.easeOut",
            });
            scene.tweens.add({
              targets: defender,
              y: defender.y - 42,
              duration: 100,
              yoyo: true,
              ease: "Sine.easeOut",
            });

            scene.time.delayedCall(380, () => {
              cleanup();
              if (this.isAlive(scene, attacker)) {
                scene.playFighterAnimation(attacker, transformLevel, "idle");
                scene.onSpecialComplete(isPlayer);
              }
            });
          },
        });
      },
    });

    return null as any;
  }

  performSuper(params: AttackParams): AttackResult {
    const scene = params.scene as BattleScene;
    const { attacker, defender, isPlayer, transformLevel } = params;
    const isIron = transformLevel > 0;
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

    const animKey = isIron ? "spiderman_ssj_ironmax" : "spiderman_maxspider";
    if (scene.anims.exists(animKey)) attacker.play({ key: animKey, repeat: 0 });
    else scene.playFighterAnimation(attacker, transformLevel, "dash");

    const vfxKey = isIron ? SPIDERMAN_IRON_VFX : SPIDERMAN_WEB_VFX;
    const hasTex = this.hasVfx(scene, vfxKey);
    const maxStrikes = isIron ? SPIDERMAN_LIMITS.ironMaxStrikes : SPIDERMAN_LIMITS.maxSpiderStrikes;
    const perHit = isIron ? SPIDERMAN_LIMITS.ironMaxHitDamage : SPIDERMAN_LIMITS.maxSpiderHitDamage;

    let strikes = 0;

    const performStrike = () => {
      if (!this.isAlive(scene, attacker)) return cleanup();

      if (strikes >= maxStrikes) {
        const dc = this.torsoCenter(defender);
        if (hasTex) {
          if (isIron) {
            const beam = scene.add
              .image(dc.x - facing * 40, dc.y, SPIDERMAN_IRON_VFX, SPIDERMAN_VFX_FRAMES.iron.maxBeamHead)
              .setName("spiderman-iron-beam-finisher")
              .setFlipX(facing < 0)
              .setDepth(defender.depth + 4)
              .setScale(1.45);
            const nova = scene.add
              .image(dc.x, dc.y, SPIDERMAN_IRON_VFX, SPIDERMAN_VFX_FRAMES.iron.goldNova)
              .setName("spiderman-iron-max-nova")
              .setDepth(defender.depth + 5)
              .setScale(1.25);
            activeObjects.push(beam, nova);
            scene.tweens.add({ targets: beam, alpha: 0, scaleX: 1.85, duration: 240, onComplete: () => beam.destroy() });
            scene.tweens.add({ targets: nova, alpha: 0, scale: 1.9, duration: 260, onComplete: () => nova.destroy() });
          } else {
            const net = scene.add
              .image(dc.x, dc.y, SPIDERMAN_WEB_VFX, SPIDERMAN_VFX_FRAMES.web.webNet)
              .setName("spiderman-max-net")
              .setDepth(defender.depth + 4)
              .setScale(1.1);
            const ring = scene.add
              .image(dc.x, dc.y, SPIDERMAN_WEB_VFX, SPIDERMAN_VFX_FRAMES.web.webRing)
              .setName("spiderman-max-ring")
              .setDepth(defender.depth + 5)
              .setScale(0.95);
            activeObjects.push(net, ring);
            scene.tweens.add({ targets: net, alpha: 0, scale: 1.45, duration: 250, onComplete: () => net.destroy() });
            scene.tweens.add({ targets: ring, alpha: 0, scale: 1.7, duration: 280, onComplete: () => ring.destroy() });
          }
        }
        attacker.setFlipX(startX < attacker.x);
        scene.playFighterAnimation(attacker, transformLevel, "dash");
        scene.tweens.add({
          targets: attacker,
          x: startX,
          y: startY,
          duration: 160,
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
      const liftY = strikes % 2 === 0 ? -18 : 0;
      attacker.setFlipX(dir < 0);

      if (hasTex) {
        const dc = this.torsoCenter(defender);
        const crossFrame = isIron
          ? strikes % 2 === 0
            ? SPIDERMAN_VFX_FRAMES.iron.maxSlashCross
            : SPIDERMAN_VFX_FRAMES.iron.ironSlash2
          : strikes % 2 === 0
            ? SPIDERMAN_VFX_FRAMES.web.webCross1
            : SPIDERMAN_VFX_FRAMES.web.webCross2;
        const slash = scene.add
          .image(dc.x, dc.y + liftY * 0.5, vfxKey, crossFrame)
          .setName(isIron ? "spiderman-iron-blitz" : "spiderman-web-blitz")
          .setFlipX(dir < 0)
          .setAngle(dir * (strikes * 19 % 45 - 20))
          .setDepth(defender.depth + 3)
          .setScale(0.92 + (strikes % 2) * 0.16)
          .setAlpha(0.94);
        activeObjects.push(slash);
        scene.tweens.add({
          targets: slash,
          alpha: 0,
          scale: 1.38,
          duration: 170,
          onComplete: () => slash.destroy(),
        });
      }

      scene.tweens.add({
        targets: attacker,
        x: toX,
        y: startY + liftY,
        duration: 82,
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

    if (authoritative) {
      scene.battleUI?.showLog(isIron ? "MAXIMUM IRON!" : "MAXIMUM SPIDER!");
    }
    performStrike();

    return null as any;
  }
}
