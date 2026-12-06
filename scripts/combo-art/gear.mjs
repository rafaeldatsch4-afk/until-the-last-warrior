// The gear is drawn into the same trimmed atlas as the body, not as a
// separate floating effect. Angles travel around a grip annotated on each cel.
const colors = {
  staff: ['241917','4b2622','814532','c29155','ffe17b','ae3b30','f66a3f'],
  lunar: ['25202a','50321c','854e29','be8942','ffdf67','1797ac','74f9ff'],
  seal: ['131722','252f3e','465665','687887','b1bac7','4b5c72','b0c7df'],
  steel: ['1e1a2a','514960','8e879f','c4c1d2','ded9ec','46334c','c6a563'],
  crimson: ['260e1f','4c0d2d','bb2556','ff5475','ffe0ea','4e132d','fd758e'],
  cyber: ['15242e','245865','268795','71d8e5','d3fbff','153b4a','73fffa'],
  redCyber: ['251522','522038','a62f4c','ff5374','ffdbe6','401e36','ff718c'],
  susanooBlue: ['032144','063b8d','198bfa','60d5ff','d3fbff','0c408e','57c6f9'],
  susanooFire: ['430c06','8f2110','dd4a0e','ff914b','fff0ae','a43415','ffd87d'],
  hammer: ['310f20','541a24','983129','db4736','ff7e4a','72321e','d58339'],
};
const rgb = hex => [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));
const palettes = Object.fromEntries(Object.entries(colors).map(([name, p]) => [name, p.map(rgb)]));
const inBounds = (x, y, W, H) => x >= 0 && y >= 0 && x < W && y < H;

function paint(pixels, W, H) {
  return {
    poly(points, color) {
      const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
      for (let y = Math.ceil(Math.min(...ys)); y <= Math.floor(Math.max(...ys)); y++) {
        for (let x = Math.ceil(Math.min(...xs)); x <= Math.floor(Math.max(...xs)); x++) {
          if (!inBounds(x, y, W, H)) continue;
          const px = x + .5, py = y + .5;
          let fill = false;
          for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
            const [a, b] = points[i], [c, d] = points[j];
            if ((b > py) !== (d > py) && px < (c - a) * (py - b) / (d - b) + a) fill = !fill;
          }
          if (!fill) continue;
          const i = (y * W + x) * 4;
          pixels[i] = color[0]; pixels[i + 1] = color[1]; pixels[i + 2] = color[2]; pixels[i + 3] = 255;
        }
      }
    },
  };
}

function heldShape(destination, W, H, grip, angle, shape, palette, length) {
  const p = palettes[palette];
  const {poly} = paint(destination, W, H);
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const segment = (points, shade) => poly(points.map(([u, v]) => [
    grip[0] + u * cos - v * sin, grip[1] + u * sin + v * cos,
  ]), p[shade]);
  const rect = (x0, y0, x1, y1, shade) => segment([[x0,y0],[x1,y0],[x1,y1],[x0,y1]], shade);
  const circle = (u, v, radius, shade) => segment(Array.from({length:12}, (_, i) =>
    [u + radius * Math.cos(i * Math.PI / 6), v + radius * Math.sin(i * Math.PI / 6)]), shade);
  if (shape === 'staff') {
    rect(-26, -2.2, 23, 2.3, 0); rect(-25, -1.2, 22, 1.25, 2);
    rect(-25, -.95, 22, -.15, 3); rect(-27, -2, -22, 2, 0); rect(-26, -1, -23, 1, 4);
    if (palette === 'seal') {
      circle(25, 0, 6, 0); circle(25, 0, 4.6, 2); circle(25, 0, 3, 0);
      // Clear the center to reveal the stage/body through the ring.
      const x = grip[0] + 25 * cos, y = grip[1] + 25 * sin;
      for (let j = Math.floor(y - 3); j <= y + 3; j++) for (let i = Math.floor(x - 3); i <= x + 3; i++) {
        if (inBounds(i, j, W, H) && Math.hypot(i + .5 - x, j + .5 - y) < 2.8) destination[(j * W + i) * 4 + 3] = 0;
      }
      return 31;
    }
    circle(25, 0, 5.2, 0); circle(25, 0, 3.95, 5); circle(26, -1, 2.1, 6);
    segment([[19, 2],[20,5],[24,7],[29,6],[33,2],[33,-4],[30,-6],[29,-6],[31,-2],[31,2],[27,4],[23,4],[22,1]], 0);
    segment([[19, 2],[21,4],[24,6],[29,5],[32,1],[32,-3],[30,-5],[31,-2],[31,2],[27,5],[23,4],[22,1]], 4);
    return 33;
  }
  if (shape === 'hammer') {
    rect(-10, -2, length, 2.2, 0); rect(-9, -1, length, 1.3, 6);
    rect(-10, -1, -5, .8, 4);
    const cx = length - 3;
    segment([[cx-6,-10],[cx+6,-10],[cx+8,-7],[cx+8,7],[cx+6,10],[cx-6,10],[cx-8,7],[cx-8,-7]], 0);
    rect(cx-6,-8,cx+6,8,1); rect(cx-5,-7,cx+4,7,2); rect(cx-4,-7,cx+3,5,3);
    rect(cx-8,-6,cx-5,6,3); rect(cx+3,-6,cx+7,6,3);
    rect(cx-7,-5,cx-6,4,4); rect(cx+5,-5,cx+6,3,4);
    return length+5;
  }
  const katana = shape === 'katana';
  const tip = length, edge = katana ? 2.45 : 4.6;
  rect(-9,-1.8,4,1.9,0); rect(-8,-.9,3,1,5);
  if (katana) for (let u = -7; u < 0; u += 3) rect(u,-1,u+1,1,6);
  rect(3,-(edge+2),6,edge+2,0); rect(4,-edge-1,5,edge+1,6);
  segment([[6,-edge],[tip-7,-edge],[tip,-(katana ? 1.7 : 0)],[tip-5,edge],[6,edge]],0);
  segment([[6,-edge+1],[tip-7,-edge+1],[tip-2,-.3],[tip-6,edge-1],[6,edge-1]],2);
  segment([[6,-edge+1],[tip-7,-edge+1],[tip-2,-.3],[tip-8,.4],[6,.25]],3);
  segment([[7,edge-1.25],[tip-7,edge-1.25],[tip-3,.05],[tip-8,edge-2],[7,edge-2]],4);
  return length;
}

const prep = [1, 2, 3, 4, 5];
const swings = {
  staff: [
    [-1.33,-.88,-.03,.48,-1.14], // horizontal buttress thrust
    [-1.28,-.57,.43,.7,-1.2],   // downward staff strike
    [-1.42,-1.09,-.28,.52,-1.3], // high sweeping finisher
  ],
  blade: [
    [-.53,-.45,-.13,.37,-.54],
    [-.62,.66,-.42,-.81,-.58], // low-to-high cut
    [-.67,-1.47,.12,.56,-.59], // overhead cut
  ],
  katana: [
    [-.54,-.87,-.14,.25,-.76],
    [-.86,.41,-.36,-1.07,-.7], // upward slice
    [-.74,-1.29,.14,.49,-.64], // downward slice
  ],
  hammer: [
    [-1.05,-.65,-.16,.55,-1.15],
    [-1.18,.61,-.38,-.86,-1.08],
    [-1.23,-1.41,.19,.75,-1.08],
  ],
};

const config = {
  frieren:   {shape:'staff',palette:'staff', length:32, grip:[[101,97],[101,97],[109,91],[101,96],[101,96]], staff:[[101,97],[101,97],[101,97],[101,96],[101,96]]},
  frieren_ssj:{shape:'staff',palette:'lunar',length:32, grip:[[109,94],[109,94],[115,89],[109,97],[109,96]], staff:[[109,94],[109,94],[112,94],[109,97],[109,96]]},
  obito_ssj:{shape:'staff',palette:'seal',length:31, grip:[[109,94],[110,95],[120,88],[109,97],[109,96]], staff:[[109,94],[110,95],[109,95],[111,98],[111,97]]},
  minipekka: {shape:'blade',palette:'steel', length:30, grip:[[92,109],[103,103],[110,101],[94,109],[97,110]], blade:'base'},
  minipekka_ssj:{shape:'blade',palette:'crimson',length:33,grip:[[106,98],[105,99],[122,91],[106,98],[106,98]],blade:'ssj'},
  cyberninja:{shape:'katana',palette:'cyber',length:31, grip:[[102,93],[105,91],[119,81],[103,94],[102,93]], bareFirst:true},
  cyberninja_ssj:{shape:'katana',palette:'redCyber',length:32,grip:[[108,92],[113,91],[126,85],[106,94],[108,93]], bareFirst:true},
  madara_ssj:{shape:'blade',palette:'susanooBlue',length:34,grip:[[128,67],[142,55],[153,51],[145,63],[125,80]], susanoo:'blue', finisherOnly:true},
  itachi_ssj:{shape:'blade',palette:'susanooFire',length:40,grip:[[70,70],[79,67],[149,59],[90,67],[72,77]], susanoo:'fire', finisherOnly:true},
  chapolim:  {shape:'hammer',palette:'hammer',length:24,grip:[[103,103],[108,94],[115,90],[103,100],[103,102]], bareFirst:true},
};

// Existing staff/held blade pixels can be present even while the upper body
// is punching. Erase only the old silhouette's narrow path, never the hand.
function removeOldGear(body, W, H, profile, index, fighter) {
  const [gx, gy] = profile.grip[index];
  if (profile.staff) {
    const [x0, y0] = profile.staff[index];
    const bronze = fighter === 'frieren', seal = fighter === 'obito_ssj';
    const headMin = (bronze ? [99,97,101,100,100] : seal ? [105,105,107,106,106] : [105,106,106,105,104])[index];
    const headMax = (bronze ? [113,112,115,114,114] : seal ? [116,117,118,117,117] : [120,121,121,121,120])[index];
    const stemAt95 = (bronze ? [102,100,102,102,102] : seal ? [110,111,111,110,110] : [110,112,114,111,110])[index];
    const stemSlope = (bronze ? .07 : seal ? .10 : .14);
    for (let y = bronze ? 62 : 66; y < Math.min(H, bronze ? 123 : seal ? 125 : 120); y++) {
      const head = y <= (bronze ? 86 : 81);
      const center = stemAt95 + (95-y) * stemSlope;
      const xMin = head ? headMin : Math.floor(center - (bronze ? 1.25 : 2));
      const xMax = head ? headMax : Math.ceil(center + (bronze ? 1.15 : 1.5));
      for (let x = xMin; x <= xMax; x++) {
        if (!inBounds(x, y, W, H)) continue;
        const i = (y * W + x) * 4;
        const [r,g,b] = [body[i],body[i+1],body[i+2]];
        const light = r + g + b > (seal ? 310 : 415);
        const hand = Math.abs(x-gx)<=3 && Math.abs(y-gy)<=3 || Math.abs(x-x0)<=2 && Math.abs(y-y0)<=2;
        // Keep hands/cloth beneath a passing staff, including the old holding
        // hand in the cels where the lead hand takes over the strike.
        if (!head && (light || hand && r >= 100 && g >= 70 && b >= 44)) continue;
        // Lower bronze shaft crosses the boot silhouette; avoid carving out
        // the feet where the original highlights and the wood are overlaid.
        if (bronze && y > 105 && x < Math.ceil(center) && r + g + b > 93) continue;
        body[i + 3] = 0;
      }
    }
  } else if (profile.blade === 'base') {
    for (let y = 90; y <= 115; y++) for (let x = gx + 4; x < Math.min(139, W); x++) {
      const i = (y * W + x) * 4;
      if (y > gy + 1 || (x <= 107 && y > 101 && body[i+2] > body[i] + 18)) continue;
      body[i+3] = 0;
    }
  } else if (profile.blade === 'ssj') {
    const lower = index === 2 ? 88 : 101;
    for (let y = 73; y < lower; y++) for (let x = index === 2 ? 106 : 108; x < Math.min(140,W); x++) {
      const i = (y * W + x) * 4;
      if (Math.abs(x-gx)<=4 && Math.abs(y-gy)<=4 || body[i] + 14 < body[i + 2]) continue;
      body[i+3] = 0;
    }
  }
  if (profile.susanoo) {
    const blue = profile.susanoo === 'blue';
    const center = (blue ? [91,90,89,91,92] : [92,91,93,92,90])[index];
    const originX = blue ? 76 : 80;
    const source = Buffer.from(body);
    for (let x = blue ? 73 : 77; x < (blue ? [144,140,133,140,145] : [134,130,125,131,130])[index]; x++) {
      const yCenter = Math.round(center + (x-originX) * (blue ? .25 : .36));
      for (let y = yCenter - (blue ? 3 : 4); y <= yCenter + (blue ? 4 : 5); y++) {
        const pos = (y * W + x) * 4;
        if (!source[pos+3]) continue;
        const top = ((yCenter - 6) * W + x) * 4, bottom = ((yCenter + 7) * W + x) * 4;
        // Restore torso/skirt color behind the blade, cutting it away only
        // where it extended beyond the character's original silhouette.
        if (source[top+3] < 24 || source[bottom+3] < 24) {
          body[pos+3] = 0;
        } else {
          const t = (y - yCenter + 6) / 13;
          for (let c=0;c<3;c++) body[pos+c] = Math.round(source[top+c]*(1-t)+source[bottom+c]*t);
        }
      }
    }
  }
}

// Remove tiny disconnected remnants of the previous weapon after masking.
// Restrict cleanup to the former staff column; hair glints and other body
// details outside this column are not modified.
function clearStaffFragments(body, W, H, profile, index) {
  const [gx] = profile.staff[index];
  const visited = new Uint8Array(W * H);
  for (let y = 65; y < 125; y++) for (let x = gx-5; x <= gx+8; x++) {
    const root = y * W + x;
    if (visited[root] || body[root*4+3] === 0) continue;
    const region = [root];
    visited[root] = 1;
    for (let i = 0; i < region.length; i++) {
      const p = region[i], px = p % W, py = Math.floor(p / W);
      for (let sy = -1; sy <= 1; sy++) for (let sx = -1; sx <= 1; sx++) {
        const next = p + sx + sy * W;
        if (!inBounds(px+sx, py+sy, W, H) || visited[next] || body[next*4+3] === 0) continue;
        visited[next] = 1;
        region.push(next);
      }
    }
    if (region.length <= 22) for (const p of region) body[p*4+3] = 0;
  }
}

export default function packGearCombos({fighter, cell, packCell, W, H}) {
  const profile = config[fighter];
  if (!profile) return;
  for (const [stage, arc] of swings[profile.shape].entries()) {
    if (stage < 2 && profile.finisherOnly) continue;
    if (stage === 0 && profile.bareFirst) continue; // jab, then two weapon strikes
    for (const [index, source] of prep.entries()) {
      const original = cell('punch-' + source);
      const body = Buffer.from(original);
      const grip = profile.grip[index];
      removeOldGear(body, W, H, profile, index, fighter);
      if (profile.staff) clearStaffFragments(body, W, H, profile, index);
      const gear = Buffer.alloc(body.length);
      const angle = profile.susanoo ? [-.70,-1.23,.37,.82,.11][index] : arc[index];
      heldShape(gear, W, H, grip, angle, profile.shape, profile.palette, profile.length);
      for (let y = Math.max(0, grip[1] - 35); y < Math.min(H, grip[1] + 35); y++) {
        for (let x = Math.max(0, grip[0] - 35); x < Math.min(W, grip[0] + 43); x++) {
          const p = (y * W + x) * 4;
          if (!gear[p+3]) continue;
          // The gripping hand remains on top of the handle.
          if ((x-grip[0])**2 + (y-grip[1])**2 <= 9 && body[p+3] > 225) continue;
          gear.copy(body, p, p, p + 4);
        }
      }
      packCell('combo-' + (stage + 1) + '-' + (index + 1), body);
    }
  }
}
