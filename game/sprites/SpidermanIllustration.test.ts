import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import sharp from "sharp";

const motionDir = new URL("../assets/fighter-motion/", import.meta.url);
const generatedDir = new URL("../assets/fighter-motion-generated/", import.meta.url);
const powersDir = new URL("../assets/powers/", import.meta.url);

type MotionFrame = {
  frame: { x: number; y: number; w: number; h: number };
  spriteSourceSize: { x: number; y: number; w: number; h: number };
  sourceSize: { w: number; h: number };
};
type MotionAtlas = {
  frames: Record<string, MotionFrame>;
  motions: { punch: [number, number]; windup: [number, number]; special: [number, number]; frames: Record<string, [number, number]> };
  contactGait: { step: number; center: number; maxOriginCorrection: number; contacts: [number, number][] };
};

function readMotionAtlas(form: string): MotionAtlas {
  return JSON.parse(readFileSync(new URL(form + ".json", motionDir), "utf8"));
}

test("native Spider-Man Classic and Iron Spider atlases stay crisp and under 2048px", async () => {
  for (const form of ["spiderman", "spiderman_ssj"]) {
    const atlas = readMotionAtlas(form);
    const png = await sharp(readFileSync(new URL(form + ".png", motionDir))).metadata();
    assert.equal(png.hasAlpha, true, form);
    assert.ok((png.width ?? 0) <= 2048 && (png.height ?? 0) <= 2048, form);
    for (const [name, f] of Object.entries(atlas.frames)) {
      assert.deepEqual(f.sourceSize, { w: 192, h: 128 }, `${form}:${name}`);
    }
    const genMeta = await sharp(readFileSync(new URL(form + ".png", generatedDir))).metadata();
    assert.equal(genMeta.hasAlpha, true, `generated ${form}`);
    assert.ok((genMeta.width ?? 0) <= 2048 && (genMeta.height ?? 0) <= 2048, `generated ${form}`);
  }
});

test("both Spider-Man forms preserve airborne fall cels and grounded landing cels", () => {
  for (const form of ["spiderman", "spiderman_ssj"]) {
    const { frames } = readMotionAtlas(form);
    for (let i = 0; i < 3; i++) {
      const f = frames[`fall-${i}`];
      assert.ok(f, `${form} fall-${i}`);
      assert.ok(f.spriteSourceSize.y + f.spriteSourceSize.h < 126, `${form} fall-${i} must be airborne`);
    }
    const land = frames["land-0"];
    assert.ok(land, `${form} land-0`);
    assert.ok(land.spriteSourceSize.y + land.spriteSourceSize.h >= 125, `${form} land-0 must be grounded`);
  }
});

test("both Spider-Man forms expose organic 10-cel idles, 48-cel crossing walk, and 4-stage rush clips", () => {
  for (const form of ["spiderman", "spiderman_ssj"]) {
    const atlas = readMotionAtlas(form);
    assert.equal(atlas.contactGait.contacts.length, 48, form);
    assert.ok(new Set(atlas.contactGait.contacts.map(([x]) => x)).size > 8, form);
    for (const [, y] of atlas.contactGait.contacts) {
      assert.ok(y >= 121 && y <= 126, `${form} contact y=${y}`);
    }
    assert.notDeepEqual(atlas.frames["idle-0"].frame, atlas.frames["idle-3"].frame, `${form} idle variation`);
    for (const key of ["stepin-0", "stepin-1", "rush-0", "rush-1", "rush-2", "rush-3", "rush-4", "rush-5", "brake-0", "brake-1"]) {
      assert.ok(key in atlas.frames, `${form} missing ${key}`);
    }
    for (let c = 1; c <= 3; c++) {
      for (let i = 1; i <= 5; i++) assert.ok(`combo-${c}-${i}` in atlas.frames, `${form} missing combo-${c}-${i}`);
    }
    for (let i = 0; i < 9; i++) assert.ok(`launch-${i}` in atlas.frames, `${form} missing launch-${i}`);
  }
});

test("Spider-Man specials and separate Web/Iron VFX spritesheets exist", async () => {
  const base = readMotionAtlas("spiderman");
  const iron = readMotionAtlas("spiderman_ssj");
  for (let i = 0; i < 5; i++) assert.ok(`webpull-${i}` in base.frames);
  for (let i = 0; i < 6; i++) assert.ok(`maxspider-${i}` in base.frames);
  for (let i = 0; i < 5; i++) assert.ok(`ironweb-${i}` in iron.frames);
  for (let i = 0; i < 6; i++) assert.ok(`ironmax-${i}` in iron.frames);
  for (const file of ["spiderman-web-vfx.png", "spiderman-iron-vfx.png"]) {
    const meta = await sharp(readFileSync(new URL(file, powersDir))).metadata();
    assert.equal(meta.width, 768, file);
    assert.equal(meta.height, 384, file);
    assert.equal(meta.hasAlpha, true, file);
  }
});
