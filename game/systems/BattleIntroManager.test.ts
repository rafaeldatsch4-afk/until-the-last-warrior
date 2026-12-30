import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canSkipIntro,
  getIntroSpec,
  hasCustomIntro,
  shouldPlayBattleIntro,
} from "./BattleIntroManager";

test("only ghostrider has a custom intro registered; existing fighters remain unchanged", () => {
  assert.equal(hasCustomIntro("ghostrider"), true);
  assert.equal(hasCustomIntro("GHOSTRIDER"), true);
  for (const existing of ["goku", "vegeta", "naruto", "luffy", "kashimo", "chapolim", "spiderman", "batman", "minipekka"]) {
    assert.equal(hasCustomIntro(existing), false, existing);
  }
  assert.equal(shouldPlayBattleIntro("goku", "saitama"), false);
  assert.equal(shouldPlayBattleIntro("ghostrider", "saitama"), true);
  assert.equal(shouldPlayBattleIntro("saitama", "ghostrider"), true);
  assert.equal(shouldPlayBattleIntro("ghostrider", "ghostrider"), true);
});

test("intro spec duration stays in the 2.5-3.5s cinematic window and skip unlocks after debounce", () => {
  const spec = getIntroSpec("ghostrider");
  assert.ok(spec);
  assert.ok(spec.durationMs >= 2500 && spec.durationMs <= 3500);
  assert.ok(spec.rideEndMs < spec.brakeEndMs && spec.brakeEndMs < spec.dismountEndMs && spec.dismountEndMs < spec.durationMs);

  assert.equal(canSkipIntro("idle", 500), false);
  assert.equal(canSkipIntro("playing", 100), false);
  assert.equal(canSkipIntro("playing", 260), true);
  assert.equal(canSkipIntro("finished", 1000), false);
  assert.equal(canSkipIntro("skipped", 1000), false);
});
