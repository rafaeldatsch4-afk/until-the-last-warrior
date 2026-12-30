import type Phaser from "phaser";
import type BattleScene from "../scenes/BattleScene";
import { GHOSTRIDER_HELLCYCLE, GHOSTRIDER_HELLFIRE_VFX, GHOSTRIDER_VFX_FRAMES } from "../utils/GhostRiderTechniques";

export type IntroPhase = "idle" | "playing" | "skipped" | "finished";

export interface CharacterIntroSpec {
  durationMs: number;
  rideEndMs: number;
  brakeEndMs: number;
  dismountEndMs: number;
  skipUnlockMs: number;
  entryOffsetX: number;
}

export const CHARACTER_INTROS: Readonly<Record<string, CharacterIntroSpec>> = {
  ghostrider: {
    durationMs: 3000,
    rideEndMs: 1350,
    brakeEndMs: 1950,
    dismountEndMs: 2550,
    skipUnlockMs: 250,
    entryOffsetX: 430,
  },
};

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

interface RiderActor {
  isPlayer: boolean;
  sprite: Phaser.GameObjects.Sprite;
  startX: number;
  startY: number;
  dir: 1 | -1;
  bike: Phaser.GameObjects.Image;
  trailTimer: number;
  stage: "ride" | "brake" | "dismount" | "vanish" | "done";
  spec: CharacterIntroSpec;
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
  private maxDurationMs = 3000;
  private destroyed = false;

  constructor(private readonly scene: BattleScene) {}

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
    this.maxDurationMs = Math.max(...specs.map((s) => s.spec.durationMs));

    const groundY = this.scene.arenaGroundY();
    for (const entry of specs) {
      const sprite = entry.isPlayer ? this.scene.player : this.scene.enemy;
      const startX = entry.isPlayer ? this.scene.p1StartPos.x : this.scene.p2StartPos.x;
      const startY = entry.isPlayer ? this.scene.p1StartPos.y : this.scene.p2StartPos.y;
      const dir: 1 | -1 = entry.isPlayer ? 1 : -1;
      const spawnX = startX - dir * entry.spec.entryOffsetX;

      sprite.setPosition(startX, startY).setFlipX(dir < 0).setRotation(0).setVisible(false);

      const bikeKey = this.scene.textures.exists(GHOSTRIDER_HELLCYCLE) ? GHOSTRIDER_HELLCYCLE : sprite.texture.key;
      const bike = this.scene.add
        .image(spawnX, groundY + 4, bikeKey, 0)
        .setOrigin(0.5, 0.96)
        .setFlipX(dir < 0)
        .setScale(bikeKey === GHOSTRIDER_HELLCYCLE ? 2.5 : 2.6)
        .setDepth(sprite.depth + 2)
        .setName(entry.isPlayer ? "ghostrider-intro-bike-p1" : "ghostrider-intro-bike-p2");
      this.fxObjects.push(bike);

      this.actors.push({
        isPlayer: entry.isPlayer,
        sprite,
        startX,
        startY,
        dir,
        bike,
        trailTimer: 0,
        stage: "ride",
        spec: entry.spec,
      });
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

    for (const actor of this.actors) {
      const s = actor.spec;
      const t = this.elapsedMs;

      if (t < s.rideEndMs) {
        const u = t / s.rideEndMs;
        const ease = 1 - Math.pow(1 - u, 1.35);
        const targetX = actor.startX - actor.dir * 95;
        const x = actor.startX - actor.dir * s.entryOffsetX + (targetX - (actor.startX - actor.dir * s.entryOffsetX)) * ease;
        const bob = Math.sin(t * 0.045) * 2.2;
        actor.bike.setPosition(x, groundY + 4 + bob);
        if (actor.bike.texture.key === GHOSTRIDER_HELLCYCLE) {
          actor.bike.setFrame(Math.floor(t / 85) % 2);
        }
        actor.trailTimer += dt;
        if (hasVfx && actor.trailTimer >= 65) {
          actor.trailTimer = 0;
          this.spawnFireTrail(x - actor.dir * 68, groundY - 8, actor.dir);
        }
      } else if (t < s.brakeEndMs) {
        if (actor.stage === "ride") {
          actor.stage = "brake";
          if (actor.bike.texture.key === GHOSTRIDER_HELLCYCLE) actor.bike.setFrame(2);
          this.scene.cameras.main.shake(180, 0.004);
          this.scene.soundManager?.playStep?.();
        }
        const u = (t - s.rideEndMs) / (s.brakeEndMs - s.rideEndMs);
        const ease = 1 - Math.pow(1 - u, 3);
        const brakeStart = actor.startX - actor.dir * 95;
        const x = brakeStart + (actor.startX - brakeStart) * ease;
        actor.bike.setPosition(x, groundY + 5);
        actor.trailTimer += dt;
        if (hasVfx && actor.trailTimer >= 55) {
          actor.trailTimer = 0;
          this.spawnFireTrail(x - actor.dir * 52, groundY - 6, actor.dir, 1.15);
        }
      } else if (t < s.dismountEndMs) {
        if (actor.stage !== "dismount") {
          actor.stage = "dismount";
          actor.bike.setPosition(actor.startX, groundY + 4);
          if (actor.bike.texture.key === GHOSTRIDER_HELLCYCLE) actor.bike.setFrame(3);
          actor.sprite.setPosition(actor.startX, actor.startY).setFlipX(actor.dir < 0).setVisible(false);
        }
      } else if (t < s.durationMs) {
        if (actor.stage !== "vanish") {
          actor.stage = "vanish";
          actor.sprite.setPosition(actor.startX, actor.startY).setFlipX(actor.dir < 0).setVisible(true);
          const data = actor.isPlayer ? this.scene.playerData : this.scene.enemyData;
          const landAnim = this.scene.getAnimKey(data.key, 0, "land");
          const idleAnim = this.scene.getAnimKey(data.key, 0, "idle");
          if (this.scene.anims.exists(landAnim)) {
            actor.sprite.play(landAnim, true);
            actor.sprite.once("animationcomplete", () => {
              if (!this.destroyed && actor.sprite.active && this.scene.anims.exists(idleAnim)) {
                actor.sprite.play(idleAnim, true);
              }
            });
          } else if (this.scene.anims.exists(idleAnim)) {
            actor.sprite.play(idleAnim, true);
          }
          if (hasVfx) {
            const pillar = this.scene.add
              .image(actor.bike.x, groundY + 6, GHOSTRIDER_HELLFIRE_VFX, GHOSTRIDER_VFX_FRAMES.summonPillar)
              .setOrigin(0.5, 0.96)
              .setScale(2.1, 2.3)
              .setDepth(actor.bike.depth + 2)
              .setAlpha(0.95)
              .setName("ghostrider-intro-vanish-pillar");
            this.fxObjects.push(pillar);
            this.scene.tweens.add({
              targets: pillar,
              alpha: 0,
              scaleX: 2.6,
              scaleY: 2.9,
              duration: 420,
              ease: "Cubic.Out",
              onComplete: () => pillar.destroy(),
            });
          }
          this.scene.tweens.add({
            targets: actor.bike,
            alpha: 0,
            x: actor.bike.x - actor.dir * 26,
            duration: 360,
            ease: "Quad.In",
          });
        }
      } else {
        actor.stage = "done";
      }
    }

    if (this.elapsedMs >= this.maxDurationMs) {
      this.finish(false);
    }
  }

  private spawnFireTrail(x: number, y: number, dir: 1 | -1, scale = 1.0): void {
    if (!this.scene.textures.exists(GHOSTRIDER_HELLFIRE_VFX)) return;
    const trail = this.scene.add
      .image(x, y, GHOSTRIDER_HELLFIRE_VFX, GHOSTRIDER_VFX_FRAMES.groundFireTrail)
      .setOrigin(0.5, 0.85)
      .setFlipX(dir < 0)
      .setScale(1.15 * scale, 0.95 * scale)
      .setDepth(1.5)
      .setAlpha(0.88)
      .setName("ghostrider-intro-trail");
    this.fxObjects.push(trail);
    this.scene.tweens.add({
      targets: trail,
      alpha: 0,
      scaleY: 0.35,
      duration: 420,
      ease: "Sine.Out",
      onComplete: () => trail.destroy(),
    });
  }

  public finish(skipped = false): void {
    if (this.phase !== "playing" && this.phase !== "idle") return;
    this.phase = skipped ? "skipped" : "finished";
    this.detachListeners();

    for (const actor of this.actors) {
      actor.sprite
        .setPosition(actor.startX, actor.startY)
        .setFlipX(actor.dir < 0)
        .setRotation(0)
        .setAngle(0)
        .setAlpha(1)
        .setVisible(true);
      const data = actor.isPlayer ? this.scene.playerData : this.scene.enemyData;
      const idleAnim = this.scene.getAnimKey(data.key, 0, "idle");
      if (this.scene.anims.exists(idleAnim)) actor.sprite.play(idleAnim, true);
    }

    this.clearFx();
    const cb = this.onComplete;
    this.onComplete = undefined;
    cb?.();
  }

  private detachListeners(): void {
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
    this.detachListeners();
    this.clearFx();
    this.onComplete = undefined;
  }
}
