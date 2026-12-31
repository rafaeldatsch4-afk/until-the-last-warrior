import assert from "node:assert/strict";
import { test } from "node:test";
import { ARENA_WALL_LEFT, ARENA_WALL_RIGHT } from "../battle/ArenaPlacement";
import {
  GHOSTRIDER_BLUEFIRE_VFX,
  GHOSTRIDER_CINEMATIC_BLUE_VFX,
  GHOSTRIDER_CINEMATIC_VFX,
  GHOSTRIDER_HELLFIRE_VFX,
  computeChainLinkPoints,
  computeHellcycleChargeTargetX,
  computeIntroBikeTrajectory,
  computePenanceAnchor,
  ghostriderCinematicVfxTexture,
  ghostriderComboVfxFrame,
  ghostriderHellcycleRideFrames,
  ghostriderMoveNames,
  ghostriderVfxTexture,
  isPenanceStareInRange,
  resolvePenanceOutcome,
} from "./GhostRiderTechniques";

test("separates base orange and evolved blue forms cleanly", () => {
  assert.equal(ghostriderVfxTexture(0), GHOSTRIDER_HELLFIRE_VFX);
  assert.equal(ghostriderVfxTexture(1), GHOSTRIDER_BLUEFIRE_VFX);
  assert.equal(ghostriderCinematicVfxTexture(0), GHOSTRIDER_CINEMATIC_VFX);
  assert.equal(ghostriderCinematicVfxTexture(1), GHOSTRIDER_CINEMATIC_BLUE_VFX);
  assert.deepEqual(ghostriderHellcycleRideFrames(0), [0, 1]);
  assert.deepEqual(ghostriderHellcycleRideFrames(1), [4, 5]);
  assert.equal(ghostriderMoveNames(0).special, "INVESTIDA INFERNAL");
  assert.equal(ghostriderMoveNames(1).special, "INVESTIDA INFERNAL AZUL");
  assert.equal(ghostriderComboVfxFrame(0, 2).texture, GHOSTRIDER_HELLFIRE_VFX);
  assert.equal(ghostriderComboVfxFrame(1, 2).texture, GHOSTRIDER_BLUEFIRE_VFX);
});

test("computeChainLinkPoints keeps links continuously connected between hand and tip", () => {
  assert.deepEqual(computeChainLinkPoints({ x: 100, y: 100 }, { x: 100, y: 100 }), []);
  const pts = computeChainLinkPoints({ x: 100, y: 100 }, { x: 300, y: 200 }, 34);
  assert.ok(pts.length >= 4);
  for (let i = 1; i < pts.length; i++) {
    assert.ok(pts[i].x > pts[i - 1].x);
    assert.ok(pts[i].y > pts[i - 1].y);
    assert.ok(Math.abs(pts[i].angleRad - pts[0].angleRad) < 1e-6);
  }
});

test("computeHellcycleChargeTargetX never crosses arena boundaries", () => {
  const right = computeHellcycleChargeTargetX(ARENA_WALL_RIGHT - 90, 1, 500);
  const left = computeHellcycleChargeTargetX(ARENA_WALL_LEFT + 90, -1, 500);
  assert.ok(right <= ARENA_WALL_RIGHT - 70);
  assert.ok(left >= ARENA_WALL_LEFT + 70);
});

test("isPenanceStareInRange rejects far or high-air targets", () => {
  assert.equal(isPenanceStareInRange(400, 280, 560, 280, 1), true);
  assert.equal(isPenanceStareInRange(560, 280, 400, 280, -1), true);
  assert.equal(isPenanceStareInRange(400, 280, 780, 280, 1), false); // too far
  assert.equal(isPenanceStareInRange(400, 280, 520, 80, 1), false); // jumped over
  assert.equal(isPenanceStareInRange(400, 280, 280, 280, 1), false); // behind
});

test("computeIntroBikeTrajectory clears small & tall opponents overhead and exits opposite edge for P1 and P2", () => {
  const groundY = 440;
  // P1 -> tall opponent (e.g., Optimus)
  const p1Tall = computeIntroBikeTrajectory({
    startX: 184,
    dir: 1,
    groundY,
    opponentLeft: 560,
    opponentRight: 660,
    opponentTop: 180,
    exitX: 1240,
  });
  assert.ok(p1Tall.apexY <= 180 - 54, `expected apex ${p1Tall.apexY} <= 126`);
  const midP1 = p1Tall.sample(0.5);
  assert.ok(midP1.altitude > 200);
  assert.equal(midP1.phase, "jump");
  assert.equal(p1Tall.sample(0).x, 184);
  assert.equal(p1Tall.sample(1).x, 1240);

  // P2 mirrored -> small opponent (e.g., Mini PEKKA)
  const p2Small = computeIntroBikeTrajectory({
    startX: 776,
    dir: -1,
    groundY,
    opponentLeft: 260,
    opponentRight: 320,
    opponentTop: 310,
    exitX: -280,
    extraArcHeight: 48,
  });
  assert.ok(p2Small.apexY <= 310 - 54 - 48);
  assert.equal(p2Small.sample(0).phase, "accel");
  assert.equal(p2Small.sample(1).phase, "land_exit");
  assert.equal(p2Small.sample(1).x, -280);
});

test("computePenanceAnchor aligns collar grab and eyes without overlapping opponent sprites", () => {
  const cellEnv = { left: 520, right: 600, top: 260, bottom: 440 };
  const r = computePenanceAnchor(cellEnv, 1);
  assert.ok(r.grabX < cellEnv.left, "attacker stays left of defender");
  assert.ok(r.handTargetX >= cellEnv.left && r.handTargetX <= cellEnv.right);
  assert.ok(r.eyeTargetY > cellEnv.top && r.eyeTargetY < r.handTargetY);

  const l = computePenanceAnchor(cellEnv, -1);
  assert.ok(l.grabX > cellEnv.right, "attacker stays right of defender when mirrored");
});

test("resolvePenanceOutcome only triggers ko_finisher on real non-training HP 0 KO", () => {
  assert.equal(resolvePenanceOutcome({ hitConnected: false, wasGuarded: false, isTraining: false, defenderHpAfter: 0 }), "whiff");
  assert.equal(resolvePenanceOutcome({ hitConnected: true, wasGuarded: true, isTraining: false, defenderHpAfter: 0 }), "blocked");
  assert.equal(resolvePenanceOutcome({ hitConnected: true, wasGuarded: false, isTraining: true, defenderHpAfter: 0 }), "normal_hit");
  assert.equal(resolvePenanceOutcome({ hitConnected: true, wasGuarded: false, isTraining: false, defenderHpAfter: 45 }), "normal_hit");
  assert.equal(resolvePenanceOutcome({ hitConnected: true, wasGuarded: false, isTraining: false, defenderHpAfter: 0 }), "ko_finisher");
});
