import assert from "node:assert/strict";
import test from "node:test";
import {
  computeSpiritBombTargetPoint,
  flySpiritBomb,
  gatherSpiritBomb,
  normalizeSpiritBombBodyHeight,
  SPIRIT_ART_BOTTOM,
  SPIRIT_FLIGHT_MS,
  SPIRIT_GATHER_MS,
  SPIRIT_IMPACT_MS,
  spiritBombOverlapsTarget,
} from "../battle/vfx/SpiritBombPath";
import { getAttackSocket } from "../sprites/CombatPoses";

test("Spirit Bomb stays above the palms as it grows", () => {
  const palm = { x: 150, y: 200 };
  const bodyHeight = 198;
  const first = gatherSpiritBomb(palm, 0, 1, bodyHeight);
  const charged = gatherSpiritBomb(palm, 1, 1, bodyHeight);
  assert.ok(.7 <= 2 * first.radius / bodyHeight * SPIRIT_ART_BOTTOM);
  assert.ok(2 * first.radius / bodyHeight <= .9);
  assert.ok(2 * charged.radius / bodyHeight * SPIRIT_ART_BOTTOM >= 2.2);
  let previous = 0;
  for (let i = 0; i <= 20; i++) {
    const point = gatherSpiritBomb(palm, i / 20, 1, bodyHeight);
    const mirror = gatherSpiritBomb(palm, i / 20, -1, bodyHeight);
    assert.ok(point.radius >= previous);
    assert.ok(Math.abs(point.y + point.radius * SPIRIT_ART_BOTTOM - (palm.y - 4)) < 1e-9);
    assert.equal(point.x + mirror.x, 2 * palm.x);
    assert.equal(point.y, mirror.y);
    previous = point.radius;
  }
});

test("Spirit Bomb despawn and impact retain their existing offsets and mirror the flight", () => {
  const start = { x: 400, y: 140 }, push = { x: 460, y: 100 }, end = { x: 710, y: 410 };
  assert.deepEqual(flySpiritBomb(start, push, end, 0), start);
  assert.deepEqual(flySpiritBomb(start, push, end, 1), end);
  assert.ok(flySpiritBomb(start, push, end, .15).x > start.x + 20);
  const mirror = ({ x, y }: typeof start) => ({ x: 800 - x, y });
  const point = flySpiritBomb(start, push, end, .45);
  const reflected = flySpiritBomb(mirror(start), mirror(push), mirror(end), .45);
  assert.ok(Math.abs(point.x + reflected.x - 800) < 1e-9);
  assert.equal(point.y, reflected.y);
  assert.deepEqual([SPIRIT_GATHER_MS, SPIRIT_FLIGHT_MS, SPIRIT_IMPACT_MS], [1500, 700, 300]);
});

test("a target close to Goku never makes the projectile overshoot horizontally", () => {
  const start = { x: 400, y: 150 }, push = { x: 480, y: 120 }, end = { x: 421, y: 410 };
  let previous = start.x;
  for (let i = 1; i <= 20; i++) {
    const point = flySpiritBomb(start, push, end, i / 20);
    assert.ok(point.x >= previous && point.x <= end.x);
    previous = point.x;
  }
});

test("normalizeSpiritBombBodyHeight clamps distorted fallback measurements", () => {
  assert.equal(normalizeSpiritBombBodyHeight(239, 3), 222);
  assert.equal(normalizeSpiritBombBodyHeight(120, 3), 165);
  assert.equal(normalizeSpiritBombBodyHeight(198, 3), 198);
  assert.equal(normalizeSpiritBombBodyHeight(NaN, 3), 198);
});

test("computeSpiritBombTargetPoint and spiritBombOverlapsTarget match real envelopes", () => {
  const groundedEnv = { left: 710, right: 810, top: 270, bottom: 466 };
  const jumpingEnv = { left: 710, right: 810, top: 120, bottom: 316 };
  const groundY = 466;
  const radius = 220;

  const gPoint = computeSpiritBombTargetPoint(groundedEnv, groundY, radius);
  assert.equal(gPoint.x, 760);
  assert.equal(gPoint.y, Math.min(368, groundY - radius * 0.74));

  const jPoint = computeSpiritBombTargetPoint(jumpingEnv, groundY, radius);
  assert.equal(jPoint.x, 760);
  assert.equal(jPoint.y, 218);

  assert.equal(spiritBombOverlapsTarget(gPoint, radius, groundedEnv), true);
  assert.equal(spiritBombOverlapsTarget(gPoint, radius, { left: 950, right: 1050, top: 270, bottom: 466 }), true);
  assert.equal(spiritBombOverlapsTarget(gPoint, radius, { left: 1250, right: 1350, top: 270, bottom: 466 }), false);
});

test("Goku genki pose textures anchor Spirit Bomb centered overhead on both sides", () => {
  for (const key of ["goku_genki", "goku_ssj_genki", "goku_ui_genki"]) {
    for (const flipX of [false, true]) {
      const socket = getAttackSocket({
        x: 520,
        y: 280,
        width: 192,
        height: 128,
        originX: 0.5,
        originY: 0.5,
        scaleX: 3,
        scaleY: 3,
        flipX,
        flipY: false,
        rotation: 0,
        texture: { key },
        frame: { name: "0" },
      });
      assert.ok(Math.abs(socket.x - 520) <= 5, `${key} flipX=${flipX} x=${socket.x}`);
      assert.ok(socket.y < 280, `${key} flipX=${flipX} y=${socket.y}`);
    }
  }
  const classic12 = getAttackSocket({
    x: 520,
    y: 280,
    width: 192,
    height: 128,
    originX: 0.5,
    originY: 0.5,
    scaleX: 3,
    scaleY: 3,
    flipX: false,
    flipY: false,
    rotation: 0,
    texture: { key: "goku_ui" },
    frame: { name: "12" },
  });
  assert.ok(Math.abs(classic12.x - 520) <= 5);
  assert.ok(classic12.y < 280);
});
