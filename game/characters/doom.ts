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
  DOOM_LIMITS,
  DOOM_POWER_FRAMES,
  computeDoomAreaStrikeBox,
  doomPowersTexture,
  isTargetInsideDoomArea,
} from "../utils/DoomTechniques";

export class DoomFighter extends Fighter {
  readonly key = "doom";
  readonly specialName = "RAJADA TECNO-ARCANA";
  readonly superName = "DOMÍNIO ARCANO";
  readonly specialColor = 0x10b981;

  performTransform(): void {}

  private isAlive(scene: BattleScene, sprite: Phaser.GameObjects.Sprite): boolean {
    return scene.scene.isActive() && !scene.isBattleOver && sprite.active;
  }

  private handSocket(sprite: Phaser.GameObjects.Sprite, fallback: [number, number] = [134, 76]): { x: number; y: number } {
    return getAttackSocket(sprite, fallback);
  }

  private isAuthoritative(scene: BattleScene, isPlayer: boolean): boolean {
    return (
      !scene.gameState ||
      (scene.gameState.gameMode !== "online_pvp" && scene.gameState.gameMode !== "ranked_pvp") ||
      isPlayer === (scene.localPlayerIndex === 1)
    );
  }

  /** Synced emerald-gold (Base) or pearlescent white-gold (God Emperor) palm burst on melee combo hits. */
  private attachComboVfx(
    scene: BattleScene,
    attacker: Phaser.GameObjects.Sprite,
    transformLevel: number,
    slot: 0 | 1 | 2,
  ) {
    const vfxKey = doomPowersTexture(transformLevel);
    if (!scene.textures.exists(vfxKey)) return;
    const isGod = transformLevel > 0;
    const events = Phaser.Animations.Events;
    let burst: Phaser.GameObjects.Image | undefined;
    let fired = false;

    const cleanup = () => {
      attacker.off(events.ANIMATION_UPDATE, onFrame);
      attacker.off(events.ANIMATION_COMPLETE, cleanup);
      attacker.off(events.ANIMATION_STOP, cleanup);
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      if (burst?.active) burst.destroy();
    };

    const onFrame = (anim: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
      if (!anim.key.startsWith("doom") || fired) return;
      const fn = String(frame.frame.name);
      if (!fn.endsWith("-3")) return;
      fired = true;
      const hand = this.handSocket(attacker, [136, 76]);
      burst = scene.add
        .image(hand.x, hand.y, vfxKey, DOOM_POWER_FRAMES.arcaneImpact)
        .setName(isGod ? "doom-god-combo-burst" : "doom-combo-burst")
        .setDepth(attacker.depth + 3)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setScale(slot === 2 ? 0.42 : 0.28)
        .setAlpha(slot === 2 ? 0.96 : 0.78);
      scene.tweens.add({
        targets: burst,
        scale: slot === 2 ? 0.78 : 0.52,
        alpha: 0,
        duration: slot === 2 ? 220 : 150,
        ease: "Cubic.Out",
        onComplete: () => burst?.destroy(),
      });
    };

    attacker.on(events.ANIMATION_UPDATE, onFrame);
    attacker.once(events.ANIMATION_COMPLETE, cleanup);
    attacker.once(events.ANIMATION_STOP, cleanup);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
  }

  performAttack(params: AttackParams): AttackResult {
    const scene = params.scene as BattleScene;
    if (params.attackType === "ki") {
      return this.performKiBlast(params);
    }

    const { attacker, defender, isPlayer, comboCount, transformLevel } = params;
    const isGod = transformLevel > 0;
    const facing: 1 | -1 = defender.x < attacker.x ? -1 : 1;
    attacker.setFlipX(facing < 0);

    const slot = comboSlot(comboCount);
    const animKey = scene.getAnimKey(this.key, transformLevel, `combo${slot + 1}`);
    this.attachComboVfx(scene, attacker, transformLevel, slot);
    if (scene.anims.exists(animKey)) {
      attacker.play(animKey, true);
    }

    const table = isGod ? DOOM_LIMITS.meleeGod : DOOM_LIMITS.meleeBase;
    const rawDmg = table[slot] ?? table[0];
    const dmg = Math.floor(rawDmg * scene.getDamageMultiplier(transformLevel));
    const reach = slot === 2 ? 122 : 108;
    const authoritative = this.isAuthoritative(scene, isPlayer);
    const color = isGod ? 0xfef08a : 0x10b981;

    const timer = scene.time.delayedCall(slot === 2 ? 130 : 95, () => {
      if (!this.isAlive(scene, attacker) || !defender.active) return;
      const dist = Math.abs(defender.x - attacker.x);
      const dy = Math.abs(defender.y - attacker.y);
      if (dist <= reach && dy <= 110 && authoritative) {
        scene.takeDamage(!isPlayer, dmg, false, false, undefined, "punch", () => {
          const hitPos = this.handSocket(attacker, [136, 76]);
          scene.effects?.createImpactEffect(hitPos.x, hitPos.y, color, "melee", dmg);
        });
      }
    });

    scene.registerSpecialAbort(isPlayer, () => timer.remove(false));
    return null as any;
  }

  /** KI — Rajada Arcana (Base emerald orb) / Orbe Imperial (God Emperor white-gold orb). */
  private performKiBlast(params: AttackParams): AttackResult {
    const scene = params.scene as BattleScene;
    const { attacker, defender, isPlayer, transformLevel } = params;
    const isGod = transformLevel > 0;
    const facing: 1 | -1 = defender.x < attacker.x ? -1 : 1;
    attacker.setFlipX(facing < 0);

    const vfxKey = doomPowersTexture(transformLevel);
    const hasVfx = scene.textures.exists(vfxKey);
    const color = isGod ? 0xfef08a : 0x10b981;
    const authoritative = this.isAuthoritative(scene, isPlayer);
    const launchAnim = scene.getAnimKey(this.key, transformLevel, "launch");
    if (scene.anims.exists(launchAnim)) attacker.play(launchAnim, true);

    const attackerAerial = isPlayer ? scene.p1Aerial : scene.p2Aerial;
    const startY = isPlayer ? scene.p1StartPos.y : scene.p2StartPos.y;
    const airborne = isFighterAirborneForAim(attackerAerial, attacker.y, startY);
    const dmg = Math.floor(
      (isGod ? DOOM_LIMITS.kiGodDamage : DOOM_LIMITS.kiBaseDamage) * scene.getDamageMultiplier(transformLevel),
    );

    let aborted = false;
    let windupTimer: Phaser.Time.TimerEvent | undefined;
    let moveTween: Phaser.Tweens.Tween | undefined;
    let orb: Phaser.GameObjects.Image | Phaser.GameObjects.Arc | undefined;
    let trailTimer = 0;

    const cleanup = () => {
      if (aborted) return;
      aborted = true;
      windupTimer?.remove(false);
      try { moveTween?.stop(); } catch {}
      try { orb?.destroy(); } catch {}
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      scene.registerSpecialAbort(isPlayer, null);
      if (attacker.active) attacker.setRotation(0);
    };
    scene.registerSpecialAbort(isPlayer, cleanup);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);

    const fireOrb = () => {
      if (aborted || !this.isAlive(scene, attacker)) {
        cleanup();
        return;
      }
      const origin = this.handSocket(attacker, [136, 76]);
      const defEnv = arenaFighterEnvelope(defender);
      const traj = computeProjectileTrajectory(origin.x, origin.y, facing, defEnv, {
        isAirborne: airborne,
        maxDistance: DOOM_LIMITS.kiRange,
        groundY: scene.arenaGroundY(),
        stopAtWall: true,
      });

      if (traj.isDiagonal) {
        attacker.setRotation(traj.bodyTiltRad);
      }

      const debugEntry = {
        ...traj,
        hitApplied: false,
        moveTag: isGod ? "doom_god_ki_orb" : "doom_ki_orb",
      };
      if (scene.effects?.lastProjectileBySide) {
        scene.effects.lastProjectileBySide[isPlayer ? 0 : 1] = debugEntry;
      }

      orb = hasVfx
        ? scene.add
            .image(traj.originX, traj.originY, vfxKey, DOOM_POWER_FRAMES.arcaneOrb)
            .setName(isGod ? "doom-god-ki-orb" : "doom-ki-orb")
            .setDepth(attacker.depth + 4)
            .setFlipX(facing < 0)
            .setRotation(spriteAngleForDirection(traj.dx, traj.dy, facing < 0))
            .setScale(0.38)
        : scene.add
            .circle(traj.originX, traj.originY, 12, color, 0.96)
            .setName(isGod ? "doom-god-ki-orb" : "doom-ki-orb")
            .setDepth(attacker.depth + 4);

      const durationMs = Math.max(180, (traj.distance / DOOM_LIMITS.kiSpeed) * 1000);
      const state = { t: 0 };
      let prevX = traj.originX;
      let prevY = traj.originY;
      let hit = false;

      const spawnImpact = (ix: number, iy: number) => {
        if (hasVfx) {
          const imp = scene.add
            .image(ix, iy, vfxKey, DOOM_POWER_FRAMES.arcaneImpact)
            .setName("doom-ki-impact")
            .setDepth(attacker.depth + 5)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setScale(0.36);
          scene.tweens.add({
            targets: imp,
            scale: 0.72,
            alpha: 0,
            duration: 240,
            ease: "Cubic.Out",
            onComplete: () => imp.destroy(),
          });
        } else {
          scene.effects?.createImpactEffect(ix, iy, color, "beam", dmg);
        }
      };

      moveTween = scene.tweens.add({
        targets: state,
        t: 1,
        duration: durationMs,
        ease: "Linear",
        onUpdate: () => {
          if (aborted || !orb?.active) return;
          const dist = traj.distance * state.t;
          const nx = Phaser.Math.Clamp(traj.originX + traj.dx * dist, ARENA_WALL_LEFT, ARENA_WALL_RIGHT);
          const ny = Math.min(scene.arenaGroundY() - 8, traj.originY + traj.dy * dist);
          orb.setPosition(nx, ny);

          trailTimer += 16;
          if (trailTimer >= 48) {
            trailTimer = 0;
            const dot = scene.add
              .circle(nx, ny, isGod ? 5 : 4, color, 0.55)
              .setDepth(attacker.depth + 3)
              .setBlendMode(Phaser.BlendModes.ADD);
            scene.tweens.add({ targets: dot, alpha: 0, scale: 0.2, duration: 180, onComplete: () => dot.destroy() });
          }

          if (!hit && defender.active) {
            const check = sweptCircleHitsEnvelope(prevX, prevY, nx, ny, 22, arenaFighterEnvelope(defender));
            if (check.hit) {
              hit = true;
              debugEntry.hitApplied = true;
              (debugEntry as any).impactX = check.impactX;
              (debugEntry as any).impactY = check.impactY;
              spawnImpact(check.impactX, check.impactY);
              if (authoritative) {
                const negated = scene.takeRangedDamage(!isPlayer, dmg);
                if (!negated) scene.modifyKi(isPlayer, DOOM_LIMITS.kiHitGain);
              }
              cleanup();
              if (scene.scene.isActive() && !scene.isBattleOver) {
                scene.finishKiRecovery(isPlayer, transformLevel);
              }
              return;
            }
          }

          if (ny >= scene.arenaGroundY() - 9 || nx <= ARENA_WALL_LEFT + 2 || nx >= ARENA_WALL_RIGHT - 2) {
            spawnImpact(nx, ny);
            cleanup();
            if (scene.scene.isActive() && !scene.isBattleOver) {
              scene.finishKiRecovery(isPlayer, transformLevel);
            }
            return;
          }

          prevX = nx;
          prevY = ny;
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

    windupTimer = scene.time.delayedCall(95, fireOrb);
    return null as any;
  }

  /** 50 KI — Rajada Tecno-Arcana (Base) / Julgamento Imperial (God Emperor). Supports aerial diagonal suspend. */
  performSpecial(params: AttackParams): AttackResult {
    const scene = params.scene as BattleScene;
    const { attacker, defender, isPlayer, transformLevel } = params;
    const isGod = transformLevel > 0;
    const facing: 1 | -1 = defender.x < attacker.x ? -1 : 1;
    attacker.setFlipX(facing < 0);

    const vfxKey = doomPowersTexture(transformLevel);
    const hasVfx = scene.textures.exists(vfxKey);
    const primary = isGod ? 0xfef3c7 : 0x10b981;
    const accent = isGod ? 0x34d399 : 0xfbbf24;
    const authoritative = this.isAuthoritative(scene, isPlayer);
    const beamAnim = scene.getAnimKey(this.key, transformLevel, "beam");
    if (scene.anims.exists(beamAnim)) attacker.play(beamAnim, true);

    const attackerAerial = isPlayer ? scene.p1Aerial : scene.p2Aerial;
    const startY = isPlayer ? scene.p1StartPos.y : scene.p2StartPos.y;
    const airborne = isFighterAirborneForAim(attackerAerial, attacker.y, startY);
    const totalDmg = Math.floor(
      (isGod ? DOOM_LIMITS.specialGodDamage : DOOM_LIMITS.specialBaseDamage) *
        scene.getDamageMultiplier(transformLevel),
    );

    let aborted = false;
    let windupTimer: Phaser.Time.TimerEvent | undefined;
    let holdTimer: Phaser.Time.TimerEvent | undefined;
    let ring: Phaser.GameObjects.Image | undefined;
    let beamImg: Phaser.GameObjects.Image | undefined;
    let beamGfx: Phaser.GameObjects.Graphics | undefined;
    let impactImg: Phaser.GameObjects.Image | undefined;
    let postSync: (() => void) | undefined;

    const cleanup = () => {
      if (aborted) return;
      aborted = true;
      windupTimer?.remove(false);
      holdTimer?.remove(false);
      if (postSync) scene.events.off(Phaser.Scenes.Events.POST_UPDATE, postSync);
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      scene.registerSpecialAbort(isPlayer, null);
      try { ring?.destroy(); } catch {}
      try { beamImg?.destroy(); } catch {}
      try { beamGfx?.destroy(); } catch {}
      try { impactImg?.destroy(); } catch {}
      if (attacker.active) attacker.setRotation(0);
    };
    scene.registerSpecialAbort(isPlayer, cleanup);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);

    // Open hollow vertical runic ring right in front of the aiming palm during windup
    const palmStart = this.handSocket(attacker, [134, 76]);
    if (hasVfx) {
      ring = scene.add
        .image(palmStart.x + facing * 14, palmStart.y, vfxKey, DOOM_POWER_FRAMES.runicRing)
        .setName(isGod ? "doom-god-beam-ring" : "doom-beam-ring")
        .setDepth(attacker.depth + 4)
        .setFlipX(facing < 0)
        .setScale(0.22)
        .setAlpha(0.2);
      scene.tweens.add({
        targets: ring,
        scale: 0.56,
        alpha: 0.96,
        duration: 190,
        ease: "Cubic.Out",
      });
    }

    windupTimer = scene.time.delayedCall(200, () => {
      if (aborted || !this.isAlive(scene, attacker)) {
        cleanup();
        return;
      }
      const origin = this.handSocket(attacker, [136, 76]);
      const defEnv = arenaFighterEnvelope(defender);
      const traj = computeProjectileTrajectory(origin.x + facing * 10, origin.y, facing, defEnv, {
        isAirborne: airborne,
        maxDistance: DOOM_LIMITS.specialRange,
        groundY: scene.arenaGroundY(),
        stopAtWall: true,
      });

      if (traj.isDiagonal) attacker.setRotation(traj.bodyTiltRad);

      const beamAngle = spriteAngleForDirection(traj.dx, traj.dy, facing < 0);
      if (ring?.active) {
        ring.setPosition(traj.originX, traj.originY).setRotation(beamAngle);
      }

      // Compute exact end clamped inside arena walls & ground (locked at fire time!)
      let endX = traj.originX;
      let endY = traj.originY;
      let dist = 0;
      const step = 12;
      let hit = false;
      let hitX = traj.originX;
      let hitY = traj.originY;

      while (dist < traj.distance) {
        const nextDist = Math.min(traj.distance, dist + step);
        const nx = Phaser.Math.Clamp(traj.originX + traj.dx * nextDist, ARENA_WALL_LEFT, ARENA_WALL_RIGHT);
        const ny = Math.min(scene.arenaGroundY() - 6, traj.originY + traj.dy * nextDist);
        if (!hit && defender.active) {
          const check = sweptCircleHitsEnvelope(endX, endY, nx, ny, 24, arenaFighterEnvelope(defender));
          if (check.hit) {
            hit = true;
            hitX = check.impactX;
            hitY = check.impactY;
            endX = check.impactX;
            endY = check.impactY;
            dist = Math.hypot(endX - traj.originX, endY - traj.originY);
            break;
          }
        }
        endX = nx;
        endY = ny;
        dist = nextDist;
        if (ny >= scene.arenaGroundY() - 7 || nx <= ARENA_WALL_LEFT + 1 || nx >= ARENA_WALL_RIGHT - 1) break;
      }

      const debugEntry = {
        ...traj,
        endX,
        endY,
        hitApplied: hit,
        moveTag: isGod ? "doom_god_beam_50" : "doom_beam_50",
        ...(hit ? { impactX: hitX, impactY: hitY } : {}),
      };
      if (scene.effects?.lastProjectileBySide) {
        scene.effects.lastProjectileBySide[isPlayer ? 0 : 1] = debugEntry;
      }

      const beamLen = Math.max(24, dist);
      const midX = (traj.originX + endX) * 0.5;
      const midY = (traj.originY + endY) * 0.5;

      beamGfx = scene.add
        .graphics()
        .setDepth(attacker.depth + 3.8)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setName(isGod ? "doom-god-beam-core" : "doom-beam-core");
      beamGfx.lineStyle(isGod ? 22 : 18, primary, 0.52).lineBetween(traj.originX, traj.originY, endX, endY);
      beamGfx.lineStyle(isGod ? 10 : 8, 0xffffff, 0.94).lineBetween(traj.originX, traj.originY, endX, endY);
      beamGfx.lineStyle(3, accent, 0.85).lineBetween(traj.originX, traj.originY, endX, endY);

      if (hasVfx) {
        beamImg = scene.add
          .image(midX, midY, vfxKey, DOOM_POWER_FRAMES.beamCore)
          .setOrigin(0.5, 0.5)
          .setFlipX(facing < 0)
          .setRotation(beamAngle)
          .setDisplaySize(beamLen, isGod ? 66 : 58)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(attacker.depth + 4.2)
          .setAlpha(0.95)
          .setName(isGod ? "doom-god-beam-vfx" : "doom-beam-vfx");

        impactImg = scene.add
          .image(endX, endY, vfxKey, DOOM_POWER_FRAMES.arcaneImpact)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(attacker.depth + 5)
          .setScale(hit ? 0.68 : 0.44)
          .setName("doom-beam-impact");
        scene.tweens.add({ targets: impactImg, scale: hit ? 1.15 : 0.72, alpha: 0, duration: 380, ease: "Cubic.Out" });
      }

      if (hit && authoritative) {
        scene.takeRangedDamage(!isPlayer, totalDmg);
        scene.effects?.createImpactEffect(hitX, hitY, primary, "beam", totalDmg);
      }
      scene.battleCamera?.shake(150, 0.0042);
      scene.soundManager?.playExplosion?.(false);

      // Keep ring anchored to Doom's hand during recovery frame
      postSync = () => {
        if (aborted || !ring?.active) return;
        ring.setPosition(traj.originX, traj.originY);
      };
      scene.events.on(Phaser.Scenes.Events.POST_UPDATE, postSync);

      holdTimer = scene.time.delayedCall(380, () => {
        if (aborted) return;
        if (beamImg?.active) scene.tweens.add({ targets: beamImg, alpha: 0, duration: 150 });
        if (beamGfx?.active) scene.tweens.add({ targets: beamGfx, alpha: 0, duration: 150 });
        if (ring?.active) scene.tweens.add({ targets: ring, scale: 0.12, alpha: 0, duration: 160 });
        scene.time.delayedCall(170, () => {
          if (aborted) return;
          cleanup();
          if (scene.scene.isActive() && !scene.isBattleOver) {
            scene.onSpecialComplete(isPlayer);
          }
        });
      });
    });

    return null as any;
  }

  /**
   * 100 KI (ground_only):
   * - Base: Domínio Arcano (perspective emerald-gold ground runic seal + rupture)
   * - God Emperor: Julgamento do Deus Imperador (subtle sky veil, aligned white-gold cosmic rings, vertical column)
   */
  performSuper(params: AttackParams): AttackResult {
    const scene = params.scene as BattleScene;
    const { attacker, defender, isPlayer, transformLevel } = params;
    const isGod = transformLevel > 0;
    const facing: 1 | -1 = defender.x < attacker.x ? -1 : 1;
    attacker.setFlipX(facing < 0);

    const vfxKey = doomPowersTexture(transformLevel);
    const hasVfx = scene.textures.exists(vfxKey);
    const groundY = scene.arenaGroundY();
    const primary = isGod ? 0xfef3c7 : 0x10b981;
    const authoritative = this.isAuthoritative(scene, isPlayer);
    const radius = isGod ? DOOM_LIMITS.godColumnRadius : DOOM_LIMITS.baseSealRadius;
    const area = computeDoomAreaStrikeBox(
      attacker.x,
      defender.x,
      facing,
      groundY,
      DOOM_LIMITS.superMaxRange,
      radius,
      ARENA_WALL_LEFT + 30,
      ARENA_WALL_RIGHT - 30,
    );
    const dmg = Math.floor(
      (isGod ? DOOM_LIMITS.superGodDamage : DOOM_LIMITS.superBaseDamage) *
        scene.getDamageMultiplier(transformLevel),
    );

    const domainAnim = scene.getAnimKey(this.key, transformLevel, "domain");
    if (scene.anims.exists(domainAnim)) attacker.play({ key: domainAnim, repeat: 0 });

    let aborted = false;
    let windupTimer: Phaser.Time.TimerEvent | undefined;
    let doneTimer: Phaser.Time.TimerEvent | undefined;
    let veil: Phaser.GameObjects.Rectangle | undefined;
    let seal: Phaser.GameObjects.Image | undefined;
    let column: Phaser.GameObjects.Image | undefined;
    let skyRing: Phaser.GameObjects.Image | undefined;
    let burst: Phaser.GameObjects.Image | undefined;
    const extraObjs: Phaser.GameObjects.GameObject[] = [];

    const cleanup = () => {
      if (aborted) return;
      aborted = true;
      windupTimer?.remove(false);
      doneTimer?.remove(false);
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      scene.registerSpecialAbort(isPlayer, null);
      try { veil?.destroy(); } catch {}
      try { seal?.destroy(); } catch {}
      try { column?.destroy(); } catch {}
      try { skyRing?.destroy(); } catch {}
      try { burst?.destroy(); } catch {}
      for (const o of extraObjs) {
        try { if (o.active) o.destroy(); } catch {}
      }
      extraObjs.length = 0;
      if (attacker.active) attacker.setRotation(0);
    };
    scene.registerSpecialAbort(isPlayer, cleanup);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);

    // Oversized scrollFactor(0) veil so shake/zoom never shows black border strips & HUD stays bright
    const cam = scene.cameras.main;
    veil = scene.add
      .rectangle(cam.width * 0.5, cam.height * 0.5, cam.width * 2.5, cam.height * 2.5, isGod ? 0x0d111d : 0x031711, 1)
      .setScrollFactor(0)
      .setDepth(attacker.depth - 0.15)
      .setAlpha(0)
      .setName(isGod ? "doom-god-super-veil" : "doom-super-veil");
    scene.tweens.add({ targets: veil, alpha: isGod ? 0.36 : 0.24, duration: 240, ease: "Sine.Out" });

    // Locked perspective ground seal (or cosmic target circle) clearly signaling the exact strike radius!
    if (hasVfx) {
      seal = scene.add
        .image(area.centerX, groundY + 4, vfxKey, DOOM_POWER_FRAMES.groundSeal)
        .setOrigin(0.5, 0.72)
        .setDepth(2.5)
        .setDisplaySize(area.radius * 2.1, 66)
        .setAlpha(0.2)
        .setName(isGod ? "doom-god-ground-seal" : "doom-ground-seal");
      scene.tweens.add({
        targets: seal,
        alpha: 0.96,
        duration: 280,
        ease: "Cubic.Out",
      });

      if (isGod) {
        skyRing = scene.add
          .image(area.centerX, groundY - 290, vfxKey, DOOM_POWER_FRAMES.groundSeal)
          .setOrigin(0.5, 0.5)
          .setDepth(attacker.depth + 4)
          .setDisplaySize(area.radius * 1.9, 54)
          .setAlpha(0)
          .setName("doom-god-sky-ring");
        scene.tweens.add({ targets: skyRing, alpha: 0.95, scaleX: 1.05, duration: 260, ease: "Cubic.Out" });
      }
    }

    windupTimer = scene.time.delayedCall(340, () => {
      if (aborted || !this.isAlive(scene, attacker)) {
        cleanup();
        return;
      }

      if (hasVfx) {
        if (isGod) {
          column = scene.add
            .image(area.centerX, groundY + 8, vfxKey, DOOM_POWER_FRAMES.cosmicColumn)
            .setOrigin(0.5, 0.98)
            .setDepth(attacker.depth + 5)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDisplaySize(area.radius * 1.9, 380)
            .setAlpha(0.98)
            .setName("doom-god-cosmic-column");
          scene.tweens.add({
            targets: column,
            alpha: 0,
            scaleX: 0.72,
            duration: 580,
            ease: "Cubic.Out",
          });
        } else {
          burst = scene.add
            .image(area.centerX, groundY - 40, vfxKey, DOOM_POWER_FRAMES.arcaneImpact)
            .setOrigin(0.5, 0.6)
            .setDepth(attacker.depth + 5)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setScale(0.7)
            .setAlpha(0.98)
            .setName("doom-domain-burst");
          scene.tweens.add({
            targets: burst,
            scale: 1.85,
            y: groundY - 82,
            alpha: 0,
            duration: 500,
            ease: "Cubic.Out",
          });
        }

        // Stylized ascending energy shards within the signaled area
        for (let i = 0; i < 6; i++) {
          const sx = area.centerX + (i - 2.5) * 32;
          const p = scene.add
            .circle(sx, groundY - 12, i % 2 === 0 ? 4 : 3, primary, 0.9)
            .setDepth(attacker.depth + 5.5)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setName("doom-super-shard");
          extraObjs.push(p);
          scene.tweens.add({
            targets: p,
            y: groundY - 135 - (i % 3) * 38,
            alpha: 0,
            scale: 0.25,
            duration: 480,
            ease: "Sine.Out",
          });
        }
      }

      // Single authoritative area hit (no homing, respects dodge/guard/parry!)
      const defEnv = arenaFighterEnvelope(defender);
      const hitInside = defender.active && isTargetInsideDoomArea(defEnv, area);
      if (hitInside && authoritative) {
        scene.takeDamage(!isPlayer, dmg, false, true, undefined, "power", () => {
          scene.effects?.createImpactEffect(area.centerX, groundY - 76, primary, "super", dmg);
        });
      }
      scene.battleCamera?.shake(180, 0.0056);
      scene.soundManager?.playExplosion?.(true);

      if (veil?.active) scene.tweens.add({ targets: veil, alpha: 0, delay: 240, duration: 280, ease: "Sine.In" });
      if (seal?.active) scene.tweens.add({ targets: seal, alpha: 0, delay: 260, duration: 260, ease: "Sine.In" });
      if (skyRing?.active) scene.tweens.add({ targets: skyRing, alpha: 0, delay: 200, duration: 260 });

      doneTimer = scene.time.delayedCall(620, () => {
        if (aborted) return;
        cleanup();
        if (scene.scene.isActive() && !scene.isBattleOver) {
          scene.onSpecialComplete(isPlayer);
        }
      });
    });

    return null as any;
  }
}
