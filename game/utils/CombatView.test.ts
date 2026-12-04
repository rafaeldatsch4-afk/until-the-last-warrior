import test from "node:test";
import assert from "node:assert/strict";
import { fitJumpView, webSegment } from "./CombatView";

test("web reaches a grounded or airborne target from either side throughout the pull", () => {
  for (const side of [-1, 1]) {
    for (const y of [120, 390]) {
      const wrist = { x: 480, y: 390 };
      const chest = { x: 480 + side * 200, y };
      assert.deepEqual(webSegment(wrist, chest, 0.5), { x: 480 + side * 100, y: (390 + y) / 2 });
      chest.x -= side * 80;
      wrist.y -= 12;
      assert.deepEqual(webSegment(wrist, chest, 0), wrist);
      assert.deepEqual(webSegment(wrist, chest, 1), chest);
    }
  }
});

test("close and distant jumps retain head and floor in desktop and landscape mobile crops", () => {
  for (const height of [540, 390 * 960 / 844]) {
    for (const zoom of [1, 0.72]) {
      for (let top = 60; top >= -245; top -= 5) {
        const view = fitJumpView(top, 466, height, zoom, 270);
        assert.ok((top - view.centerY) * view.zoom >= -height / 2 + 15.99);
        assert.ok((466 - view.centerY) * view.zoom <= height / 2 - 15.99);
      }
    }
  }
  assert.deepEqual(fitJumpView(90, 466, 540, 1, 270), { zoom: 1, centerY: 270 });
});
