import assert from "node:assert/strict";
import { test } from "node:test";
import {
  WOLVERINE_CLAW_VFX,
  WOLVERINE_LIMITS,
  WOLVERINE_VFX_FRAMES,
  computeWolverineLockedDashX,
  wolverineSlashHits,
} from "./WolverineTechniques";

test("wolverine balance constants stay calibrated vs Batman/Tanjiro/Doom with no power creep", () => {
  assert.equal(WOLVERINE_CLAW_VFX, "wolverine-claw-vfx");
  assert.equal(WOLVERINE_VFX_FRAMES.sniktGlint, 2);
  assert.equal(WOLVERINE_LIMITS.baseMaxHp, 235);
  assert.equal(WOLVERINE_LIMITS.targetBodyHeightPx, 62);
  assert.equal(WOLVERINE_LIMITS.specialCost, 50);
  assert.equal(WOLVERINE_LIMITS.superCost, 100);
  const spTotal = WOLVERINE_LIMITS.specialHits.reduce((a, b) => a + b, 0);
  const supTotal = WOLVERINE_LIMITS.superHits.reduce((a, b) => a + b, 0);
  assert.equal(spTotal, 46);
  assert.equal(supTotal, 108);
  assert.ok(spTotal >= 40 && spTotal <= 54, "50 KI stays aligned with Batman/Tanjiro/Doom base");
  assert.ok(supTotal >= 84 && supTotal <= 115, "100 KI stays aligned with Batman/Tanjiro/Doom base");
});

test("computeWolverineLockedDashX clamps inside walls and stops cleanly before opponent", () => {
  // Right-facing dash stops minGap before rival instead of crossing through
  const rightStop = computeWolverineLockedDashX(300, 440, 1, 195);
  assert.equal(rightStop, 440 - WOLVERINE_LIMITS.minGapToOpponent);

  // Left-facing dash mirrors symmetrically
  const leftStop = computeWolverineLockedDashX(600, 460, -1, 195);
  assert.equal(leftStop, 460 + WOLVERINE_LIMITS.minGapToOpponent);

  // Whiff dash travels locked distance without exceeding arena wall
  assert.equal(computeWolverineLockedDashX(300, 900, 1, 195), 495);
  assert.equal(computeWolverineLockedDashX(1850, 1930, 1, 195, 68, 1932), 1862);
  assert.equal(computeWolverineLockedDashX(100, 20, -1, 195, 68, 1932), 88);
  assert.equal(computeWolverineLockedDashX(100, 600, -1, 195, 68, 1932), 68);
});

test("wolverineSlashHits enforces strict short-range directional & vertical melee hitbox", () => {
  // Opponent right in front -> HIT
  assert.equal(
    wolverineSlashHits(300, 380, 1, 114, { left: 380, right: 440, top: 290, bottom: 465 }),
    true,
  );
  // Opponent far away -> WHIFF
  assert.equal(
    wolverineSlashHits(300, 380, 1, 114, { left: 520, right: 580, top: 290, bottom: 465 }),
    false,
  );
  // Opponent behind attacker -> WHIFF
  assert.equal(
    wolverineSlashHits(400, 380, 1, 114, { left: 260, right: 320, top: 290, bottom: 465 }),
    false,
  );
  // Opponent jumping high overhead -> WHIFF
  assert.equal(
    wolverineSlashHits(300, 380, 1, 114, { left: 350, right: 410, top: 80, bottom: 210 }),
    false,
  );
  // Mirrored left-facing hit -> HIT
  assert.equal(
    wolverineSlashHits(500, 380, -1, 114, { left: 380, right: 440, top: 290, bottom: 465 }),
    true,
  );
});
