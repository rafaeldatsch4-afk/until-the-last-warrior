import assert from "node:assert/strict";
import { test } from "node:test";
import { isLocalUltraInstinctGuard, ultraInstinctGuardDamage, ultraInstinctParry } from "../battle/UltraInstinctGuard";
import { ultraInstinctContactFrame } from "../battle/vfx/UltraInstinctDodgeFrames";

test("only offline Goku Ultra Instinct receives the new reductions", () => {
  assert.equal(isLocalUltraInstinctGuard("goku", 2, false), true);
  for (const [key, level, online] of [["goku", 2, true], ["goku", 1, false], ["goku", 0, false], ["gohan", 2, false]] as const) {
    assert.equal(isLocalUltraInstinctGuard(key, level, online), false);
  }
  assert.equal(ultraInstinctGuardDamage(100, false), 15);
  assert.equal(ultraInstinctGuardDamage(100, true), 10);
  assert.equal(ultraInstinctGuardDamage(19, false), 2);
  assert.equal(ultraInstinctGuardDamage(19, true), 1);
});

test("a held press does not repeat parry; ranged preserves its signature window", () => {
  const input = { ranged: false, signatureDodge: false, age: 199, window: 200, used: false };
  assert.equal(ultraInstinctParry(input), true);
  assert.equal(ultraInstinctParry({ ...input, used: true }), false);
  assert.equal(ultraInstinctParry({ ...input, age: 200 }), false);
  assert.equal(ultraInstinctParry({ ...input, ranged: true }), false);
  assert.equal(ultraInstinctParry({ ...input, ranged: true, signatureDodge: true, age: 220 }), true);
  assert.equal(ultraInstinctParry({ ...input, ranged: true, signatureDodge: true, used: true }), false);
});

test("punch, kick and power each use different contact timing", () => {
  assert.equal(ultraInstinctContactFrame(20, "punch"), "ui-dodge-0");
  assert.equal(ultraInstinctContactFrame(20, "kick"), "ui-dodge-1");
  assert.equal(ultraInstinctContactFrame(85, "punch"), "ui-dodge-2");
  assert.equal(ultraInstinctContactFrame(175, "kick"), undefined);
  assert.equal(ultraInstinctContactFrame(175, "power"), "ui-dodge-2");
});
