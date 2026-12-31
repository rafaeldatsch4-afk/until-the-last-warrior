import test from "node:test";
import assert from "node:assert/strict";
import {
  DEADPOOL_LIMITS,
  areDeadpoolScabbardsEmpty,
  computeDeadpoolPistolTrajectory,
  getDeadpoolMeleeTotal,
  getDeadpoolSpecialTotal,
  getDeadpoolSuperTotal,
  resolveDeadpoolSuperCameraZoom,
} from "./DeadpoolTechniques.ts";

test("Deadpool single-form stats are calibrated between Tanjiro, Batman, and Spider-Man", () => {
  assert.equal(DEADPOOL_LIMITS.transformAvailable, false);
  assert.equal(DEADPOOL_LIMITS.maxHp, 230);
  assert.ok(DEADPOOL_LIMITS.maxHp > 225 && DEADPOOL_LIMITS.maxHp < 240);
  assert.equal(getDeadpoolMeleeTotal(), 45);
  assert.equal(getDeadpoolSpecialTotal(), 44);
  assert.equal(getDeadpoolSuperTotal(), DEADPOOL_LIMITS.superTotalDamage);
  assert.equal(DEADPOOL_LIMITS.superCost, 100);
  assert.equal(DEADPOOL_LIMITS.specialCost, 50);
  assert.equal(DEADPOOL_LIMITS.superMode, "ground_only");
});

test("scabbard state flips cleanly when katanas are drawn vs holstered", () => {
  assert.equal(areDeadpoolScabbardsEmpty("idle"), false);
  assert.equal(areDeadpoolScabbardsEmpty("ki_pistol"), false);
  assert.equal(areDeadpoolScabbardsEmpty("atk1"), true);
  assert.equal(areDeadpoolScabbardsEmpty("atk3"), true);
  assert.equal(areDeadpoolScabbardsEmpty("special_slash"), true);
  assert.equal(areDeadpoolScabbardsEmpty("super_flurry"), true);
});

test("stylized pistol KI aims horizontally on ground and diagonally down from air without retargeting", () => {
  const groundTarget = { left: 480, right: 540, top: 380, bottom: 480 };

  const groundShot = computeDeadpoolPistolTrajectory(260, 420, 1, groundTarget, {
    isAirborne: false,
    groundY: 480,
  });
  assert.equal(groundShot.isDiagonal, false);
  assert.equal(groundShot.pitchRad, 0);
  assert.equal(groundShot.dy, 0);

  const aerialShot = computeDeadpoolPistolTrajectory(260, 260, 1, groundTarget, {
    isAirborne: true,
    groundY: 480,
  });
  assert.equal(aerialShot.isDiagonal, true);
  assert.ok(aerialShot.pitchRad > 0);
  assert.ok(aerialShot.dy > 0);

  // Facing left mirrors cleanly
  const leftTarget = { left: 100, right: 160, top: 380, bottom: 480 };
  const aerialLeft = computeDeadpoolPistolTrajectory(380, 260, -1, leftTarget, {
    isAirborne: true,
    groundY: 480,
  });
  assert.equal(aerialLeft.isDiagonal, true);
  assert.ok(aerialLeft.dx < 0);
  assert.ok(aerialLeft.dy > 0);
});

test("100 KI camera zoom applies strictly on confirmed hit and always resets to null", () => {
  assert.equal(resolveDeadpoolSuperCameraZoom(false, false), null);
  assert.equal(resolveDeadpoolSuperCameraZoom(true, false), DEADPOOL_LIMITS.superCameraZoomOnHit);
  assert.equal(resolveDeadpoolSuperCameraZoom(true, true), null);
  assert.equal(resolveDeadpoolSuperCameraZoom(false, true), null);
});
