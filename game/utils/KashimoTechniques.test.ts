import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import sharp from "sharp";
import { INITIAL_CHARACTERS } from "../data";
import { guardStyle } from "../battle/SignatureGuard";
import { comboImplement, strikeProperties, usesPlantedCombat } from "../sprites/PlantedCombat";
import {
  KASHIMO_AMBER_VFX,
  KASHIMO_LIGHTNING_VFX,
  KASHIMO_LIMITS,
  advanceKashimoCharge,
  consumeKashimoChargeBonus,
  kashimoBoundedAdvance,
  kashimoComboVfxFrame,
  kashimoKiBlastSpec,
  kashimoMoveNames,
  kashimoProjectileHits,
  kashimoStrikeHits,
} from "./KashimoTechniques";

test("Kashimo is registered in roster with two forms and balanced UTLW costs", () => {
  const entry = INITIAL_CHARACTERS.find((c) => c.key === "kashimo");
  assert.ok(entry, "kashimo missing from INITIAL_CHARACTERS");
  assert.equal(entry.frameWidth, 192);
  assert.equal(entry.frameHeight, 128);
  assert.equal(entry.transformAvailable, true);
  assert.equal(entry.maxHp, 235);

  assert.deepEqual(kashimoMoveNames(0), {
    special: "DESCARGA DE RAIO",
    superMove: "TROVÃO DO BASTÃO NYOI",
    formName: "Deus do Relâmpago",
  });
  assert.deepEqual(kashimoMoveNames(1), {
    special: "ONDAS ELETROMAGNÉTICAS",
    superMove: "NARUKAMI: BESTA MÍTICA ÂMBAR",
    formName: "Besta Mítica Âmbar",
  });
});

test("Kashimo electric charge system caps at 3 stacks and triggers bonus sure-hit discharge", () => {
  let stacks = 0;
  stacks = advanceKashimoCharge(stacks, 1);
  stacks = advanceKashimoCharge(stacks, 1);
  assert.equal(stacks, 2);
  const partial = consumeKashimoChargeBonus(stacks, 32);
  assert.equal(partial.sureHitTriggered, false);
  assert.equal(partial.remainingCharges, 0);
  assert.equal(partial.totalDamage, 32 + 2 * KASHIMO_LIMITS.chargeBonusPerStack);

  stacks = advanceKashimoCharge(2, 5);
  assert.equal(stacks, 3);
  const full = consumeKashimoChargeBonus(stacks, 32);
  assert.equal(full.sureHitTriggered, true);
  assert.equal(full.totalDamage, 32 + 3 * KASHIMO_LIMITS.chargeBonusPerStack);
});

test("Kashimo uses staff combat on base, claw plasma on Amber, and distinct VFX per form", () => {
  assert.equal(usesPlantedCombat("kashimo"), true);
  assert.equal(guardStyle("kashimo", 0), "staff");
  assert.equal(guardStyle("kashimo", 1), "standard");
  for (const slot of [0, 1, 2] as const) {
    assert.equal(comboImplement("kashimo", slot), "staff");
    assert.equal(comboImplement("kashimo_ssj", slot), undefined);
    assert.ok(strikeProperties("kashimo", slot).reach > strikeProperties("kashimo_ssj", slot).reach);
    assert.ok(strikeProperties("kashimo", slot).ki > 0);
    assert.equal(kashimoComboVfxFrame(0, slot).texture, KASHIMO_LIGHTNING_VFX);
    assert.equal(kashimoComboVfxFrame(1, slot).texture, KASHIMO_AMBER_VFX);
  }
});

test("Kashimo 3-stage Ki Blast combo chains lightning bolts and twin finisher", () => {
  for (const level of [0, 1]) {
    const tex = level > 0 ? KASHIMO_AMBER_VFX : KASHIMO_LIGHTNING_VFX;
    const s0 = kashimoKiBlastSpec(level, 0);
    const s1 = kashimoKiBlastSpec(level, 1);
    const s2 = kashimoKiBlastSpec(level, 2);
    assert.equal(s0.texture, tex);
    assert.equal(s1.texture, tex);
    assert.equal(s2.texture, tex);
    assert.equal(s0.waves.length, 1);
    assert.equal(s1.waves.length, 1);
    assert.equal(s2.waves.length, 2);
    assert.equal(s2.waves[0].damage + s2.waves[1].damage, KASHIMO_LIMITS.kiFinisherDamage);
    assert.ok(s2.kiGain > s0.kiGain);
  }
});

test("Kashimo strike, projectile, and advance bounds stay deterministic", () => {
  assert.equal(kashimoStrikeHits(400, 380, 760, 380, 1, 440), true);
  assert.equal(kashimoStrikeHits(400, 380, 900, 380, 1, 440), false);
  assert.equal(kashimoStrikeHits(400, 380, 260, 380, 1, 440), false);
  assert.equal(kashimoStrikeHits(400, 380, 500, 200, 1, 440), false);
  assert.equal(kashimoProjectileHits(500, 360, 520, 360), true);
  assert.equal(kashimoProjectileHits(500, 180, 520, 360), false);
  assert.equal(kashimoBoundedAdvance(1900, 2050, 1, 140), KASHIMO_LIMITS.arenaMaxX);
  assert.equal(kashimoBoundedAdvance(100, -50, -1, 140), KASHIMO_LIMITS.arenaMinX);
  assert.equal(kashimoBoundedAdvance(400, 500, 1, 140, 62), 438);
});

test("Kashimo roster strips, motion atlases, crossing stride cels, rush/brake, and separate VFX ship cleanly", async () => {
  for (const form of ["kashimo", "kashimo_ssj"]) {
    const roster = await sharp(readFileSync(new URL(`../assets/roster/${form}-v1.png`, import.meta.url))).metadata();
    assert.equal(roster.width, 192 * 12);
    assert.equal(roster.height, 128);
    assert.equal(roster.hasAlpha, true);

    const atlas = JSON.parse(readFileSync(new URL(`../assets/fighter-motion/${form}.json`, import.meta.url), "utf8"));
    const png = await sharp(readFileSync(new URL(`../assets/fighter-motion/${form}.png`, import.meta.url))).metadata();
    assert.equal(png.hasAlpha, true);
    assert.ok(png.width! <= 2048 && png.height! <= 2048);

    const required = [
      ...Array.from({ length: 10 }, (_, i) => `idle-${i}`),
      ...Array.from({ length: 6 }, (_, i) => `rush-${i}`),
      "stepin-0", "brake-0", "turn-0", "parry-1", "knockdown-1", "getup-1",
      ...Array.from({ length: 48 }, (_, i) => `stride-${i}`),
      ...[1, 2, 3].flatMap((c) => [1, 2, 3, 4, 5].map((n) => `combo-${c}-${n}`)),
      ...(form === "kashimo" ? ["discharge-2", "nyoistorm-3", "transform-3"] : ["emwave-2", "narukami-3"]),
    ];
    for (const frame of required) {
      assert.ok(atlas.frames[frame], `${form}: missing ${frame}`);
    }
    assert.equal(atlas.contactGait.contacts.length, 48);
    assert.ok(new Set(atlas.contactGait.contacts.map((c: number[]) => c[0])).size > 16);
  }

  for (const vfx of ["kashimo-lightning-vfx.png", "kashimo-amber-vfx.png"]) {
    const meta = await sharp(readFileSync(new URL(`../assets/powers/${vfx}`, import.meta.url))).metadata();
    assert.equal(meta.width, 192 * 4);
    assert.equal(meta.height, 128 * 3);
    assert.equal(meta.hasAlpha, true);
  }
});
