// Leonardo's grounded kata. These are cuts by the near (right) and far
// (left) arm, not recolors of the punch or kick. Coordinates are in the
// unflipped 192×128 source grid; Phaser mirrors the whole drawing when needed.
const lines = {
  highLeft: [[125, 94], [133, 78]],
  highLeft2: [[122, 81], [117, 64]],
  rightDown: [[108, 104], [120, 116]],
  leftDown: [[118, 105], [130, 117]],
  rightFollow: [[111, 105], [126, 118]],
  leftFollow: [[123, 106], [135, 118]],
  leftRest: [[119, 106], [131, 117]],
};

const approachCut = [
  ['special-1', [lines.highLeft], [[[122, 96], [139, 110]]]],
  ['special-2', [lines.highLeft2], [[[123, 84], [137, 106]]]],
  ['special-3', [lines.rightDown, lines.leftDown], [[[105, 102], [143, 92]], [[115, 103], [133, 120]]]],
  ['special-4', [lines.rightFollow, lines.leftFollow], [[[109, 104], [138, 116]], [[119, 103], [137, 121]]]],
  ['punch-5'],
];

const reverseCut = [
  ['punch-1', [lines.leftRest], [[[115, 103], [123, 76]]]],
  ['punch-2', [], [[[130, 91], [137, 64]]]],
  ['punch-3', [], [[[134, 87], [147, 112]]]],
  ['punch-4', [lines.leftRest], [[[117, 103], [137, 116]]]],
  ['punch-5'],
];

const pairedCut = [
  ['special-1'],
  ['special-2'],
  ['special-3', [lines.rightDown, lines.leftDown], [[[105, 102], [144, 81]], [[116, 103], [143, 120]]]],
  ['special-4', [lines.rightFollow, lines.leftFollow], [[[109, 105], [140, 113]], [[120, 103], [143, 120]]]],
  ['punch-5'],
];

function rasterSegment(W, H, source, start, tip, pad, draw) {
  const [ax, ay] = start;
  const [bx, by] = tip;
  const length = Math.hypot(bx - ax, by - ay);
  const ux = (bx - ax) / length;
  const uy = (by - ay) / length;
  for (let y = Math.max(0, Math.floor(Math.min(ay, by) - pad));
    y < Math.min(H, Math.ceil(Math.max(ay, by) + pad + 1)); y++) {
    for (let x = Math.max(0, Math.floor(Math.min(ax, bx) - pad));
      x < Math.min(W, Math.ceil(Math.max(ax, bx) + pad + 1)); x++) {
      const along = (x - ax) * ux + (y - ay) * uy;
      const across = (y - ay) * ux - (x - ax) * uy;
      const i = (y * W + x) * 4;
      draw(source, i, along, across, length);
    }
  }
}

function removeBlade(W, H, image, [start, tip]) {
  rasterSegment(W, H, image, start, tip, 4, (bytes, offset, along, across, length) => {
    const [r, g, b] = bytes.subarray(offset, offset + 3);
    // Keep saturated costume pixels where the original steel brushes the arm;
    // lift the grayscale metal and its dark border only.
    const steel = Math.max(r, g, b) - Math.min(r, g, b) < 43;
    if ((along > 2.8 || steel) && Math.abs(across) <= 3.65 && along >= -.8 && along <= length + 3.5) {
      bytes.fill(0, offset, offset + 4);
    }
  });
}

function drawBlade(W, H, image, [start, tip]) {
  rasterSegment(W, H, image, start, tip, 5, (bytes, offset, along, across, length) => {
    if (along < 1 || along > length) return;
    const edge = across - .85 * Math.sin(Math.PI * along / length);
    if (along < 3.5 && Math.abs(edge) < 3.5) {
      if (along < 1.75 && bytes[offset + 3] > 100) return; // Fingers stay over the grip.
      bytes.set(Math.abs(edge) > 2.4 ? [36, 26, 23, 255] : [125, 89, 51, 255], offset);
      return;
    }
    const radius = Math.min(2.35, .48 + (length - along) * .52);
    if (Math.abs(edge) > radius) return;
    const color = Math.abs(edge) > radius - .9 ? [30, 36, 45, 255]
      : edge < .18 ? [232, 232, 223, 255] : [151, 162, 167, 255];
    bytes.set(color, offset);
  });
}

export default function addLeonardoComboArt({ fighter, cell, packCell, W, H }) {
  if (fighter !== 'leonardo') return; // No second native Leonardo motion atlas.
  [approachCut, reverseCut, pairedCut].forEach((sequence, hit) => {
    sequence.forEach(([pose, erase = [], swords = []], phase) => {
      const pixels = Buffer.from(cell(pose));
      for (const path of erase) removeBlade(W, H, pixels, path);
      for (const path of swords) drawBlade(W, H, pixels, path);
      packCell(`combo-${hit + 1}-${phase + 1}`, pixels);
    });
  });
}
