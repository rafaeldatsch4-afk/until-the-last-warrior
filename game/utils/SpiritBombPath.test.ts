import assert from "node:assert/strict";
import test from "node:test";
import { flySpiritBomb, gatherSpiritBomb, SPIRIT_ART_BOTTOM, SPIRIT_FLIGHT_MS, SPIRIT_GATHER_MS, SPIRIT_IMPACT_MS } from "../battle/vfx/SpiritBombPath";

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
