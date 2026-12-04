import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasAlignedIntegerUpscale } from '../game/battle/BattleCanvasSampling.ts';

const check = (width, height, dpr, x = 0, y = 0) =>
  hasAlignedIntegerUpscale(960, 540, { width, height, x, y }, dpr);

test('native framebuffer samples can be preserved at an aligned integer device scale', () => {
  assert.equal(check(1920, 1080, 1), true);
  assert.equal(check(1536, 864, 1.25), true);
  assert.equal(check(960, 540, 3, 0, -30), true);
});

test('fractional, non-uniform, offset or native layouts keep normal browser interpolation', () => {
  assert.equal(check(1280, 720, 1), false);
  assert.equal(check(844, 474.75, 2.75, 0, -43), false);
  assert.equal(check(1536, 862, 1.25), false);
  assert.equal(check(1536, 864, 1.25, 0.4), false);
  assert.equal(check(960, 540, 1), false);
});
