import { test } from "node:test";
import assert from "node:assert/strict";
import { guardPostureStyle } from "../battle/GuardPostureStyle";

test("either HUD labels the break even after posture resets to zero", () => {
  assert.equal(guardPostureStyle(0, true, true).text, "Guarda quebrada");
  assert.equal(guardPostureStyle(0, true, false).text, "Guarda quebrada");
  assert.equal(guardPostureStyle(0, false, true).text, "🛡️ POSTURA");
  assert.equal(guardPostureStyle(0, false, false).text, "POSTURA 🛡️");
});

test("ordinary posture warnings are unchanged", () => {
  assert.equal(guardPostureStyle(.85, false, true).text, "⚠️ POSTURA CRÍTICA!");
  assert.equal(guardPostureStyle(.5, false, false).text, "INSTÁVEL 🛡️");
});
