import { readFile } from "node:fs/promises";
import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { WALK_GROUND_Y } from "./WalkCycle";

type Rect = { x: number; y: number; w: number; h: number };
type Layout = {
  frames: Record<string, { frame: Rect; spriteSourceSize: Rect; sourceSize: { w: number; h: number } }>;
  motions: { frames: Record<string, [number, number]> };
  walk: Array<[number, number, number]>;
};
const assets = new URL("../assets/fighter-motion-generated/", import.meta.url);

test("both Mini P.E.K.K.A. forms stay compact and planted with distinct armor and working action cels", async () => {
  const results = [];
  for (const form of ["minipekka", "minipekka_ssj"]) {
    const atlas = JSON.parse(await readFile(new URL(form + ".json", assets), "utf8")) as Layout;
    const png = await readFile(new URL(form + ".png", assets));
    const idle = atlas.frames["idle-0"];
    assert.ok(idle.spriteSourceSize.h >= 40 && idle.spriteSourceSize.h <= 45, form);
    assert.equal(idle.spriteSourceSize.y + idle.spriteSourceSize.h - 1, WALK_GROUND_Y, form);
    assert.deepEqual(idle.sourceSize, { w: 192, h: 128 });
    assert.equal(atlas.walk.length, 18);
    assert.ok(atlas.walk.every(([, , y]) => Math.abs(y - WALK_GROUND_Y) <= 2));
    for (const key of ["walk-17", "defend-2", "jump-2", "land-0", "ki-4", "combo-1-3", "combo-2-3", "combo-3-3", "launch-5"]) {
      assert.ok(atlas.frames[key], form + ":" + key);
    }
    const r = idle.frame;
    const pixel = await sharp(png).extract({left:r.x,top:r.y,width:r.w,height:r.h}).ensureAlpha().raw().toBuffer();
    let count = 0, gold = 0, cyan = 0;
    for (let i=0; i<pixel.length; i+=4) {
      const [r,g,b,a] = pixel.subarray(i,i+4);
      if (a < 140) continue;
      count++;
      if (r > 138 && r > b * 1.4 && g > 67 && r > g * 1.12) gold++;
      if (r < 110 && g > 135 && b > 155) cyan++;
    }
    assert.ok(cyan > 3, form + " keeps the cyan visor");
    assert.ok(form.endsWith("_ssj") ? gold/count>.28 : gold/count<.02, form + " armor palette");
    const hand=atlas.motions.frames["launch-5"], hit=atlas.frames["launch-5"].spriteSourceSize;
    assert.ok(hand[0]>=hit.x&&hand[0]<hit.x+hit.w&&hand[1]>=hit.y&&hand[1]<hit.y+hit.h, form+" cast attaches to the drawing");
    results.push(idle.spriteSourceSize);
  }
  assert.equal(results[0].h, results[1].h);
  assert.equal(results[0].y, results[1].y);
  assert.ok(Math.abs(results[0].w-results[1].w)<=3);
});
