import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import sharp from "sharp";
import {
  BATMAN_GADGET_VFX,
  BATMAN_KNIGHT_VFX,
  BATMAN_LIMITS,
  BATMAN_VFX_FRAMES,
  batmanBoundedAdvance,
  batmanComboVfxFrame,
  batmanKiBlastSpec,
  batmanMoveNames,
  batmanProjectileHits,
  batmanProjectileHitsSweep,
  batmanStrikeHits,
} from "./BatmanTechniques";

test("Batman Classic and Armored Dark Knight expose distinct move names and VFX maps", () => {
  const base = batmanMoveNames(0);
  const knight = batmanMoveNames(1);
  assert.equal(base.special, "BATARANG BARRAGE");
  assert.equal(base.superMove, "THE DARK KNIGHT");
  assert.equal(knight.special, "EMP BATARANG STORM");
  assert.equal(knight.superMove, "KNIGHTFALL PROTOCOL");

  for (const slot of [0, 1, 2] as const) {
    assert.equal(batmanComboVfxFrame(0, slot).texture, BATMAN_GADGET_VFX);
    assert.equal(batmanComboVfxFrame(1, slot).texture, BATMAN_KNIGHT_VFX);
  }
  assert.equal(Object.keys(BATMAN_VFX_FRAMES.gadget).length, 12);
  assert.equal(Object.keys(BATMAN_VFX_FRAMES.knight).length, 12);
});

test("Batman 3-stage spinning Batarang Ki Blast escalates from 1 to 2 to 3 blades", () => {
  for (const level of [0, 1]) {
    const s0 = batmanKiBlastSpec(level, 0);
    const s1 = batmanKiBlastSpec(level, 1);
    const s2 = batmanKiBlastSpec(level, 2);
    assert.equal(s0.waves.length, 1);
    assert.equal(s1.waves.length, 2);
    assert.equal(s2.waves.length, 3);
    assert.equal(s0.animAction, level > 0 ? "batemp" : "batarang");
    assert.ok(s2.kiGain > s1.kiGain && s1.kiGain > s0.kiGain);
    for (const spec of [s0, s1, s2]) {
      assert.equal(spec.texture, level > 0 ? BATMAN_KNIGHT_VFX : BATMAN_GADGET_VFX);
      for (const w of spec.waves) {
        assert.ok(w.damage > 0 && w.durationMs >= 200 && w.kiGain > 0 && w.spinDeg >= 720);
      }
    }
  }
});

test("Batman bounded advance and hit checks clamp safely to the arena", () => {
  assert.equal(batmanBoundedAdvance(50, 300, -1, 140), BATMAN_LIMITS.arenaMinX);
  assert.equal(batmanBoundedAdvance(1920, 2100, 1, 140), BATMAN_LIMITS.arenaMaxX);
  assert.equal(batmanStrikeHits(500, 300, 620, 300, 1, 150), true);
  assert.equal(batmanStrikeHits(500, 300, 300, 300, 1, 150), false);
  assert.equal(batmanProjectileHits(400, 300, 420, 310), true);
  assert.equal(batmanProjectileHits(400, 300, 560, 310), false);
  assert.equal(batmanProjectileHitsSweep(500, 300, 900, 300, 700, 300), true);
  assert.equal(batmanProjectileHitsSweep(500, 150, 900, 150, 700, 300), false);
  assert.equal(batmanProjectileHitsSweep(400, 300, 400, 300, 420, 310), true);
  assert.equal(batmanProjectileHitsSweep(400, 300, 400, 300, 560, 310), false);
});

test("batman.ts avoids FighterIllustration and never calls killTweensOf inside onUpdate", () => {
  const src = readFileSync(new URL("../characters/batman.ts", import.meta.url), "utf8");
  assert.ok(!src.includes("FighterIllustration"), "batman.ts must not import legacy FighterIllustration");
  const onUpdateBlocks = src.match(/onUpdate\s*:\s*\([^)]*\)\s*=>\s*\{[\s\S]*?\n\s*\}/g) ?? [];
  assert.ok(onUpdateBlocks.length >= 2, "expected projectile onUpdate handlers");
  for (const block of onUpdateBlocks) {
    assert.ok(!block.includes("killTweensOf"), "never call killTweensOf inside tween onUpdate");
  }
});

test("Batman VFX spritesheets and native motion atlases exist with valid dimensions", async () => {
  for (const file of ["batman-gadget-vfx.png", "batman-knight-vfx.png"]) {
    const meta = await sharp(readFileSync(new URL(`../assets/powers/${file}`, import.meta.url))).metadata();
    assert.equal(meta.width, 768, file);
    assert.equal(meta.height, 384, file);
    assert.equal(meta.hasAlpha, true, file);
  }
  for (const form of ["batman", "batman_ssj"]) {
    const atlas = JSON.parse(readFileSync(new URL(`../assets/fighter-motion/${form}.json`, import.meta.url), "utf8"));
    const meta = await sharp(readFileSync(new URL(`../assets/fighter-motion/${form}.png`, import.meta.url))).metadata();
    assert.equal(meta.hasAlpha, true, form);
    assert.ok((meta.width ?? 0) <= 2048 && (meta.height ?? 0) <= 2048, form);
    assert.equal(atlas.contactGait?.contacts?.length, 48, form);
    for (let i = 0; i < 6; i++) assert.ok(`rush-${i}` in atlas.frames, `${form} rush-${i}`);
    for (let i = 0; i < 5; i++) assert.ok(`${form === "batman" ? "batarang" : "batemp"}-${i}` in atlas.frames);
    for (let i = 0; i < 6; i++) assert.ok(`${form === "batman" ? "darkknight" : "batknight"}-${i}` in atlas.frames);
  }
});
