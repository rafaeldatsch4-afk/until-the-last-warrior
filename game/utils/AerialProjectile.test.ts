import assert from "node:assert/strict";
import { test } from "node:test";
import { ARENA_WALL_LEFT, ARENA_WALL_RIGHT, type FighterEnvelope } from "../battle/ArenaPlacement";
import { createAerialState } from "../systems/AerialCombat";
import {
  computeLuffyAerialDropY,
  computeProjectileTrajectory,
  envelopeCenter,
  isFighterAirborneForAim,
  spriteAngleForDirection,
  sweptCircleHitsEnvelope,
} from "./AerialProjectile";

const env = (cx: number, bottom = 500, w = 80, h = 150): FighterEnvelope => ({
  left: cx - w * 0.5,
  right: cx + w * 0.5,
  top: bottom - h,
  bottom,
});

test("grounded shots stay strictly horizontal in both directions", () => {
  const rightTarget = env(720, 500);
  const trajR = computeProjectileTrajectory(320, 420, 1, rightTarget, {
    isAirborne: false,
    maxDistance: 700,
    groundY: 500,
  });
  assert.equal(trajR.isDiagonal, false);
  assert.equal(trajR.dy, 0);
  assert.equal(trajR.pitchRad, 0);
  assert.ok(trajR.endX <= ARENA_WALL_RIGHT);

  const leftTarget = env(260, 500);
  const trajL = computeProjectileTrajectory(680, 420, -1, leftTarget, {
    isAirborne: false,
    maxDistance: 700,
    groundY: 500,
  });
  assert.equal(trajL.isDiagonal, false);
  assert.equal(trajL.dy, 0);
  assert.ok(trajL.endX >= ARENA_WALL_LEFT);
});

test("airborne shots above opponent lock downward diagonal and clamp to ground/walls", () => {
  const groundedR = env(700, 500);
  const trajR = computeProjectileTrajectory(320, 210, 1, groundedR, {
    isAirborne: true,
    maxDistance: 900,
    groundY: 500,
  });
  assert.equal(trajR.isDiagonal, true);
  assert.ok(trajR.dx > 0);
  assert.ok(trajR.dy > 0);
  assert.ok(trajR.endY <= 500.01);
  assert.ok(trajR.endX <= ARENA_WALL_RIGHT);

  const groundedL = env(300, 500);
  const trajL = computeProjectileTrajectory(700, 210, -1, groundedL, {
    isAirborne: true,
    maxDistance: 900,
    groundY: 500,
  });
  assert.equal(trajL.isDiagonal, true);
  assert.ok(trajL.dx < 0);
  assert.ok(trajL.dy > 0);
  assert.ok(trajL.endY <= 500.01);
  assert.ok(trajL.endX >= ARENA_WALL_LEFT);
});

test("same-level airborne target or target behind keeps horizontal shot", () => {
  const sameLevel = env(700, 290);
  const trajSame = computeProjectileTrajectory(320, 215, 1, sameLevel, {
    isAirborne: true,
    maxDistance: 700,
    groundY: 500,
  });
  assert.equal(trajSame.isDiagonal, false);
  assert.equal(trajSame.dy, 0);

  const behind = env(200, 500);
  const trajBehind = computeProjectileTrajectory(600, 210, 1, behind, {
    isAirborne: true,
    maxDistance: 700,
    groundY: 500,
  });
  assert.equal(trajBehind.isDiagonal, false);
  assert.equal(trajBehind.dx, 1);
  assert.equal(trajBehind.dy, 0);
});

test("sweptCircleHitsEnvelope prevents tunneling and misses dodged or high shots", () => {
  const target = env(600, 500);
  // Direct long step (low FPS) crossing entire fighter body
  const hit = sweptCircleHitsEnvelope(300, 420, 900, 420, 16, target);
  assert.equal(hit.hit, true);
  assert.ok(hit.impactX >= target.left - 16 && hit.impactX <= target.right + 16);

  // High horizontal shot over grounded target
  const missHigh = sweptCircleHitsEnvelope(300, 200, 900, 200, 16, target);
  assert.equal(missHigh.hit, false);

  // Post-fire dodge: target jumped out of the locked path
  const dodgedTarget = env(600, 250, 80, 140); // y: 110..250
  const missDodge = sweptCircleHitsEnvelope(300, 420, 900, 420, 16, dodgedTarget);
  assert.equal(missDodge.hit, false);
});

test("spriteAngleForDirection never flips sprites upside down", () => {
  assert.equal(spriteAngleForDirection(1, 0, false), 0);
  assert.equal(spriteAngleForDirection(-1, 0, true), 0);
  const angleR = spriteAngleForDirection(0.86, 0.5, false);
  const angleLFlipped = spriteAngleForDirection(-0.86, 0.5, true);
  assert.ok(angleR > 0 && angleR < 1.1);
  assert.ok(angleLFlipped < 0 && angleLFlipped > -1.1);
});

test("computeLuffyAerialDropY keeps grounded fist horizontal and drops diagonally in air", () => {
  const target = env(600, 500);
  const grounded = computeLuffyAerialDropY(300, 420, 1, 350, target, false, 500);
  assert.equal(grounded.isDiagonal, false);
  assert.equal(grounded.targetY, 420);

  const airborne = computeLuffyAerialDropY(300, 220, 1, 350, target, true, 500);
  assert.equal(airborne.isDiagonal, true);
  assert.ok(airborne.targetY > 220);
  assert.ok(airborne.targetY <= 480);

  // Close-range Gear 5 aerial jab (handY=117, forwardX=79, reach=179, target bottom=466)
  const closeTarget = env(565, 466, 70, 150);
  const closeG5 = computeLuffyAerialDropY(486, 117, 1, 179, closeTarget, true, 466);
  assert.equal(closeG5.isDiagonal, true);
  assert.ok(closeG5.targetY >= 340 && closeG5.targetY <= 442, `expected torso Y, got ${closeG5.targetY}`);
  assert.ok(closeG5.travelX <= 110, `expected no horizontal overshoot, got ${closeG5.travelX}`);

  const c = envelopeCenter(target);
  assert.equal(c.x, 600);
  assert.equal(c.y, 425);
});

test("isFighterAirborneForAim switches to grounded when fall_cast reaches floor", () => {
  const executingAir = { ...createAerialState(500), state: "aerial_execute" as const, y: 360 };
  assert.equal(isFighterAirborneForAim(executingAir, 360, 500), true);
  // Touched ground during fall_cast windup: treat release as grounded horizontal
  const executingAtFloor = { ...createAerialState(500), state: "aerial_execute" as const, y: 500 };
  assert.equal(isFighterAirborneForAim(executingAtFloor, 495, 500), false);
  assert.equal(isFighterAirborneForAim(executingAtFloor, 500, 500), false);
  // Null aerial state but elevated sprite still counts as airborne
  assert.equal(isFighterAirborneForAim(null, 450, 500), true);
  assert.equal(isFighterAirborneForAim(null, 496, 500), false);
});
