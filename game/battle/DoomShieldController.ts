import Phaser from "phaser";
import { arenaFighterEnvelope } from "./FighterFootprint";
import { getAttackSocket } from "../sprites/CombatPoses";
import {
  DOOM_LIMITS,
  DOOM_SHIELD_FRAMES,
  computeDoomShieldPlacement,
  doomShieldTexture,
} from "../utils/DoomTechniques";

type ShieldPhase = "hidden" | "opening" | "holding" | "impact" | "parry" | "shattering" | "releasing";

interface DoomShieldSlot {
  phase: ShieldPhase;
  elapsedMs: number;
  flashMs: number;
  transformLevel: number;
  barrier: Phaser.GameObjects.Image;
  accentRing: Phaser.GameObjects.Graphics;
  sparks: Phaser.GameObjects.GameObject[];
}

/**
 * Opt-in dedicated Magical Runic Barrier controller for Doctor Doom (emerald plasma
 * + concentric amber-gold runic rings) and God Emperor Doom (pearlescent white-gold
 * plasma + pale-gold runic rings + fine emerald magical signature).
 *
 * Strictly visual — never grants extra immunity, damage reduction, reflection, or
 * hitboxes beyond BattleScene's authoritative guard/parry/guard-break rules.
 */
export class DoomShieldController {
  private readonly slots: [DoomShieldSlot, DoomShieldSlot];
  private destroyed = false;

  constructor(private readonly scene: Phaser.Scene) {
    this.slots = [this.createSlot("p1"), this.createSlot("p2")];
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy);
  }

  private createSlot(tag: "p1" | "p2"): DoomShieldSlot {
    const tex = this.scene.textures.exists(doomShieldTexture(0)) ? doomShieldTexture(0) : "__WHITE";
    const barrier = this.scene.add
      .image(0, 0, tex, DOOM_SHIELD_FRAMES.open0)
      .setOrigin(0.5, 0.5)
      .setVisible(false)
      .setDepth(6)
      .setName(`doom-magic-shield-${tag}`);
    const accentRing = this.scene.add
      .graphics()
      .setVisible(false)
      .setDepth(6.1)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setName(`doom-magic-shield-ring-${tag}`);
    return {
      phase: "hidden",
      elapsedMs: 0,
      flashMs: 0,
      transformLevel: 0,
      barrier,
      accentRing,
      sparks: [],
    };
  }

  private clearSparks(slot: DoomShieldSlot): void {
    for (const obj of slot.sparks) {
      try {
        if (obj.active) obj.destroy();
      } catch {}
    }
    slot.sparks.length = 0;
  }

  private drawAccentRunes(slot: DoomShieldSlot, x: number, y: number, rx: number, ry: number, angle: number, alpha: number): void {
    const g = slot.accentRing;
    g.clear();
    if (alpha <= 0.02) {
      g.setVisible(false);
      return;
    }
    const isGod = slot.transformLevel > 0;
    const outerColor = isGod ? 0xfef3c7 : 0xfbbf24;
    const innerColor = isGod ? 0x34d399 : 0x10b981;
    g.setVisible(true).setAlpha(alpha);
    g.lineStyle(1.6, outerColor, 0.65);
    const segs = 12;
    for (let i = 0; i < segs; i++) {
      if (i % 2 === 1) continue;
      const a0 = angle + (i / segs) * Math.PI * 2;
      const a1 = angle + ((i + 0.72) / segs) * Math.PI * 2;
      g.beginPath();
      g.moveTo(x + Math.cos(a0) * rx, y + Math.sin(a0) * ry);
      g.lineTo(x + Math.cos(a1) * rx, y + Math.sin(a1) * ry);
      g.strokePath();
    }
    // Delicate inner emerald signature ticks
    g.lineStyle(1.2, innerColor, 0.55);
    for (let i = 0; i < 6; i++) {
      const a = -angle * 1.4 + (i / 6) * Math.PI * 2;
      g.beginPath();
      g.moveTo(x + Math.cos(a) * rx * 0.72, y + Math.sin(a) * ry * 0.72);
      g.lineTo(x + Math.cos(a) * rx * 0.84, y + Math.sin(a) * ry * 0.84);
      g.strokePath();
    }
  }

  private spawnBurst(slot: DoomShieldSlot, x: number, y: number, facing: 1 | -1, count: number, color: number): void {
    const isLow = Boolean((this.scene as any)?.gameState?.settings?.lowPerformanceMode);
    const n = isLow ? Math.max(2, Math.floor(count / 2)) : count;
    for (let i = 0; i < n; i++) {
      const spread = (i / Math.max(1, n - 1) - 0.5) * 1.4;
      const speed = 38 + (i % 3) * 24;
      const p = this.scene.add
        .circle(x + facing * 10, y + (i - n / 2) * 5, i % 2 === 0 ? 3.5 : 2.2, color, 0.92)
        .setDepth(6.3)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setName("doom-shield-spark");
      slot.sparks.push(p);
      this.scene.tweens.add({
        targets: p,
        x: p.x + facing * Math.cos(spread) * speed,
        y: p.y + Math.sin(spread) * speed,
        alpha: 0,
        scale: 0.2,
        duration: 240,
        ease: "Cubic.Out",
        onComplete: () => {
          const idx = slot.sparks.indexOf(p);
          if (idx >= 0) slot.sparks.splice(idx, 1);
          p.destroy();
        },
      });
    }
  }

  /** Called every POST_UPDATE for Doom fighters only. */
  public sync(
    isPlayer: boolean,
    sprite: Phaser.GameObjects.Sprite | undefined,
    defending: boolean,
    transformLevel: number,
    deltaMs: number,
  ): void {
    if (this.destroyed) return;
    const slot = this.slots[isPlayer ? 0 : 1];
    if (!sprite || !sprite.active || !sprite.visible) {
      this.hideSlot(slot);
      return;
    }

    const desiredTex = doomShieldTexture(transformLevel);
    if (this.scene.textures.exists(desiredTex) && slot.barrier.texture.key !== desiredTex) {
      slot.barrier.setTexture(desiredTex);
    }
    slot.transformLevel = transformLevel;

    // Transitions driven purely by authoritative `defending` flag (never cancel shatter early!)
    if (defending && (slot.phase === "hidden" || slot.phase === "releasing")) {
      slot.phase = "opening";
      slot.elapsedMs = 0;
      slot.flashMs = 0;
    } else if (!defending && (slot.phase === "opening" || slot.phase === "holding" || slot.phase === "impact" || slot.phase === "parry")) {
      slot.phase = "releasing";
      slot.elapsedMs = 0;
    }

    if (slot.phase === "hidden") return;

    const dt = Math.max(0, Math.min(80, deltaMs));
    slot.elapsedMs += dt;
    if (slot.flashMs > 0) slot.flashMs = Math.max(0, slot.flashMs - dt);

    const facing: 1 | -1 = sprite.flipX ? -1 : 1;
    const palm = getAttackSocket(sprite, [132, 76]);
    const env = arenaFighterEnvelope(sprite);
    const place = computeDoomShieldPlacement(palm, facing, env);

    const hasSheet = this.scene.textures.exists(desiredTex);
    let frame: number = DOOM_SHIELD_FRAMES.loopA;
    let alpha = 0.92;
    let scaleMul = 1;

    if (slot.phase === "opening") {
      const step = Math.floor(slot.elapsedMs / DOOM_LIMITS.shieldOpenFrameMs);
      if (step <= 0) {
        frame = DOOM_SHIELD_FRAMES.open0;
        scaleMul = 0.85;
      } else if (step === 1) {
        frame = DOOM_SHIELD_FRAMES.open1;
        scaleMul = 0.94;
      } else if (step === 2) {
        frame = DOOM_SHIELD_FRAMES.open2;
        scaleMul = 0.98;
      } else {
        slot.phase = "holding";
        slot.elapsedMs = 0;
        frame = DOOM_SHIELD_FRAMES.loopA;
      }
    } else if (slot.phase === "impact") {
      frame = DOOM_SHIELD_FRAMES.impact;
      scaleMul = 1.05;
      if (slot.flashMs <= 0) slot.phase = "holding";
    } else if (slot.phase === "parry") {
      frame = DOOM_SHIELD_FRAMES.parry;
      scaleMul = 1.1;
      alpha = 1;
      if (slot.flashMs <= 0) slot.phase = "holding";
    } else if (slot.phase === "holding") {
      frame = Math.floor(slot.elapsedMs / DOOM_LIMITS.shieldLoopFrameMs) % 2 === 0
        ? DOOM_SHIELD_FRAMES.loopA
        : DOOM_SHIELD_FRAMES.loopB;
      scaleMul = 1 + Math.sin(slot.elapsedMs * 0.008) * 0.025;
    } else if (slot.phase === "shattering") {
      const u = Math.min(1, slot.elapsedMs / DOOM_LIMITS.shieldShatterMs);
      frame = DOOM_SHIELD_FRAMES.shatter;
      scaleMul = 1 + u * 0.24;
      alpha = Math.max(0, 1 - u);
      if (u >= 1) {
        this.hideSlot(slot);
        return;
      }
    } else if (slot.phase === "releasing") {
      const u = Math.min(1, slot.elapsedMs / DOOM_LIMITS.shieldReleaseMs);
      frame = u < 0.5 ? DOOM_SHIELD_FRAMES.open2 : DOOM_SHIELD_FRAMES.open1;
      scaleMul = Math.max(0.42, 1 - u * 0.58);
      alpha = Math.max(0, 0.88 * (1 - u));
      if (u >= 1) {
        this.hideSlot(slot);
        return;
      }
    }

    slot.barrier
      .setVisible(hasSheet)
      .setPosition(place.x, place.y)
      .setFlipX(place.flipX)
      .setScale(place.scaleX * scaleMul, place.scaleY * scaleMul)
      .setAlpha(alpha)
      .setDepth(sprite.depth + 2.5);
    if (hasSheet) slot.barrier.setFrame(frame);

    const ringAlpha = slot.phase === "shattering" ? 0 : alpha * 0.52;
    this.drawAccentRunes(
      slot,
      place.x,
      place.y,
      place.scaleX * 72 * scaleMul,
      place.scaleY * 82 * scaleMul,
      (slot.elapsedMs * 0.0022) * facing,
      ringAlpha,
    );
  }

  public onBlockImpact(isPlayer: boolean, isParry: boolean, sprite?: Phaser.GameObjects.Sprite): void {
    if (this.destroyed) return;
    const slot = this.slots[isPlayer ? 0 : 1];
    if (slot.phase === "shattering") return;
    slot.phase = isParry ? "parry" : "impact";
    slot.flashMs = isParry ? DOOM_LIMITS.shieldParryFlashMs : DOOM_LIMITS.shieldImpactFlashMs;
    const facing: 1 | -1 = sprite?.flipX ? -1 : 1;
    const color = slot.transformLevel > 0 ? (isParry ? 0xfef08a : 0xe0f2fe) : isParry ? 0xfde047 : 0x34d399;
    this.spawnBurst(slot, slot.barrier.x, slot.barrier.y, facing, isParry ? 8 : 5, color);
  }

  public onGuardBreak(isPlayer: boolean, sprite?: Phaser.GameObjects.Sprite): void {
    if (this.destroyed) return;
    const slot = this.slots[isPlayer ? 0 : 1];
    slot.phase = "shattering";
    slot.elapsedMs = 0;
    slot.flashMs = 0;
    const facing: 1 | -1 = sprite?.flipX ? -1 : 1;
    const color = slot.transformLevel > 0 ? 0xfef3c7 : 0xfbbf24;
    this.spawnBurst(slot, slot.barrier.x, slot.barrier.y, facing, 10, color);
  }

  private hideSlot(slot: DoomShieldSlot): void {
    slot.phase = "hidden";
    slot.elapsedMs = 0;
    slot.flashMs = 0;
    if (slot.barrier.active) slot.barrier.setVisible(false);
    if (slot.accentRing.active) {
      slot.accentRing.clear();
      slot.accentRing.setVisible(false);
    }
    this.clearSparks(slot);
  }

  public clear(): void {
    if (this.destroyed) return;
    for (const slot of this.slots) this.hideSlot(slot);
  }

  public readonly destroy = (): void => {
    if (this.destroyed) return;
    this.destroyed = true;
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.destroy);
    for (const slot of this.slots) {
      this.clearSparks(slot);
      try { slot.barrier.destroy(); } catch {}
      try { slot.accentRing.destroy(); } catch {}
    }
  };
}
