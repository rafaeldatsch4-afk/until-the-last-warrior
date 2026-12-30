import assert from "node:assert/strict";
import { test } from "node:test";
import { ARENA_WALL_LEFT, ARENA_WALL_RIGHT } from "../battle/ArenaPlacement";
import {
  GHOSTRIDER_BLUEFIRE_VFX,
  GHOSTRIDER_HELLFIRE_VFX,
  computeChainLinkPoints,
  computeHellcycleChargeTargetX,
  ghostriderComboVfxFrame,
  ghostriderHellcycleRideFrames,
  ghostriderMoveNames,
  ghostriderVfxTexture,
  isPenanceStareInRange,
} from "./GhostRiderTechniques";

test("separates base orange and evolved blue forms cleanly", () => {
  assert.equal(ghostriderVfxTexture(0), GHOSTRIDER_HELLFIRE_VFX);
  assert.equal(ghostriderVfxTexture(1), GHOSTRIDER_BLUEFIRE_VFX);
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
