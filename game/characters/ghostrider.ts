import Phaser from "phaser";
import { Fighter } from "./base/Fighter";
import type { AttackParams, AttackResult } from "./base/FighterTypes";
import type BattleScene from "../scenes/BattleScene";
import { getAttackSocket } from "../sprites/CombatPoses";
import { comboSlot } from "../sprites/PlantedCombat";
import { arenaFighterEnvelope } from "../battle/FighterFootprint";
import { ARENA_WALL_LEFT, ARENA_WALL_RIGHT } from "../battle/ArenaPlacement";
import {
  computeProjectileTrajectory,
  isFighterAirborneForAim,
  spriteAngleForDirection,
  sweptCircleHitsEnvelope,
} from "../utils/AerialProjectile";
import {
  GHOSTRIDER_HELLCYCLE,
  GHOSTRIDER_LIMITS,
  GHOSTRIDER_VFX_FRAMES,
  computeChainLinkPoints,
  computeHellcycleChargeTargetX,
  ghostriderComboVfxFrame,
  ghostriderHellcycleRideFrames,
  ghostriderMoveNames,
  ghostriderVfxTexture,
  isPenanceStareInRange,
} from "../utils/GhostRiderTechniques";

export class GhostRiderFighter extends Fighter {
  readonly key = "ghostrider";
  readonly specialName = ghostriderMoveNames(0).special;
  readonly superName = ghostriderMoveNames(0).superMove;
  readonly specialColor = 0xff6a00;

  performTransform(): void {}

  private isAlive(scene: BattleScene, sprite: Phaser.GameObjects.Sprite): boolean {
    return scene.scene.isActive() && !scene.isBattleOver && sprite.active;
  }

  private torsoCenter(sprite: Phaser.GameObjects.Sprite): { x: number; y: number } {
    return getAttackSocket(sprite, [96, 86]);
  }

  private handSocket(sprite: Phaser.GameObjects.Sprite): { x: number; y: number } {
    return getAttackSocket(sprite, [120, 76]);
  }

  private isAuthoritative(scene: BattleScene, isPlayer: boolean): boolean {
    return (
      !scene.gameState ||
      (scene.gameState.gameMode !== "online_pvp" && scene.gameState.gameMode !== "ranked_pvp") ||
      isPlayer === (scene.localPlayerIndex === 1)
    );
  }

  /** Synced orange or electric-blue flame/chain slash arcs for the 3-hit melee combo. */
  private attachComboVfx(
    scene: BattleScene,
    attacker: Phaser.GameObjects.Sprite,
    transformLevel: number,
    slot: 0 | 1 | 2,
  ) {
    const vfx = ghostriderComboVfxFrame(transformLevel, slot);
    if (!scene.textures.exists(vfx.texture)) return;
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

    const showSlash = (offsetX: number, offsetY: number, scale: number, alpha: number) => {
      if (!this.isAlive(scene, attacker)) return;
      const facing = attacker.flipX ? -1 : 1;
      const center = this.torsoCenter(attacker);
      if (!slash?.active) {
        slash = scene.add
          .image(center.x + facing * offsetX, center.y + offsetY, vfx.texture, vfx.frame)
          .setName(transformLevel > 0 ? "ghostrider-blue-slash" : "ghostrider-flame-slash")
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
        showSlash(66, slot === 2 ? -10 : -4, slot === 2 ? 0.92 : 0.78, 0.85);
      } else if ((/^combo-[1-3]-3$/.test(name) || /^(punch|kick)-3$/.test(name)) && phase < 2) {
        phase = 2;
        showSlash(96, slot === 2 ? 0 : -6, slot === 2 ? 1.24 : 1.05, 0.96);
      } else if ((/^combo-[1-3]-4$/.test(name) || /^(punch|kick)-4$/.test(name)) && phase < 3) {
        phase = 3;
        if (slash?.active) {
          const facing = attacker.flipX ? -1 : 1;
          scene.tweens.add({
            targets: slash,
            x: slash.x + facing * 22,
            scaleX: 1.32,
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

    if (attackType === "melee") {
      scene.playPlantedMelee(isPlayer, transformLevel, params.comboCount, (ki) => {
        scene.modifyKi(isPlayer, ki);
      });
      this.attachComboVfx(scene, attacker, transformLevel, slot);
      return null as any;
    }

    // KI — Corrente Infernal (connected chain extending from live hand & retracting back)
    const facing: 1 | -1 = defender.x < attacker.x ? -1 : 1;
    attacker.setFlipX(facing < 0);
    const chainAnim = scene.getAnimKey(this.key, transformLevel, "chain");
    if (scene.anims.exists(chainAnim)) {
      attacker.play({ key: chainAnim, repeat: 0 });
    } else {
      scene.playFighterAnimation(attacker, transformLevel, "punch");
    }
    scene.soundManager?.playMeleeWhiff?.();

    const vfxKey = ghostriderVfxTexture(transformLevel);
    const hasVfx = scene.textures.exists(vfxKey);
    const color = transformLevel > 0 ? 0x38bdf8 : 0xff6a00;
    const authoritative = this.isAuthoritative(scene, isPlayer);
    const startOrigin = this.handSocket(attacker);
    const aerialState = isPlayer ? scene.p1Aerial : scene.p2Aerial;
    const startPosY = isPlayer ? scene.p1StartPos.y : scene.p2StartPos.y;
    const isAirborne = isFighterAirborneForAim(aerialState, attacker.y, startPosY);
    const traj = computeProjectileTrajectory(
      startOrigin.x,
      startOrigin.y,
      facing,
      arenaFighterEnvelope(defender),
      {
        isAirborne,
        maxDistance: GHOSTRIDER_LIMITS.chainRange,
        groundY: scene.arenaGroundY(),
      },
    );

    const side = isPlayer ? 0 : 1;
    const debugInfo: typeof traj & { hitApplied: boolean; moveTag: string; impactX?: number; impactY?: number } = {
      ...traj,
      hitApplied: false,
      moveTag: transformLevel > 0 ? "ghostrider_blue_chain_ki" : "ghostrider_chain_ki",
    };
    if (scene.effects) scene.effects.lastProjectileBySide[side] = debugInfo;

    const shouldTilt = traj.isDiagonal && Math.abs(traj.bodyTiltRad) > 0.01;
    if (shouldTilt && attacker.active) {
      attacker.setRotation(facing * Math.abs(traj.bodyTiltRad));
    }

    const linkPool: Phaser.GameObjects.Image[] = [];
    const fallbackGfx = hasVfx ? null : scene.add.graphics().setDepth(attacker.depth + 3);
    const tipObj = hasVfx
      ? scene.add
          .image(startOrigin.x, startOrigin.y, vfxKey, GHOSTRIDER_VFX_FRAMES.chainTip)
          .setName("ghostrider-chain-tip")
          .setDepth(attacker.depth + 4)
          .setFlipX(facing < 0)
          .setScale(0.56)
      : null;

    const ensureLinks = (needed: number) => {
      if (!hasVfx) return;
      while (linkPool.length < needed) {
        const link = scene.add
          .image(startOrigin.x, startOrigin.y, vfxKey, GHOSTRIDER_VFX_FRAMES.chainLink)
          .setName("ghostrider-chain-link")
          .setDepth(attacker.depth + 3)
          .setScale(0.36, 0.44);
        linkPool.push(link);
      }
    };

    const dmg = Math.floor(
      (transformLevel > 0 ? GHOSTRIDER_LIMITS.chainBlueDamage : GHOSTRIDER_LIMITS.chainBaseDamage) *
        scene.getDamageMultiplier(transformLevel),
    );
    const state = { t: 0 };
    let prevX = traj.originX;
    let prevY = traj.originY;
    let hit = false;
    let aborted = false;
    let tween: Phaser.Tweens.Tween | undefined;
    let maxReached = traj.distance;

    const cleanup = () => {
      if (aborted) return;
      aborted = true;
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, abort);
      scene.registerSpecialAbort(isPlayer, null);
      if (attacker.active && attacker.rotation !== 0) attacker.setRotation(0);
      for (const l of linkPool) {
        try { l.destroy(); } catch {}
      }
      linkPool.length = 0;
      try { tipObj?.destroy(); } catch {}
      try { fallbackGfx?.destroy(); } catch {}
    };

    const abort = () => {
      try { tween?.stop(); } catch {}
      cleanup();
    };
    scene.registerSpecialAbort(isPlayer, abort);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, abort);

    const drawChain = (hand: { x: number; y: number }, tip: { x: number; y: number }) => {
      const dx = tip.x - hand.x;
      const dy = tip.y - hand.y;
      if (hasVfx) {
        const pts = computeChainLinkPoints(hand, tip, 34);
        ensureLinks(pts.length);
        for (let i = 0; i < linkPool.length; i++) {
          const link = linkPool[i];
          if (i < pts.length) {
            const p = pts[i];
            link.setVisible(true).setPosition(p.x, p.y).setRotation(p.angleRad);
          } else {
            link.setVisible(false);
          }
        }
        if (tipObj) {
          tipObj
            .setVisible(Math.hypot(dx, dy) > 8)
            .setPosition(tip.x, tip.y)
            .setRotation(spriteAngleForDirection(dx, dy, facing < 0));
        }
      } else if (fallbackGfx) {
        fallbackGfx.clear();
        fallbackGfx.lineStyle(5, color, 0.9).lineBetween(hand.x, hand.y, tip.x, tip.y);
      }
    };

    const totalMs = GHOSTRIDER_LIMITS.chainExtendMs + GHOSTRIDER_LIMITS.chainRetractMs;
    const extendFrac = GHOSTRIDER_LIMITS.chainExtendMs / totalMs;

    tween = scene.tweens.add({
      targets: state,
      t: 1,
      duration: totalMs,
      ease: "Linear",
      onUpdate: () => {
        if (aborted || !this.isAlive(scene, attacker)) {
          abort();
          return;
        }
        const liveHand = this.handSocket(attacker);
        const extending = state.t <= extendFrac;
        const frac = extending
          ? state.t / extendFrac
          : 1 - (state.t - extendFrac) / Math.max(0.01, 1 - extendFrac);
        const eased = extending ? 1 - (1 - frac) * (1 - frac) : frac * frac;
        const rawTravel = (extending ? traj.distance : maxReached) * eased;
        const travel = hit ? Math.min(rawTravel, maxReached) : rawTravel;
        let tipX = Phaser.Math.Clamp(traj.originX + traj.dx * travel, ARENA_WALL_LEFT, ARENA_WALL_RIGHT);
        let tipY = Math.min(scene.arenaGroundY() - 8, traj.originY + traj.dy * travel);

        if (!hit && extending && defender.active) {
          const check = sweptCircleHitsEnvelope(
            prevX,
            prevY,
            tipX,
            tipY,
            GHOSTRIDER_LIMITS.chainTipRadius,
            arenaFighterEnvelope(defender),
          );
          if (check.hit) {
            hit = true;
            maxReached = Math.max(24, Math.hypot(check.impactX - traj.originX, check.impactY - traj.originY));
            tipX = check.impactX;
            tipY = check.impactY;
            debugInfo.hitApplied = true;
            debugInfo.impactX = check.impactX;
            debugInfo.impactY = check.impactY;
            if (authoritative) {
              const negated = scene.takeRangedDamage(!isPlayer, dmg);
              if (!negated) {
                scene.modifyKi(isPlayer, GHOSTRIDER_LIMITS.chainKiGain);
                scene.effects?.createImpactEffect(check.impactX, check.impactY, color, "beam", dmg);
              }
            } else {
              scene.effects?.createImpactEffect(check.impactX, check.impactY, color, "beam", dmg);
            }
          }
        }
        drawChain(liveHand, { x: tipX, y: tipY });
        prevX = tipX;
        prevY = tipY;
      },
      onComplete: () => {
        if (aborted) return;
        cleanup();
        if (scene.scene.isActive() && !scene.isBattleOver) {
          scene.finishKiRecovery(isPlayer, transformLevel);
        }
      },
    });

    return null as any;
  }

  /** 50 KI — Investida Infernal (Ground-Only unified Hellcycle charge with fire trail). */
  performSpecial(params: AttackParams): AttackResult {
    const scene = params.scene as BattleScene;
    const { attacker, defender, isPlayer, transformLevel } = params;
    const facing: 1 | -1 = defender.x < attacker.x ? -1 : 1;
    attacker.setFlipX(facing < 0);

    const vfxKey = ghostriderVfxTexture(transformLevel);
    const hasVfx = scene.textures.exists(vfxKey);
    const hasBike = scene.textures.exists(GHOSTRIDER_HELLCYCLE);
    const color = transformLevel > 0 ? 0x38bdf8 : 0xff6a00;
    const groundY = scene.arenaGroundY();
    const startX = attacker.x;
    const startY = attacker.y;
    const targetX = computeHellcycleChargeTargetX(startX, facing);
    const dmg = Math.floor(
      (transformLevel > 0 ? GHOSTRIDER_LIMITS.hellcycleBlueDamage : GHOSTRIDER_LIMITS.hellcycleBaseDamage) *
        scene.getDamageMultiplier(transformLevel),
    );
    const [rideA, rideB] = ghostriderHellcycleRideFrames(transformLevel);
    const authoritative = this.isAuthoritative(scene, isPlayer);

    let aborted = false;
    let bike: Phaser.GameObjects.Image | undefined;
    let chargeTween: Phaser.Tweens.Tween | undefined;
    let prepTimer: Phaser.Time.TimerEvent | undefined;
    let hit = false;
    let trailTimer = 0;

    const cleanup = (restoreSprite: boolean) => {
      if (aborted) return;
      aborted = true;
      prepTimer?.remove(false);
      try { chargeTween?.stop(); } catch {}
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, abort);
      scene.registerSpecialAbort(isPlayer, null);
      try { bike?.destroy(); } catch {}
      if (restoreSprite && attacker.active) {
        attacker.setVisible(true).setAlpha(1).setRotation(0);
      }
    };
    const abort = () => cleanup(true);
    scene.registerSpecialAbort(isPlayer, abort);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, abort);

    const spawnPillar = (px: number, scale = 1.8) => {
      if (!hasVfx || !scene.scene.isActive()) return;
      const p = scene.add
        .image(px, groundY + 4, vfxKey, GHOSTRIDER_VFX_FRAMES.summonPillar)
        .setOrigin(0.5, 0.96)
        .setScale(scale, scale * 1.1)
        .setDepth(attacker.depth + 3)
        .setAlpha(0.95)
        .setName("ghostrider-bike-pillar");
      scene.tweens.add({
        targets: p,
        alpha: 0,
        scaleX: scale * 1.35,
        scaleY: scale * 1.3,
        duration: 340,
        ease: "Cubic.Out",
        onComplete: () => p.destroy(),
      });
    };

    const spawnTrail = (tx: number) => {
      if (!hasVfx || !scene.scene.isActive()) return;
      const t = scene.add
        .image(tx, groundY - 6, vfxKey, GHOSTRIDER_VFX_FRAMES.groundFireTrail)
        .setOrigin(0.5, 0.85)
        .setFlipX(facing < 0)
        .setScale(1.15, 0.92)
        .setDepth(attacker.depth - 0.5)
        .setAlpha(0.88)
        .setName("ghostrider-charge-trail");
      scene.tweens.add({
        targets: t,
        alpha: 0,
        scaleY: 0.35,
        duration: 420,
        ease: "Sine.Out",
        onComplete: () => t.destroy(),
      });
    };

    // Phase 1: visible hellfire summon prep (320ms)
    spawnPillar(startX, 1.75);
    scene.soundManager?.playTransform?.(transformLevel > 0 ? 1 : 0);

    prepTimer = scene.time.delayedCall(260, () => {
      if (aborted || !this.isAlive(scene, attacker)) {
        cleanup(true);
        return;
      }

      // Phase 2: hide fighter sprite, mount unified Hellcycle+rider, charge horizontally
      attacker.setVisible(false);
      bike = scene.add
        .image(startX, groundY + 4, hasBike ? GHOSTRIDER_HELLCYCLE : attacker.texture.key, hasBike ? rideA : 0)
        .setOrigin(0.5, 0.96)
        .setFlipX(facing < 0)
        .setScale(hasBike ? 2.5 : 2.6)
        .setDepth(attacker.depth + 2)
        .setName(transformLevel > 0 ? "ghostrider-blue-hellcycle" : "ghostrider-hellcycle-charge");

      const state = { t: 0 };
      let prevX = startX;
      let elapsed = 0;

      chargeTween = scene.tweens.add({
        targets: state,
        t: 1,
        duration: 620,
        ease: "Cubic.Out",
        onUpdate: () => {
          if (aborted || !bike?.active || !this.isAlive(scene, attacker)) {
            cleanup(true);
            return;
          }
          elapsed += 16;
          const x = startX + (targetX - startX) * state.t;
          const clampedX = Phaser.Math.Clamp(
            x,
            ARENA_WALL_LEFT + GHOSTRIDER_LIMITS.hellcycleMinWallMargin,
            ARENA_WALL_RIGHT - GHOSTRIDER_LIMITS.hellcycleMinWallMargin,
          );
          bike.setPosition(clampedX, groundY + 4 + Math.sin(elapsed * 0.08) * 1.8);
          if (hasBike) {
            bike.setFrame(state.t > 0.78 && transformLevel === 0 ? 2 : Math.floor(elapsed / 70) % 2 === 0 ? rideA : rideB);
          }
          attacker.setPosition(clampedX, startY);

          trailTimer += 16;
          if (trailTimer >= 55) {
            trailTimer = 0;
            spawnTrail(clampedX - facing * 66);
          }

          if (!hit && defender.active) {
            const check = sweptCircleHitsEnvelope(
              prevX,
              groundY - 62,
              clampedX,
              groundY - 62,
              GHOSTRIDER_LIMITS.hellcycleRadius,
              arenaFighterEnvelope(defender),
            );
            if (check.hit) {
              hit = true;
              if (authoritative) {
                const negated = scene.takeDamage(!isPlayer, dmg, false, false);
                if (!negated) {
                  scene.cameras.main.shake(170, 0.011);
                  scene.effects?.createImpactEffect(check.impactX, check.impactY, color, "super", dmg);
                }
              } else {
                scene.effects?.createImpactEffect(check.impactX, check.impactY, color, "super", dmg);
              }
            }
          }
          prevX = clampedX;
        },
        onComplete: () => {
          if (aborted) return;
          const endX = attacker.x;
          spawnPillar(endX, 1.85);
          cleanup(true);
          if (attacker.active) {
            attacker.setFlipX(attacker.x > defender.x);
            const landAnim = scene.getAnimKey(this.key, transformLevel, "land");
            if (scene.anims.exists(landAnim)) attacker.play(landAnim, true);
          }
          scene.time.delayedCall(150, () => {
            if (scene.scene.isActive() && !scene.isBattleOver) {
              scene.onSpecialComplete(isPlayer);
            }
          });
        },
      });
    });

    return null as any;
  }

  /** 100 KI — Olhar da Penitência (Ground-Only short-range supernatural stare). */
  performSuper(params: AttackParams): AttackResult {
    const scene = params.scene as BattleScene;
    const { attacker, defender, isPlayer, transformLevel } = params;
    const facing: 1 | -1 = defender.x < attacker.x ? -1 : 1;
    attacker.setFlipX(facing < 0);

    const vfxKey = ghostriderVfxTexture(transformLevel);
    const hasVfx = scene.textures.exists(vfxKey);
    const color = transformLevel > 0 ? 0x38bdf8 : 0xffaa00;
    const startX = attacker.x;
    const desiredDist = Math.min(
      GHOSTRIDER_LIMITS.penanceMaxAdvance,
      Math.max(0, Math.abs(defender.x - startX) - GHOSTRIDER_LIMITS.penanceStopGap),
    );
    const targetX = Phaser.Math.Clamp(
      startX + facing * desiredDist,
      ARENA_WALL_LEFT + 56,
      ARENA_WALL_RIGHT - 56,
    );
    const dmg = Math.floor(
      (transformLevel > 0 ? GHOSTRIDER_LIMITS.penanceBlueDamage : GHOSTRIDER_LIMITS.penanceBaseDamage) *
        scene.getDamageMultiplier(transformLevel),
    );
    const authoritative = this.isAuthoritative(scene, isPlayer);
    const penanceAnim = scene.getAnimKey(this.key, transformLevel, "penance");
    if (scene.anims.exists(penanceAnim)) attacker.play({ key: penanceAnim, repeat: 0 });

    let aborted = false;
    let advanceTween: Phaser.Tweens.Tween | undefined;
    let eyeSigil: Phaser.GameObjects.Image | undefined;
    let ring: Phaser.GameObjects.Image | undefined;
    let doneTimer: Phaser.Time.TimerEvent | undefined;
    const origZoom = scene.cameras.main.zoom || 1;

    const cleanup = () => {
      if (aborted) return;
      aborted = true;
      try { advanceTween?.stop(); } catch {}
      doneTimer?.remove(false);
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      scene.registerSpecialAbort(isPlayer, null);
      try { eyeSigil?.destroy(); } catch {}
      try { ring?.destroy(); } catch {}
      if (scene.cameras?.main) scene.cameras.main.setZoom(origZoom);
      if (attacker.active) attacker.setRotation(0);
    };
    scene.registerSpecialAbort(isPlayer, cleanup);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);

    advanceTween = scene.tweens.add({
      targets: attacker,
      x: targetX,
      duration: 280,
      ease: "Power2",
      onComplete: () => {
        if (aborted || !this.isAlive(scene, attacker)) {
          cleanup();
          return;
        }
        const inRange = isPenanceStareInRange(
          attacker.x,
          attacker.y,
          defender.x,
          defender.y,
          facing,
        );
        const head = getAttackSocket(attacker, [106, 62]);
        if (hasVfx) {
          eyeSigil = scene.add
            .image(head.x + facing * 18, head.y - 6, vfxKey, GHOSTRIDER_VFX_FRAMES.penanceEyes)
            .setName("ghostrider-penance-eyes")
            .setDepth(attacker.depth + 6)
            .setScale(inRange ? 0.55 : 0.35)
            .setAlpha(0.95);
          scene.tweens.add({
            targets: eyeSigil,
            scale: inRange ? 1.25 : 0.65,
            alpha: 0,
            duration: inRange ? 540 : 280,
            ease: "Cubic.Out",
            onComplete: () => eyeSigil?.destroy(),
          });
        }

        if (!inRange) {
          // Honest whiff when opponent jumped or stayed out of short range
          doneTimer = scene.time.delayedCall(260, () => {
            if (aborted) return;
            cleanup();
            if (scene.scene.isActive() && !scene.isBattleOver) scene.onSpecialComplete(isPlayer);
          });
          return;
        }

        if (hasVfx) {
          const defTorso = getAttackSocket(defender, [96, 86]);
          ring = scene.add
            .image(defTorso.x, defTorso.y, vfxKey, GHOSTRIDER_VFX_FRAMES.flameBurst)
            .setName("ghostrider-penance-burst")
            .setDepth(defender.depth + 4)
            .setScale(0.7)
            .setAlpha(0.92);
          scene.tweens.add({
            targets: ring,
            scale: 1.55,
            alpha: 0,
            duration: 500,
            ease: "Cubic.Out",
            onComplete: () => ring?.destroy(),
          });
        }

        scene.cameras.main.setZoom(Math.min(1.12, origZoom * 1.07));
        scene.cameras.main.shake(220, 0.012);
        scene.soundManager?.playExplosion?.(true);

        if (authoritative) {
          const negated = scene.takeDamage(!isPlayer, dmg, false, false);
          if (!negated) {
            scene.effects?.createImpactEffect(defender.x, defender.y + 40, color, "super", dmg);
          }
        } else {
          scene.effects?.createImpactEffect(defender.x, defender.y + 40, color, "super", dmg);
        }

        doneTimer = scene.time.delayedCall(520, () => {
          if (aborted) return;
          cleanup();
          if (scene.scene.isActive() && !scene.isBattleOver) {
            scene.onSpecialComplete(isPlayer);
          }
        });
      },
    });

    return null as any;
  }
}
