import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import sharp from "sharp";
import { INITIAL_CHARACTERS } from "../data";
import { maxTransformLevel, specialKiCost } from "./FighterRules";
import { guardStyle } from "../battle/SignatureGuard";
import { comboImplement, strikeProperties, usesPlantedCombat } from "../sprites/PlantedCombat";
import {
  TANJIRO_LIMITS,
  tanjiroBoundedAdvance,
  tanjiroComboVfxFrame,
  tanjiroKiProjectileHits,
  tanjiroMoveNames,
  tanjiroSlashHits,
} from "./TanjiroTechniques";

test("Tanjiro is registered in roster with two forms and balanced UTLW costs", () => {
  const entry = INITIAL_CHARACTERS.find((c) => c.key === "tanjiro");
  assert.ok(entry, "tanjiro missing from INITIAL_CHARACTERS");
  assert.equal(entry.id, 25);
  assert.equal(entry.maxHp, TANJIRO_LIMITS.baseHp);
  assert.equal(entry.transformAvailable, true);
  assert.equal(maxTransformLevel(entry), 1);
  assert.equal(specialKiCost(false), 50);
  assert.equal(specialKiCost(true), 100);

  assert.deepEqual(tanjiroMoveNames(0), {
    formName: "Respiração da Água",
    special: "RODA D'ÁGUA",
    superMove: "FLUXO CONSTANTE",
  });
  assert.deepEqual(tanjiroMoveNames(1), {
    formName: "Hinokami Kagura",
    special: "DANÇA",
    superMove: "DANÇA DO DRAGÃO SOLAR",
  });
});

test("Tanjiro uses blade combat, blade parry, and distinct slash VFX per form", () => {
  assert.equal(usesPlantedCombat("tanjiro"), true);
  assert.equal(guardStyle("tanjiro", 0), "blade");
  assert.equal(guardStyle("tanjiro", 1), "blade");
  for (const slot of [0, 1, 2] as const) {
    assert.equal(comboImplement("tanjiro", slot), "blade");
    assert.ok(strikeProperties("tanjiro_ssj", slot).reach > strikeProperties("tanjiro", slot).reach);
    assert.equal(tanjiroComboVfxFrame(0, slot).texture, "tanjiro-water-vfx");
    assert.equal(tanjiroComboVfxFrame(1, slot).texture, "tanjiro-hinokami-vfx");
  }
});

test("Tanjiro slash and projectile hit checks stay synchronized and bounded", () => {
  assert.equal(tanjiroSlashHits(400, 380, 560, 380, 1, 185), true);
  assert.equal(tanjiroSlashHits(400, 380, 620, 380, 1, 185), false); // out of range
  assert.equal(tanjiroSlashHits(400, 380, 260, 380, 1, 185), false); // behind
  assert.equal(tanjiroSlashHits(400, 380, 500, 200, 1, 185), false); // jumped over

  assert.equal(tanjiroKiProjectileHits(500, 360, 520, 360), true);
  assert.equal(tanjiroKiProjectileHits(500, 200, 520, 360), false); // jumped over wave

  assert.equal(tanjiroBoundedAdvance(1900, 2050, 1, 140), TANJIRO_LIMITS.arenaMaxX);
  assert.equal(tanjiroBoundedAdvance(100, -50, -1, 140), TANJIRO_LIMITS.arenaMinX);
  assert.equal(tanjiroBoundedAdvance(400, 500, 1, 140, 62), 438); // stops cleanly before rival
});

test("Tanjiro roster strips, motion atlases, and separate VFX PNGs ship with real transparency", async () => {
  for (const form of ["tanjiro", "tanjiro_ssj"]) {
    const roster = await sharp(readFileSync(new URL(`../assets/roster/${form}-v1.png`, import.meta.url))).metadata();
    assert.equal(roster.width, 192 * 12);
    assert.equal(roster.height, 128);
    assert.equal(roster.hasAlpha, true);

    const atlas = JSON.parse(readFileSync(new URL(`../assets/fighter-motion/${form}.json`, import.meta.url), "utf8"));
    const png = await sharp(readFileSync(new URL(`../assets/fighter-motion/${form}.png`, import.meta.url))).metadata();
    assert.equal(png.hasAlpha, true);
    assert.ok(png.width! <= 2048 && png.height! <= 2048);

    const required = form === "tanjiro"
      ? ["idle-0", "walk-0", "dash-0", "turn-0", "jump-0", "fall-0", "land-0", "defend-1", "parry-1", "charge-1", "hit-0", "knockdown-1", "getup-1", "combo-1-3", "combo-2-3", "combo-3-3", "wheel-2", "flux-4", "transform-3"]
      : ["idle-0", "walk-0", "dash-0", "turn-0", "jump-0", "fall-0", "land-0", "defend-1", "parry-1", "charge-1", "hit-0", "knockdown-1", "getup-1", "combo-1-3", "combo-2-3", "combo-3-3", "waltz-2", "sundragon-4"];
    for (const frame of required) {
      assert.ok(atlas.frames[frame], `${form}: missing ${frame}`);
      assert.ok(atlas.motions.frames[frame], `${form}: missing socket for ${frame}`);
    }
  }

  for (const vfx of ["tanjiro-water-vfx.png", "tanjiro-hinokami-vfx.png"]) {
    const meta = await sharp(readFileSync(new URL(`../assets/powers/${vfx}`, import.meta.url))).metadata();
    assert.equal(meta.width, 192 * 4);
    assert.equal(meta.height, 128 * 3);
    assert.equal(meta.hasAlpha, true);
  }
});
