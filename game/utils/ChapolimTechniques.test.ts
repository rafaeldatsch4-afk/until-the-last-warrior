import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import sharp from "sharp";
import {
  CHAPOLIM_LIMITS,
  CHAPOLIM_VFX,
  CHAPOLIM_VFX_FRAMES,
  chapolimBoundedAdvance,
  chapolimComboVfxFrame,
  chapolimKiBlastSpec,
  chapolimMoveNames,
  chapolimProjectileHits,
  chapolimProjectileHitsSweep,
  chapolimStrikeHits,
} from "./ChapolimTechniques";

test("Chapolin exposes canonical move names and 12 VFX frames", () => {
  const names = chapolimMoveNames();
  assert.equal(names.special, "CHIPOTE CHILLÓN");
  assert.equal(names.superMove, "MEGA MARRETA");
  assert.equal(Object.keys(CHAPOLIM_VFX_FRAMES).length, 12);

  for (const slot of [0, 1, 2] as const) {
    assert.equal(chapolimComboVfxFrame(slot).texture, CHAPOLIM_VFX);
  }
});

test("Chapolin 3-stage CH Heart Bolt Ki Blast escalates from 1 to 2 to 3 bolts", () => {
  const s0 = chapolimKiBlastSpec(0);
  const s1 = chapolimKiBlastSpec(1);
  const s2 = chapolimKiBlastSpec(2);
  assert.equal(s0.waves.length, 1);
  assert.equal(s1.waves.length, 2);
  assert.equal(s2.waves.length, 3);
  assert.equal(s0.animAction, "chblast");
  assert.ok(s2.kiGain > s1.kiGain && s1.kiGain > s0.kiGain);
  for (const spec of [s0, s1, s2]) {
    assert.equal(spec.texture, CHAPOLIM_VFX);
    for (const w of spec.waves) {
      assert.ok(w.damage > 0 && w.durationMs >= 200 && w.kiGain > 0);
    }
  }
});

test("Chapolin bounded advance and swept 2D slab collision prevent tunneling", () => {
  assert.equal(chapolimBoundedAdvance(50, 300, -1, 140), CHAPOLIM_LIMITS.arenaMinX);
  assert.equal(chapolimBoundedAdvance(1920, 2100, 1, 140), CHAPOLIM_LIMITS.arenaMaxX);
  assert.equal(chapolimStrikeHits(500, 300, 620, 300, 1, 150), true);
  assert.equal(chapolimStrikeHits(500, 300, 300, 300, 1, 150), false);
  assert.equal(chapolimProjectileHits(400, 300, 420, 310), true);
  assert.equal(chapolimProjectileHits(400, 300, 560, 310), false);
  // Swept segment crossing target AABB in one frame must register hit.
  assert.equal(chapolimProjectileHitsSweep(500, 300, 900, 300, 700, 300), true);
  assert.equal(chapolimProjectileHitsSweep(500, 150, 900, 150, 700, 300), false);
  assert.equal(chapolimProjectileHitsSweep(400, 300, 400, 300, 420, 310), true);
  assert.equal(chapolimProjectileHitsSweep(400, 300, 400, 300, 560, 310), false);
});

test("chapolim.ts avoids FighterIllustration and never calls killTweensOf inside onUpdate", () => {
  const src = readFileSync(new URL("../characters/chapolim.ts", import.meta.url), "utf8");
  assert.ok(!src.includes("FighterIllustration"), "chapolim.ts must not import legacy FighterIllustration");
  const onUpdateBlocks = src.match(/onUpdate\s*:\s*\([^)]*\)\s*=>\s*\{[\s\S]*?\n\s*\}/g) ?? [];
  assert.ok(onUpdateBlocks.length >= 2, "expected projectile onUpdate handlers");
  for (const block of onUpdateBlocks) {
    assert.ok(!block.includes("killTweensOf"), "never call killTweensOf inside tween onUpdate");
  }
});

test("Chapolin VFX spritesheet and native motion atlas exist with valid dimensions", async () => {
  const meta = await sharp(readFileSync(new URL("../assets/powers/chapolim-vfx.png", import.meta.url))).metadata();
  assert.equal(meta.width, 768);
  assert.equal(meta.height, 384);
  assert.equal(meta.hasAlpha, true);

  const atlas = JSON.parse(readFileSync(new URL("../assets/fighter-motion/chapolim.json", import.meta.url), "utf8"));
  const atlasMeta = await sharp(readFileSync(new URL("../assets/fighter-motion/chapolim.png", import.meta.url))).metadata();
  assert.equal(atlasMeta.hasAlpha, true);
  assert.ok((atlasMeta.width ?? 0) <= 2048 && (atlasMeta.height ?? 0) <= 2048);
  assert.equal(atlas.contactGait?.contacts?.length, 48);
  for (let i = 0; i < 6; i++) assert.ok(`rush-${i}` in atlas.frames, `chapolim rush-${i}`);
  for (let i = 0; i < 5; i++) assert.ok(`chblast-${i}` in atlas.frames, `chapolim chblast-${i}`);
  for (let i = 0; i < 6; i++) assert.ok(`chipote-${i}` in atlas.frames, `chapolim chipote-${i}`);
  for (let i = 0; i < 6; i++) assert.ok(`megamarreta-${i}` in atlas.frames, `chapolim megamarreta-${i}`);
});
