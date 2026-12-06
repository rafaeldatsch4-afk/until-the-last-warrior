// Cell's grounded finisher: wind the tail behind the hip, whip at waist
// height, then coil back under the shell. Coordinates are logical atlas pixels.
const sweep = [
  { pose: 'charge-1', points: null },
  { pose: 'charge-2', points: [[88, 103], [78, 108], [70, 108], [64, 102], [63, 93], [69, 86]], front: 1 },
  { pose: 'charge-3', points: [[89, 105], [81, 109], [81, 114], [91, 115], [104, 110], [118, 103], [132, 101]], front: .30 },
  { pose: 'charge-2', points: [[88, 103], [80, 110], [82, 117], [94, 119], [106, 117], [115, 111]], front: .37 },
  { pose: 'charge-1', points: [[89, 101], [79, 107], [74, 114], [76, 118], [79, 120]], front: 1 },
];

function rgb(int) {
  return [int >> 16, (int >> 8) & 255, int & 255, 255];
}

const palette = {
  cell: [0x211c16, 0x63340f, 0xb36419, 0xea9235, 0xffbd67, 0xaaa052].map(rgb),
  cell_ssj: [0x211c27, 0x4b2d4e, 0x826245, 0xc3973c, 0xf4ca59, 0xb6ab5c].map(rgb),
};

function pathSamples(points) {
  const result = [];
  // Round the artist's path without interpolating the pixel colors.
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[i];
    const c = points[i + 1];
    const d = points[Math.min(i + 2, points.length - 1)];
    const steps = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) * 2);
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      result.push([0, 1].map(k => .5 * (2 * b[k] + (-a[k] + c[k]) * t +
        (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
        (-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * t * t * t)));
    }
  }
  return [...result, points.at(-1)];
}

function drawTail(width, height, cel, colors) {
  const samples = pathSamples(cel.points);
  const overlay = Buffer.alloc(width * height * 4);
  const front = new Uint8Array(width * height);
  const edge = new Float32Array(width * height).fill(Infinity);
  const length = samples.length - 1;
  for (const [i, [x, y]] of samples.entries()) {
    const t = i / length;
    // Intermediate rings taper toward the angular, slightly thicker barb.
    const radius = 3.6 - 2.3 * t + Math.max(0, 1 - Math.abs(t - .91) / .085) * 1.75;
    for (let py = Math.max(0, Math.floor(y - radius)); py <= Math.min(height - 1, y + radius); py++) {
      for (let px = Math.max(0, Math.floor(x - radius)); px <= Math.min(width - 1, x + radius); px++) {
        const dist = Math.hypot(x - px, y - py);
        if (dist >= radius) continue;
        const slot = py * width + px;
        const weight = dist / radius;
        if (weight >= edge[slot]) continue;
        edge[slot] = weight;
        front[slot] = t >= cel.front ? 1 : 0;
        const bevel = Math.abs((i % 12) - 2) < 1;
        const light = y - py + (x - px) * .3;
        const index = weight > .71 ? 0
          : t > .95 ? (light > -.5 ? 5 : 2)
            : (light < -.4 || bevel) ? 1 : light > 1.05 ? 4 : light > .25 ? 3 : 2;
        overlay.set(colors[index], slot * 4);
      }
    }
  }
  return { overlay, front };
}

export default function buildCellSwipe({ fighter, cell, packCell, W, H }) {
  const colors = palette[fighter];
  if (!colors) return;
  for (const [i, cel] of sweep.entries()) {
    const pixels = Buffer.from(cell(cel.pose));
    if (!cel.points || (fighter === 'cell' && i === 4)) {
      packCell('combo-3-' + (i + 1), pixels);
      continue;
    }
    if (fighter === 'cell') {
      // The original base cel has the orange tail already drawn in its
      // folded position. Replace just that warm strand; keep green legs and shell.
      for (let y = 108; y < 126; y++) for (let x = 66; x <= 80; x++) {
        const idx = (y * W + x) * 4;
        const [r, g, b, a] = pixels.subarray(idx, idx + 4);
        if (a && r > 48 && r >= g * 1.36 && g > b * 1.14) {
          // At the lower edge outside the armor this is a bare tail pixel,
          // not a dark piece of shell. Leave true holes when the tail lifts.
          pixels.set([31 + Math.round(r / 18), 28 + Math.round(g / 18), 29, a], idx);
        }
      }
      const lastTailX = cel.pose === "charge-3" ? [70, 71, 73, 73, 73] : [72, 72, 71, 71, 72, 72];
      for (const [row, end] of lastTailX.entries()) {
        pixels.fill(0, ((119 + row) * W + 66) * 4, ((119 + row) * W + end + 1) * 4);
      }
    }
    const { overlay, front } = drawTail(W, H, cel, colors);
    for (let j = 0; j < overlay.length; j += 4) {
      if (overlay[j + 3] && (front[j / 4] || pixels[j + 3] < 48)) {
        overlay.copy(pixels, j, j, j + 4);
      }
    }
    packCell('combo-3-' + (i + 1), pixels);
  }
}
