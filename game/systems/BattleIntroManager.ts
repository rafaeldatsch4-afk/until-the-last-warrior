import type BattleScene from "../scenes/BattleScene";
import { arenaFighterEnvelope } from "../battle/FighterFootprint";
import {
  GHOSTRIDER_CINEMATIC_VFX,
  GHOSTRIDER_CINEMATIC_VFX_FRAMES,
  GHOSTRIDER_HELLCYCLE,
  GHOSTRIDER_HELLFIRE_VFX,
  GHOSTRIDER_VFX_FRAMES,
  computeIntroBikeTrajectory,
} from "../utils/GhostRiderTechniques";
import {
  DOOM_LIMITS,
  DOOM_POWER_FRAMES,
  DOOM_POWERS_VFX,
  resolveDoomPortalSteps,
} from "../utils/DoomTechniques";
import { getAttackSocket } from "../sprites/CombatPoses";

export type IntroPhase = "idle" | "playing" | "skipped" | "finished";

export interface CharacterIntroSpec {
  durationMs: number;
  rideEndMs: number;
  brakeEndMs: number;
  steerEndMs: number;
  dismountMidMs: number;
  dismountEndMs: number;
  snapEndMs: number;
  skipUnlockMs: number;
  entryOffsetX: number;
  kind?: "bike" | "portal";
}

export const CHARACTER_INTROS: Readonly<Record<string, CharacterIntroSpec>> = {
  ghostrider: {
    durationMs: 3850,
    rideEndMs: 950,
    brakeEndMs: 1300,
    steerEndMs: 1580,
    dismountMidMs: 1850,
    dismountEndMs: 2120,
    snapEndMs: 2520,
    skipUnlockMs: 250,
    entryOffsetX: 430,
    kind: "bike",
  },
  doom: {
    durationMs: DOOM_LIMITS.portalDurationMs,
    rideEndMs: 580,
    brakeEndMs: 900,
    steerEndMs: 1200,
    dismountMidMs: 1550,
    dismountEndMs: 1920,
    snapEndMs: 2300,
    skipUnlockMs: DOOM_LIMITS.portalSkipUnlockMs,
    entryOffsetX: 74,
    kind: "portal",
  },
};

export const GHOSTRIDER_BIKE_SCALE = 2.25;

export const HELLCYCLE_FRAMES = {
  orangeRideA: 0,
  orangeRideB: 1,
  orangeBrake: 2,
  footDown: 3,
  blueRideA: 4,
  blueRideB: 5,
  legOff: 6,
  stepClear: 7,
  emptyParked: 8,
  emptyVanish: 9,
  steerTurn: 10,
  emptyAccelA: 11,
  emptyAccelB: 12,
  emptyLeap: 13,
  emptyLand: 14,
} as const;

export function hasCustomIntro(fighterKey: string | undefined | null): boolean {
  if (!fighterKey) return false;
  return Object.hasOwn(CHARACTER_INTROS, fighterKey.toLowerCase());
}

export function getIntroSpec(fighterKey: string | undefined | null): CharacterIntroSpec | null {
  if (!fighterKey) return null;
  const key = fighterKey.toLowerCase();
  return Object.hasOwn(CHARACTER_INTROS, key) ? CHARACTER_INTROS[key] : null;
}

export function shouldPlayBattleIntro(p1Key: string | undefined | null, p2Key: string | undefined | null): boolean {
  return hasCustomIntro(p1Key) || hasCustomIntro(p2Key);
}

export function canSkipIntro(phase: IntroPhase, elapsedMs: number, skipUnlockMs = 250): boolean {
  return phase === "playing" && elapsedMs >= skipUnlockMs;
}

type IntroStage = "ride" | "brake" | "steer" | "dismount1" | "dismount2" | "snap" | "bike_launch" | "portal" | "done";

interface RiderActor {
  kind: "bike" | "portal";
  isPlayer: boolean;
  sprite: Phaser.GameObjects.Sprite;
  opponent: Phaser.GameObjects.Sprite;
  startX: number;
  startY: number;
  dir: 1 | -1;
  bike: Phaser.GameObjects.Image;
  bikeShadow?: Phaser.GameObjects.Ellipse;
  trailTimer: number;
  stage: IntroStage;
  spec: CharacterIntroSpec;
  snapped: boolean;
  launchDelayMs: number;
  extraArcHeight: number;
  trajectory?: ReturnType<typeof computeIntroBikeTrajectory>;
  landCompleteHandler?: (anim: Phaser.Animations.Animation) => void;
}

/**
 * Reusable optional battle intro runner.
 * Only fighters registered in CHARACTER_INTROS trigger a cinematic entrance;
 * all existing characters keep the exact legacy FIGHT START! flow.
 */
export class BattleIntroRunner {
  public phase: IntroPhase = "idle";
  private elapsedMs = 0;
  private actors: RiderActor[] = [];
  private fxObjects: Phaser.GameObjects.GameObject[] = [];
  private skipHint?: Phaser.GameObjects.Text;
  private onComplete?: () => void;
  private keyListener?: (event: KeyboardEvent) => void;
  private pointerListener?: () => void;
  private maxDurationMs = 3850;
  private destroyed = false;

  constructor(private readonly scene: BattleScene) {}

  private getShadow(isPlayer: boolean): Phaser.GameObjects.Ellipse | undefined {
    return isPlayer ? this.scene.p1Shadow : this.scene.p2Shadow;
  }

  private syncShadow(actor: RiderActor, mode: "hidden" | "bike" | "fighter", x?: number): void {
    const shadow = this.getShadow(actor.isPlayer);
    if (!shadow || !shadow.active) return;
    if (mode === "hidden") {
      shadow.setVisible(false);
      return;
    }
    const groundY = this.scene.arenaGroundY();
    if (mode === "bike") {
      shadow
        .setVisible(true)
        .setPosition(x ?? actor.bike.x, groundY)
        .setScale(1.55, 1.0)
        .setAlpha(0.42);
    } else {
      shadow
        .setVisible(true)
        .setPosition(x ?? actor.startX, groundY)
        .setScale(1, 1)
        .setAlpha(0.5);
    }
  }

  private viewportEdges(): { left: number; right: number } {
    const cam = this.scene.cameras?.main;
    if (!cam) return { left: -80, right: 1040 };
    const halfW = cam.width / (2 * (cam.zoom || 1));
    const cx = cam.scrollX + cam.width / 2;
    return { left: cx - halfW, right: cx + halfW };
  }

  private isBikeOnStage(bikeX: number): boolean {
    const { left, right } = this.viewportEdges();
    return bikeX >= left - 40 && bikeX <= right + 40;
  }

  private clearLandHandler(actor: RiderActor): void {
    if (actor.landCompleteHandler) {
      try {
        actor.sprite.off("animationcomplete", actor.landCompleteHandler);
      } catch {}
      actor.landCompleteHandler = undefined;
    }
  }

  private isLowPerf(): boolean {
    return Boolean(this.scene.gameState?.settings?.lowPerformanceMode);
  }

  public start(
    p1Key: string,
    p2Key: string,
    onComplete: () => void,
    emitSkip?: () => void,
  ): boolean {
    if (this.phase === "playing" || !shouldPlayBattleIntro(p1Key, p2Key)) return false;
    this.phase = "playing";
    this.elapsedMs = 0;
    this.onComplete = onComplete;

    const specs: Array<{ isPlayer: boolean; key: string; spec: CharacterIntroSpec }> = [];
    const s1 = getIntroSpec(p1Key);
    const s2 = getIntroSpec(p2Key);
    if (s1) specs.push({ isPlayer: true, key: p1Key.toLowerCase(), spec: s1 });
    if (s2) specs.push({ isPlayer: false, key: p2Key.toLowerCase(), spec: s2 });
    const isMirror = specs.length > 1 && specs.every((s) => s.spec.kind !== "portal");
    this.maxDurationMs = Math.max(...specs.map((s) => s.spec.durationMs)) + (isMirror ? 160 : 0);

    const groundY = this.scene.arenaGroundY();
    for (const entry of specs) {
      const sprite = entry.isPlayer ? this.scene.player : this.scene.enemy;
      const opponent = entry.isPlayer ? this.scene.enemy : this.scene.player;
      const startX = entry.isPlayer ? this.scene.p1StartPos.x : this.scene.p2StartPos.x;
      const startY = entry.isPlayer ? this.scene.p1StartPos.y : this.scene.p2StartPos.y;
      const dir: 1 | -1 = entry.isPlayer ? 1 : -1;

      if (entry.spec.kind === "portal") {
        const portalX = startX - dir * entry.spec.entryOffsetX;
        const hasVfx = this.scene.textures.exists(DOOM_POWERS_VFX);
        const portalImg = this.scene.add
          .image(portalX, groundY + 4, hasVfx ? DOOM_POWERS_VFX : "__WHITE", DOOM_POWER_FRAMES.portalOpen)
          .setOrigin(0.5, 0.96)
          .setFlipX(dir < 0)
          .setScale(hasVfx ? 1.55 : 0.01, hasVfx ? 1.85 : 0.01)
          .setAlpha(0)
          .setDepth(sprite.depth - 0.5)
          .setName(entry.isPlayer ? "doom-intro-portal-p1" : "doom-intro-portal-p2");
        this.fxObjects.push(portalImg);
        sprite.setPosition(portalX, startY).setFlipX(dir < 0).setRotation(0).setAlpha(0).setVisible(true);
        const actor: RiderActor = {
          kind: "portal",
          isPlayer: entry.isPlayer,
          sprite,
          opponent,
          startX,
          startY,
          dir,
          bike: portalImg,
          trailTimer: 0,
          stage: "portal",
          spec: entry.spec,
          snapped: false,
          launchDelayMs: 0,
          extraArcHeight: 0,
        };
        this.syncShadow(actor, "hidden");
        this.actors.push(actor);
        continue;
      }

      const spawnX = startX - dir * entry.spec.entryOffsetX;

      sprite.setPosition(startX, startY).setFlipX(dir < 0).setRotation(0).setVisible(false);

      const bikeKey = this.scene.textures.exists(GHOSTRIDER_HELLCYCLE) ? GHOSTRIDER_HELLCYCLE : sprite.texture.key;
      const bike = this.scene.add
        .image(spawnX, groundY + 4, bikeKey, HELLCYCLE_FRAMES.orangeRideA)
        .setOrigin(0.5, 0.96)
        .setFlipX(dir < 0)
        .setScale(bikeKey === GHOSTRIDER_HELLCYCLE ? GHOSTRIDER_BIKE_SCALE : 2.25)
        .setDepth(sprite.depth + 2)
        .setName(entry.isPlayer ? "ghostrider-intro-bike-p1" : "ghostrider-intro-bike-p2");
      this.fxObjects.push(bike);

      const actor: RiderActor = {
        kind: "bike",
        isPlayer: entry.isPlayer,
        sprite,
        opponent,
        startX,
        startY,
        dir,
        bike,
        trailTimer: 0,
        stage: "ride",
        spec: entry.spec,
        snapped: false,
        launchDelayMs: isMirror && !entry.isPlayer ? 160 : 0,
        extraArcHeight: isMirror && !entry.isPlayer ? 48 : 0,
      };
      // Hide fighter shadow on Frame 1 so zero empty oval appears before the bike enters.
      this.syncShadow(actor, "hidden");
      this.actors.push(actor);
    }

    const camW = this.scene.cameras.main.width;
    const camH = this.scene.cameras.main.height;
    this.skipHint = this.scene.add
      .text(camW * 0.5, camH - 28, "ESPAÇO / TOQUE PARA PULAR", {
        fontFamily: "system-ui, -apple-system, sans-serif",
        fontSize: "13px",
        fontStyle: "bold",
        color: "#fde68a",
        stroke: "#090d16",
        strokeThickness: 4,
      })
      .setOrigin(0.5, 0.5)
      .setScrollFactor(0)
      .setDepth(45)
      .setAlpha(0.9)
      .setName("intro-skip-hint");

    this.keyListener = (ev: KeyboardEvent) => {
      if (this.phase !== "playing" || !canSkipIntro(this.phase, this.elapsedMs)) return;
      if (ev.code === "Space" || ev.code === "Enter" || ev.code === "Escape") {
        emitSkip?.();
        this.finish(true);
      }
    };
    this.pointerListener = () => {
      if (this.phase !== "playing" || !canSkipIntro(this.phase, this.elapsedMs)) return;
      emitSkip?.();
      this.finish(true);
    };
    this.scene.input.keyboard?.on("keydown", this.keyListener);
    this.scene.input.on("pointerdown", this.pointerListener);
    return true;
  }

  public update(deltaMs: number): void {
    if (this.phase !== "playing" || this.destroyed) return;
    const dt = Math.max(0, Math.min(80, deltaMs));
    this.elapsedMs += dt;
    const groundY = this.scene.arenaGroundY();
    const hasVfx = this.scene.textures.exists(GHOSTRIDER_HELLFIRE_VFX);
    const trailCadence = this.isLowPerf() ? 115 : 60;

    for (const actor of this.actors) {
      const s = actor.spec;
      const t = this.elapsedMs;

      if (actor.kind === "portal") {
        const progress = Math.min(1, t / Math.max(1, s.durationMs));
        const sample = resolveDoomPortalSteps(actor.startX, actor.dir, progress);
        const hasDoomVfx = actor.bike.texture.key === DOOM_POWERS_VFX;
        actor.bike.setAlpha(hasDoomVfx ? sample.portalAlpha : 0).setVisible(sample.portalAlpha > 0.02);
        if (hasDoomVfx) actor.bike.setFrame(sample.portalFrame);

        const bodyAlpha = progress < 0.14 ? 0 : Math.min(1, (progress - 0.14) / 0.16);
        actor.sprite
          .setPosition(sample.x, actor.startY)
          .setFlipX(actor.dir < 0)
          .setRotation(0)
          .setAlpha(bodyAlpha)
          .setVisible(bodyAlpha > 0.02);

        if (bodyAlpha > 0.3) this.syncShadow(actor, "fighter", sample.x);
        else this.syncShadow(actor, "hidden");

        const data = actor.isPlayer ? this.scene.playerData : this.scene.enemyData;
        if (sample.walkActive) {
          const walkAnim = this.scene.getAnimKey(data.key, 0, "walk");
          if (this.scene.anims.exists(walkAnim) && actor.sprite.anims?.currentAnim?.key !== walkAnim) {
            actor.sprite.play(walkAnim, true);
          }
        } else {
          const idleAnim = this.scene.getAnimKey(data.key, 0, "idle");
          if (this.scene.anims.exists(idleAnim) && actor.sprite.anims?.currentAnim?.key !== idleAnim) {
            actor.sprite.play(idleAnim, true);
          }
        }

        if (sample.finished) {
          actor.stage = "done";
          actor.bike.setVisible(false);
        }
        continue;
      }

      const isHellcycle = actor.bike.texture.key === GHOSTRIDER_HELLCYCLE;

      if (t < s.rideEndMs) {
        const u = t / s.rideEndMs;
        const ease = 1 - Math.pow(1 - u, 1.35);
        const targetX = actor.startX - actor.dir * 86;
        const spawnX = actor.startX - actor.dir * s.entryOffsetX;
        const x = spawnX + (targetX - spawnX) * ease;
        const bob = Math.sin(t * 0.048) * 2.0;
        actor.bike.setPosition(x, groundY + 4 + bob).setRotation(0);
        if (isHellcycle) {
          actor.bike.setFrame(Math.floor(t / 80) % 2 === 0 ? HELLCYCLE_FRAMES.orangeRideA : HELLCYCLE_FRAMES.orangeRideB);
        }
        this.syncShadow(actor, this.isBikeOnStage(x) ? "bike" : "hidden", x);
        actor.trailTimer += dt;
        if (hasVfx && actor.trailTimer >= trailCadence) {
          actor.trailTimer = 0;
          this.spawnFireTrail(x - actor.dir * 62, groundY - 6, actor.dir);
        }
      } else if (t < s.brakeEndMs) {
        if (actor.stage === "ride") {
          actor.stage = "brake";
          if (isHellcycle) actor.bike.setFrame(HELLCYCLE_FRAMES.orangeBrake);
          this.scene.battleCamera?.shake(140, 0.0036);
          this.scene.soundManager?.playStep?.();
        }
        const u = (t - s.rideEndMs) / (s.brakeEndMs - s.rideEndMs);
        const ease = 1 - Math.pow(1 - u, 3);
        const brakeStart = actor.startX - actor.dir * 86;
        const x = brakeStart + (actor.startX - brakeStart) * ease;
        actor.bike.setPosition(x, groundY + 5).setRotation(actor.dir * 0.03 * (1 - u));
        this.syncShadow(actor, "bike", x);
        actor.trailTimer += dt;
        if (hasVfx && actor.trailTimer >= trailCadence) {
          actor.trailTimer = 0;
          this.spawnFireTrail(x - actor.dir * 48, groundY - 5, actor.dir, 1.08);
        }
      } else if (t < s.steerEndMs) {
        if (actor.stage !== "steer") {
          actor.stage = "steer";
          if (isHellcycle) actor.bike.setFrame(HELLCYCLE_FRAMES.steerTurn);
          this.scene.soundManager?.playStep?.();
        }
        // Visible handlebar turn & front-suspension weight dip before stepping off
        const u = (t - s.brakeEndMs) / (s.steerEndMs - s.brakeEndMs);
        const dip = Math.sin(u * Math.PI) * 3.0;
        actor.bike.setPosition(actor.startX, groundY + 4 + dip).setRotation(actor.dir * 0.055 * Math.sin(u * Math.PI));
        this.syncShadow(actor, "bike", actor.startX);
      } else if (t < s.dismountMidMs) {
        if (actor.stage !== "dismount1") {
          actor.stage = "dismount1";
          actor.bike.setPosition(actor.startX, groundY + 4).setRotation(0);
          if (isHellcycle) actor.bike.setFrame(HELLCYCLE_FRAMES.legOff);
          actor.sprite.setPosition(actor.startX, actor.startY).setFlipX(actor.dir < 0).setVisible(false);
          this.syncShadow(actor, "bike", actor.startX);
        }
      } else if (t < s.dismountEndMs) {
        if (actor.stage !== "dismount2") {
          actor.stage = "dismount2";
          actor.bike.setPosition(actor.startX, groundY + 4).setRotation(0);
          if (isHellcycle) actor.bike.setFrame(HELLCYCLE_FRAMES.stepClear);
          actor.sprite.setPosition(actor.startX, actor.startY).setFlipX(actor.dir < 0).setVisible(false);
          this.syncShadow(actor, "bike", actor.startX);
        }
      } else if (t < s.snapEndMs) {
        if (actor.stage !== "snap") {
          actor.stage = "snap";
          const parkX = actor.startX - actor.dir * 16;
          actor.bike
            .setPosition(parkX, groundY + 4)
            .setRotation(0)
            .setDepth(actor.sprite.depth - 0.25);
          if (isHellcycle) actor.bike.setFrame(HELLCYCLE_FRAMES.emptyParked);

          if (!actor.bikeShadow) {
            actor.bikeShadow = this.scene.add
              .ellipse(parkX, groundY + 1, 170, 14, 0x000000, 0.38)
              .setDepth(actor.sprite.depth - 0.35)
              .setName(actor.isPlayer ? "ghostrider-intro-bike-shadow-p1" : "ghostrider-intro-bike-shadow-p2");
            this.fxObjects.push(actor.bikeShadow);
          }

          // Reveal Ghost Rider standing beside the empty parked Hellcycle (zero double rider!)
          actor.sprite.setPosition(actor.startX, actor.startY).setFlipX(actor.dir < 0).setRotation(0).setVisible(true);
          this.syncShadow(actor, "fighter", actor.startX);

          const data = actor.isPlayer ? this.scene.playerData : this.scene.enemyData;
          const snapAnim = this.scene.getAnimKey(data.key, 0, "snap");
          const idleAnim = this.scene.getAnimKey(data.key, 0, "idle");
          this.clearLandHandler(actor);
          if (this.scene.anims.exists(snapAnim)) {
            actor.landCompleteHandler = (anim: Phaser.Animations.Animation) => {
              if (this.destroyed || this.phase !== "playing" || anim?.key !== snapAnim || !actor.sprite.active) return;
              this.clearLandHandler(actor);
              if (this.scene.anims.exists(idleAnim)) actor.sprite.play(idleAnim, true);
            };
            actor.sprite.on("animationcomplete", actor.landCompleteHandler);
            actor.sprite.play(snapAnim, true);
          } else if (this.scene.anims.exists(idleAnim)) {
            actor.sprite.play(idleAnim, true);
          }
        }

        // Crisp spark at raised fingers right on snap-2 (~220ms into snap phase)
        const snapLocalT = t - s.dismountEndMs;
        if (!actor.snapped && snapLocalT >= 195) {
          actor.snapped = true;
          this.spawnSnapSpark(actor);
          this.scene.soundManager?.playClash?.();
        }
      } else if (t < s.durationMs + actor.launchDelayMs) {
        const launchStart = s.snapEndMs + actor.launchDelayMs;
        if (t < launchStart) {
          // Mirror match stagger hold for P2 so the two bikes cross cleanly
          continue;
        }
        if (actor.stage !== "bike_launch") {
          actor.stage = "bike_launch";
          if (!actor.snapped) {
            actor.snapped = true;
            this.spawnSnapSpark(actor);
          }
          const parkX = actor.startX - actor.dir * 16;
          const oppEnv = actor.opponent?.active
            ? arenaFighterEnvelope(actor.opponent)
            : { left: actor.startX + actor.dir * 320, right: actor.startX + actor.dir * 390, top: groundY - 190, bottom: groundY };
          const edges = this.viewportEdges();
          const exitX = actor.dir > 0 ? Math.max(edges.right + 280, oppEnv.right + 420) : Math.min(edges.left - 280, oppEnv.left - 420);
          actor.trajectory = computeIntroBikeTrajectory({
            startX: parkX,
            dir: actor.dir,
            groundY,
            opponentLeft: oppEnv.left,
            opponentRight: oppEnv.right,
            opponentTop: oppEnv.top,
            exitX,
            extraArcHeight: actor.extraArcHeight,
          });
          actor.bike.setDepth(actor.sprite.depth + 2.5);
          this.scene.battleCamera?.shake(120, 0.003);
          this.scene.soundManager?.playTransform?.(0);
        }

        const totalLaunchMs = Math.max(1, s.durationMs - s.snapEndMs);
        const progress = Math.min(1, (t - launchStart) / totalLaunchMs);
        const traj = actor.trajectory!;
        const sample = traj.sample(progress);
        actor.bike.setPosition(sample.x, sample.y + 4).setRotation(sample.angleRad);

        if (isHellcycle) {
          if (sample.phase === "jump") {
            actor.bike.setFrame(HELLCYCLE_FRAMES.emptyLeap);
          } else if (sample.phase === "land_exit" && progress < 0.88) {
            actor.bike.setFrame(Math.floor(t / 65) % 2 === 0 ? HELLCYCLE_FRAMES.emptyLand : HELLCYCLE_FRAMES.emptyAccelA);
          } else {
            actor.bike.setFrame(Math.floor(t / 65) % 2 === 0 ? HELLCYCLE_FRAMES.emptyAccelA : HELLCYCLE_FRAMES.emptyAccelB);
          }
        }

        if (actor.bikeShadow?.active) {
          const fade = Math.max(0.12, 0.42 - sample.altitude / 520);
          const sx = Math.max(0.45, 1 - sample.altitude / 480);
          actor.bikeShadow.setPosition(sample.x, groundY + 1).setScale(sx, 1).setAlpha(fade);
        }

        actor.trailTimer += dt;
        if (hasVfx && actor.trailTimer >= trailCadence) {
          actor.trailTimer = 0;
          if (sample.altitude > 18) {
            // Wheel flame burst in mid-air behind the empty bike
            this.spawnAirEmber(sample.x - actor.dir * 58, sample.y - 12, actor.dir);
          } else {
            this.spawnFireTrail(sample.x - actor.dir * 58, groundY - 6, actor.dir, 1.05);
          }
        }

        if (progress >= 1) {
          actor.stage = "done";
          actor.bike.setVisible(false);
          if (actor.bikeShadow?.active) actor.bikeShadow.setVisible(false);
        }
      } else {
        actor.stage = "done";
        actor.bike.setVisible(false);
        if (actor.bikeShadow?.active) actor.bikeShadow.setVisible(false);
      }
    }

    if (this.elapsedMs >= this.maxDurationMs) {
      this.finish(false);
    }
  }

  private spawnSnapSpark(actor: RiderActor): void {
    const texKey = this.scene.textures.exists(GHOSTRIDER_CINEMATIC_VFX)
      ? GHOSTRIDER_CINEMATIC_VFX
      : this.scene.textures.exists(GHOSTRIDER_HELLFIRE_VFX)
        ? GHOSTRIDER_HELLFIRE_VFX
        : "";
    if (!texKey) return;
    const frame =
      texKey === GHOSTRIDER_CINEMATIC_VFX
        ? GHOSTRIDER_CINEMATIC_VFX_FRAMES.snapSpark
        : GHOSTRIDER_VFX_FRAMES.hitSpark;
    const hand = getAttackSocket(actor.sprite, [122, 72]);
    const spark = this.scene.add
      .image(hand.x, hand.y, texKey, frame)
      .setOrigin(0.5, 0.5)
      .setScale(0.32)
      .setDepth(actor.sprite.depth + 6)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(1)
      .setName(actor.isPlayer ? "ghostrider-intro-snap-spark-p1" : "ghostrider-intro-snap-spark-p2");
    this.fxObjects.push(spark);
    this.scene.tweens.add({
      targets: spark,
      scale: 0.78,
      alpha: 0,
      angle: actor.dir * 35,
      duration: 280,
      ease: "Cubic.Out",
      onComplete: () => spark.destroy(),
    });
  }

  private spawnAirEmber(x: number, y: number, dir: 1 | -1): void {
    if (!this.scene.textures.exists(GHOSTRIDER_HELLFIRE_VFX)) return;
    const ember = this.scene.add
      .image(x, y, GHOSTRIDER_HELLFIRE_VFX, GHOSTRIDER_VFX_FRAMES.flameBurst)
      .setOrigin(0.5, 0.5)
      .setFlipX(dir < 0)
      .setScale(0.45)
      .setDepth(3.5)
      .setAlpha(0.85)
      .setName("ghostrider-intro-air-ember");
    this.fxObjects.push(ember);
    this.scene.tweens.add({
      targets: ember,
      alpha: 0,
      scale: 0.18,
      y: y + 14,
      duration: 320,
      ease: "Sine.Out",
      onComplete: () => ember.destroy(),
    });
  }

  private spawnFireTrail(x: number, y: number, dir: 1 | -1, scale = 1.0): void {
    if (!this.scene.textures.exists(GHOSTRIDER_HELLFIRE_VFX)) return;
    const trail = this.scene.add
      .image(x, y, GHOSTRIDER_HELLFIRE_VFX, GHOSTRIDER_VFX_FRAMES.groundFireTrail)
      .setOrigin(0.5, 0.85)
      .setFlipX(dir < 0)
      .setScale(1.0 * scale, 0.85 * scale)
      .setDepth(1.5)
      .setAlpha(0.86)
      .setName("ghostrider-intro-trail");
    this.fxObjects.push(trail);
    this.scene.tweens.add({
      targets: trail,
      alpha: 0,
      scaleY: 0.35,
      duration: 460,
      ease: "Sine.Out",
      onComplete: () => trail.destroy(),
    });
  }

  public finish(skipped = false): void {
    if (this.phase !== "playing" && this.phase !== "idle") return;
    this.phase = skipped ? "skipped" : "finished";
    this.detachListeners();

    for (const actor of this.actors) {
      this.clearLandHandler(actor);
      actor.sprite
        .setPosition(actor.startX, actor.startY)
        .setFlipX(actor.dir < 0)
        .setRotation(0)
        .setAngle(0)
        .setAlpha(1)
        .setVisible(true);
      this.syncShadow(actor, "fighter", actor.startX);
      const data = actor.isPlayer ? this.scene.playerData : this.scene.enemyData;
      const idleAnim = this.scene.getAnimKey(data.key, 0, "idle");
      if (this.scene.anims.exists(idleAnim)) actor.sprite.play(idleAnim, true);
    }

    this.scene.battleCamera?.setCinematicFocus?.(null);
    this.clearFx();
    const cb = this.onComplete;
    this.onComplete = undefined;
    cb?.();
  }

  private detachListeners(): void {
    for (const actor of this.actors) {
      this.clearLandHandler(actor);
    }
    if (this.keyListener) {
      this.scene.input.keyboard?.off("keydown", this.keyListener);
      this.keyListener = undefined;
    }
    if (this.pointerListener) {
      this.scene.input.off("pointerdown", this.pointerListener);
      this.pointerListener = undefined;
    }
  }

  private clearFx(): void {
    if (this.skipHint?.active) this.skipHint.destroy();
    this.skipHint = undefined;
    for (const obj of this.fxObjects) {
      try {
        if (obj && obj.active) obj.destroy();
      } catch {}
    }
    this.fxObjects = [];
    this.actors = [];
  }

  public destroy(): void {
    this.destroyed = true;
    for (const actor of this.actors) {
      this.clearLandHandler(actor);
      this.syncShadow(actor, "fighter", actor.startX);
    }
    this.scene.battleCamera?.setCinematicFocus?.(null);
    this.detachListeners();
    this.clearFx();
    this.onComplete = undefined;
  }
}
