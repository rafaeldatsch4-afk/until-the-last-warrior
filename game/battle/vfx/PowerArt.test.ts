import assert from "node:assert/strict";
import { test } from "node:test";
import type Phaser from "phaser";
import { INITIAL_CHARACTERS } from "../../data";
import { drawPowerAccent, drawPowerBeam, getPowerBeamProfile, POWER_RECIPES } from "./PowerArt";

type Command = { op: string; args: unknown[] };
function capture() {
  const commands: Command[] = [];
  const graphics = new Proxy({}, {
    get(_, op: string) {
      return (...args: unknown[]) => { commands.push({ op, args }); return graphics; };
    },
  }) as Phaser.GameObjects.Graphics;
  return { graphics, commands };
}

function points(commands: Command[]) {
  return commands.flatMap(({ op, args }) => {
    if (op.endsWith("Points")) return args[0] as { x: number; y: number }[];
    if (op === "lineBetween") return [{ x: args[0] as number, y: args[1] as number }, { x: args[2] as number, y: args[3] as number }];
    if (op === "strokeEllipse" || op === "fillCircle") return [{ x: args[0] as number, y: args[1] as number }];
    return [];
  });
}
const rounded = (n: number) => Math.round(n * 10000) / 10000 || 0;

test("every selectable fighter and the custom fighter have both authored preparations and releases", () => {
  for (const { key } of INITIAL_CHARACTERS) assert.ok(POWER_RECIPES[key], key);
  assert.ok(POWER_RECIPES.custom_999);
  const patterns = new Set<string>();
  for (const fighter of Object.keys(POWER_RECIPES)) {
    for (const superMove of [false, true]) for (const phase of ["prep", "release"] as const) {
      const frames = [];
      for (const direction of [-1, 1] as const) {
        const { graphics, commands } = capture();
        const f = { x: 400, y: 225, fighter, super: superMove, phase, age: 128, duration: 360, color: 0x002299, low: false, direction };
        drawPowerAccent(graphics, f);
        assert.equal(commands[0].op, "clear");
        const coords = points(commands);
        assert.ok(coords.length >= 3, `${fighter} ${phase}`);
        assert.ok(coords.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y) && Math.abs(x - f.x) < 85 && Math.abs(y - f.y) < 75), fighter);
        const again = capture();
        drawPowerAccent(again.graphics, f);
        assert.deepEqual(again.commands, commands);
        frames.push(coords.map(({ x, y }) => [rounded((x - f.x) * direction), rounded(y - f.y)]));
      }
      assert.deepEqual(frames[0], frames[1], `${fighter} should mirror around its emitting socket`);
      patterns.add(JSON.stringify(frames[0]));
    }
  }
  assert.ok(patterns.size >= 30, `${patterns.size} distinct shapes`);
});

test("Kamehameha ribbon starts at the socket, has a traveling tip and mirrors", () => {
  const base = { x: 405, y: 212, length: 291, halfHeight: 29, age: 188, opacity: 1, color: 0x22bbff, low: false, fighter: "goku" };
  let mirrored: number[][] | undefined;
  for (const direction of [1, -1] as const) {
    const { graphics, commands } = capture();
    drawPowerBeam(graphics, { ...base, direction });
    const silhouette = commands.find(c => c.op === "fillPoints")!.args[0] as { x: number; y: number }[];
    assert.ok(silhouette.every(({ x }) => (x - base.x) * direction >= 0 && (x - base.x) * direction <= base.length));
    assert.deepEqual(silhouette.find(({ x }) => x === base.x + base.length * direction), { x: base.x + base.length * direction, y: base.y });
    const vertices = points(commands).map(({ x, y }) => [rounded((x - base.x) * direction), rounded(y - base.y)]);
    if (!mirrored) mirrored = vertices;
    else assert.deepEqual(vertices, mirrored);
  }
  const blank = capture();
  drawPowerBeam(blank.graphics, { ...base, direction: 1, length: 0 });
  assert.deepEqual(blank.commands, [{ op: "clear", args: [] }]);
});

test("beam rendering stays bounded in low-graphics mode and beam identities differ in geometry", () => {
  const variants = [["goku", false], ["vegeta", false], ["vegeta", true], ["gohan", false], ["gohan", true], ["cell", false], ["cell", true], ["frieren", false], ["piccolo", false], ["optimus", true], ["madara", false]] as const;
  const styles = new Set<string>();
  for (const [fighter, superMove] of variants) {
    const full = capture(), low = capture();
    const base = { x: 40, y: 225, length: 622, halfHeight: 28, age: 239, opacity: .8, color: 0xffffff, direction: 1 as const, fighter, super: superMove };
    drawPowerBeam(full.graphics, { ...base, low: false });
    drawPowerBeam(low.graphics, { ...base, low: true });
    assert.ok(points(low.commands).length < points(full.commands).length);
    assert.ok(points(low.commands).length < 250);
    assert.notDeepEqual(points(full.commands), points(low.commands));
    styles.add(getPowerBeamProfile(fighter, superMove, base.color).style);
  }
  assert.equal(styles.size, 7);
  assert.notEqual(getPowerBeamProfile("vegeta", false, 0).tint, getPowerBeamProfile("vegeta", true, 0).tint);
  assert.notEqual(getPowerBeamProfile("gohan", false, 0).tint, getPowerBeamProfile("gohan", true, 0).tint);
  assert.notEqual(getPowerBeamProfile("cell", false, 0).tint, getPowerBeamProfile("cell", true, 0).tint);
});

test("angled beam rotates downward along pitch around its origin and mirrors left/right", () => {
  const pitch = 0.52;
  const base = { x: 420, y: 120, length: 300, halfHeight: 28, age: 180, opacity: 1, color: 0x32cfff, low: false, fighter: "goku", pitch };
  const tips: { x: number; y: number }[] = [];
  for (const direction of [1, -1] as const) {
    const { graphics, commands } = capture();
    drawPowerBeam(graphics, { ...base, direction });
    const silhouette = commands.find(c => c.op === "fillPoints")!.args[0] as { x: number; y: number }[];
    const expectedTipX = base.x + direction * base.length * Math.cos(pitch);
    const expectedTipY = base.y + base.length * Math.sin(pitch);
    const tip = silhouette.find(p => Math.abs(p.x - expectedTipX) < 0.01 && Math.abs(p.y - expectedTipY) < 0.01);
    assert.ok(tip, `missing rotated tip for direction ${direction}`);
    assert.ok(tip.y > base.y + 100);
    tips.push(tip);
  }
  assert.equal(Math.round(tips[0].y * 1000), Math.round(tips[1].y * 1000));
  assert.equal(Math.round((tips[0].x - base.x) * 1000), Math.round(-(tips[1].x - base.x) * 1000));
});

