import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AERIAL_MIN_Y,
  AIR_HIT_STUN_MS,
  LANDING_LOCK_MS,
  MAX_STEP_DELTA_MS,
  beginAerialSpecial,
  canExtendAirCombo,
  canStartAerialSpecial,
  canStartJump,
  computeAirComboDamageScale,
  createAirComboTrack,
  createAerialState,
  enterAerialExecute,
  enterAerialSuspend,
  finishAerialSpecial,
  interruptAerialOnDamage,
  isAerialSuspended,
  isAirborneState,
  isInApexBand,
  resetAerialToGround,
  startJump,
  stepAerialPhysics,
} from "./AerialCombat";
import { getAerialSpecialProfile } from "../utils/AerialSpecialCatalog";

const GROUND_Y = 280;

function runUntil(
  initial: ReturnType<typeof createAerialState>,
  stop: (s: ReturnType<typeof createAerialState>) => boolean,
  stepMs = 16,
  maxSteps = 400,
) {
  let state = initial;
  const events: string[] = [];
  for (let i = 0; i < maxSteps && !stop(state); i++) {
    const res = stepAerialPhysics(state, stepMs, 0, 360);
    state = res.next;
    events.push(...res.events);
  }
  return { state, events };
}

test("completes a full jump arc: ascent -> apex -> fall -> landing -> grounded", () => {
  const s0 = createAerialState(GROUND_Y);
  assert.equal(canStartJump(s0), true);
  assert.equal(isAirborneState(s0), false);

  const jumped = startJump(s0);
  assert.equal(jumped.state, "jumping");
  assert.equal(canStartJump(jumped), false);
  assert.equal(isAirborneState(jumped), true);

  const toFall = runUntil(jumped, (s) => s.state === "falling", 16);
  assert.equal(toFall.state.state, "falling");
  assert.ok(toFall.state.y < GROUND_Y - 200);
  assert.ok(toFall.state.y >= AERIAL_MIN_Y);
  assert.ok(toFall.events.includes("entered_fall"));

  const toLand = runUntil(toFall.state, (s) => s.state === "landing", 16);
  assert.equal(toLand.state.state, "landing");
  assert.equal(toLand.state.y, GROUND_Y);
  assert.ok(toLand.events.includes("landed"));
  assert.equal(canStartJump(toLand.state), false);

  const toGround = runUntil(toLand.state, (s) => s.state === "grounded", 16);
  assert.equal(toGround.state.state, "grounded");
  assert.ok(toGround.events.includes("grounded"));
  assert.equal(toGround.state.airSpecialUsed, false);
  assert.equal(canStartJump(toGround.state), true);
});

test("allows Goku suspend special during ascent, apex, and descent and holds Y steady", () => {
  const profile = getAerialSpecialProfile("goku", false, 0);
  const jumped = startJump(createAerialState(GROUND_Y));

  // Ascent
  const ascent = stepAerialPhysics(jumped, 64, 0, 360).next;
  assert.equal(ascent.state, "jumping");
  assert.equal(canStartAerialSpecial(ascent, profile), true);

  // Apex
  const apex = runUntil(jumped, (s) => isInApexBand(s), 8).state;
  assert.equal(isInApexBand(apex), true);
  assert.equal(canStartAerialSpecial(apex, profile), true);

  // Descent
  const descent = runUntil(jumped, (s) => s.state === "falling" && s.vy > 300, 16).state;
  assert.equal(descent.state, "falling");
  assert.equal(canStartAerialSpecial(descent, profile), true);

  // Suspend holds Y with vy = 0 during prep -> suspend -> execute
  let active = beginAerialSpecial(apex, profile, 1);
  const holdY = active.y;
  assert.equal(active.state, "aerial_prep");
  assert.equal(active.vy, 0);
  assert.equal(isAerialSuspended(active), true);

  active = enterAerialSuspend(active, 1);
  assert.equal(active.state, "aerial_suspend");
  active = enterAerialExecute(active, 1);
  assert.equal(active.state, "aerial_execute");

  for (let i = 0; i < 40; i++) {
    const res = stepAerialPhysics(active, 16, 1, 360);
    active = res.next;
    assert.equal(res.dx, 0);
    assert.equal(active.y, holdY);
  }

  // Recovery -> fall -> land -> grounded
  const rec = finishAerialSpecial(active, 1);
  assert.equal(rec.state, "aerial_recovery");
  const afterRec = runUntil(rec, (s) => s.state === "falling", 16);
  assert.ok(afterRec.events.includes("entered_fall"));
  const landed = runUntil(afterRec.state, (s) => s.state === "grounded", 16);
  assert.equal(landed.state.y, GROUND_Y);
  assert.ok(landed.events.includes("landed"));
  assert.ok(landed.events.includes("grounded"));
});

test("applies slow gravity for fall_cast and air_dash, and rejects ground_only", () => {
  const baseAir = stepAerialPhysics(startJump(createAerialState(GROUND_Y)), 120, 0, 360).next;

  const fallProfile = getAerialSpecialProfile("spiderman", false, 0);
  assert.equal(fallProfile.mode, "fall_cast");
  let fallCast = beginAerialSpecial(baseAir, fallProfile, 2);
  const startY = fallCast.y;
  for (let i = 0; i < 12; i++) {
    fallCast = stepAerialPhysics(fallCast, 16, 1, 360).next;
  }
  assert.ok(fallCast.y > startY);
  assert.ok(fallCast.vy <= fallProfile.maxFallSpeed);

  const dashProfile = getAerialSpecialProfile("tanjiro", false, 0);
  assert.equal(dashProfile.mode, "air_dash");
  let airDash = beginAerialSpecial(baseAir, dashProfile, 3);
  for (let i = 0; i < 10; i++) {
    airDash = stepAerialPhysics(airDash, 16, 0, 360).next;
  }
  assert.ok(airDash.vy <= dashProfile.maxFallSpeed);

  const miniPekka = getAerialSpecialProfile("minipekka", false, 0);
  assert.equal(miniPekka.mode, "ground_only");
  assert.equal(canStartAerialSpecial(baseAir, miniPekka), false);
  assert.equal(canStartAerialSpecial(baseAir, getAerialSpecialProfile("minipekka", true, 0)), false);
});

test("prevents stacking, double air specials per jump, and restarting during recovery/landing", () => {
  const profile = getAerialSpecialProfile("goku", false, 0);
  const air = stepAerialPhysics(startJump(createAerialState(GROUND_Y)), 120, 0, 360).next;
  const active = beginAerialSpecial(air, profile, 10);
  assert.equal(active.airSpecialUsed, true);
  assert.equal(canStartAerialSpecial(active, profile), false);

  const rec = finishAerialSpecial(active, 10);
  assert.equal(rec.state, "aerial_recovery");
  assert.equal(canStartAerialSpecial(rec, profile), false);

  const fallingAgain = runUntil(rec, (s) => s.state === "falling", 16).state;
  assert.equal(fallingAgain.airSpecialUsed, true);
  assert.equal(canStartAerialSpecial(fallingAgain, profile), false);

  const landing = { ...fallingAgain, state: "landing" as const, y: GROUND_Y, landingRemainingMs: LANDING_LOCK_MS };
  assert.equal(canStartAerialSpecial(landing, profile), false);
});

test("triggers suspend_timeout watchdog so a fighter can never hover indefinitely", () => {
  const profile = { ...getAerialSpecialProfile("goku", false, 0), maxSuspendMs: 400 };
  const air = stepAerialPhysics(startJump(createAerialState(GROUND_Y)), 160, 0, 360).next;
  let state = beginAerialSpecial(air, profile, 7);
  const events: string[] = [];
  for (let i = 0; i < 30; i++) {
    const res = stepAerialPhysics(state, 32, 0, 360);
    state = res.next;
    events.push(...res.events);
    if (state.state === "aerial_recovery") break;
  }
  assert.ok(events.includes("suspend_timeout"));
  assert.equal(state.state, "aerial_recovery");
  assert.equal(state.actionToken, 0);
});

test("interruptAerialOnDamage restores gravity immediately and lands naturally", () => {
  const profile = getAerialSpecialProfile("goku", false, 0);
  const air = runUntil(startJump(createAerialState(GROUND_Y)), (s) => isInApexBand(s), 8).state;
  const suspended = beginAerialSpecial(air, profile, 9);
  const hit = interruptAerialOnDamage(suspended, -1);

  assert.equal(hit.state, "aerial_hit");
  assert.equal(hit.activeMode, null);
  assert.equal(hit.activeGravityScale, 1);
  assert.equal(hit.actionToken, 0);
  assert.equal(hit.hitStunRemainingMs, AIR_HIT_STUN_MS);

  const landed = runUntil(hit, (s) => s.state === "grounded", 16);
  assert.equal(landed.state.y, GROUND_Y);
  assert.ok(landed.events.includes("landed"));
});

test("caps delta to MAX_STEP_DELTA_MS for low-FPS stability and resets cleanly", () => {
  const jumped = startJump(createAerialState(GROUND_Y));
  const lowFpsStep = stepAerialPhysics(jumped, 120, 0, 360).next;
  const cappedStep = stepAerialPhysics(jumped, MAX_STEP_DELTA_MS, 0, 360).next;
  assert.equal(lowFpsStep.y, cappedStep.y);
  assert.equal(lowFpsStep.vy, cappedStep.vy);

  const reset = resetAerialToGround(lowFpsStep, GROUND_Y);
  assert.equal(reset.state, "grounded");
  assert.equal(reset.y, GROUND_Y);
  assert.equal(reset.vy, 0);
  assert.equal(reset.airSpecialUsed, false);
});

test("provides deterministic scaffolding helpers for future air combos", () => {
  const track = createAirComboTrack();
  assert.equal(track.phase, "none");
  assert.equal(canExtendAirCombo(track), true);
  assert.equal(canExtendAirCombo({ phase: "juggling", hits: 4, canEscape: false }), false);
  assert.equal(canExtendAirCombo({ phase: "juggling", hits: 2, canEscape: true }), false);
  assert.equal(computeAirComboDamageScale(0), 1.0);
  assert.ok(computeAirComboDamageScale(1) < 1.0);
  assert.equal(computeAirComboDamageScale(99), 0.6);
});
