import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  DOOM_GOD_POWERS_VFX,
  DOOM_GOD_SHIELD_VFX,
  DOOM_LIMITS,
  DOOM_POWER_FRAMES,
  DOOM_POWERS_VFX,
  DOOM_SHIELD_FRAMES,
  DOOM_SHIELD_VFX,
  computeDoomAreaStrikeBox,
  computeDoomBeamVisualLayout,
  computeDoomShieldPlacement,
  doomPowersTexture,
  doomShieldTexture,
  isTargetInsideDoomArea,
  resolveDoomBeamContact,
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

test("computeDoomBeamVisualLayout keeps palm, perpendicular ring, beam core, and impact strictly collinear", () => {
  const cases: readonly { facing: 1 | -1; ox: number; oy: number; pitch: number; dist: number }[] = [
    { facing: 1, ox: 420, oy: 316, pitch: 0, dist: 200 },
    { facing: -1, ox: 540, oy: 316, pitch: 0, dist: 200 },
    { facing: 1, ox: 420, oy: 205, pitch: 0.62, dist: 260 },
    { facing: -1, ox: 540, oy: 205, pitch: 0.62, dist: 260 },
  ];
  for (const c of cases) {
    const dx = c.facing * Math.cos(c.pitch);
    const dy = Math.sin(c.pitch);
    const ex = c.ox + dx * c.dist;
    const ey = c.oy + dy * c.dist;
    const layout = computeDoomBeamVisualLayout(c.ox, c.oy, dx, dy, ex, ey, c.facing);
    assert.ok(layout.ringDist > 0 && layout.ringDist < layout.beamLen);
    assert.equal(layout.ringAngleRad, layout.beamAngleRad);
    // Perpendicular distance from ring center and beam midpoint to ray (origin -> end)
    const ringPerp = Math.abs((layout.ringX - c.ox) * (-dy) + (layout.ringY - c.oy) * dx);
    const midPerp = Math.abs((layout.midX - c.ox) * (-dy) + (layout.midY - c.oy) * dx);
    assert.ok(ringPerp < 0.01, `ring perpendicular drift ${ringPerp}`);
    assert.ok(midPerp < 0.01, `beam mid perpendicular drift ${midPerp}`);
    // Rotated vertical ring axis (-sin(rot), cos(rot)) must be orthogonal to (dx, dy)
    const dot = (-Math.sin(layout.ringAngleRad)) * dx + Math.cos(layout.ringAngleRad) * dy;
    assert.ok(Math.abs(dot) < 1e-6, `ring axis dot ray=${dot}`);
  }
});

test("resolveDoomBeamContact lands impact on target body along ray and whiffs full distance on dodge", () => {
  const ox = 420, oy = 205;
  const pitch = 0.64;
  const dx = Math.cos(pitch), dy = Math.sin(pitch);
  const env = { left: 585, right: 655, top: 285, bottom: 465 };
  const hit = resolveDoomBeamContact(ox, oy, dx, dy, 540, env, {
    radius: 24, arenaMinX: 50, arenaMaxX: 1950, groundY: 466,
  });
  assert.equal(hit.hit, true);
  // Contact must lie strictly along the ray and reach inside target horizontal span
  const perp = Math.abs((hit.impactX - ox) * (-dy) + (hit.impactY - oy) * dx);
  assert.ok(perp < 0.01, `impact drifted off ray by ${perp}`);
  assert.ok(hit.impactX >= env.left - 24 && hit.impactX <= env.right + 24, `impactX=${hit.impactX} should meet target`);
  // Dodged target far right -> honest whiff running full locked distance
  const dodged = { left: 820, right: 890, top: 285, bottom: 465 };
  const miss = resolveDoomBeamContact(ox, oy, dx, dy, 540, dodged, {
    radius: 24, arenaMinX: 50, arenaMaxX: 1950, groundY: 466,
  });
  assert.equal(miss.hit, false);
  assert.ok(miss.distance > 300);
});

test("doom beam-2 and beam-3 atlas frames contain no baked horizontal beam jet", () => {
  for (const key of ["doom", "doom_ssj"] as const) {
    const raw = readFileSync(resolve(process.cwd(), `game/assets/fighter-motion/${key}.json`), "utf8");
    const atlas = JSON.parse(raw) as {
      frames: Record<string, { spriteSourceSize: { w: number } }>;
      motions: { frames: Record<string, [number, number]> };
    };
    for (const frameName of ["beam-2", "beam-3"] as const) {
      const w = atlas.frames[frameName].spriteSourceSize.w;
      const [sx] = atlas.motions.frames[frameName];
      assert.ok(w <= 78, `${key} ${frameName} width=${w} exceeds 78 (baked beam regression)`);
      assert.ok(sx <= 142, `${key} ${frameName} socketX=${sx} exceeds 142 (socket pulled onto baked beam)`);
    }
  }
});
