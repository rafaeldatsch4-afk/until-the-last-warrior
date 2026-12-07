import { test } from "node:test";
import assert from "node:assert/strict";
import { dioRollerHits, dioRollerMotion, DIO_ROLLER_IMPACT_MS, DIO_ROLLER_RECOVERY_MS } from "./DioRollerMotion";

test("the Stand and roller share one continuous grip through summon, rise, dive and impact", () => {
  const sample = (t: number) => dioRollerMotion(550, 850, 451, 1, t);
  assert.deepEqual([0, 160, 460, 840].map(t => sample(t).phase), ["summon", "rise", "dive", "land"]);
  assert.equal(sample(0).opacity, 0);
  assert.equal(sample(460).gripY, 146);
  assert.ok(sample(460).gripY < sample(160).gripY);
  assert.equal(sample(DIO_ROLLER_IMPACT_MS).gripX, 850);
  assert.equal(sample(DIO_ROLLER_IMPACT_MS).gripY, 408);
  for (const split of [160, 460, DIO_ROLLER_IMPACT_MS]) {
    for (const prop of ["gripX", "gripY"] as const) {
      assert.ok(Math.abs(sample(split)[prop] - sample(split - .001)[prop]) < .01);
    }
  }
  assert.equal(sample(DIO_ROLLER_IMPACT_MS + DIO_ROLLER_RECOVERY_MS).opacity, 0);
});

test("the carry mirrors and the landing misses a retreat or jump", () => {
  for (const t of [0, 120, 220, 460, 620, 840]) {
    const a = dioRollerMotion(600, 820, 451, 1, t);
    const b = dioRollerMotion(600, 380, 451, -1, t);
    assert.ok(Math.abs(a.gripX + b.gripX - 1200) < .01);
    assert.equal(a.gripY, b.gripY);
  }
  assert.equal(dioRollerHits(800, 451, 804, 280), true);
  assert.equal(dioRollerHits(800, 451, 930, 280), false);
  assert.equal(dioRollerHits(800, 451, 800, 168), false);
});
