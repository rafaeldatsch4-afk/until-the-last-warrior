import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { advanceWalkCycle, createAtlasWalkCycle, createWalkCycle, measureFootContact, WALK_FRAME_COUNT, type FootContact } from './WalkCycle';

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

test('sub-frame compensation holds the supporting foot within half an atlas pixel', () => {
  const start = contacts[0][1];
  for (const distance of [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]) {
    const { index, correction, ground } = advanceWalkCycle(walk, 0, distance);
    assert.equal(ground, 126);
    assert.ok(Math.abs(contacts[index][1] + distance + correction - start) < .5);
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

test('Goku’s atlas keeps foot drift small without snapping the torso at cel changes', () => {
  const { walk: atlas } = JSON.parse(readFileSync(new URL('../assets/fighter-motion/goku.json', import.meta.url), 'utf8')) as { walk: FootContact[] };
  const cycle = createWalkCycle(atlas);
  const [first, second] = cycle.strides;
  const total = first + second;
  let driftSquared = 0;
  let count = 0;
  for (let distance = .02; distance < total; distance += .02) {
    const sample = advanceWalkCycle(cycle, 0, distance);
    const before = advanceWalkCycle(cycle, 0, distance - .02);
    const stepIndex = distance >= first ? 1 : 0;
    const step = cycle.steps[stepIndex];
    const foot = step.supports[sample.index % (WALK_FRAME_COUNT / 2)];
    const error = foot + distance - (stepIndex ? first : 0) + sample.correction - step.plant;
    driftSquared += error ** 2;
    count++;
    assert.ok(Math.abs(sample.correction - before.correction) < 2.75, 'torso origin jumped');
  }
  assert.ok(Math.sqrt(driftSquared / count) < 1.4, 'support slid during the stride');

  for (const [boundary, index] of [[first, WALK_FRAME_COUNT / 2], [total, 0]]) {
    const before = advanceWalkCycle(cycle, 0, boundary - .001);
    const at = advanceWalkCycle(cycle, 0, boundary);
    assert.equal(at.index, index);
    assert.ok(Math.abs(before.correction - at.correction) < .01, 'sprite snapped at the handoff');
    assert.ok(Math.abs(before.shadow - at.shadow) < .01, 'shadow snapped at the handoff');
  }
});

test('all generated walk atlases retain continuous handoffs and bounded torso corrections', () => {
  const directory = new URL('../assets/fighter-motion/', import.meta.url);
  const files = readdirSync(directory).filter(file => file.endsWith('.json'));
  assert.ok(files.length >= 41);
  const errors = new Map<string, number>();
  for (const file of files) {
    const { walk: contacts } = JSON.parse(readFileSync(new URL(file, directory), 'utf8')) as { walk: FootContact[] };
    const cycle = createAtlasWalkCycle(file.replace(/\.json$/, ''), contacts);
    const [first, second] = cycle.strides;
    const total = first + second;
    let sum = 0;
    let count = 0;
    let previous = advanceWalkCycle(cycle, 0, 0);
    for (let distance = .02; distance < total; distance += .02) {
      const sample = advanceWalkCycle(cycle, 0, distance);
      assert.ok(Number.isFinite(sample.correction) && Number.isFinite(sample.shadow), file);
      assert.ok(sample.index >= 0 && sample.index < WALK_FRAME_COUNT, file);
      assert.deepEqual(cycle.contacts[sample.index], contacts[sample.frameIndex], file + ': art/contact mismatch');
      assert.ok(Math.abs(sample.correction) <= 8.00001, file);
      assert.ok(Math.abs(sample.correction - previous.correction) < 2.75, file + ': torso snap');
      previous = sample;
      if (!cycle.wheeled) {
        const step = cycle.steps[distance >= first ? 1 : 0];
        const localIndex = sample.index - (distance >= first ? cycle.steps[0].centers.length : 0);
        const error = step.supports[localIndex]
          + distance - (distance >= first ? first : 0) + sample.correction - step.plant;
        sum += error ** 2;
        count++;
      }
    }
    for (const boundary of [first, total]) {
      const before = advanceWalkCycle(cycle, 0, boundary - .001);
      const after = advanceWalkCycle(cycle, 0, boundary);
      assert.ok(Math.abs(before.correction - after.correction) < .01, file + ': handoff snap');
      if (!cycle.wheeled) assert.ok(Math.abs(before.shadow - after.shadow) < .01, file + ': shadow snap');
    }
    if (count) errors.set(file, Math.sqrt(sum / count));
  }
  // This is a regression floor, not visual approval of the remaining atlas art.
  // Chapolin (V7.33) uses the 48-cel contactGait crossing stride like Luffy/Batman/Spider-Man.
  assert.ok([...errors.values()].filter(error => error < 1.4).length >= 33);
  assert.ok(errors.get('itachi_ssj.json')! < 1.6);
  assert.ok(errors.get('optimus.json')! < 1.2);
  assert.ok(errors.get('madara_ssj.json')! < 4.2);
});
