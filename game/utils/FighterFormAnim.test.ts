import assert from "node:assert/strict";
import test from "node:test";
import {
  getFormPrefix,
  resolveFormAnimKey,
  resolvePlantedMeleeAnimKey,
} from "./FighterFormAnim";

const makeExists = (keys: string[]) => {
  const set = new Set(keys);
  return (key: string) => set.has(key);
};

test("getFormPrefix maps transform levels consistently", () => {
  assert.equal(getFormPrefix("goku", 0), "goku");
  assert.equal(getFormPrefix("goku", 1), "goku_ssj");
  assert.equal(getFormPrefix("goku", 2), "goku_ui");
  assert.equal(getFormPrefix("goku", 3), "goku_ui");
});

test("Goku UI never falls back to Base combo or motion-only clips when UI motion atlas is missing", () => {
  const exists = makeExists([
    // Base has full motion atlas
    "goku_idle",
    "goku_punch",
    "goku_kick",
    "goku_combo1",
    "goku_combo2",
    "goku_combo3",
    "goku_genki",
    "goku_genkirelease",
    "goku_castwindup",
    "goku_castrelease",
    "goku_castrecovery",
    "goku_chargestart",
    "goku_chargerecovery",
    "goku_guardrecovery",
    // UI has classic/base-set clips only (no motion atlas loaded)
    "goku_ui_idle",
    "goku_ui_punch",
    "goku_ui_kick",
    "goku_ui_attack",
    "goku_ui_special",
    "goku_ui_charge",
    "goku_ui_defend",
    "goku_ui_genki",
  ]);

  assert.deepEqual(resolvePlantedMeleeAnimKey("goku", 2, 0, exists), {
    key: "goku_ui_punch",
    isAuthoredCombo: false,
  });
  assert.deepEqual(resolvePlantedMeleeAnimKey("goku", 2, 1, exists), {
    key: "goku_ui_kick",
    isAuthoredCombo: false,
  });
  assert.deepEqual(resolvePlantedMeleeAnimKey("goku", 2, 2, exists), {
    key: "goku_ui_punch",
    isAuthoredCombo: false,
  });

  assert.equal(resolveFormAnimKey("goku", 2, "genkirelease", exists), "goku_ui_punch");
  for (const action of [
    "castwindup",
    "castrelease",
    "castrecovery",
    "chargestart",
    "chargerecovery",
    "guardrecovery",
    "combo1",
    "combo2",
    "combo3",
  ]) {
    const resolved = resolveFormAnimKey("goku", 2, action, exists);
    assert.ok(resolved.startsWith("goku_ui_"), `${action} resolved to ${resolved}`);
  }
});

test("Goku UI uses authored combo clips when UI motion atlas is loaded", () => {
  const exists = makeExists([
    "goku_combo1",
    "goku_ui_idle",
    "goku_ui_punch",
    "goku_ui_kick",
    "goku_ui_combo1",
    "goku_ui_combo2",
    "goku_ui_combo3",
    "goku_ui_genkirelease",
  ]);

  assert.deepEqual(resolvePlantedMeleeAnimKey("goku", 2, 0, exists), {
    key: "goku_ui_combo1",
    isAuthoredCombo: true,
  });
  assert.deepEqual(resolvePlantedMeleeAnimKey("goku", 2, 1, exists), {
    key: "goku_ui_combo2",
    isAuthoredCombo: true,
  });
  assert.deepEqual(resolvePlantedMeleeAnimKey("goku", 2, 2, exists), {
    key: "goku_ui_combo3",
    isAuthoredCombo: true,
  });
  assert.equal(
    resolveFormAnimKey("goku", 2, "genkirelease", exists),
    "goku_ui_genkirelease",
  );
});

test("Goku SSJ preserves active form fallback and authored combos", () => {
  const partialExists = makeExists([
    "goku_combo1",
    "goku_combo2",
    "goku_combo3",
    "goku_ssj_idle",
    "goku_ssj_punch",
    "goku_ssj_kick",
  ]);
  assert.deepEqual(resolvePlantedMeleeAnimKey("goku", 1, 0, partialExists), {
    key: "goku_ssj_punch",
    isAuthoredCombo: false,
  });
  assert.deepEqual(resolvePlantedMeleeAnimKey("goku", 1, 1, partialExists), {
    key: "goku_ssj_kick",
    isAuthoredCombo: false,
  });

  const fullExists = makeExists([
    "goku_ssj_idle",
    "goku_ssj_combo1",
    "goku_ssj_combo2",
    "goku_ssj_combo3",
  ]);
  assert.deepEqual(resolvePlantedMeleeAnimKey("goku", 1, 2, fullExists), {
    key: "goku_ssj_combo3",
    isAuthoredCombo: true,
  });
});

test("Goku Base and single-form fighters resolve cleanly", () => {
  const exists = makeExists([
    "goku_idle",
    "goku_combo1",
    "goku_punch",
    "saitama_idle",
    "saitama_combo1",
    "saitama_punch",
    "chapolim_idle",
    "chapolim_punch",
  ]);
  assert.deepEqual(resolvePlantedMeleeAnimKey("goku", 0, 0, exists), {
    key: "goku_combo1",
    isAuthoredCombo: true,
  });
  assert.deepEqual(resolvePlantedMeleeAnimKey("saitama", 1, 0, exists), {
    key: "saitama_combo1",
    isAuthoredCombo: true,
  });
  assert.deepEqual(resolvePlantedMeleeAnimKey("chapolim", 1, 0, exists), {
    key: "chapolim_punch",
    isAuthoredCombo: false,
  });
  assert.equal(resolveFormAnimKey("chapolim", 2, "idle", exists), "chapolim_idle");
});

test("level 2 falls back to SSJ before Base when only SSJ exists", () => {
  const exists = makeExists([
    "kashimo_idle",
    "kashimo_punch",
    "kashimo_ssj_idle",
    "kashimo_ssj_punch",
  ]);
  assert.equal(resolveFormAnimKey("kashimo", 2, "punch", exists), "kashimo_ssj_punch");
});
