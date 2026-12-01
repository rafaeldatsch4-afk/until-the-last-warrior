import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advanceWalkCycle, createWalkCycle, measureFootContact, WALK_FRAME_COUNT } from './WalkCycle';

test('measures both soles and ignores detached particles below them', () => {
  const pixels = new Uint8Array(192 * 128 * 4);
  const opaque = (x: number, y: number) => { pixels[(y * 192 + x) * 4 + 3] = 255; };
  for (const center of [75, 108]) {
    for (let y = 119; y <= 124; y++) {
      for (let x = center - 4; x <= center + 4; x++) opaque(x, y);
    }
  }
  opaque(80, 127);
  assert.deepEqual(measureFootContact(pixels, 192, 128), [75, 108, 124]);
});

const contacts = Array.from({ length: WALK_FRAME_COUNT }, (_, i) => {
  const t = i % 9;
  return t === 0 ? [81, 111, 126] as const : [111 - t * 3.4, 111 - t * 3.4, 126] as const;
});
const walk = createWalkCycle(contacts);

test('walk advances by net travel with the same phase across frame rates', () => {
  let slow = 0;
  let fast = 0;
  for (let i = 0; i < 30; i++) slow = advanceWalkCycle(walk, slow, 1.75).position;
  for (let i = 0; i < 120; i++) fast = advanceWalkCycle(walk, fast, .4375).position;
  assert.equal(slow, fast);
  assert.equal(advanceWalkCycle(walk, slow, 0).position, slow);
});

test('sub-frame compensation holds the supporting foot as the fighter moves', () => {
  const start = contacts[0][1];
  for (const distance of [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]) {
    const { index, correction, ground } = advanceWalkCycle(walk, 0, distance);
    assert.equal(ground, 126);
    assert.ok(Math.abs(contacts[index][1] + distance + correction - start) < .001);
  }
});

test('the handoff and cycle seam reset their position correction and wheels do not use a planted foot', () => {
  const [first, second] = walk.strides;
  assert.equal(advanceWalkCycle(walk, 0, first).index, WALK_FRAME_COUNT / 2);
  assert.equal(advanceWalkCycle(walk, 0, first).correction, 0);
  assert.equal(advanceWalkCycle(walk, 0, first + second).index, 0);
  const wheels = createWalkCycle(contacts, true);
  assert.equal(advanceWalkCycle(wheels, 0, 11).correction, 0);
});
