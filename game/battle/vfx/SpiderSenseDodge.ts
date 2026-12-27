import Phaser from "phaser";
import {
  canShowSpiderSenseDodge,
  SPIDER_SENSE_DODGE_FRAMES,
  spiderSenseContactFrame,
} from "../SpiderSenseGuard";
import type { UltraInstinctContact } from "./UltraInstinctDodgeFrames";

const activeDodges = new WeakMap<Phaser.GameObjects.Sprite, () => void>();

/** Draws crisp comic-style Spider-Sense zig-zag tingle waves radiating around the head. */
export function drawSpiderSenseTingle(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  radius: number,
  intensity: number,
  phase: number,
  isIron = false,
): void {
  const outerColor = isIron ? 0x38bdf8 : 0xff2b38;
  const innerColor = isIron ? 0xfde047 : 0xfff36b;
  const angles = [-2.55, -2.05, -1.57, -1.08, -0.58];
  const jitter = Math.sin(phase) * 0.08;

  for (let i = 0; i < angles.length; i++) {
    const a = angles[i] + jitter * (i % 2 === 0 ? 1 : -1);
    const r0 = radius + (i % 2 === 0 ? 0 : 2);
    const r1 = r0 + 10 * intensity;
    const r2 = r1 + 10 * intensity;
    const r3 = r2 + 9 * intensity;
    const perpX = -Math.sin(a);
    const perpY = Math.cos(a);
    const pts = [
      { x: cx + Math.cos(a) * r0, y: cy + Math.sin(a) * r0 },
      { x: cx + Math.cos(a) * r1 + perpX * 4.5, y: cy + Math.sin(a) * r1 + perpY * 4.5 },
      { x: cx + Math.cos(a) * r2 - perpX * 4.5, y: cy + Math.sin(a) * r2 - perpY * 4.5 },
      { x: cx + Math.cos(a) * r3, y: cy + Math.sin(a) * r3 },
    ];
    g.lineStyle(5, outerColor, 0.85 * intensity).strokePoints(pts);
    g.lineStyle(2.5, innerColor, 1 * intensity).strokePoints(pts);
  }
}

export function playSpiderSenseDodge(
  scene: Phaser.Scene,
  fighter: Phaser.GameObjects.Sprite,
  direction: number,
  isIron: boolean,
  isFreeToDodgeVisually: () => boolean,
  contact: UltraInstinctContact = "power",
): boolean {
  const texture = fighter.texture;
  if (!SPIDER_SENSE_DODGE_FRAMES.every(frame => texture.has(frame))) return false;

  activeDodges.get(fighter)?.();
  const started = scene.time.now;
  const trailColor = isIron ? 0xfacc15 : 0xff4d5a;
  const trail = scene.add
    .sprite(fighter.x, fighter.y, texture.key, fighter.frame.name)
    .setOrigin(fighter.originX, fighter.originY)
    .setScale(fighter.scaleX, fighter.scaleY)
    .setFlipX(fighter.flipX)
    .setDepth(fighter.depth - 0.01)
    .setTintFill(trailColor)
    .setAlpha(0.28);

  const tingle = scene.add
    .graphics()
    .setName("spider-sense-tingle")
    .setDepth(fighter.depth + 3);

  let pose: Phaser.Textures.Frame | undefined;
  const events = Phaser.Scenes.Events;

  const restore = () => {
    if (pose && fighter.active) fighter.setFrame(pose, false, false);
    pose = undefined;
  };
  const stop = () => {
    restore();
    activeDodges.delete(fighter);
    if (trail.active) trail.destroy();
    if (tingle.active) tingle.destroy();
    scene.events.off(events.PRE_RENDER, render);
    scene.events.off(events.RENDER, restore);
    scene.events.off(events.SHUTDOWN, stop);
  };
  const render = () => {
    const elapsed = scene.time.now - started;
    const frame = spiderSenseContactFrame(elapsed, contact);
    if (
      !frame ||
      !fighter.active ||
      !fighter.visible ||
      fighter.texture !== texture ||
      !isFreeToDodgeVisually() ||
      !canShowSpiderSenseDodge(fighter.anims.currentAnim?.key)
    ) {
      stop();
      return;
    }
    const trailProgress = Math.min(1, elapsed / 135);
    trail
      .setPosition(fighter.x - direction * 24 * trailProgress, fighter.y)
      .setAlpha(0.32 * (1 - trailProgress));

    const pulse = Math.max(0.2, 1 - elapsed / 205);
    tingle.clear();
    drawSpiderSenseTingle(tingle, fighter.x, fighter.y + 18, 22, pulse, elapsed * 0.045, isIron);

    pose = fighter.frame;
    fighter.setFrame(frame, false, false);
  };

  activeDodges.set(fighter, stop);
  scene.events.on(events.PRE_RENDER, render);
  scene.events.on(events.RENDER, restore);
  scene.events.once(events.SHUTDOWN, stop);
  return true;
}
