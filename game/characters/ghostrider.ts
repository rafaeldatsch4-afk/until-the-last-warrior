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
  GHOSTRIDER_CINEMATIC_VFX_FRAMES,
  GHOSTRIDER_HELLCYCLE,
  GHOSTRIDER_LIMITS,
  GHOSTRIDER_VFX_FRAMES,
  computeChainLinkPoints,
  computeHellcycleChargeTargetX,
  computePenanceAnchor,
  ghostriderCinematicVfxTexture,
  ghostriderComboVfxFrame,
  ghostriderHellcycleRideFrames,
  ghostriderMoveNames,
  ghostriderVfxTexture,
  isPenanceStareInRange,
  resolvePenanceOutcome,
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
    return getAttackSocket(sprite, [96, 92]);
  }

  private handSocket(sprite: Phaser.GameObjects.Sprite): { x: number; y: number } {
    return getAttackSocket(sprite);
  }

  private eyeSocket(sprite: Phaser.GameObjects.Sprite): { x: number; y: number } {
    return getAttackSocket(sprite, [104, 70]);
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
    const linkPool: Phaser.GameObjects.Image[] = [];
    let fallbackGfx: Phaser.GameObjects.Graphics | null = null;
    let tipObj: Phaser.GameObjects.Image | null = null;
    let aborted = false;
    let tween: Phaser.Tweens.Tween | undefined;
    let windupTimer: Phaser.Time.TimerEvent | undefined;
    let syncToHand: (() => void) | undefined;

    const cleanup = () => {
      if (aborted) return;
      aborted = true;
      windupTimer?.remove(false);
      if (syncToHand) {
        scene.events.off(Phaser.Scenes.Events.POST_UPDATE, syncToHand);
        syncToHand = undefined;
      }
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
      windupTimer?.remove(false);
      try { tween?.stop(); } catch {}
      cleanup();
    };
    scene.registerSpecialAbort(isPlayer, abort);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, abort);

    const launchChain = () => {
      if (aborted || !this.isAlive(scene, attacker)) {
        abort();
        return;
      }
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

      fallbackGfx = hasVfx ? null : scene.add.graphics().setDepth(attacker.depth + 3);
      tipObj = hasVfx
        ? scene.add
            .image(startOrigin.x, startOrigin.y, vfxKey, GHOSTRIDER_VFX_FRAMES.chainTip)
            .setName("ghostrider-chain-tip")
            .setDepth(attacker.depth + 4)
            .setFlipX(facing < 0)
            .setScale(0.48)
        : null;

      const ensureLinks = (needed: number) => {
        if (!hasVfx) return;
        while (linkPool.length < needed) {
          const link = scene.add
            .image(startOrigin.x, startOrigin.y, vfxKey, GHOSTRIDER_VFX_FRAMES.chainLink)
            .setName("ghostrider-chain-link")
            .setDepth(attacker.depth + 3)
            .setScale(0.32, 0.38);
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
      let hitX = traj.originX;
      let hitY = traj.originY;
      let maxReached = traj.distance;

      const drawChain = (hand: { x: number; y: number }, tip: { x: number; y: number }) => {
        const dx = tip.x - hand.x;
        const dy = tip.y - hand.y;
        if (hasVfx) {
          const pts = computeChainLinkPoints(hand, tip, 30);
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
          fallbackGfx.lineStyle(4, color, 0.92).lineBetween(hand.x, hand.y, tip.x, tip.y);
        }
      };

      const contactHoldMs = 60;
      const totalMs = GHOSTRIDER_LIMITS.chainExtendMs + contactHoldMs + GHOSTRIDER_LIMITS.chainRetractMs;
      const extendFrac = GHOSTRIDER_LIMITS.chainExtendMs / totalMs;
      const holdFrac = contactHoldMs / totalMs;
      let retractStartT = extendFrac + holdFrac;

      let curTipX = traj.originX;
      let curTipY = traj.originY;
      syncToHand = () => {
        if (aborted || !this.isAlive(scene, attacker)) return;
        drawChain(this.handSocket(attacker), { x: curTipX, y: curTipY });
      };
      scene.events.on(Phaser.Scenes.Events.POST_UPDATE, syncToHand);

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
          let tipX: number;
          let tipY: number;

          if (hit && state.t < retractStartT) {
            // Hold barbed chain tip right at target contact point so hit is unmistakably readable before retracting.
            tipX = hitX;
            tipY = hitY;
          } else {
            const extending = !hit && state.t <= extendFrac;
            const holdingMiss = !hit && state.t > extendFrac && state.t < retractStartT;
            let eased: number;
            if (extending) {
              const frac = state.t / extendFrac;
              eased = 1 - (1 - frac) * (1 - frac);
            } else if (holdingMiss) {
              eased = 1;
            } else {
              const frac = 1 - (state.t - retractStartT) / Math.max(0.01, 1 - retractStartT);
              eased = frac * frac;
            }
            const rawTravel = (hit ? maxReached : traj.distance) * eased;
            const travel = hit ? Math.min(rawTravel, maxReached) : rawTravel;
            tipX = Phaser.Math.Clamp(traj.originX + traj.dx * travel, ARENA_WALL_LEFT, ARENA_WALL_RIGHT);
            tipY = Math.min(scene.arenaGroundY() - 8, traj.originY + traj.dy * travel);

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
                hitX = check.impactX;
                hitY = check.impactY;
                retractStartT = Math.min(0.82, state.t + holdFrac);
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
          }
          curTipX = tipX;
          curTipY = tipY;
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
    };

    windupTimer = scene.time.delayedCall(48, launchChain);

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
    let bikeShadow: Phaser.GameObjects.Ellipse | undefined;
    let chargeTween: Phaser.Tweens.Tween | undefined;
    let prepTimer: Phaser.Time.TimerEvent | undefined;
    let keepHidden: (() => void) | undefined;
    let hit = false;
    let trailTimer = 0;

    const cleanup = (restoreSprite: boolean) => {
      if (aborted) return;
      aborted = true;
      prepTimer?.remove(false);
      if (keepHidden) {
        scene.events.off(Phaser.Scenes.Events.POST_UPDATE, keepHidden);
        keepHidden = undefined;
      }
      try { chargeTween?.stop(); } catch {}
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, abort);
      scene.registerSpecialAbort(isPlayer, null);
      try { bike?.destroy(); } catch {}
      try { bikeShadow?.destroy(); } catch {}
      if (restoreSprite && attacker.active) {
        attacker.setVisible(true).setAlpha(1).setRotation(0);
      }
    };
    const abort = () => cleanup(true);
    scene.registerSpecialAbort(isPlayer, abort);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, abort);

    const spawnPillar = (px: number, scale = 1.65) => {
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
        .setScale(1.05, 0.85)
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

    // Phase 1: visible hellfire summon prep
    spawnPillar(startX, 1.65);
    scene.soundManager?.playTransform?.(transformLevel > 0 ? 1 : 0);

    prepTimer = scene.time.delayedCall(260, () => {
      if (aborted || !this.isAlive(scene, attacker)) {
        cleanup(true);
        return;
      }

      // Phase 2: hide fighter sprite, mount unified Hellcycle+rider, charge horizontally
      attacker.setVisible(false);
      keepHidden = () => {
        if (!aborted && bike?.active && attacker.active && attacker.visible) {
          attacker.setVisible(false);
        }
      };
      scene.events.on(Phaser.Scenes.Events.POST_UPDATE, keepHidden);
      bikeShadow = scene.add
        .ellipse(startX, groundY + 1, 186, 16, 0x000000, 0.42)
        .setDepth(attacker.depth + 1.5)
        .setName("ghostrider-charge-shadow");
      bike = scene.add
        .image(startX, groundY + 4, hasBike ? GHOSTRIDER_HELLCYCLE : attacker.texture.key, hasBike ? rideA : 0)
        .setOrigin(0.5, 0.96)
        .setFlipX(facing < 0)
        .setScale(hasBike ? 2.25 : 2.35)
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
          if (attacker.visible) attacker.setVisible(false);
          elapsed += 16;
          const x = startX + (targetX - startX) * state.t;
          const clampedX = Phaser.Math.Clamp(
            x,
            ARENA_WALL_LEFT + GHOSTRIDER_LIMITS.hellcycleMinWallMargin,
            ARENA_WALL_RIGHT - GHOSTRIDER_LIMITS.hellcycleMinWallMargin,
          );
          bike.setPosition(clampedX, groundY + 4 + Math.sin(elapsed * 0.08) * 1.6);
          bikeShadow?.setPosition(clampedX, groundY + 1);
          if (hasBike) {
            bike.setFrame(state.t > 0.78 && transformLevel === 0 ? 2 : Math.floor(elapsed / 70) % 2 === 0 ? rideA : rideB);
          }
          attacker.setPosition(clampedX, startY);

          trailTimer += 16;
          if (trailTimer >= 55) {
            trailTimer = 0;
            spawnTrail(clampedX - facing * 58);
          }

          if (!hit && defender.active) {
            const check = sweptCircleHitsEnvelope(
              prevX,
              groundY - 56,
              clampedX,
              groundY - 56,
              GHOSTRIDER_LIMITS.hellcycleRadius,
              arenaFighterEnvelope(defender),
            );
            if (check.hit) {
              hit = true;
              if (authoritative) {
                const negated = scene.takeDamage(!isPlayer, dmg, false, false);
                if (!negated) {
                  scene.battleCamera?.shake(150, 0.0055);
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
          spawnPillar(endX, 1.7);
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

  /** 100 KI — Olhar da Penitência (Ground-Only collar-grab supernatural stare with distinct normal vs KO finisher VFX). */
  performSuper(params: AttackParams): AttackResult {
    const scene = params.scene as BattleScene;
    const { attacker, defender, isPlayer, transformLevel } = params;
    const facing: 1 | -1 = defender.x < attacker.x ? -1 : 1;
    attacker.setFlipX(facing < 0);

    const vfxKey = ghostriderVfxTexture(transformLevel);
    const cinVfxKey = ghostriderCinematicVfxTexture(transformLevel);
    const hasVfx = scene.textures.exists(vfxKey);
    const hasCinVfx = scene.textures.exists(cinVfxKey);
    const isBlue = transformLevel > 0;
    const color = isBlue ? 0x38bdf8 : 0xffaa00;
    const coreColor = isBlue ? 0xe0f2fe : 0xfffbeb;
    const veilTint = isBlue ? 0x050e26 : 0x1b0505;
    const groundY = scene.arenaGroundY();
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
      (isBlue ? GHOSTRIDER_LIMITS.penanceBlueDamage : GHOSTRIDER_LIMITS.penanceBaseDamage) *
        scene.getDamageMultiplier(transformLevel),
    );
    const authoritative = this.isAuthoritative(scene, isPlayer);
    const penanceAnim = scene.getAnimKey(this.key, transformLevel, "penance");
    const idleAnim = scene.getAnimKey(this.key, transformLevel, "idle");
    if (scene.anims.exists(penanceAnim)) {
      attacker.play({ key: penanceAnim, repeat: 0 });
    }

    let aborted = false;
    let advanceTween: Phaser.Tweens.Tween | undefined;
    let grabTween: Phaser.Tweens.Tween | undefined;
    let eyeSigil: Phaser.GameObjects.Image | undefined;
    let auraRing: Phaser.GameObjects.Image | undefined;
    let burst: Phaser.GameObjects.Image | undefined;
    let compress: Phaser.GameObjects.Image | undefined;
    let veil: Phaser.GameObjects.Rectangle | undefined;
    let gazeGfx: Phaser.GameObjects.Graphics | undefined;
    let smokeObj: Phaser.GameObjects.Image | undefined;
    const eyeFlares: Phaser.GameObjects.Arc[] = [];
    let doneTimer: Phaser.Time.TimerEvent | undefined;
    let remoteCheckTimer: Phaser.Time.TimerEvent | undefined;

    const cleanup = () => {
      if (aborted) return;
      aborted = true;
      try { advanceTween?.stop(); } catch {}
      try { grabTween?.stop(); } catch {}
      doneTimer?.remove(false);
      remoteCheckTimer?.remove(false);
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      scene.registerSpecialAbort(isPlayer, null);
      scene.battleCamera?.setCinematicFocus?.(null);
      try { eyeSigil?.destroy(); } catch {}
      try { auraRing?.destroy(); } catch {}
      try { burst?.destroy(); } catch {}
      try { compress?.destroy(); } catch {}
      try { veil?.destroy(); } catch {}
      try { gazeGfx?.destroy(); } catch {}
      try { smokeObj?.destroy(); } catch {}
      for (const flare of eyeFlares) {
        try { flare.destroy(); } catch {}
      }
      eyeFlares.length = 0;
      if (attacker.active) attacker.setRotation(0);
    };
    scene.registerSpecialAbort(isPlayer, cleanup);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);

    const spawnEyeFlares = (eyeOrigin: { x: number; y: number }, curFacing: 1 | -1, strong: boolean) => {
      const eyeOffsets = [
        { dx: -3.5 * curFacing, dy: 0 },
        { dx: 3.5 * curFacing, dy: 0 },
      ];
      for (const off of eyeOffsets) {
        const outer = scene.add
          .circle(eyeOrigin.x + off.dx, eyeOrigin.y + off.dy, strong ? 5.8 : 4, color, 0.94)
          .setDepth(attacker.depth + 6)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setName("ghostrider-penance-eye-flare");
        const core = scene.add
          .circle(eyeOrigin.x + off.dx, eyeOrigin.y + off.dy, strong ? 2.8 : 2, coreColor, 1)
          .setDepth(attacker.depth + 7)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setName("ghostrider-penance-eye-core");
        eyeFlares.push(outer, core);
        scene.tweens.add({
          targets: [outer, core],
          scale: strong ? 2.2 : 1.35,
          alpha: 0,
          duration: strong ? 600 : 260,
          ease: "Cubic.Out",
        });
      }
    };

    const spawnSoulFinisher = (defCenter: { x: number; y: number }, defTop: number) => {
      // Allowed to finish even after isBattleOver=true; cleaned up strictly on SHUTDOWN.
      const soulObjs: Phaser.GameObjects.GameObject[] = [];
      const destroySoul = () => {
        for (const o of soulObjs) {
          try { if (o.active) o.destroy(); } catch {}
        }
        soulObjs.length = 0;
        scene.events.off(Phaser.Scenes.Events.SHUTDOWN, destroySoul);
      };
      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, destroySoul);

      if (hasCinVfx) {
        const rise = scene.add
          .image(defCenter.x, defTop + 56, cinVfxKey, GHOSTRIDER_CINEMATIC_VFX_FRAMES.soulRise)
          .setOrigin(0.5, 0.72)
          .setDepth(defender.depth + 6)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setScale(0.75, 0.85)
          .setAlpha(0.05)
          .setName("ghostrider-penance-soul");
        soulObjs.push(rise);

        scene.tweens.add({
          targets: rise,
          alpha: 0.92,
          y: defTop - 28,
          scaleX: 1.05,
          scaleY: 1.15,
          duration: 560,
          ease: "Sine.Out",
          onComplete: () => {
            if (!rise.active) return;
            const dissolve = scene.add
              .image(rise.x, rise.y, cinVfxKey, GHOSTRIDER_CINEMATIC_VFX_FRAMES.soulDissolve)
              .setOrigin(0.5, 0.72)
              .setDepth(defender.depth + 6)
              .setBlendMode(Phaser.BlendModes.ADD)
              .setScale(rise.scaleX, rise.scaleY)
              .setAlpha(0.9)
              .setName("ghostrider-penance-soul-dissolve");
            soulObjs.push(dissolve);
            rise.destroy();
            scene.tweens.add({
              targets: dissolve,
              alpha: 0,
              y: dissolve.y - 68,
              scaleX: 1.28,
              scaleY: 1.38,
              duration: 620,
              ease: "Cubic.Out",
              onComplete: destroySoul,
            });
          },
        });
      }

      // Soft ascending luminous energy wisps accompanying the soul silhouette (zero gore)
      for (let i = 0; i < 6; i++) {
        const sx = defCenter.x + (i - 2.5) * 14;
        const p = scene.add
          .circle(sx, defTop + 34, 3 + (i % 2), i % 2 === 0 ? coreColor : color, 0.88)
          .setDepth(defender.depth + 7)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setName("ghostrider-penance-soul-spark");
        soulObjs.push(p);
        scene.tweens.add({
          targets: p,
          y: defTop - 105 - (i % 3) * 28,
          x: sx + (i % 2 === 0 ? 12 : -12),
          alpha: 0,
          scale: 0.25,
          delay: 120 + i * 70,
          duration: 780,
          ease: "Sine.Out",
        });
      }
    };

    const spawnNonLethalSmoke = (defCenter: { x: number; y: number }, defTop: number) => {
      if (!hasCinVfx) return;
      smokeObj = scene.add
        .image(defCenter.x, defTop + 42, cinVfxKey, GHOSTRIDER_CINEMATIC_VFX_FRAMES.penanceSmoke)
        .setOrigin(0.5, 0.8)
        .setDepth(defender.depth + 5)
        .setScale(0.58, 0.65)
        .setAlpha(0.76)
        .setName("ghostrider-penance-smoke");
      scene.tweens.add({
        targets: smokeObj,
        y: defTop - 42,
        scaleX: 0.92,
        scaleY: 1.05,
        alpha: 0,
        duration: 760,
        ease: "Sine.Out",
        onComplete: () => smokeObj?.destroy(),
      });
    };

    const playGrabEncounter = (
      curFacing: 1 | -1,
      outcome: "normal_hit" | "ko_finisher",
      defEnv: { left: number; right: number; top: number; bottom: number },
    ) => {
      const anchor = computePenanceAnchor(defEnv, curFacing);
      const midX = (anchor.grabX + (defEnv.left + defEnv.right) / 2) / 2;
      const midY = defEnv.top + (defEnv.bottom - defEnv.top) * 0.44;

      // Gently pull Ghost Rider cleanly into collar-grab spacing (no sprite overlap!)
      grabTween = scene.tweens.add({
        targets: attacker,
        x: anchor.grabX,
        duration: 95,
        ease: "Cubic.Out",
      });

      // Keep defender facing Ghost Rider in hit/stun reaction for eye-to-eye alignment
      if (defender.active) {
        defender.setFlipX(curFacing > 0);
        const defData = isPlayer ? scene.enemyData : scene.playerData;
        const defLvl = isPlayer ? scene.enemyTransformLevel : scene.playerTransformLevel;
        const defHitAnim = scene.getAnimKey(defData.key, defLvl, "hit");
        if (scene.anims.exists(defHitAnim)) defender.play(defHitAnim, true);
      }

      // Advance Ghost Rider to penance-1 (grab) -> penance-2 (stare hold) -> penance-3 (release)
      if (scene.anims.exists(penanceAnim)) {
        const animObj = scene.anims.get(penanceAnim);
        const grabFrame = animObj?.frames?.[1];
        if (grabFrame) attacker.play({ key: penanceAnim, startFrame: 1, repeat: 0 });
      }

      // Smooth safe camera close-in (clamped <= 1.15, zero black borders)
      scene.battleCamera?.setCinematicFocus?.({ x: midX, y: midY, zoom: 1.12 });

      const eyeOrigin = this.eyeSocket(attacker);
      spawnEyeFlares(eyeOrigin, curFacing, true);

      if (hasVfx) {
        eyeSigil = scene.add
          .image(eyeOrigin.x + curFacing * 28, eyeOrigin.y - 4, vfxKey, GHOSTRIDER_VFX_FRAMES.penanceEyes)
          .setName("ghostrider-penance-eyes")
          .setDepth(attacker.depth + 6)
          .setFlipX(curFacing < 0)
          .setScale(0.54)
          .setAlpha(0.98);
        scene.tweens.add({
          targets: eyeSigil,
          scale: 1.32,
          alpha: 0,
          duration: 580,
          ease: "Cubic.Out",
          onComplete: () => eyeSigil?.destroy(),
        });
      }

      // Tapered translucent spectral soul-gaze beam directly eye-to-eye
      gazeGfx = scene.add
        .graphics()
        .setDepth(attacker.depth + 5)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setName("ghostrider-penance-beam");
      const drawBeam = (alpha: number, spread: number) => {
        if (!gazeGfx?.active) return;
        const liveEye = this.eyeSocket(attacker);
        gazeGfx.clear();
        const ox = liveEye.x;
        const oy = liveEye.y;
        const tx = anchor.eyeTargetX;
        const ty = anchor.eyeTargetY;
        gazeGfx.fillStyle(color, alpha * 0.45);
        gazeGfx.fillTriangle(ox, oy - 3, tx, ty - spread, tx, ty + spread);
        gazeGfx.fillTriangle(ox, oy + 3, ox, oy - 3, tx, ty + spread);
        gazeGfx.lineStyle(5, color, alpha * 0.8);
        gazeGfx.lineBetween(ox, oy - 2, tx, ty - 2);
        gazeGfx.lineBetween(ox, oy + 2, tx, ty + 2);
        gazeGfx.lineStyle(2, coreColor, alpha);
        gazeGfx.lineBetween(ox, oy - 1, tx, ty - 1);
        gazeGfx.lineBetween(ox, oy + 1, tx, ty + 1);
      };
      const beamState = { a: 0.96, s: 18 };
      drawBeam(beamState.a, beamState.s);
      scene.tweens.add({
        targets: beamState,
        a: 0,
        s: 34,
        duration: 540,
        ease: "Cubic.Out",
        onUpdate: () => drawBeam(beamState.a, beamState.s),
        onComplete: () => gazeGfx?.destroy(),
      });

      if (hasVfx) {
        const defTorso = { x: (defEnv.left + defEnv.right) / 2, y: defEnv.top + (defEnv.bottom - defEnv.top) * 0.48 };
        compress = scene.add
          .image(defTorso.x, defTorso.y, vfxKey, GHOSTRIDER_VFX_FRAMES.compressRing)
          .setName("ghostrider-penance-ring")
          .setDepth(defender.depth + 4)
          .setScale(0.42)
          .setAlpha(0.95);
        scene.tweens.add({
          targets: compress,
          scale: 1.55,
          alpha: 0,
          duration: 460,
          ease: "Cubic.Out",
          onComplete: () => compress?.destroy(),
        });

        burst = scene.add
          .image(defTorso.x, defTorso.y, vfxKey, GHOSTRIDER_VFX_FRAMES.flameBurst)
          .setName("ghostrider-penance-burst")
          .setDepth(defender.depth + 5)
          .setScale(0.62)
          .setAlpha(0.94);
        scene.tweens.add({
          targets: burst,
          scale: 1.52,
          alpha: 0,
          duration: 520,
          ease: "Cubic.Out",
          onComplete: () => burst?.destroy(),
        });
      }

      const defCenter = { x: (defEnv.left + defEnv.right) / 2, y: defEnv.top + (defEnv.bottom - defEnv.top) * 0.35 };
      if (outcome === "ko_finisher") {
        // B) Decisive KO in non-training: stylized energy soul rises and dissolves (zero gore!)
        spawnSoulFinisher(defCenter, defEnv.top);
      } else {
        // A) Non-lethal / Training: subtle ethereal smoke rises & dissipates, opponent returns to fight
        spawnNonLethalSmoke(defCenter, defEnv.top);
      }

      if (veil?.active) {
        scene.tweens.add({ targets: veil, alpha: 0, delay: 320, duration: 280, ease: "Sine.In" });
      }
      if (auraRing?.active) {
        scene.tweens.add({ targets: auraRing, scaleX: 1.25, scaleY: 0.95, alpha: 0, duration: 480 });
      }

      scene.battleCamera?.shake(190, 0.0062);
      scene.soundManager?.playExplosion?.(true);

      doneTimer = scene.time.delayedCall(620, () => {
        if (aborted) return;
        cleanup();
        if (scene.scene.isActive() && !scene.isBattleOver) {
          if (attacker.active && scene.anims.exists(idleAnim)) attacker.play(idleAnim, true);
          scene.onSpecialComplete(isPlayer);
        }
      });
    };

    // Subtle dark contrast veil (scrollFactor 0, oversized so shake/zoom never reveals edges)
    const cam = scene.cameras.main;
    veil = scene.add
      .rectangle(cam.width * 0.5, cam.height * 0.5, cam.width * 2.5, cam.height * 2.5, veilTint, 1)
      .setScrollFactor(0)
      .setDepth(attacker.depth - 0.15)
      .setAlpha(0)
      .setName("ghostrider-penance-veil");
    scene.tweens.add({
      targets: veil,
      alpha: 0.44,
      duration: 240,
      ease: "Sine.Out",
    });

    // Fiery ground aura ring under Ghost Rider during approach
    if (hasVfx) {
      auraRing = scene.add
        .image(startX, groundY + 2, vfxKey, GHOSTRIDER_VFX_FRAMES.groundAuraRing)
        .setOrigin(0.5, 0.78)
        .setDepth(attacker.depth - 0.05)
        .setScale(0.75, 0.62)
        .setAlpha(0.82)
        .setName("ghostrider-penance-aura");
    }

    advanceTween = scene.tweens.add({
      targets: attacker,
      x: targetX,
      duration: 260,
      ease: "Power2",
      onUpdate: () => {
        if (auraRing?.active) auraRing.setPosition(attacker.x, groundY + 2);
      },
      onComplete: () => {
        if (aborted || !this.isAlive(scene, attacker)) {
          cleanup();
          return;
        }
        const curFacing: 1 | -1 = defender.x < attacker.x ? -1 : 1;
        attacker.setFlipX(curFacing < 0);
        const inRange = isPenanceStareInRange(
          attacker.x,
          attacker.y,
          defender.x,
          defender.y,
          curFacing,
        );

        const recoverWithoutGrab = () => {
          const eyeOrigin = this.eyeSocket(attacker);
          spawnEyeFlares(eyeOrigin, curFacing, false);
          if (veil?.active) scene.tweens.add({ targets: veil, alpha: 0, duration: 220 });
          if (auraRing?.active) scene.tweens.add({ targets: auraRing, alpha: 0, duration: 200 });
          doneTimer = scene.time.delayedCall(260, () => {
            if (aborted) return;
            cleanup();
            if (scene.scene.isActive() && !scene.isBattleOver) scene.onSpecialComplete(isPlayer);
          });
        };

        if (!inRange) {
          // Honest whiff: no grab, no smoke, no soul, 0 dmg
          recoverWithoutGrab();
          return;
        }

        const isTraining = scene.gameState?.gameMode === "training";
        const wasGuarded = Boolean(isPlayer ? scene.enemyDefending : scene.playerDefending);
        const defenderHpBefore = isPlayer ? scene.enemyHp : scene.playerHp;
        const defEnv = arenaFighterEnvelope(defender);

        if (authoritative) {
          let hitConnected = false;
          const negated = scene.takeDamage(!isPlayer, dmg, false, false, undefined, "punch", () => {
            hitConnected = true;
          });
          const defenderHpAfter = isPlayer ? scene.enemyHp : scene.playerHp;
          const outcome = resolvePenanceOutcome({
            hitConnected: !negated && hitConnected,
            wasGuarded,
            isTraining,
            defenderHpAfter,
          });
          if (outcome === "whiff" || outcome === "blocked") {
            // Guard / parry / dodge: no grab, no smoke, no soul!
            recoverWithoutGrab();
            return;
          }
          scene.effects?.createImpactEffect(defender.x, defender.y + 38, color, "super", dmg);
          playGrabEncounter(curFacing, outcome, defEnv);
        } else {
          // Remote visual side: never alter HP; wait briefly for authoritative hit packet confirmation
          remoteCheckTimer = scene.time.delayedCall(60, () => {
            if (aborted) return;
            const defenderHpAfter = isPlayer ? scene.enemyHp : scene.playerHp;
            const remoteHit = defenderHpAfter < defenderHpBefore;
            const outcome = resolvePenanceOutcome({
              hitConnected: remoteHit,
              wasGuarded,
              isTraining,
              defenderHpAfter,
            });
            if (outcome === "whiff" || outcome === "blocked") {
              recoverWithoutGrab();
              return;
            }
            scene.effects?.createImpactEffect(defender.x, defender.y + 38, color, "super", dmg);
            playGrabEncounter(curFacing, outcome, defEnv);
          });
        }
      },
    });

    return null as any;
  }
}
