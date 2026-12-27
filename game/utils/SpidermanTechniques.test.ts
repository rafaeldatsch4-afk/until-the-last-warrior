import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import sharp from "sharp";
import {
  SPIDERMAN_IRON_VFX,
  SPIDERMAN_LIMITS,
  SPIDERMAN_VFX_FRAMES,
  SPIDERMAN_WEB_VFX,
  spidermanBoundedAdvance,
  spidermanComboVfxFrame,
  spidermanKiBlastSpec,
  spidermanMoveNames,
  spidermanProjectileHits,
  spidermanProjectileHitsSweep,
  spidermanStrikeHits,
} from "./SpidermanTechniques";
import {
  canShowSpiderSenseDodge,
  isLocalSpiderSenseGuard,
  SPIDER_SENSE_DODGE_FRAMES,
  spiderSenseContactFrame,
} from "../battle/SpiderSenseGuard";

test("Spider-Man Classic and Iron Spider expose distinct move names and VFX maps", () => {
  const base = spidermanMoveNames(0);
  const iron = spidermanMoveNames(1);
  assert.equal(base.special, "WEB PULL PUNCH");
  assert.equal(base.superMove, "MAXIMUM SPIDER");
  assert.equal(iron.special, "IRON WEB GRAPPLE");
  assert.equal(iron.superMove, "MAXIMUM IRON");

  for (const slot of [0, 1, 2] as const) {
    assert.equal(spidermanComboVfxFrame(0, slot).texture, SPIDERMAN_WEB_VFX);
    assert.equal(spidermanComboVfxFrame(1, slot).texture, SPIDERMAN_IRON_VFX);
  }
  assert.equal(Object.keys(SPIDERMAN_VFX_FRAMES.web).length, 12);
  assert.equal(Object.keys(SPIDERMAN_VFX_FRAMES.iron).length, 12);
});

test("Spider-Man 3-stage Ki Blast escalates from single shot to double to triple barrage", () => {
  for (const level of [0, 1]) {
    const s0 = spidermanKiBlastSpec(level, 0);
    const s1 = spidermanKiBlastSpec(level, 1);
    const s2 = spidermanKiBlastSpec(level, 2);
    assert.equal(s0.waves.length, 1);
    assert.equal(s1.waves.length, 2);
    assert.equal(s2.waves.length, 3);
    assert.ok(s2.kiGain > s1.kiGain && s1.kiGain > s0.kiGain);
    for (const spec of [s0, s1, s2]) {
      assert.equal(spec.animAction, "thwip");
      assert.equal(spec.texture, level > 0 ? SPIDERMAN_IRON_VFX : SPIDERMAN_WEB_VFX);
      for (const w of spec.waves) {
        assert.ok(w.damage > 0 && w.durationMs >= 200 && w.kiGain > 0);
      }
    }
  }
});

test("Spider-Sense guard activates locally and exposes timed evasion cel frames", () => {
  assert.equal(isLocalSpiderSenseGuard("spiderman", false), true);
  assert.equal(isLocalSpiderSenseGuard("spiderman", true), false);
  assert.equal(isLocalSpiderSenseGuard("batman", false), false);

  assert.equal(canShowSpiderSenseDodge("spiderman_defend"), true);
  assert.equal(canShowSpiderSenseDodge("spiderman_ssj_idle"), true);
  assert.equal(canShowSpiderSenseDodge("spiderman_guardrecovery"), true);
  assert.equal(canShowSpiderSenseDodge("spiderman_punch"), false);

  assert.equal(spiderSenseContactFrame(10, "power"), SPIDER_SENSE_DODGE_FRAMES[0]);
  assert.equal(spiderSenseContactFrame(80, "power"), SPIDER_SENSE_DODGE_FRAMES[1]);
  assert.equal(spiderSenseContactFrame(150, "power"), SPIDER_SENSE_DODGE_FRAMES[2]);
  assert.equal(spiderSenseContactFrame(210, "power"), undefined);
  assert.equal(spiderSenseContactFrame(20, "punch"), SPIDER_SENSE_DODGE_FRAMES[0]);
  assert.equal(spiderSenseContactFrame(110, "punch"), SPIDER_SENSE_DODGE_FRAMES[2]);
  assert.equal(spiderSenseContactFrame(40, "kick"), SPIDER_SENSE_DODGE_FRAMES[1]);
});

test("Spider-Man bounded advance and hit checks clamp safely to the arena", () => {
  assert.equal(spidermanBoundedAdvance(50, 300, -1, 140), SPIDERMAN_LIMITS.arenaMinX);
  assert.equal(spidermanBoundedAdvance(1920, 2100, 1, 140), SPIDERMAN_LIMITS.arenaMaxX);
  assert.equal(spidermanStrikeHits(500, 300, 620, 300, 1, 150), true);
  assert.equal(spidermanStrikeHits(500, 300, 300, 300, 1, 150), false);
  assert.equal(spidermanProjectileHits(400, 300, 420, 310), true);
  assert.equal(spidermanProjectileHits(400, 300, 560, 310), false);
  assert.equal(spidermanProjectileHitsSweep(500, 300, 900, 300, 700, 300), true);
  assert.equal(spidermanProjectileHitsSweep(500, 150, 900, 150, 700, 300), false);
  assert.equal(spidermanProjectileHitsSweep(400, 300, 400, 300, 420, 310), true);
  assert.equal(spidermanProjectileHitsSweep(400, 300, 400, 300, 560, 310), false);
});

test("spiderman.ts avoids FighterIllustration and never calls killTweensOf inside onUpdate", () => {
  const src = readFileSync(new URL("../characters/spiderman.ts", import.meta.url), "utf8");
  assert.ok(!src.includes("FighterIllustration"), "spiderman.ts must not import legacy FighterIllustration");
  const onUpdateBlocks = src.match(/onUpdate\s*:\s*\([^)]*\)\s*=>\s*\{[\s\S]*?\n\s*\}/g) ?? [];
  assert.ok(onUpdateBlocks.length >= 1, "expected projectile onUpdate handler");
  for (const block of onUpdateBlocks) {
    assert.ok(!block.includes("killTweensOf"), "never call killTweensOf inside tween onUpdate");
  }
});

test("Spider-Man VFX spritesheets and native motion atlases exist with valid dimensions", async () => {
  for (const file of ["spiderman-web-vfx.png", "spiderman-iron-vfx.png"]) {
    const meta = await sharp(readFileSync(new URL(`../assets/powers/${file}`, import.meta.url))).metadata();
    assert.equal(meta.width, 768, file);
    assert.equal(meta.height, 384, file);
    assert.equal(meta.hasAlpha, true, file);
  }
  for (const form of ["spiderman", "spiderman_ssj"]) {
    const atlas = JSON.parse(readFileSync(new URL(`../assets/fighter-motion/${form}.json`, import.meta.url), "utf8"));
    const meta = await sharp(readFileSync(new URL(`../assets/fighter-motion/${form}.png`, import.meta.url))).metadata();
    assert.equal(meta.hasAlpha, true, form);
    assert.ok((meta.width ?? 0) <= 2048 && (meta.height ?? 0) <= 2048, form);
    assert.equal(atlas.contactGait?.contacts?.length, 48, form);
    for (let i = 0; i < 6; i++) assert.ok(`rush-${i}` in atlas.frames, `${form} rush-${i}`);
    for (let i = 0; i < 5; i++) assert.ok(`thwip-${i}` in atlas.frames, `${form} thwip-${i}`);
    for (let i = 0; i < 3; i++) assert.ok(`sense-dodge-${i}` in atlas.frames, `${form} sense-dodge-${i}`);
  }
});
