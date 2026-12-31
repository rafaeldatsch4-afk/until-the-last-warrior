type Quad = readonly [number, number, number, number];
type Style = "flare" | "jets" | "pulse" | "zen" | "cells" | "edge" | "runes" | "matrix" |
  "forge" | "circuit" | "comedy" | "chakra" | "gadget" | "cursed" | "orbit" |
  "warp" | "embers" | "stand" | "web" | "breeze" | "voltage" | "thrusters" | "gravity" | "storm";
type Anchor = "hands" | "forward" | "core" | "staff" | "blade" | "feet";
export type ChargeSpec = {
  style: Style; anchor: Anchor;
  primary: number; highlight: number;
  speed: number; reach: number;
  cels: readonly [string, string, string, string, string, string];
  elevation: Quad; sway: Quad; beat: Quad;
};
const idle = "punch-5";
const c = (i: number) => "charge-" + i;
const s = (i: number) => "special-" + i;
const profile = (style: Style, anchor: Anchor, palette: readonly [number, number], speed: number, reach: number,
  cels: readonly [string,string,string,string,string], elevation: Quad, sway: Quad, beat: Quad): ChargeSpec =>
  ({ style, anchor, primary: palette[0], highlight: palette[1], speed, reach,
    cels: [idle,...cels], elevation, sway, beat });

export const CHARGE_STYLES = {
  goku:        profile("flare",   "hands",  [0x8fe1ff,0xf9ffff], 1.10, 1.02,[c(1),c(2),c(3),c(4),c(2)], [.99,.965,1,.99], [0,-1,0,1], [80,100,74,110]),
  vegeta:      profile("jets",    "hands",  [0x8a8cff,0xdddcff], 1.42, 1.12,[c(2),c(4),c(5),c(4),c(2)], [1,.94,1,.98], [-1,1,-1,0], [60,82,72,84]),
  gohan:       profile("pulse",   "core",   [0xc689ff,0xffeaff], .92, .82,[c(1),c(2),c(3),c(3),c(4)], [.99,.94,.98,.99], [0,0,1,0], [92,84,116,106]),
  piccolo:    profile("zen",     "hands",  [0x79e4a5,0xf7ffb7], .57, .78,[c(1),c(1),s(0),c(1),c(0)], [1,.995,1,.99], [-1,-1,-1,0], [122,143,164,159]),
  madara:     profile("embers",  "feet",   [0xff8356,0xffd2a4], .70, 1.24,[c(1),c(2),c(3),c(4),c(3)], [.98,.96,.97,.99], [-2,-1,1,0], [112,118,112,142]),
  cell:       profile("cells",   "core",   [0x90f049,0xfaffac], .98, .88,[c(1),c(4),c(5),c(4),c(1)], [1,.99,.95,.98], [0,1,1,0], [112,66,94,90]),
  leonardo:   profile("edge",    "blade",  [0x65b8ff,0xe4faff], .83, .96,[c(1),s(0),c(5),c(4),c(5)], [1,.99,.97,.99], [1,1,0,0], [96,132,92,118]),
  frieren:    profile("runes",   "staff",  [0xbb9dff,0xfaf0ff], .65, .86,[s(0),c(0),s(0),c(0),s(0)], [1,.99,1,.99], [0,0,1,0], [113,150,140,152]),
  optimus:    profile("thrusters","core",  [0x289dff,0xf1feff], .79, .72,[c(1),c(5),c(5),c(4),c(5)], [1,.99,1,.995], [0,0,0,0], [106,132,116,128]),
  minipekka:  profile("forge",   "blade",  [0x72dcff,0xffffd8], 1.17, .75,[c(1),c(4),c(3),c(5),c(4)], [.98,.95,.98,1], [0,1,2,0], [84,127,68,102]),
  cyberninja: profile("circuit", "blade",  [0x00ffcf,0xcdfff5], 1.52, .81,[c(1),s(0),c(5),c(4),c(5)], [1,.99,.97,1], [2,1,0,1], [54,84,66,95]),
  chapolim:   profile("comedy",  "staff",  [0xffcf42,0xffffa4], 1.00, .74,[c(1),c(2),c(4),c(5),c(2)], [.95,1.01,.97,.98], [0,1,0,-1], [84,80,116,98]),
  naruto:     profile("chakra",  "hands",  [0x63d9ff,0xe2faff], 1.08, 1.00,[s(0),s(0),c(4),c(4),c(5)], [1,.99,.98,.99], [2,1,1,2], [92,74,113,90]),
  batman:     profile("gadget",  "forward",[0xe0ac4b,0xffffc2], .89, .49,[c(1),c(3),c(3),c(4),c(3)], [.99,.98,1,.99], [0,2,1,1], [90,112,106,132]),
  thukuna:    profile("cursed",  "forward",[0xf45f86,0xffd4e5], 1.18, .98,[s(0),c(2),c(3),c(5),c(3)], [1,.96,1,.99], [2,-1,2,0], [89,72,77,110]),
  gojo:       profile("orbit",   "forward",[0x528fff,0xf5e5ff], .61, .78,[s(0),s(0),s(1),s(0),s(1)], [1,1,.99,1], [1,0,1,0], [119,138,119,139]),
  obito:      profile("warp",    "core",   [0xbc8af9,0xf6e6fe], .96, .92,[c(1),s(0),s(0),c(5),s(0)], [.99,1,.99,1], [1,-2,1,-1], [92,112,74,120]),
  itachi:     profile("embers", "forward",[0xff595f,0xffd39a], .83, .83,[s(0),s(1),s(1),s(0),s(1)], [.99,1,1,.99], [-1,0,1,0], [104,126,96,125]),
  luffy:      profile("breeze", "feet", [0xffbf95,0xffefd6], .92, .72,[c(1),c(2),c(3),c(4),c(5)], [1,.98,.99,1], [0,0,0,0], [90,89,100,105]),
  dio:        profile("stand",   "core",  [0xffcd64,0x97cf86], .74, .94,[c(1),c(0),s(0),c(0),s(1)], [1,.995,1,1], [0,-1,0,-1], [118,138,104,134]),
  jotaro:     profile("stand",   "core",   [0xcaa9ff,0xffe27f], .71, .94,[c(1),c(0),s(0),c(0),s(1)], [1,.995,1,1], [0,-1,0,-1], [120,144,108,132]),
  spiderman:  profile("web",     "forward",[0xd3efff,0xfaffff], 1.31, .74,[c(2),c(3),c(4),c(3),c(2)], [.95,.965,.99,.97], [2,0,2,1], [78,92,68,103]),
  saitama:    profile("breeze",  "feet",   [0xd9d7c4,0xfff1b8], .58, .61,[c(0),c(1),c(0),c(1),c(0)], [1,1,.99,1], [0,0,0,0], [144,166,145,137]),
  static:     profile("storm",   "hands",  [0x2b91ff,0xffffff], 1.73, 1.04,[c(1),c(2),c(4),c(3),c(5)], [.98,.95,1,.99], [1,0,1,-1], [55,75,65,88]),
  tanjiro:    profile("edge",    "blade",  [0x38bdf8,0xe8faff], 0.90, 0.92,[c(1),c(2),c(3),c(4),c(5)], [1,.99,.97,.99], [0,0,0,0], [98,118,98,118]),
  kashimo:    profile("storm",   "hands",  [0x38bdf8,0xe0f2fe], 1.55, 1.02,[c(1),c(2),c(3),c(4),c(5)], [.99,.96,1,.99], [1,0,-1,0], [64,82,68,88]),
  ghostrider: profile("embers",  "hands",  [0xff6a00,0xffe29a], 1.25, 1.02,[c(1),c(2),c(3),c(4),c(5)], [.99,.97,1,.99], [0,0,0,0], [82,98,84,104]),
  doom:       profile("pulse",   "hands",  [0x10b981,0xfbbf24], 1.18, 1.00,[c(1),c(2),c(3),c(4),c(5)], [.99,.97,1,.99], [0,0,0,0], [84,96,86,102]),
  custom_999: profile("pulse",   "hands",  [0x74dcff,0xe7fbff], 1.00, .87,[c(1),c(2),c(3),c(4),c(2)], [.99,.965,1,.99], [0,1,0,-1], [88,96,90,104]),
} as const satisfies Record<string, ChargeSpec>;

const alternate: Record<string, readonly [number, number]> = {
  luffy_ssj:[0xe9aacb,0xffecf4], luffy_ui:[0xdcd4f7,0xffffff],
  goku_ssj:[0xffd243,0xfff7bc], goku_ui:[0xc8dcff,0xffffff],
  vegeta_ssj:[0xffca2f,0xfef4bb], vegeta_ui:[0x9d22ef,0xe8b4ff],
  gohan_ssj:[0xffdc50,0xfff6ae], gohan_ui:[0xb179f3,0xff7490],
  piccolo_ssj:[0xff932e,0xffe495], cell_ssj:[0xc1ff4c,0xfff992],
  naruto_ssj:[0xffb03d,0xffe57a], naruto_ui:[0xff753e,0xffd190],
  madara_ssj:[0x7c92ff,0xdce4ff], itachi_ssj:[0xf79b37,0xffd293],
  obito_ssj:[0xd0e4ec,0xf1f8f0], gojo_ssj:[0x9578ff,0xf8b6ff],
  minipekka_ssj:[0xffb52e,0xffefb8], optimus_ssj:[0x55f3ff,0xffffff], spiderman_ssj:[0xffd78d,0xfff2cb],
  batman_ssj:[0x6fc4ff,0xc6f1ff], static_ssj:[0x377fff,0xffffff], tanjiro_ssj:[0xff7b00,0xffe27a],
  kashimo_ssj:[0xa855f7,0x67e8f9], ghostrider_ssj:[0x38bdf8,0xe0f2fe], doom_ssj:[0xfef3c7,0x34d399],
};

export function kiChargeProfile(form: string): ChargeSpec {
  const base = form.replace(/_(ssj|ui)$/, "");
  const p = CHARGE_STYLES[base as keyof typeof CHARGE_STYLES] ?? CHARGE_STYLES.custom_999;
  const color = alternate[form];
  if (form === "vegeta_ui") return { ...p, style: "gravity", primary: 0x9d22ef, highlight: 0xe8b4ff, reach: 1.29 };
  if (!color) return p;
  return { ...p, primary: color[0], highlight: color[1], reach: Math.min(1.36,p.reach * 1.1) };
}

export function kiChargeRecoveryIndex(frame: string): number | undefined {
  const match = /^(?:ki|charge)-([0-5])$/.exec(frame);
  return match ? 5 - Number(match[1]) : undefined;
}
