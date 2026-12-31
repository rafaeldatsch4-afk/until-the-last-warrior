import type Phaser from "phaser";

type Graphics = Phaser.GameObjects.Graphics;
type Point = { x: number; y: number };
type Direction = 1 | -1;
type Glyph =
  | "comet" | "coil" | "orb" | "pinwheel" | "star" | "orbit" | "diamond"
  | "blade" | "gust" | "ember" | "stone" | "rune" | "void" | "thruster"
  | "circuit" | "plate" | "bat" | "web" | "spark" | "feather" | "iris"
  | "rift" | "fist" | "impact" | "cross";

type Recipe = readonly [Glyph, Glyph, number, number, number];

/** Two authored silhouettes per power, accent color, bright edge and radius.
 * These are socket-local cues, not replacements for the game's hitboxes or projectiles.
 */
export const POWER_RECIPES: Readonly<Record<string, readonly [Recipe, Recipe]>> = {
  goku:       [["orb", "comet", 0x25bdff, 0xf2ffff, 25], ["orbit", "star", 0x65c8ff, 0xe7ffff, 34]],
  vegeta:     [["coil", "diamond", 0xa56aff, 0xffebff, 26], ["cross", "spark", 0xffbb27, 0xffffcd, 32]],
  gohan:      [["star", "comet", 0xffdb50, 0xffffdc, 25], ["orb", "cross", 0x43dcff, 0xf3fdff, 32]],
  piccolo:    [["coil", "comet", 0xff9b3e, 0xfff8cd, 22], ["orbit", "diamond", 0xffc015, 0xf9ffc5, 30]],
  madara:     [["ember", "gust", 0xfd5723, 0xffe5a1, 29], ["stone", "ember", 0xdb6534, 0xffc58a, 31]],
  cell:       [["orb", "coil", 0x4dde70, 0xe6ffd1, 26], ["star", "orbit", 0xffdb38, 0xf8ffd6, 31]],
  leonardo:   [["blade", "gust", 0x52e2a5, 0xeffff5, 26], ["blade", "cross", 0x5cffc1, 0xd8ffee, 34]],
  frieren:    [["rune", "diamond", 0x62e6d3, 0xdcffff, 28], ["void", "orbit", 0x8f71e8, 0xf3daff, 32]],
  optimus:    [["thruster", "circuit", 0xed8948, 0xfff2d4, 25], ["circuit", "diamond", 0x23c5ff, 0xe0fbff, 28]],
  minipekka:  [["plate", "ember", 0xe9a454, 0xffe7ad, 22], ["plate", "star", 0xefbe66, 0xfff1ba, 32]],
  cyberninja: [["circuit", "blade", 0x19dfff, 0xc9ffff, 25], ["cross", "circuit", 0xff2474, 0xffd5f6, 29]],
  chapolim:   [["impact", "comet", 0xff545a, 0xffef85, 25], ["stone", "star", 0xff793b, 0xffe593, 27]],
  naruto:     [["pinwheel", "gust", 0x46aefc, 0xe1ffff, 25], ["pinwheel", "cross", 0x74e7ec, 0xf2ffff, 34]],
  batman:     [["bat", "gust", 0x7793bc, 0xe0efff, 26], ["blade", "bat", 0xa4abd3, 0xffe8a1, 29]],
  thukuna:    [["blade", "rift", 0xe63459, 0xffc9d1, 25], ["rune", "blade", 0xb91756, 0xffc4c8, 32]],
  gojo:       [["orbit", "star", 0x56a7ff, 0xff7589, 24], ["void", "coil", 0xb068ff, 0xffedff, 31]],
  obito:      [["rift", "void", 0xa85d91, 0xffcade, 28], ["orb", "rift", 0xc74262, 0xffdebc, 34]],
  itachi:     [["feather", "ember", 0x931b50, 0xff829a, 25], ["iris", "feather", 0xd52958, 0xffced0, 28]],
  dio:        [["blade", "cross", 0xc2cfec, 0xffe9a4, 24], ["stone", "impact", 0xe9a739, 0xffffc3, 30]],
  jotaro:     [["star", "blade", 0xbd77f9, 0xf3d9ff, 25], ["fist", "cross", 0xe2a838, 0xffe6a6, 27]],
  spiderman:  [["web", "comet", 0xb9dcff, 0xf3faff, 24], ["web", "cross", 0xd9edf9, 0xf9ffff, 33]],
  saitama:    [["impact", "gust", 0xe9ad57, 0xfff6da, 27], ["cross", "gust", 0xffb187, 0xffffff, 28]],
  static:     [["spark", "plate", 0x6bcdff, 0xecffff, 25], ["spark", "cross", 0x81caff, 0xffffff, 33]],
  tanjiro:    [["blade", "gust", 0x1ca3ec, 0xe8fbff, 26], ["ember", "blade", 0xff7b00, 0xffe48a, 32]],
  kashimo:    [["spark", "rift", 0x38bdf8, 0xe0f2fe, 27], ["spark", "void", 0xa855f7, 0x67e8f9, 34]],
  ghostrider: [["ember", "gust", 0xff6a00, 0xffe29a, 27], ["ember", "void", 0x38bdf8, 0xe0f2fe, 34]],
  doom:       [["orbit", "rift", 0x10b981, 0xfbbf24, 27], ["orbit", "cross", 0xfef3c7, 0x34d399, 34]],
  custom_999: [["diamond", "comet", 0x75deff, 0xe5ffff, 23], ["orbit", "cross", 0x77cfff, 0xffffff, 30]],
};
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const TAU = 2 * Math.PI;

export type PowerBeamFrame = {
  x: number; y: number; length: number; halfHeight: number;
  direction: Direction; age: number; opacity: number; color: number;
  low: boolean; fighter?: string; super?: boolean; pitch?: number;
};

type BeamStyle = "flow" | "helix" | "engraved" | "split" | "faceted" | "solar" | "flame";
type BeamProfile = { tint: number; bright: number; core: number; style: BeamStyle; amplitude: number };

const beamProfiles: Record<string, readonly [BeamProfile, BeamProfile]> = {
  goku: [{ tint: 0x279dff, bright: 0xa6f7ff, core: 0xf8ffff, style: "flow", amplitude: 1 },
         { tint: 0x48c1ff, bright: 0xc3fbff, core: 0xffffff, style: "flow", amplitude: .75 }],
  vegeta: [{ tint: 0xa252f5, bright: 0xf0a7ff, core: 0xfff5ff, style: "split", amplitude: .84 },
           { tint: 0xffb529, bright: 0xffef9f, core: 0xffffe9, style: "solar", amplitude: 1.3 }],
  gohan: [{ tint: 0xf5b529, bright: 0xfff39d, core: 0xffffe9, style: "solar", amplitude: .77 },
          { tint: 0x36a7fc, bright: 0xd0f5ff, core: 0xffffff, style: "split", amplitude: .95 }],
  cell: [{ tint: 0x33d85e, bright: 0xbcff8c, core: 0xf4ffe0, style: "flow", amplitude: 1.3 },
         { tint: 0xffc42e, bright: 0xebff9a, core: 0xffffe4, style: "solar", amplitude: 1.5 }],
  piccolo: [{ tint: 0xffa432, bright: 0xffe68e, core: 0xfff9dc, style: "helix", amplitude: .5 },
            { tint: 0xffdf4b, bright: 0xfff4bf, core: 0xffffe8, style: "solar", amplitude: .74 }],
  frieren: [{ tint: 0x4ebfac, bright: 0xc9f9ec, core: 0xfffff3, style: "engraved", amplitude: .2 },
            { tint: 0x8268d7, bright: 0xc9bef7, core: 0xf5edff, style: "engraved", amplitude: .27 }],
  madara: [{ tint: 0xfa531d, bright: 0xffaf40, core: 0xffe397, style: "flame", amplitude: 1.2 },
           { tint: 0xd54d2e, bright: 0xff9646, core: 0xffc77b, style: "flame", amplitude: 1.2 }],
  optimus: [{ tint: 0x26a5e6, bright: 0x9eedff, core: 0xe6fbff, style: "faceted", amplitude: .06 },
            { tint: 0x38c5ff, bright: 0xa9f4ff, core: 0xf3ffff, style: "faceted", amplitude: .06 }],
};
export function getPowerBeamProfile(fighter: string | undefined, isSuper: boolean, color: number): BeamProfile {
  const p = beamProfiles[fighter?.replace(/_(ssj|ui)$/, "") ?? ""];
  return p?.[isSuper ? 1 : 0] ?? { tint: color, bright: 0xe8fcff, core: 0xffffff, style: "flow", amplitude: .8 };
}

/** Continuous layered ribbons and a tapering bright head. World-space only.
 * The origin is the visible hand socket and never overshoots behind the wrist.
 * length is the animated leading edge (not a fixed target point).
 */
export function drawPowerBeam(g: Graphics, f: PowerBeamFrame) {
  g.clear();
  const l = Math.max(0, f.length);
  const a = clamp(f.opacity);
  if (a <= 0 || l < .4) return;
  const dir = f.direction;
  const pitch = f.pitch ?? 0;
  const cos = pitch === 0 ? 1 : Math.cos(pitch);
  const sin = pitch === 0 ? 0 : Math.sin(pitch);
  const h = Math.max(2, f.halfHeight);
  const t = f.age / 1000;
  const { tint, bright, core, style, amplitude } = getPowerBeamProfile(f.fighter, !!f.super, f.color);
  const slender = style === "helix" ? .46 : style === "engraved" ? .77 : 1;
  const n = f.low ? 12 : 24;
  const head = Math.min(l * .52, h * 1.9);
  const at = (x: number, y: number): Point =>
    pitch === 0
      ? { x: f.x + dir * x, y: f.y + y }
      : { x: f.x + dir * (x * cos - y * sin), y: f.y + x * sin + y * cos };
  const widthAt = (u: number) => {
    const q = (1 - u) * l;
    const endTaper = q < head ? (style === "faceted" ? clamp(q / head) : Math.sin(Math.PI / 2 * (q / head) ** .5)) : 1;
    const base = style === "faceted" ? .42 + .55 * clamp(u * 5) : .34 + .59 * Math.sin(Math.PI / 2 * clamp(u * 9));
    return h * (base + amplitude * (.085 * Math.sin(u * 35 - t * 28) + .105 * Math.sin(u * 16 - t * 14))) * endTaper;
  };
  const center = (u: number) => Math.sin(u * 21 - t * 25) * h * .09 * amplitude * Math.sin(Math.PI * u);
  const outline = (scale: number, wiggle: number) => {
    const shape: Point[] = [];
    for (const side of [1, -1]) for (let i = 0; i <= n; i++) {
      const u = (side > 0 ? i : n - i) / n;
      const warp = Math.sin(u * 68 - t * 46 + side * 2) * wiggle * amplitude * Math.sin(u * Math.PI);
      shape.push(at(l * u, center(u) + side * widthAt(u) * (scale + warp) * slender));
    }
    return shape;
  };
  if (style === "flame") {
    // Low jet at the mouth, expanding into tapered fire tongues. Unlike a
    // beam there is no white rod: wavering orange tongues fill the leading
    // edge, and ember strokes ride above it rather than washing out the HUD.
    const throat = Math.min(.25, 20 / l);
    const fireWidth = (u: number) => {
      const spread = .15 + .83 * clamp((u - throat) * 4);
      const tip = Math.sin(Math.PI / 2 * Math.min(1, (1 - u) * 5.7)) ** .7;
      return h * spread * tip * (.82 + .23 * Math.sin(u * 20 - t * 19));
    };
    for (const [scale, c, alpha] of [[1.25, 0xd8321e, .36], [1, tint, .92], [.52, bright, .87]] as const) {
      const body: Point[] = [];
      for (const side of [-1, 1]) for (let i = 0; i <= n; i++) {
        const u = (side === -1 ? i : n - i) / n;
        body.push(at(l * u, fireWidth(u) * (scale * side + .22 * Math.sin(u * 36 - t * 21))));
      }
      g.fillStyle(c, a * alpha).fillPoints(body, true);
    }
    const tongues = f.low ? 7 : 17;
    for (let i = 0; i < tongues; i++) {
      const u = .09 + ((i * .177 + t * (1.31 + (i % 3) * .19)) % .81);
      const side = i % 2 === 0 ? -1 : 1;
      const end = Math.min(.997, u + .09 + (i % 4) * .038);
      const q = (u + end) / 2;
      const r = side * fireWidth(u);
      const rise = (.75 + (i % 5) * .17) * side * h;
      const pts = [
        at(l * u, r * .34),
        at(l * (u + end) * .5, r * .82),
        at(l * end, rise * .64 - .24 * h),
        at(l * (q * .4 + end * .6), rise * .4 - .2 * h),
        at(l * q, r * .43),
        at(l * (u + .01), r * .17),
      ];
      g.fillStyle(i % 3 === 0 ? core : i % 3 === 1 ? bright : tint, a * (.42 + (i % 5) * .098))
        .fillPoints(pts, true);
    }
    for (let i = 0; i < (f.low ? 4 : 11); i++) {
      const u = .04 + ((i * .173 + t * 1.8) % .89);
      const localY = -fireWidth(u) * (.82 + (i % 4) * .24) - h * .2 * u;
      const p = at(l * u, localY);
      const q = at(l * Math.min(.995, u + .024 + (i % 3) * .024), localY - h * .14);
      g.lineStyle(i % 3 === 0 ? 2.1 : 1.4, i % 4 === 0 ? core : bright, a * .77).lineBetween(p.x, p.y, q.x, q.y);
    }
    return;
  }

  if (!f.low) g.fillStyle(tint, .12 * a).fillPoints(outline(1.55, .16), true);
  g.fillStyle(tint, .33 * a).fillPoints(outline(1.2, .14), true);
  g.fillStyle(tint, .92 * a).fillPoints(outline(.96, .10), true);
  g.fillStyle(bright, .72 * a).fillPoints(outline(.68, .09), true);
  g.fillStyle(core, .96 * a).fillPoints(outline(.39, .05), true);

  if (style === "helix" || style === "split") {
    // Piccolo's two golden wires spiral around a finer central lance.
    // Split beams show two broader current strands inside the energy envelope.
    for (const phase of [0, Math.PI]) {
      const wire = makePath(n * 2, u => {
        const theta = l * u / (style === "helix" ? 19 : 29) - t * 21 + phase;
        return at(l * u, center(u) + Math.sin(theta) * widthAt(u) * (style === "helix" ? 1.17 : .81));
      });
      g.lineStyle(style === "helix" ? 4 : 3, tint, a * .86).strokePoints(wire, false);
      g.lineStyle(style === "helix" ? 1.65 : 1.25, bright, a * .89).strokePoints(wire, false);
    }
  } else if (style === "engraved" || style === "faceted") {
    const spacing = style === "engraved" ? 32 : 46;
    for (let i = 1; i <= Math.min(f.low ? 10 : 24, Math.floor(l / spacing)); i++) {
      const x = i * spacing + (t * 92 % spacing);
      if (x + 8 >= l) break;
      const r = widthAt(x / l) * (style === "engraved" ? .78 : .94);
      const y = center(x / l);
      const points = style === "engraved"
        ? [at(x-8,y), at(x,y-r), at(x+8,y), at(x,y+r), at(x-8,y)]
        : [at(x-10,y-r), at(x+4,y-r), at(x+12,y), at(x+4,y+r), at(x-10,y+r)];
      g.lineStyle(style === "engraved" ? 1.35 : 1.75, tint, a * .89).strokePoints(points, false);
      if (style === "engraved" && !f.low) {
        for (const side of [-1, 1]) {
          const p = at(x + 13, y + side * r * .89);
          const q = at(x + 18, y + side * r * .66);
          g.lineStyle(1.2, core, a * .9).lineBetween(p.x,p.y,q.x,q.y);
        }
      }
    }
  } else if (style === "solar") {
    const spikes = f.low ? 4 : 8;
    for (let i = 0; i < spikes; i++) {
      const u = (i / spikes + t * 1.8) % 1;
      const s = i % 2 ? 1 : -1;
      const edge = widthAt(u) * s;
      g.fillStyle(bright, a * .64).fillPoints([at(l * u, edge * .72), at(l * (u - .07 * u), edge * 1.57), at(l * (u + .04 * (1 - u)), edge * .84)], true);
    }
  }

  // Flow moves from hands to target. Long streaks are interrupted, so the
  // core reads as motion, not a fixed bar with a repeated texture.
  for (let i = 0; i < (f.low ? 5 : 12); i++) {
    const u = (t * (1.4 + (i % 3) * .27) + i * .371) % 1;
    const end = Math.min(.975, u + (i % 2 ? .19 : .105));
    if (end <= u) continue;
    const edge = (i % 2 ? -.86 : .86) * slender;
    const p = at(l * u, center(u) + widthAt(u) * edge);
    const q = at(l * end, center(end) + widthAt(end) * edge * .9);
    g.lineStyle(i % 3 ? 1.5 : 2.5, i % 3 ? bright : 0xffffff, a * (.45 + .28 * Math.sin(u * Math.PI)))
      .lineBetween(p.x, p.y, q.x, q.y);
  }
  if (!f.low) {
    for (const side of [-1, 1]) {
      const pts = Array.from({ length: n + 1 }, (_, i) => {
        const u = i / n;
        return at(l * u, center(u) + side * widthAt(u) * slender * (.88 + .11 * amplitude * Math.sin(u * 50 - t * 38 + side)));
      });
      g.lineStyle(1, 0xffffff, a * .57).strokePoints(pts, false);
    }
  }
  const r = Math.min(h * .49, 12, l * .24);
  g.fillStyle(tint, a * .45).fillCircle(f.x, f.y, r);
  g.fillStyle(core, a * .96).fillCircle(f.x, f.y, r * .51);
}

type LocalInk = {
  line(points: readonly Point[], width?: number, ink?: number, alpha?: number): void;
  shape(points: readonly Point[], ink?: number, alpha?: number): void;
  ellipse(x: number, y: number, rx: number, ry: number, alpha?: number, ink?: number): void;
  dot(x: number, y: number, r: number, alpha?: number, ink?: number): void;
};
const pt = (x: number, y: number): Point => ({ x, y });
const radial = (a: number, r: number, k = 1) => pt(Math.cos(a) * r, Math.sin(a) * r * k);
const makePath = (n: number, fn: (u: number) => Point) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));

function glyph(k: Glyph, d: LocalInk, turn: number, low: boolean) {
  switch (k) {
    case "orb":
      d.dot(0, 0, .8, .18); d.dot(0, 0, .54, .58); d.dot(0, 0, .29, .9, 0xffffff);
      d.line(makePath(13, u => radial(turn + u * 2.6, .89, .86)), .11);
      return;
    case "comet":
      for (let i = 0; i < 3; i++) {
        const y = (i - 1) * .34;
        d.shape([pt(-1.19, y), pt(.38, y - .1), pt(.75, y), pt(.28, y + .11)], undefined, .68 - i * .1);
      }
      d.dot(.62, 0, .15, .9, 0xffffff);
      return;
    case "coil":
      for (const z of [0, Math.PI]) d.line(makePath(16, u =>
        pt(-1 + 2 * u, Math.sin(turn * 2 + u * TAU * .91 + z) * .63 * Math.sin(u * Math.PI))), .085);
      return;
    case "pinwheel":
      for (let i = 0; i < 4; i++) {
        const a = turn * 1.9 + i * TAU / 4;
        d.shape(makePath(10, u => radial(a + u * 1.4, .14 + u * .92)), undefined, .42);
        d.line(makePath(10, u => radial(a + u * 1.4, .14 + u * .92)), .1);
      }
      d.dot(0, 0, .25, .74, 0xffffff);
      return;
    case "orbit":
      d.ellipse(0, 0, .96, .65, .49);
      for (const z of [0, 2.1, 4.2]) {
        const u = radial(turn + z, .94, .67);
        d.dot(u.x, u.y, .14, .83, 0xffffff);
      }
      return;
    case "star":
    case "impact": {
      const count = k === "star" ? 5 : 7;
      const theta = k === "impact" ? -.19 : -Math.PI / 2 + turn * .17;
      const points = makePath(count * 2, u => {
        const i = Math.round(u * count * 2);
        const r = i % 2 ? .34 : k === "impact" ? .83 + (i % 3) * .11 : .96;
        return radial(theta + u * TAU, r, k === "impact" ? .71 : 1);
      });
      d.shape(points, undefined, .29); d.line(points, .1);
      d.dot(0, 0, .2, .9, 0xffffff);
      return;
    }
    case "diamond":
      for (const z of [.9, .57]) d.line([pt(0, -z), pt(z * .68, 0), pt(0, z), pt(-z * .68, 0), pt(0, -z)], .07);
      d.line([pt(0, -.5), pt(0, .5)], .06, 0xffffff, .71);
      return;
    case "cross":
      for (const a of [-.74, .74]) {
        const u = radial(a, 1.05);
        d.shape([pt(-u.x, -u.y), pt(-u.y * .17, u.x * .17), u, pt(u.y * .17, -u.x * .17)], undefined, .61);
        d.line([pt(-u.x * .8, -u.y * .8), pt(u.x * .8, u.y * .8)], .057, 0xffffff, .8);
      }
      return;
    case "blade": {
      const a = makePath(14, u => radial(-1.2 + u * 2.3, .61 + u * .38, .96));
      const b = makePath(14, u => radial(1.1 - u * 2.3, .99 - u * .38 - Math.sin(u * Math.PI) * .25, .96));
      d.shape([...a, ...b], undefined, .66); d.line(a, .081, 0xffffff, .94);
      return;
    }
    case "gust":
      for (let i = 0; i < (low ? 2 : 4); i++) {
        const y = -.67 + i * .44;
        d.line(makePath(10, u => pt(-1 + 1.94 * u, y * (1 - u * .38) + .15 * Math.sin(u * Math.PI + i))), .064, undefined, .8 - i * .09);
      }
      return;
    case "ember":
      for (let i = 0; i < 4; i++) {
        const x = -.75 + .47 * i, h = .63 + .39 * Math.sin(turn + i * 1.8) ** 2;
        const a = makePath(7, u => pt(x - .22 * (1 - u) + .31 * u * u, .55 - h * u));
        const b = makePath(7, u => pt(x + .28 * u + .16 * Math.sin(u * Math.PI), .55 - h * u));
        d.shape([...a, ...b.reverse()], undefined, .57);
        d.line(a, .07, 0xffebac, .78);
      }
      return;
    case "stone":
      for (let i = 0; i < 4; i++) {
        const a = turn * .62 + i * TAU / 4, o = radial(a, .67, .84);
        const m = (u: number) => radial(a + u * TAU, .23 + .05 * Math.sin(i + u * 20));
        const poly = makePath(5, u => { const q = m(u); return pt(q.x + o.x, q.y + o.y); });
        d.shape(poly, 0x5c2c38, .84); d.line(poly, .064);
      }
      return;
    case "rune":
      d.ellipse(0, 0, .99, .82, .73); d.ellipse(0, 0, .81, .67, .5);
      for (let i = 0; i < 6; i++) {
        const a = turn * .48 + i * TAU / 6;
        d.line([radial(a - .14, .61), radial(a, .76), radial(a + .15, .61)], .055, 0xffffff, .74);
      }
      d.line([radial(turn, .45), radial(turn + TAU / 3, .45), radial(turn + 2 * TAU / 3, .45), radial(turn, .45)], .06);
      return;
    case "void":
    case "rift":
      d.dot(0, 0, .53, .63, 0x191127);
      for (const x of [0, Math.PI]) d.line(makePath(16, u => radial(turn + x + 4 * u, .31 + .72 * u, k === "rift" ? .65 : .91)), .082);
      if (k === "rift") d.line([pt(-.23, -.75), pt(.15, -.38), pt(-.09, -.1), pt(.22, .33), pt(.03, .72)], .08);
      return;
    case "thruster":
      for (const y of [-.34, .34]) {
        d.shape([pt(.31, y - .18), pt(.31, y + .18), pt(-1.08, y + .03), pt(-.65, y - .08)], undefined, .63);
        d.line([pt(-.73, y), pt(.48, y)], .083, 0xffffe9, .72);
      }
      return;
    case "circuit":
      for (const y of [-.61, .61]) {
        d.line([pt(-.89, y), pt(-.25, y), pt(.04, y * .43), pt(.51, y * .43), pt(.84, y * .73)], .088);
        d.dot(-.9, y, .11); d.dot(.84, y * .73, .1, .8, 0xffffff);
      }
      d.line([pt(-.38, 0), pt(.51, 0)], .095, 0xffffff, .83);
      return;
    case "plate":
      d.ellipse(0, 0, .94, .45, .74);
      d.ellipse(0, -.12, .7, .34, .65, 0xffffff);
      d.line([pt(-.61, .12), pt(-.27, .27), pt(.28, .24), pt(.67, .04)], .07);
      return;
    case "bat": {
      const poly = [pt(-1.05, -.56), pt(-.46, -.32), pt(-.23, -.54), pt(-.13, -.25), pt(0, -.37), pt(.13, -.25), pt(.23, -.54), pt(.46, -.32), pt(1.05, -.56), pt(.77, .22), pt(.56, .09), pt(.38, .22), pt(.26, .12), pt(0, .53), pt(-.26, .12), pt(-.38, .22), pt(-.56, .09), pt(-.77, .22), pt(-1.05, -.56)];
      d.shape(poly, 0x122039, .9); d.line(poly, .067);
      return;
    }
    case "web":
      for (let i = 0; i < 6; i++) d.line([pt(0, 0), radial(i * TAU / 6 - .24, .99, .83)], .055);
      for (const r of [.33, .64, .9]) d.line(makePath(6, u => radial(u * TAU - .24, r, .83)), .063, 0xf2fdff, .86);
      return;
    case "spark":
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + .45 * Math.sin(turn * 4 + i);
        const q = (u: number, x: number) => pt(Math.cos(a) * u - Math.sin(a) * x, Math.sin(a) * u + Math.cos(a) * x);
        const branch = [q(.03, 0), q(.32, .08), q(.47, -.2), q(.72, .12), q(1.05, -.12)];
        d.line(branch, .15, undefined, .58); d.line(branch, .054, 0xffffff, .93);
        d.line([branch[2], q(.68, -.4), q(.88, -.35)], .043);
      }
      return;
    case "feather":
      for (let i = 0; i < 3; i++) {
        const y = (i - 1) * .45;
        const poly = [pt(-.9, y + .23), pt(-.48, y - .17), pt(.51, y - .21), pt(.73, y - .35), pt(.33, y + .2), pt(-.37, y + .24), pt(-.9, y + .23)];
        d.shape(poly, 0x1e1228, .87); d.line(poly, .052);
      }
      return;
    case "iris":
      d.line(makePath(16, u => pt(-1 + 2 * u, -.51 * Math.sin(Math.PI * u))), .083);
      d.line(makePath(16, u => pt(-1 + 2 * u, .51 * Math.sin(Math.PI * u))), .083);
      d.dot(0, 0, .36, .7); d.dot(0, 0, .15, .96, 0x141228);
      return;
    case "fist": {
      const shape = [pt(-.96,.27),pt(-.41,.28),pt(-.26,.62),pt(.49,.61),pt(.8,.27),pt(.83,-.22),pt(.61,-.57),pt(-.13,-.57),pt(-.42,-.24),pt(-.96,-.24),pt(-.96,.27)];
      d.shape(shape, 0x45335a, .71); d.line(shape, .075);
      for (const x of [-.08,.16,.42]) d.line([pt(x,-.52),pt(x+.02,-.19)], .047, 0xffffff, .72);
      return;
    }
  }
}

export type PowerAccentFrame = {
  x: number; y: number; direction: Direction;
  age: number; duration: number; color: number;
  low: boolean; fighter: string; super: boolean; phase: "prep" | "release";
  pitch?: number;
};

export function drawPowerAccent(g: Graphics, f: PowerAccentFrame) {
  g.clear();
  const p = clamp(f.age / Math.max(1, f.duration));
  if (p <= 0 || p >= 1) return;
  const key = f.fighter.replace(/_(ssj|ui)$/, "");
  const recipe = (POWER_RECIPES[key] ?? POWER_RECIPES.custom_999)[f.super ? 1 : 0];
  const [start, end, authoredColor, edge, radius] = recipe;
  const color = (!POWER_RECIPES[key] || key === "custom_999") ? f.color || authoredColor : authoredColor;
  const prep = f.phase === "prep";
  const size = prep ? lerp(radius * .5, radius, p) : lerp(radius * .77, radius * 1.58, p);
  const alpha = prep ? Math.sin(Math.PI * p) * .79 : Math.min(1, p * 14) * (1 - p) ** .67 * .9;
  const speed = f.age / 115;
  const dx = prep ? 0 : p * 21;
  const pitch = f.pitch ?? 0;
  const cos = pitch === 0 ? 1 : Math.cos(pitch);
  const sin = pitch === 0 ? 0 : Math.sin(pitch);
  const to = (q: Point): Point => {
    const lx = q.x * size + dx;
    const ly = q.y * size;
    return pitch === 0
      ? pt(f.x + f.direction * lx, f.y + ly)
      : pt(f.x + f.direction * (lx * cos - ly * sin), f.y + lx * sin + ly * cos);
  };
  const pen: LocalInk = {
    line(points, width = .07, ink = edge, a = 1) {
      g.lineStyle(Math.max(1, width * size), ink, alpha * a).strokePoints(points.map(to), false);
    },
    shape(points, ink = color, a = 1) {
      g.fillStyle(ink, alpha * a).fillPoints(points.map(to), true);
    },
    ellipse(x, y, rx, ry, a = 1, ink = edge) {
      const q = to(pt(x, y)); g.lineStyle(Math.max(1, .056 * size), ink, alpha * a).strokeEllipse(q.x, q.y, 2 * rx * size, 2 * ry * size);
    },
    dot(x, y, r, a = 1, ink = color) {
      const q = to(pt(x, y)); g.fillStyle(ink, alpha * a).fillCircle(q.x, q.y, r * size);
    },
  };
  glyph(prep ? start : end, pen, speed, f.low);

  if (!f.low && !prep) {
    for (let i = 0; i < 5; i++) {
      const a = (i + .4) * TAU / 5;
      const r = .72 + .46 * p + (i % 2) * .08;
      const v = radial(a, r, .8), w = radial(a, r + .14 * (1 - p), .8);
      pen.line([v, w], .056, i % 2 ? color : edge, .72);
    }
  }
}

interface AccentOptions {
  fighter: string; super: boolean; phase: "prep" | "release";
  color: number; duration: number; direction: Direction; low: boolean; depth?: number;
}

/** Optional convenience around the pure drawer; Phaser's scene owns lifetime. */
export function playPowerAccent(scene: Phaser.Scene, getOrigin: () => Point | undefined, options: AccentOptions) {
  const ink = scene.add.graphics().setName("power-art-" + options.phase).setDepth(options.depth ?? 13);
  const state = { age: 0 };
  const tween = scene.tweens.add({
    targets: state, age: options.duration, duration: options.duration,
    onUpdate: () => {
      if (!ink.active) return;
      const origin = getOrigin();
      if (!origin) { ink.clear(); return; }
      drawPowerAccent(ink, { ...options, ...origin, age: state.age });
    },
    onComplete: () => ink.destroy(),
  });
  return { ink, stop() { tween.stop(); if (ink.active) ink.destroy(); } };
}
