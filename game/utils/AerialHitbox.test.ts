import assert from "node:assert/strict";
import { test } from "node:test";
import { ARENA_WALL_LEFT, ARENA_WALL_RIGHT } from "../battle/ArenaPlacement";
import {
  MIN_DIAGONAL_PITCH_RAD,
  beamOverlapsTargetY,
  beamSegmentIntersectsEnvelope,
  clampBeamLengthToArena,
  computeAerialBeamPitch,
  computeBeamTrajectory,
  horizontalBeamIntersectsEnvelope,
  horizontalBeamTargetDistance,
} from "./AerialHitbox";

const groundedEnemy = { left: 760, right: 860, top: 274, bottom: 466 };
const airborneEnemy = { left: 760, right: 860, top: 40, bottom: 210 };

test("misses grounded target when apex beam passes high overhead", () => {
  assert.equal(beamOverlapsTargetY(102, 30, groundedEnemy), false);
  assert.equal(
    horizontalBeamIntersectsEnvelope(420, 102, 30, 1, 0, 900, groundedEnemy),
    false,
  );

  const plan = horizontalBeamTargetDistance(420, 102, 30, 1, groundedEnemy, 135, 810);
  assert.equal(plan.willHitAtCurrentPos, false);
  // Passes cleanly past the grounded opponent rather than snapping short to enemy X
  assert.ok(plan.impactX > groundedEnemy.right);
  assert.ok(plan.impactX <= ARENA_WALL_RIGHT);
});

test("hits airborne and vertically aligned targets symmetrically facing right and left", () => {
  // Facing right
  assert.equal(
    horizontalBeamIntersectsEnvelope(420, 102, 30, 1, 0, 900, airborneEnemy),
    true,
  );
  const planRight = horizontalBeamTargetDistance(420, 102, 30, 1, airborneEnemy, 135, 810);
  assert.equal(planRight.willHitAtCurrentPos, true);
  assert.equal(planRight.impactX, 810);

  // Facing left
  const leftEnemy = { left: 260, right: 360, top: 40, bottom: 210 };
  assert.equal(
    horizontalBeamIntersectsEnvelope(820, 102, 30, -1, 0, 900, leftEnemy),
    true,
  );
  const planLeft = horizontalBeamTargetDistance(820, 102, 30, -1, leftEnemy, 135, 310);
  assert.equal(planLeft.willHitAtCurrentPos, true);
  assert.equal(planLeft.impactX, 310);
});

test("prevents fast beam tunneling via swept interval check", () => {
  const thinEnemy = { left: 790, right: 805, top: 274, bottom: 466 };
  assert.equal(
    horizontalBeamIntersectsEnvelope(300, 350, 30, 1, 0, 900, thinEnemy),
    true,
  );
  assert.equal(
    horizontalBeamIntersectsEnvelope(300, 350, 30, 1, 0, 480, thinEnemy),
    false,
  );
});

test("clamps beam lengths to arena walls on both sides", () => {
  assert.equal(clampBeamLengthToArena(1800, 1, 900), ARENA_WALL_RIGHT - 1800);
  assert.equal(clampBeamLengthToArena(200, -1, 900), 200 - ARENA_WALL_LEFT);
  assert.equal(clampBeamLengthToArena(ARENA_WALL_RIGHT + 50, 1, 300), 0);
  assert.equal(clampBeamLengthToArena(ARENA_WALL_LEFT - 50, -1, 300), 0);
});

test("aims diagonally downward from air above opponent symmetrically left and right", () => {
  const rightAim = computeAerialBeamPitch(420, 102, 1, groundedEnemy, true);
  assert.equal(rightAim.isDiagonal, true);
  assert.ok(rightAim.pitchRad >= MIN_DIAGONAL_PITCH_RAD);
  assert.ok(rightAim.bodyTiltRad > 0);

  const mirroredEnemy = { left: 260, right: 360, top: 274, bottom: 466 };
  const leftAim = computeAerialBeamPitch(700, 102, -1, mirroredEnemy, true);
  assert.equal(leftAim.isDiagonal, true);
  assert.equal(Math.round(leftAim.pitchRad * 10000), Math.round(rightAim.pitchRad * 10000));
  assert.equal(Math.round(leftAim.bodyTiltRad * 10000), Math.round(rightAim.bodyTiltRad * 10000));

  const rightTraj = computeBeamTrajectory(420, 102, 1, groundedEnemy, {
    isAirborne: true,
    halfHeight: 30,
    groundY: 466,
  });
  const leftTraj = computeBeamTrajectory(700, 102, -1, mirroredEnemy, {
    isAirborne: true,
    halfHeight: 30,
    groundY: 466,
  });
  assert.equal(rightTraj.isDiagonal, true);
  assert.equal(leftTraj.isDiagonal, true);
  assert.ok(rightTraj.dx > 0 && rightTraj.dy > 0);
  assert.ok(leftTraj.dx < 0 && leftTraj.dy > 0);
  // Clamps neatly at arena ground without piercing beneath floor
  assert.ok(rightTraj.endY <= 466 + 1e-6);
  assert.ok(leftTraj.endY <= 466 + 1e-6);
  assert.ok(rightTraj.endX <= ARENA_WALL_RIGHT + 1e-6);
  assert.ok(leftTraj.endX >= ARENA_WALL_LEFT - 1e-6);
});

test("keeps beam horizontal when grounded or at matching height, and blocks homing after dodge", () => {
  // Grounded stays horizontal
  const groundTraj = computeBeamTrajectory(420, 340, 1, groundedEnemy, {
    isAirborne: false,
    halfHeight: 30,
    groundY: 466,
  });
  assert.equal(groundTraj.isDiagonal, false);
  assert.equal(groundTraj.pitchRad, 0);
  assert.equal(groundTraj.dy, 0);

  // Same-level air vs air stays horizontal
  const airSameLevel = computeBeamTrajectory(420, 102, 1, airborneEnemy, {
    isAirborne: true,
    halfHeight: 30,
    groundY: 466,
  });
  assert.equal(airSameLevel.isDiagonal, false);
  assert.equal(airSameLevel.pitchRad, 0);

  // Target behind caster never aims backward
  const behind = computeAerialBeamPitch(900, 102, 1, groundedEnemy, true);
  assert.equal(behind.isDiagonal, false);

  // Locked diagonal ray hits target in its path
  const diag = computeBeamTrajectory(420, 102, 1, groundedEnemy, {
    isAirborne: true,
    halfHeight: 30,
    groundY: 466,
  });
  const hitCheck = beamSegmentIntersectsEnvelope(
    diag.originX,
    diag.originY,
    diag.dx,
    diag.dy,
    30,
    0,
    diag.length,
    groundedEnemy,
  );
  assert.equal(hitCheck.hit, true);
  assert.ok(hitCheck.impactX >= groundedEnemy.left - 30 && hitCheck.impactX <= groundedEnemy.right + 30);
  assert.ok(hitCheck.impactY >= groundedEnemy.top - 30 && hitCheck.impactY <= groundedEnemy.bottom + 30);

  // Enemy dodging far away misses the locked diagonal ray (no homing!)
  const dodgedEnemy = { left: 1200, right: 1300, top: 274, bottom: 466 };
  const missCheck = beamSegmentIntersectsEnvelope(
    diag.originX,
    diag.originY,
    diag.dx,
    diag.dy,
    30,
    0,
    diag.length,
    dodgedEnemy,
  );
  assert.equal(missCheck.hit, false);
});
