import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import sharp from "sharp";
import atlas from "../assets/goku-ui-hd/atlas.json";

const mapped: Record<string, string> = atlas.variants;
const frames = atlas.frames as Record<string, (typeof atlas.frames)[keyof typeof atlas.frames]>;
const file = new URL("../assets/goku-ui-hd/atlas.png", import.meta.url);

test("the Ultra Instinct battle art is packed at 4x with bounded, transparent cells", async () => {
  const image = await sharp(readFileSync(file)).metadata();
  assert.ok(image.hasAlpha);
  assert.ok(image.width! <= 2048 && image.height! <= 2048);
  for (const { frame, spriteSourceSize, sourceSize } of Object.values(frames)) {
    assert.deepEqual(sourceSize, { w: 768, h: 512 });
    assert.ok(frame.x >= 4 && frame.y >= 4 && frame.x + frame.w + 4 <= image.width!);
    assert.ok(frame.y + frame.h + 4 <= image.height!);
    assert.ok(spriteSourceSize.x + frame.w <= sourceSize.w);
    assert.ok(spriteSourceSize.y + frame.h <= sourceSize.h);
  }
  for (const target of Object.values(mapped)) assert.ok(frames[target]);
});

test("combat and arrival use distinct HD drawings, with entry soles at the same height", () => {
  for (const ids of [
    ["idle-0", "idle-2"], ["goku-punch-2", "goku-punch-3", "goku-punch-4"],
    ["goku-kick-3", "goku-kick-4"], ["ui-dodge-0", "ui-dodge-1", "ui-dodge-2", "hd-slip-in", "hd-slip-out"],
    ["launch-1", "launch-3", "launch-5"], ["spirit-0", "spirit-2", "spirit-4"],
    ["hd-entry-0", "hd-entry-1", "hd-entry-2", "hd-entry-3"],
  ]) {
    const artwork = ids.map(id => mapped[id]);
    assert.ok(artwork.every(Boolean), ids.join(", "));
    assert.equal(new Set(artwork).size, ids.length);
  }
  for (const frame of Object.keys(frames).filter(key => key.startsWith("entry-"))) {
    const art = frames[frame];
    assert.equal(art.spriteSourceSize.y + art.frame.h, 508);
  }
});
