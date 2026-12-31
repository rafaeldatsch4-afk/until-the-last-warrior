import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DOOM_GOD_POWERS_VFX,
  DOOM_GOD_SHIELD_VFX,
  DOOM_LIMITS,
  DOOM_POWER_FRAMES,
  DOOM_POWERS_VFX,
  DOOM_SHIELD_FRAMES,
  DOOM_SHIELD_VFX,
  computeDoomAreaStrikeBox,
  computeDoomShieldPlacement,
  doomPowersTexture,
  doomShieldTexture,
  isTargetInsideDoomArea,
  resolveDoomPortalSteps,
} from "./DoomTechniques";

test("doom texture selectors never leak base green assets into God Emperor form", () => {
  assert.equal(doomShieldTexture(0), DOOM_SHIELD_VFX);
  assert.equal(doomShieldTexture(1), DOOM_GOD_SHIELD_VFX);
  assert.equal(doomPowersTexture(0), DOOM_POWERS_VFX);
  assert.equal(doomPowersTexture(1), DOOM_GOD_POWERS_VFX);
});

test("doom balance constants follow roster calibration", () => {
  assert.equal(DOOM_LIMITS.specialCost, 50);
  assert.equal(DOOM_LIMITS.superCost, 100);
  assert.ok(DOOM_LIMITS.baseMaxHp >= 240 && DOOM_LIMITS.baseMaxHp <= 280);
  assert.ok(DOOM_LIMITS.specialGodDamage > DOOM_LIMITS.specialBaseDamage);
  assert.ok(DOOM_LIMITS.superGodDamage > DOOM_LIMITS.superBaseDamage);
  assert.equal(DOOM_LIMITS.superBaseDamage, 115);
  assert.equal(DOOM_LIMITS.superGodDamage, 145);
  assert.equal(DOOM_SHIELD_FRAMES.shatter, 7);
  assert.equal(DOOM_POWER_FRAMES.cosmicColumn, 7);
});

test("computeDoomShieldPlacement anchors in front of palm and mirrors cleanly on flip", () => {
  const env = { left: 370, right: 430, top: 280, bottom: 465 };
  const right = computeDoomShieldPlacement({ x: 428, y: 350 }, 1, env);
  const left = computeDoomShieldPlacement({ x: 372, y: 350 }, -1, env);
  assert.equal(right.flipX, false);
  assert.equal(left.flipX, true);
  assert.equal(right.x, 428 + DOOM_LIMITS.shieldForwardOffset);
  assert.equal(left.x, 372 - DOOM_LIMITS.shieldForwardOffset);
  assert.ok(right.y >= env.top && right.y <= env.bottom);
  assert.ok(right.scaleY > right.scaleX, "shield perspective remains taller than wide");
});

test("computeDoomAreaStrikeBox locks onto cast position without homing and rejects dodged targets", () => {
  const area = computeDoomAreaStrikeBox(300, 560, 1, 466, 440, 125);
  assert.equal(area.centerX, 560);
  // Target standing in the signaled seal takes the hit
  assert.equal(
    isTargetInsideDoomArea({ left: 530, right: 590, top: 290, bottom: 466 }, area),
    true,
  );
  // Target who dashed out of the seal whiffs cleanly (no homing!)
  assert.equal(
    isTargetInsideDoomArea({ left: 710, right: 770, top: 290, bottom: 466 }, area),
    false,
  );
  // Out-of-range opponent clamps to superMaxRange in front of Doom
  const clamped = computeDoomAreaStrikeBox(120, 860, 1, 466, 440, 125);
  assert.equal(clamped.centerX, 560);
  assert.equal(
    isTargetInsideDoomArea({ left: 830, right: 880, top: 290, bottom: 466 }, clamped),
    false,
  );
});

test("resolveDoomPortalSteps walks Doom visibly out of portal for both P1 and P2", () => {
  const p1Open = resolveDoomPortalSteps(200, 1, 0.1);
  const p1Mid = resolveDoomPortalSteps(200, 1, 0.47);
  const p1End = resolveDoomPortalSteps(200, 1, 1);
  assert.equal(p1Open.portalFrame, DOOM_POWER_FRAMES.portalOpen);
  assert.equal(p1Open.walkActive, false);
  assert.equal(p1Mid.portalFrame, DOOM_POWER_FRAMES.portalFull);
  assert.equal(p1Mid.walkActive, true);
  assert.ok(p1Mid.x > p1Open.x && p1Mid.x < 200);
  assert.equal(p1End.x, 200);
  assert.equal(p1End.portalAlpha, 0);
  assert.equal(p1End.finished, true);

  const p2Open = resolveDoomPortalSteps(760, -1, 0.1);
  const p2Mid = resolveDoomPortalSteps(760, -1, 0.47);
  const p2End = resolveDoomPortalSteps(760, -1, 1);
  assert.ok(p2Open.x > 760);
  assert.ok(p2Mid.x < p2Open.x && p2Mid.x > 760);
  assert.equal(p2End.x, 760);
});
