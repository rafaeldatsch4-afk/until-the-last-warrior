import assert from "node:assert/strict";
import { test } from "node:test";
import { canShowUltraInstinctDodge, ultraInstinctDodgeFrame } from "../battle/vfx/UltraInstinctDodgeFrames";

test("the cosmetic slip passes through entry, evasion and rebound exactly once", () => {
  assert.deepEqual([-1, 0, 35, 36, 118, 119, 185, 186, 900].map(ultraInstinctDodgeFrame), [
    undefined, "ui-dodge-0", "ui-dodge-0", "ui-dodge-1", "ui-dodge-1",
    "ui-dodge-2", "ui-dodge-2", undefined, undefined,
  ]);
});

test("attacks, damage, form changes and other fighters take priority over the slip", () => {
  for (const action of ["defend", "guardrecovery", "idle"]) {
    assert.ok(canShowUltraInstinctDodge("goku_ui_" + action));
    assert.ok(!canShowUltraInstinctDodge("gohan_ui_" + action));
    assert.ok(!canShowUltraInstinctDodge("goku_ssj_" + action));
    assert.ok(!canShowUltraInstinctDodge("goku_" + action));
  }
  for (const action of ["hit", "transform", "walk", "jump", "dash", "combo1", "charge", "genki"]) {
    assert.ok(!canShowUltraInstinctDodge("goku_ui_" + action));
  }
  assert.ok(!canShowUltraInstinctDodge(undefined));
});
