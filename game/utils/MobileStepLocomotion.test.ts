import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MOBILE_STEP,
  createMobileStepState,
  detectFootfallTransfer,
  sampleDistanceRushFrame,
  updateLocomotionIntent,
} from "./MobileStepLocomotion";

test("holding a direction transitions cleanly: idle -> impulse -> stride -> rush -> brake -> idle", () => {
  let state = createMobileStepState();
  assert.equal(state.phase, "idle");

  // Frame 1: launch impulse
  state = updateLocomotionIntent({ prev: state, dir: 1, deltaMs: 16, nowMs: 16 });
  assert.equal(state.phase, "impulse");
  assert.equal(state.justStartedOrPivoted, true);
  assert.equal(state.impulseWindow, true);
  assert.ok(state.speedMultiplier >= MOBILE_STEP.IMPULSE_MIN_SPEED && state.speedMultiplier < 1);

  // Advance into grounded stride
  for (let t = 32; t <= 160; t += 16) {
    state = updateLocomotionIntent({ prev: state, dir: 1, deltaMs: 16, nowMs: t });
  }
  assert.equal(state.phase, "stride");
  assert.equal(state.justStartedOrPivoted, false);
  assert.equal(state.speedMultiplier, 1);

  // Continue holding past RUSH_THRESHOLD_MS -> accelerates into combat rush
  for (let t = 176; t <= 560; t += 16) {
    state = updateLocomotionIntent({ prev: state, dir: 1, deltaMs: 16, nowMs: t });
  }
  assert.equal(state.phase, "rush");
  assert.equal(state.rushProgress, 1);
  assert.equal(state.speedMultiplier, MOBILE_STEP.RUSH_MAX_SPEED);

  // Release -> brief planted brake retaining rush origin flag
  state = updateLocomotionIntent({ prev: state, dir: 0, deltaMs: 16, nowMs: 576 });
  assert.equal(state.phase, "brake");
  assert.equal(state.brakeFromRush, true);
  assert.equal(state.brakeDir, 1);
  assert.ok(state.speedMultiplier > 0 && state.speedMultiplier < 0.5);

  // Finish brake window -> returns cleanly to idle
  for (let t = 592; t <= 700; t += 16) {
    state = updateLocomotionIntent({ prev: state, dir: 0, deltaMs: 16, nowMs: t });
  }
  assert.equal(state.phase, "idle");
  assert.equal(state.speedMultiplier, 0);
});

test("reversing direction triggers a fresh pivot impulse immediately", () => {
  let state = createMobileStepState();
  for (let t = 16; t <= 520; t += 16) {
    state = updateLocomotionIntent({ prev: state, dir: 1, deltaMs: 16, nowMs: t });
  }
  assert.equal(state.phase, "rush");

  state = updateLocomotionIntent({ prev: state, dir: -1, deltaMs: 16, nowMs: 536 });
  assert.equal(state.phase, "impulse");
  assert.equal(state.dir, -1);
  assert.equal(state.justStartedOrPivoted, true);
  assert.equal(state.rushArtPos, 0);
});

test("distance-driven rush sampling freezes when blocked (zero moonwalk)", () => {
  const start = sampleDistanceRushFrame(0, 0, 6, 64);
  assert.equal(start.frameIndex, 0);
  assert.equal(start.artPos, 0);

  const half = sampleDistanceRushFrame(start.artPos, 32, 6, 64);
  assert.equal(half.frameIndex, 3);

  const blocked = sampleDistanceRushFrame(half.artPos, 0, 6, 64);
  assert.equal(blocked.frameIndex, half.frameIndex);
  assert.equal(blocked.artPos, half.artPos);

  const wrap = sampleDistanceRushFrame(half.artPos, 32, 6, 64);
  assert.equal(wrap.artPos, 0);
  assert.equal(wrap.frameIndex, 0);
});

test("footfall transfer emits throttled dust strictly on leg exchanges", () => {
  const first = detectFootfallTransfer(-1, 2, 24, 100, -1000);
  assert.equal(first.emitDust, false);
  assert.equal(first.side, 0);

  const same = detectFootfallTransfer(first.side, 12, 24, 200, first.nextDustAt);
  assert.equal(same.emitDust, false);

  const swap = detectFootfallTransfer(same.side, 25, 24, 300, same.nextDustAt);
  assert.equal(swap.emitDust, true);
  assert.equal(swap.side, 1);

  const tooSoon = detectFootfallTransfer(swap.side, 4, 24, 420, swap.nextDustAt);
  assert.equal(tooSoon.emitDust, false);

  const ready = detectFootfallTransfer(tooSoon.side, 26, 24, 600, tooSoon.nextDustAt);
  assert.equal(ready.emitDust, true);
});

test("online determinism disables speed multiplier scaling while keeping visual states", () => {
  let state = createMobileStepState();
  for (let t = 16; t <= 520; t += 16) {
    state = updateLocomotionIntent({ prev: state, dir: 1, deltaMs: 16, nowMs: t, canAccelerate: false });
    assert.equal(state.speedMultiplier, 1);
  }
  assert.equal(state.phase, "rush");
  state = updateLocomotionIntent({ prev: state, dir: 0, deltaMs: 16, nowMs: 536, canAccelerate: false });
  assert.equal(state.phase, "brake");
  assert.equal(state.speedMultiplier, 0);
});

test("analog mobile joystick magnitude modulates speed smoothly without dropping below minimum", () => {
  let state = createMobileStepState();
  for (let t = 16; t <= 200; t += 16) {
    state = updateLocomotionIntent({ prev: state, dir: 1, stickMagnitude: 0.35, deltaMs: 16, nowMs: t });
  }
  assert.equal(state.phase, "stride");
  assert.ok(state.speedMultiplier >= MOBILE_STEP.STICK_MIN_SCALE && state.speedMultiplier < 0.85);
});
