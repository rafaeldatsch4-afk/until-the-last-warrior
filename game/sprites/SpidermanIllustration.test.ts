import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import sharp from "sharp";

const folder = new URL("../assets/fighter-illustration/", import.meta.url);
type Frame = {
  frame: { x: number; y: number; w: number; h: number };
  spriteSourceSize: { x: number; y: number; h: number };
  sourceSize: { h: number };
};
type Atlas = {
  frames: Record<string, Frame>;
  variants: Record<string, string>;
  renderRatio: number;
  strideSources: Record<string, string>;
  pageByFrame: Record<string, number>;
  webSockets: Record<string, readonly [number, number]>;
};

function readAtlas(key: string): Atlas {
  return JSON.parse(readFileSync(new URL(key + "-hd.json", folder), "utf8"));
}

test("the Spider-Man suits keep an airborne cel during the fall", () => {
  for (const form of ["spiderman", "spiderman_ssj"]) {
    const { variants } = readAtlas(form);
    assert.equal(variants["fall-1"], variants["fall-0"], form);
    assert.notEqual(variants["fall-1"], variants["idle-0"], form);
    assert.equal(variants["fall-2"], variants["fall-0"], form);
    assert.notEqual(variants["land-0"], variants["fall-2"], form);
  }
});

test("the raised Spider-Man boot keeps its painted sole through the repaired stride cels", async () => {
  const form = "spiderman";
  const atlas = readAtlas(form);
  const png = readFileSync(new URL(form + "-hd.png", folder));
  for (const cel of [0, 1, 3, 5, 43, 45]) {
    const name = atlas.variants["stride-" + cel];
    const { frame, spriteSourceSize } = atlas.frames[name];
    const { data, info } = await sharp(png)
      .extract({ left: frame.x, top: frame.y, width: frame.w, height: frame.h })
      .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const ratio = atlas.renderRatio;
    const toeRow = 114 * ratio - spriteSourceSize.y;
    const alphaAt = (x: number) => data[(toeRow * info.width + x * ratio - spriteSourceSize.x) * 4 + 3];
    assert.ok([85, 86, 87, 88, 89, 90, 91].filter(x => alphaAt(x) >= 128).length >= 5, name);
  }
});

test("the Iron Spider's repaired gold contours remain attached to the suit", async () => {
  const form = "spiderman_ssj";
  const atlas = readAtlas(form);
  const png = readFileSync(new URL(form + "-hd.png", folder));
  for (const name of ["launch-1", "launch-2", "hit-1", "punch-2", "punch-3", "punch-4", "launch-7"]) {
    const { frame } = atlas.frames[name];
    const { data, info } = await sharp(png)
      .extract({ left: frame.x, top: frame.y, width: frame.w, height: frame.h })
      .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const pixels = new Set<number>();
    for (let i = 0; i < info.width * info.height; i++) if (data[i * 4 + 3] >= 128) pixels.add(i);
    const componentSizes = [];
    for (const start of pixels) {
      const queue = [start];
      pixels.delete(start);
      for (const point of queue) {
        const x = point % info.width;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (x + dx < 0 || x + dx >= info.width) continue;
          const next = point + dy * info.width + dx;
          if (pixels.delete(next)) queue.push(next);
        }
      }
      componentSizes.push(queue.length);
    }
    assert.equal(componentSizes.filter(size => size >= 130).length, 1, name);
  }
});

test("the base punch recovery keeps the two-pixel-wide lens in its own cel", async () => {
  const { frames, variants, renderRatio: ratio } = readAtlas("spiderman");
  assert.equal(variants["punch-4"], "punch-4");
  const png = readFileSync(new URL("spiderman-hd.png", folder));
  const { frame, spriteSourceSize } = frames["punch-4"];
  const { data, info } = await sharp(png)
    .extract({ left: frame.x, top: frame.y, width: frame.w, height: frame.h })
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (const x of [89, 90]) {
    for (const y of [77, 78]) {
      const index = ((y * ratio + 1 - spriteSourceSize.y) * info.width + x * ratio + 1 - spriteSourceSize.x) * 4;
      assert.ok(Math.min(...data.subarray(index, index + 4)) >= 185, [x, y].join(","));
    }
  }
});

test("both web poses and the release use painted sockets on their own cels", async () => {
  for (const form of ["spiderman", "spiderman_ssj"]) {
    const atlas = readAtlas(form);
    const png = readFileSync(new URL(form + "-hd.png", folder));
    const fire = "special-3";
    const pull = "special-4";
    assert.notEqual(atlas.variants[fire], atlas.variants[pull], form);
    assert.ok(atlas.webSockets[fire][0] > atlas.webSockets[pull][0], form);

    const plant = atlas.frames[atlas.variants[pull]];
    assert.equal(plant.spriteSourceSize.y + plant.spriteSourceSize.h, plant.sourceSize.h, form);

    for (const pose of [fire, pull, "punch-3", "punch-4", "punch-5"]) {
      const { frame, spriteSourceSize } = atlas.frames[atlas.variants[pose]];
      const [x, y] = atlas.webSockets[pose];
      const left = Math.round(x * atlas.renderRatio - spriteSourceSize.x) + frame.x;
      const top = Math.round(y * atlas.renderRatio - spriteSourceSize.y) + frame.y;
      const samples = await sharp(png)
        .extract({ left: left - 2, top: top - 2, width: 5, height: 5 })
        .ensureAlpha().raw().toBuffer();
      assert.ok(samples.some((value, i) => i % 4 === 3 && value > 127), form + " " + pose);
    }
  }
});


test("the original fighter drawings stay intact and only walk holds gain intermediate poses", () => {
  for (const form of ["spiderman", "spiderman_ssj"]) {
    const atlas = readAtlas(form);
    const page = JSON.parse(readFileSync(new URL(form + "-hd-page1.json", folder), "utf8"));
    assert.ok(Object.keys(page.frames).length >= 8, form);
    for (let i = 0; i < 48; i++) {
      const key = "stride-" + i;
      const src = atlas.strideSources[key], dst = atlas.variants[key];
      if (src === key) {
        assert.equal(dst,key,form);
        assert.equal(atlas.pageByFrame[dst],0,form);
      }
      if (src !== dst) {
        assert.equal(atlas.pageByFrame[dst],1,form);
        assert.deepEqual(page.frames[dst].sourceSize,{w:576,h:384},form);
      }
    }
    for (const key of ["idle-0", "punch-2", "kick-2", "special-3"]) {
      assert.equal(atlas.pageByFrame[atlas.variants[key]],0,form + " " + key);
    }
  }
});
