import assert from "node:assert/strict";
import { test } from "node:test";
import { INITIAL_CHARACTERS } from "../data";
import {
  AERIAL_SPECIAL_CATALOG,
  getAerialSpecialProfile,
  normalizeAerialFighterKey,
  supportsAerialSpecial,
} from "./AerialSpecialCatalog";

test("classifies every roster fighter cleanly including custom_999 fallback", () => {
  const validModes = new Set(["suspend", "fall_cast", "air_dash", "ground_only"]);
  for (const fighter of INITIAL_CHARACTERS) {
    const normalized = normalizeAerialFighterKey(fighter.key);
    assert.equal(Object.hasOwn(AERIAL_SPECIAL_CATALOG, normalized), true, fighter.key);
    const sp = getAerialSpecialProfile(fighter.key, false, 0);
    const sup = getAerialSpecialProfile(fighter.key, true, 0);
    assert.ok(validModes.has(sp.mode), `${fighter.key} special mode`);
    assert.ok(validModes.has(sup.mode), `${fighter.key} super mode`);
  }

  // Unknown/unmapped custom fighters default safely to ground_only
  assert.equal(getAerialSpecialProfile("custom_999", false, 0).mode, "ground_only");
  assert.equal(getAerialSpecialProfile("custom_999", true, 0).mode, "ground_only");
  assert.equal(supportsAerialSpecial("custom_999", false, 0), false);
  assert.equal(normalizeAerialFighterKey("goku_ssj"), "goku");
  assert.equal(normalizeAerialFighterKey("goku_ui"), "goku");
});

test("keeps original Mini P.E.K.K.A. strictly ground_only", () => {
  for (const level of [0, 1, 2]) {
    assert.equal(getAerialSpecialProfile("minipekka", false, level).mode, "ground_only");
    assert.equal(getAerialSpecialProfile("minipekka", true, level).mode, "ground_only");
    assert.equal(supportsAerialSpecial("minipekka", false, level), false);
    assert.equal(supportsAerialSpecial("minipekka", true, level), false);
  }
});

test("differentiates Kashimo and Luffy forms accurately", () => {
  assert.equal(getAerialSpecialProfile("kashimo", false, 0).mode, "air_dash");
  assert.equal(getAerialSpecialProfile("kashimo", true, 0).mode, "ground_only");
  assert.equal(getAerialSpecialProfile("kashimo", true, 1).mode, "suspend");

  assert.equal(getAerialSpecialProfile("luffy", false, 0).mode, "fall_cast");
  assert.equal(getAerialSpecialProfile("luffy", false, 2).mode, "suspend");
  assert.equal(getAerialSpecialProfile("luffy", true, 0).mode, "ground_only");
  assert.equal(getAerialSpecialProfile("luffy", true, 2).mode, "suspend");
});

test("assigns expected modes to beam casters and physical/gadget fighters", () => {
  for (const key of ["goku", "vegeta", "gohan", "piccolo", "cell", "frieren", "madara", "gojo", "static"]) {
    assert.equal(getAerialSpecialProfile(key, false, 0).mode, "suspend", key);
    assert.equal(getAerialSpecialProfile(key, true, 0).mode, "suspend", key);
  }
  assert.equal(getAerialSpecialProfile("tanjiro", false, 0).mode, "air_dash");
  assert.equal(getAerialSpecialProfile("tanjiro", true, 0).mode, "air_dash");
  assert.equal(getAerialSpecialProfile("spiderman", false, 0).mode, "fall_cast");
  assert.equal(getAerialSpecialProfile("spiderman", true, 0).mode, "air_dash");
  assert.equal(getAerialSpecialProfile("batman", false, 0).mode, "fall_cast");
  assert.equal(getAerialSpecialProfile("batman", true, 0).mode, "air_dash");
  assert.equal(getAerialSpecialProfile("ghostrider", false, 0).mode, "ground_only");
  assert.equal(getAerialSpecialProfile("ghostrider", true, 0).mode, "ground_only");
  assert.equal(getAerialSpecialProfile("chapolim", false, 0).mode, "fall_cast");
  assert.equal(getAerialSpecialProfile("chapolim", true, 0).mode, "ground_only");
  assert.equal(getAerialSpecialProfile("dio", false, 0).mode, "fall_cast");
  assert.equal(getAerialSpecialProfile("dio", true, 0).mode, "fall_cast");
  assert.equal(getAerialSpecialProfile("dio", false, 1).mode, "suspend");
  assert.equal(getAerialSpecialProfile("dio", true, 1).mode, "ground_only");
  assert.equal(getAerialSpecialProfile("optimus", false, 0).mode, "fall_cast");
  assert.equal(getAerialSpecialProfile("optimus", true, 0).mode, "suspend");
  assert.equal(getAerialSpecialProfile("optimus", true, 1).mode, "suspend");
  const narutoSuper = getAerialSpecialProfile("naruto", true, 0);
  assert.equal(narutoSuper.mode, "fall_cast");
  assert.ok(narutoSuper.gravityScale > 0 && narutoSuper.gravityScale < 0.2);
  assert.ok(narutoSuper.maxFallSpeed <= 150);
});
