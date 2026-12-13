import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const generated = new URL("../assets/fighter-motion-generated/", import.meta.url);

test("the three forms use complete authored Goku strips with their own stance and launch", () => {
  for (const form of ["goku", "goku_ssj", "goku_ui"]) {
    const { frames } = JSON.parse(readFileSync(new URL(form + ".json", generated), "utf8"));
    const verify = (action: string, count: number) => {
      const strip = Array.from({ length: count }, (_, i) => frames[action + "-" + i]?.frame);
      assert.ok(strip.every(Boolean), form + " " + action);
      assert.ok(new Set(strip.map(cel => JSON.stringify(cel))).size >= 2, form + " " + action);
    };
    for (const [action, count] of [
      ["idle", 6], ["stride", 48], ["goku-punch", 6], ["goku-kick", 6], ["goku-jump", 4],
      ["goku-fall", 3], ["goku-land", 3], ["goku-dash", 4], ["goku-hit", 3],
      ["launch", 9], ["spirit", 6],
    ] as const) verify(action, count);
    assert.notDeepEqual(frames["defend-ranged"], frames["defend-2"], form);
    assert.notDeepEqual(frames["ki-1"], frames["ki-2"], form);
    assert.deepEqual(frames["launch-5"], frames["restored-goku-cast-dispara"], form);
    assert.deepEqual(frames["spirit-4"], frames["goku-spirit-solta"], form);
    if (form === "goku_ssj") {
      assert.deepEqual(frames["idle-0"], frames["ssj-parado"]);
      assert.deepEqual(frames["stride-0"], frames["ssj-parado"]);
    }
  }
});

test("only Ultra Instinct gets the three unique grounded projectile-evade cels", async () => {
  const { default: sharp } = await import("sharp");
  for (const form of ["goku", "goku_ssj", "gohan_ui"]) {
    const { frames } = JSON.parse(readFileSync(new URL(form + ".json", generated), "utf8"));
    assert.ok(!frames["ui-dodge-0"], form);
  }
  const { frames } = JSON.parse(readFileSync(new URL("goku_ui.json", generated), "utf8"));
  const settled = [];
  for (const [i, cel] of ["entrada", "desvio", "retorno"].entries()) {
    const r = frames["ui-dodge-" + i];
    assert.deepEqual(r, frames["restored-goku-dodge-" + cel]);
    const source = new URL("../assets/goku-visual/goku_ui/esquiva-" + cel + ".png", import.meta.url);
    const { data, info } = await sharp(readFileSync(source)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const solid = (x: number, y: number) => data[(y * info.width + x) * 4 + 3] > 128;
    for (const x of [79, 80, 81, 82, 83, 84, 85]) assert.ok(solid(x, 126), cel);
    const top = r.spriteSourceSize.y;
    const head: number[] = [];
    for (let y = top; y < top + 17; y++) {
      for (let x = 0; x < info.width; x++) if (solid(x, y)) head.push(x);
    }
    settled.push({ top, x: head.reduce((sum, x) => sum + x, 0) / head.length });
  }
  assert.ok(settled[1].top >= settled[0].top + 8 && settled[1].top >= settled[2].top + 5);
  assert.ok(settled[1].x < Math.min(settled[0].x, settled[2].x) - 5);
});
