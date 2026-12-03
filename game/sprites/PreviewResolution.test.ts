import { test } from "node:test";
import assert from "node:assert/strict";
import { previewArtScale, previewMotionResolution, previewOriginY } from "../creator/PreviewResolution";

test("switching from HD wardrobe idle to motion does not resize the editor character", () => {
  for (const density of [1, 2, 4]) {
    const texture = { previewResolution: density };
    assert.equal(192 * density * previewArtScale(1.9, texture), 192 * 1.9);
    assert.ok(Math.abs(previewOriginY(128 * density, texture, 2) - (.70 + 2 / 128)) < Number.EPSILON);
  }
  assert.equal(previewArtScale(1.9, {}), 1.9);
});

test("preview animates using more source pixels without uncapping its animation texture", () => {
  assert.equal(previewMotionResolution(undefined), 1);
  assert.equal(previewMotionResolution(1), 1);
  assert.equal(previewMotionResolution(2), 2);
  assert.equal(previewMotionResolution(4), 2);
});

import { registerFighterAnimations } from "./FighterAnimations";
import { motionTextureKey } from "./FighterMotionClips";

test("creator idle uses original wardrobe frames, while the selected form keeps its motion clips", () => {
  const base = "custom_preview";
  const transformed = base + "_ssj";
  const textures = new Map([
    [base, { key: base, customArtResolution: 4, customWardrobeArt: true, has: (f: string) => /^\d+$/.test(f) && Number(f) < 16 }],
    [transformed, { key: transformed, customArtResolution: 4, customWardrobeArt: true, has: (f: string) => /^\d+$/.test(f) && Number(f) < 16 }],
    [motionTextureKey(transformed), { key: motionTextureKey(transformed), customArtResolution: 2,
      customWardrobeArt: true, has: (f: string) => /^(walk|punch|kick|defend|charge|special|genki|dash)-\d+$/.test(f) }],
  ]);
  const animations = new Map<string, { frames: { key: string; frame: string }[]; repeat: number }>();
  const scene = {
    textures: { exists: (key: string) => textures.has(key), get: (key: string) => textures.get(key) },
    anims: { exists: (key: string) => animations.has(key), remove: (key: string) => animations.delete(key),
      create: (config: { key: string; frames: { key: string; frame: string }[]; repeat: number }) => animations.set(config.key, config) },
  } as unknown as Parameters<typeof registerFighterAnimations>[0];
  registerFighterAnimations(scene, base, { transformed: false, motion: false });
  assert.deepEqual([...animations.keys()], [base + "_idle"]);
  registerFighterAnimations(scene, base, { transformed: true, motion: true });
  const idle = animations.get(transformed + "_idle")!;
  assert.deepEqual(idle.frames.map(frame => frame.frame), ["0", "1", "2", "3"]);
  assert.ok(idle.frames.every(frame => frame.key === transformed));
  const walk = animations.get(transformed + "_walk")!;
  assert.equal(walk.frames.length, 18);
  assert.ok(walk.frames.every(frame => frame.key === motionTextureKey(transformed)));
  assert.equal(animations.get(transformed + "_punch")?.repeat, 0);
});
