import assert from "node:assert/strict";
import test from "node:test";
import { easePlantedRelease, reflectPlantedPhase } from "./GroundedStride";
import { gaitPose } from "./AlternatingGait";

test("a reversal keeps the planted boot in world space on both halves", () => {
  const step = 24;
  for (const phase of [0, 3, 11, 23.999, 24, 31, 47.999]) {
    const mirrored = reflectPlantedPhase(phase, step);
    const a = gaitPose(phase / (step * 2), step, 0, 0);
    const b = gaitPose(mirrored / (step * 2), step, 0, 0);
    assert.equal(a.side, b.side);
    assert.ok(Math.abs(a.plant.x + b.plant.x) < .0002);
  }
});

test("release never crosses support transfer and its origin offset holds the foot", () => {
  for (const phase of [2, 18, 23.9, 24, 42, 47.9]) {
    const step = 24;
    const relaxed = easePlantedRelease(phase, step, .8);
    const original = gaitPose(phase / (step * 2), step, 0, 0);
    const sample = gaitPose((phase + relaxed) / (step * 2), step, 0, 0);
    assert.equal(sample.side, original.side);
    assert.ok(Math.abs(sample.plant.x + relaxed - original.plant.x) < .0002);
    assert.ok(relaxed >= 0 && relaxed <= 2.8);
  }
});
