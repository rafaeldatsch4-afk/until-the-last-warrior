import assert from "node:assert/strict";
import { test } from "node:test";
import {
  GHOSTRIDER_BIKE_SCALE,
  HELLCYCLE_FRAMES,
  canSkipIntro,
  getIntroSpec,
  hasCustomIntro,
  shouldPlayBattleIntro,
} from "./BattleIntroManager";

test("only ghostrider and doom have custom intros registered; existing fighters remain unchanged", () => {
  assert.equal(hasCustomIntro("ghostrider"), true);
  assert.equal(hasCustomIntro("GHOSTRIDER"), true);
  assert.equal(hasCustomIntro("doom"), true);
  assert.equal(hasCustomIntro("DOOM"), true);
  assert.equal(getIntroSpec("doom")?.kind, "portal");
  assert.equal(getIntroSpec("ghostrider")?.kind, "bike");
  for (const existing of ["goku", "vegeta", "naruto", "luffy", "kashimo", "chapolim", "spiderman", "batman", "minipekka"]) {
    assert.equal(hasCustomIntro(existing), false, existing);
  }
  assert.equal(shouldPlayBattleIntro("goku", "saitama"), false);
  assert.equal(shouldPlayBattleIntro("ghostrider", "saitama"), true);
  assert.equal(shouldPlayBattleIntro("saitama", "ghostrider"), true);
  assert.equal(shouldPlayBattleIntro("ghostrider", "ghostrider"), true);
  assert.equal(shouldPlayBattleIntro("doom", "goku"), true);
  assert.equal(shouldPlayBattleIntro("doom", "ghostrider"), true);
});

test("V7.41 intro spec orders ride -> brake -> steer -> dismount1 -> dismount2 -> snap -> bike_launch and skip unlocks safely", () => {
  const spec = getIntroSpec("ghostrider");
  assert.ok(spec);
  assert.ok(spec.durationMs >= 3200 && spec.durationMs <= 4200);
  assert.ok(
    spec.rideEndMs < spec.brakeEndMs &&
      spec.brakeEndMs < spec.steerEndMs &&
      spec.steerEndMs < spec.dismountMidMs &&
      spec.dismountMidMs < spec.dismountEndMs &&
      spec.dismountEndMs < spec.snapEndMs &&
      spec.snapEndMs < spec.durationMs,
  );
  assert.notEqual(HELLCYCLE_FRAMES.legOff, HELLCYCLE_FRAMES.stepClear);
  assert.notEqual(HELLCYCLE_FRAMES.steerTurn, HELLCYCLE_FRAMES.orangeBrake);
  assert.notEqual(HELLCYCLE_FRAMES.emptyAccelA, HELLCYCLE_FRAMES.emptyLeap);
  assert.notEqual(HELLCYCLE_FRAMES.emptyParked, HELLCYCLE_FRAMES.footDown);
  assert.equal(GHOSTRIDER_BIKE_SCALE, 2.25);

  assert.equal(canSkipIntro("idle", 500), false);
  assert.equal(canSkipIntro("playing", 100), false);
  assert.equal(canSkipIntro("playing", 260), true);
  assert.equal(canSkipIntro("finished", 1000), false);
  assert.equal(canSkipIntro("skipped", 1000), false);
});
