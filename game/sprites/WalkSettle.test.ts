import assert from "node:assert/strict";
import { test } from "node:test";
import { settleWalkProgress, shouldSettleWalk, WALK_STOP_MS } from "./WalkCycle";

test("walking resumes only on displacement; the same settle covers release and collision", () => {
  assert.equal(shouldSettleWalk(true, 2), false);
  assert.equal(shouldSettleWalk(true, 0), true);
  assert.equal(shouldSettleWalk(false, 0), true);
  assert.equal(shouldSettleWalk(true, -1), true);
  assert.equal(settleWalkProgress(WALK_STOP_MS/2), .5);
  assert.equal(settleWalkProgress(WALK_STOP_MS), 1);
  assert.equal(settleWalkProgress(1000), 1);
});

import { readFileSync } from "node:fs";
import { advanceWalkCycle, createAtlasWalkCycle, type FootContact } from "./WalkCycle";

test("continuous foot tracking reduces abrupt horizontal re-centering in the outliers", () => {
  const suspects = ["frieren", "goku_ui", "gojo_ssj", "naruto_ui", "piccolo", "madara"];
  for (const key of suspects) {
    const src = new URL(`../assets/fighter-motion/${key}.json`, import.meta.url);
    const { walk } = JSON.parse(readFileSync(src, "utf8")) as { walk: FootContact[] };
    const maxJump = (smooth: boolean) => {
      const cycle = createAtlasWalkCycle(key, walk, smooth);
      let jump = 0;
      let last = advanceWalkCycle(cycle, 0, 0).correction;
      for (let d = .02; d < cycle.strides[0] + cycle.strides[1]; d += .02) {
        const q = advanceWalkCycle(cycle, 0, d);
        jump = Math.max(jump, Math.abs(q.correction - last));
        last = q.correction;
      }
      return jump;
    };
    assert.ok(maxJump(true) < maxJump(false) * .45, key);
  }
});
