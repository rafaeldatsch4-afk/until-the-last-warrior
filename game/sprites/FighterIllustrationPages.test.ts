import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import sharp from "sharp";

const folder = new URL("../assets/fighter-illustration/", import.meta.url);
const files = readdirSync(folder).filter(name => name.endsWith("-hd.json"));

for (const primary of files) test(primary + " maps HD poses onto complete 2048px texture pages", async () => {
  const read = (name: string) => JSON.parse(readFileSync(new URL(name, folder), "utf8"));
  const base = read(primary);
  const ratio = base.renderRatio ?? 4;
  assert.ok([2, 3, 4].includes(ratio), "unsupported HD render density");
  const pages = [base];
  const names = new Set([0, ...Object.values(base.pageByFrame ?? {})] as number[]);
  for (let i = 1; i < names.size; i++) {
    assert.ok(names.has(i), "atlas pages must be contiguous");
    pages.push(read(primary.replace(/\.json$/, "-page" + i + ".json")));
  }
  const used = new Map<string, number>();
  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    const fallback = primary.replace(/\.json$/, (i ? "-page" + i : "") + ".png");
    const { width, height, hasAlpha } = await sharp(readFileSync(new URL(page.meta.image ?? fallback, folder))).metadata();
    assert.ok(hasAlpha && width && height && width <= 2048 && height <= 2048);
    assert.deepEqual(page.meta.size, {w: width, h: height});
    for (const [name, frame] of Object.entries(page.frames) as [string, {frame:{x:number;y:number;w:number;h:number};sourceSize:{w:number;h:number}}][]) {
      assert.deepEqual(frame.sourceSize, { w: 192 * ratio, h: 128 * ratio }, "HD pose shifted from logical size");
      assert.ok(!used.has(name), "ambiguous visual frame " + name);
      const { x, y, w, h } = frame.frame;
      assert.ok(x >= 0 && y >= 0 && x + w <= width && y + h <= height);
      used.set(name, i);
    }
  }
  for (const name of [...Object.values(base.variants), ...Object.values(base.superVariants ?? {})] as string[]) {
    const page = base.pageByFrame?.[name] ?? 0;
    assert.equal(used.get(name), page, "missing or misrouted visual frame " + name);
  }
});
