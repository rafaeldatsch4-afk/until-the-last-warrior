// Build-time auxiliary frames from the existing, reviewed motion artwork.
// Source atlas PNGs/JSON remain unchanged. No additional runtime canvas per fighter.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import addJotaro, { polishJotaro } from './combo-art/jotaro.mjs';
import addCell from './combo-art/cell.mjs';
import addLeonardo from './combo-art/leonardo.mjs';
import addGear from './combo-art/gear.mjs';
import addStockFollowThrough from './combo-art/stock-follow-through.mjs';
import addPowerLaunch from './combo-art/power-launch.mjs';
import restoreGokuArt from './combo-art/goku-recovered.mjs';
import addGokuCorrections from './combo-art/goku-corrections.mjs';
import { rebuildAlternatingGait } from '../game/sprites/AlternatingGait.ts';
import { kiChargeProfile } from '../game/sprites/KiChargeProfiles.ts';
import { createAtlasWalkCycle, advanceWalkCycle, measureFootContact } from '../game/sprites/WalkCycle.ts';
const src = new URL('../game/assets/fighter-motion/', import.meta.url);
const out = new URL('../game/assets/fighter-motion-generated/', import.meta.url);
const W = 192, H = 128;
const walkReview = new Set(['jotaro_ssj','leonardo','vegeta_ui','gojo','itachi_ssj','goku']);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
function walkScore(fighter, contacts, smooth = false) {
  const cycle = createAtlasWalkCycle(fighter, contacts, smooth);
  const [first, second] = cycle.strides;
  let sum = 0, count = 0, jump = 0, previous = advanceWalkCycle(cycle, 0, 0);
  for (let d = .02; d < first + second; d += .02) {
    const q = advanceWalkCycle(cycle, 0, d);
    const step = cycle.steps[d >= first ? 1 : 0];
    const i = q.index - (d >= first ? cycle.steps[0].centers.length : 0);
    const error = step.supports[i] + d - (d >= first ? first : 0) + q.correction - step.plant;
    sum += error * error; count++;
    jump = Math.max(jump, Math.abs(q.correction - previous.correction)); previous = q;
  }
  return { cycle, rms: Math.sqrt(sum/count), jump };
}
const files = (await readdir(src)).filter(f => f.endsWith('.json') && !/^luffy(?:_ssj|_ui)?\.json$/.test(f)).sort();
await mkdir(out, { recursive: true });

const pose = (key, stretch = 1, lean = 0) => ({ key, stretch, lean });
const plans = {
  idle: [1, .99, .98, .97, .98, .99].map(s => pose('punch-5', s)),
  defend: [pose('punch-1'), pose('punch-1', .97), pose('punch-1', .94), pose('punch-1', .97)],
  dash: [pose('walk-0', .97, 2), pose('walk-4', .97, 5), pose('walk-9', 1, 5), pose('walk-15', 1, 2)],
  jump: [pose('charge-1', .97), pose('kick-1'), pose('kick-4'), pose('kick-4')],
  fall: [pose('kick-4'), pose('kick-1'), pose('punch-5')],
  land: [pose('charge-2', .97), pose('charge-1', .98), pose('punch-5')],
  hit: [pose('punch-5', .98, -3), pose('punch-5', .99, -1), pose('punch-5')],
};
for (const file of files) {
  const atlas = JSON.parse(await readFile(new URL(file, src), 'utf8'));
  const png = await readFile(new URL(atlas.meta.image, src));
  const { data: loaded, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const original = /^jotaro(?:_ssj)?\.json$/.test(file) ? polishJotaro(loaded) : loaded;
  const cache = new Map();
  function cell(key) {
    if (cache.has(key)) return cache.get(key);
    const entry = atlas.frames[key];
    if (!entry || entry.rotated) throw Error(file + ': invalid ' + key);
    const { frame: r, spriteSourceSize: t } = entry;
    const pixels = Buffer.alloc(W * H * 4);
    for (let y = 0; y < r.h; y++) {
      const from = ((r.y + y) * info.width + r.x) * 4;
      original.copy(pixels, ((t.y + y) * W + t.x) * 4, from, from + r.w * 4);
    }
    cache.set(key, pixels);
    return pixels;
  }
  function transform(pixels, stretch, lean) {
    const result = Buffer.alloc(W * H * 4);
    // Measure the silhouette so small and large fighters both breathe.
    // Keep the bottom third (feet and lower legs) perfectly unchanged.
    let top = H, bottom = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (pixels[(y * W + x) * 4 + 3] > 0) {
        top = Math.min(top, y); bottom = Math.max(bottom, y);
      }
    }
    const bodyHeight = Math.max(1, bottom - top + 1);
    const anchor = bottom - Math.round(bodyHeight / 3);
    const compression = stretch < 1 ? Math.max(1, Math.round((1-stretch)*bodyHeight)) : 0;
    for (let y = 0; y < H; y++) {
      const weight = Math.max(0, Math.min(1, (anchor - y) / Math.max(1, anchor - top)));
      const sy = Math.round(y - compression * weight);
      const dx = Math.round(lean * weight);
      for (let x = 0; x < W; x++) {
        const sx = x - dx;
        if (sx < 0 || sx >= W || sy < 0 || sy >= H) continue;
        const i = (sy * W + sx) * 4, j = (y * W + x) * 4;
        pixels.copy(result, j, i, i + 4);
      }
    }
    return result;
  }
  const parts = [];
  function packCell(key, pixels) {
      let x0 = W, y0 = H, x1 = -1, y1 = -1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (pixels[(y * W + x) * 4 + 3] === 0) continue;
        x0 = Math.min(x0, x); y0 = Math.min(y0, y);
        x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
      if (x1 < x0 || y1 < y0) throw Error(file + ': empty ' + key);
      const w = x1 - x0 + 1, h = y1 - y0 + 1;
      const trimmed = Buffer.alloc(w * h * 4);
      for (let y = 0; y < h; y++) {
        const start = ((y0 + y) * W + x0) * 4;
        pixels.copy(trimmed, y * w * 4, start, start + w * 4);
      }
      parts.push({ key, w, h, x0, y0, pixels: trimmed });
  }
  const fighter = file.slice(0, -5);
  if (fighter === 'madara_ssj') {
    // Calibrated on the actual planted soles after the existing walk pass.
    // Blend over the shins so the armor and sword stay in their original positions.
    const offsets = [-2, -6, -5, -6, -12, 12, 4, 8, 0, -4, -7, -10, -12, 12, 0, -1, 2, 0];
    const baseline = walkScore(fighter, atlas.walk);
    const frames = [];
    atlas.walk = atlas.walk.map((contact, index) => {
      const delta = offsets[index];
      if (!delta) return contact;
      const key = 'walk-' + index;
      const original = cell(key);
      const pixels = Buffer.from(original);
      for (let y = contact[2] - 28; y < H; y++) {
        const t = Math.min(1, (y - contact[2] + 28) / 24);
        const shift = Math.round(delta * t * t * (3 - 2 * t));
        if (!shift) continue;
        const row = y * W * 4;
        pixels.fill(0, row, row + W * 4);
        for (let x = 0; x < W; x++) {
          if (x + shift < 0 || x + shift >= W) {
            if (original[row + x * 4 + 3]) throw Error(key + ': clipped boot');
            continue;
          }
          original.copy(pixels, row + (x + shift) * 4, row + x * 4, row + x * 4 + 4);
        }
      }
      frames.push(key);
      packCell(key, pixels);
      return measureFootContact(pixels, W, H);
    });
    atlas.smoothWalk = true;
    const score = walkScore(fighter, atlas.walk, atlas.smoothWalk);
    if (score.rms >= 1.4 || score.jump >= 0.25) throw Error('Madara walk regressed: ' + JSON.stringify({ rms: score.rms, jump: score.jump }));
    atlas.walkRefinement = { before: baseline.rms, after: score.rms, frames };
    console.log(fighter + ' foot RMS: ' + baseline.rms.toFixed(3) + ' -> ' + score.rms.toFixed(3) + ', maximum 0.02 px sample jump: ' + score.jump.toFixed(3));
  } else if (walkReview.has(fighter)) {
    const baseline = walkScore(fighter, atlas.walk);
    const smooth = fighter === 'goku' || fighter === 'gojo';
    const comparison = smooth ? walkScore(fighter, atlas.walk, true) : baseline;
    let best = { rms: comparison.rms, contacts: atlas.walk, modified: new Map() };
    // Only move the lowest pixels; sword, cape, armor and torso stay unchanged.
    function shiftBoot(pixels, delta, ground) {
      const result = Buffer.from(pixels);
      for (let y = Math.max(0, ground - 12); y < H; y++) {
        const shift = Math.round(delta * clamp((y-ground+12)/12, 0, 1));
        if (!shift) continue;
        const offset = y*W*4;
        // Reject movement that would clip nontransparent edge pixels.
        for (let x = 0; x < W; x++) if (pixels[offset+x*4+3] && (x+shift<0 || x+shift>=W)) return pixels;
        result.fill(0, offset, offset+W*4);
        for (let x=0;x<W;x++) if (x+shift>=0 && x+shift<W) {
          pixels.copy(result,offset+(x+shift)*4,offset+x*4,offset+x*4+4);
        }
      }
      return result;
    }
    for (const limit of smooth ? (fighter === 'gojo' ? [1,2,3,4,5] : [1,2,3,4,5,6,7,8]) : [1,2,3]) {
      const contacts = atlas.walk.map(p => [...p]);
      const modified = new Map();
      let offset = 0;
      for (const step of comparison.cycle.steps) {
        for (let i=1;i<step.centers.length;i++) {
          const index = (offset+i+comparison.cycle.frameOffset)%contacts.length;
          const delta = clamp(Math.round(step.plant-step.centers[i]-step.supports[i]),-limit,limit);
          if (!delta) continue;
          const key = 'walk-'+index;
          const pixels = shiftBoot(cell(key),delta,atlas.walk[index][2]);
          if (pixels.equals(cell(key))) continue;
          const measured = measureFootContact(pixels,W,H);
          if (measured[2] !== atlas.walk[index][2] || Math.abs(measured[0]-atlas.walk[index][0])>limit+1 ||
              Math.abs(measured[1]-atlas.walk[index][1])>limit+1) continue;
          contacts[index] = [...measured];
          modified.set(key,pixels);
        }
        offset += step.centers.length;
      }
      if (!modified.size) continue;
      const score = walkScore(fighter,contacts,smooth);
      if (score.jump < (smooth ? .25 : 2.75) && score.rms < best.rms*.98) best = {rms:score.rms,contacts,modified};
    }
    if (smooth && best.rms > baseline.rms) throw Error(fighter + ' walk contact regressed');
    if (smooth) atlas.smoothWalk = true;
    for (const [key,pixels] of best.modified) packCell(key,pixels);
    atlas.walk = best.contacts;
    atlas.walkRefinement = { before: baseline.rms, after: best.rms, frames: [...best.modified.keys()] };
    console.log(fighter + ' foot RMS: ' + baseline.rms.toFixed(3) + ' -> ' + best.rms.toFixed(3) + ' ('+best.modified.size+' refined cels)');
  }
  for (const [action, poses] of Object.entries(plans)) {
    for (let i = 0; i < poses.length; i++) {
      const p = poses[i], key = action + '-' + i;
      if (/^(minipekka|dio|tanjiro|kashimo|spiderman|batman|chapolim|ghostrider|doom)(?:_|$)/.test(fighter) && atlas.frames[key]) continue; // Keep the reviewed guard, jump and landing cels.
      packCell(key, transform(cell(p.key), p.stretch, p.lean));
    }
  }
  const ki = kiChargeProfile(fighter);
  // Graft only the original soles/lower shins onto the rendered upper body.
  // This keeps the toes planted without dragging equipment or the torso across the stage.
  const planted = cell(ki.cels[0]);
  const [, , ground] = measureFootContact(planted, W, H);
  for (let i = 0; i < ki.cels.length; i++) {
    if (/^spiderman(?:_|$)/.test(fighter) && atlas.frames['ki-' + i]) continue;
    const pixels = i === 0 ? planted : transform(cell(ki.cels[i]),
      i === 1 ? 0.985 : ki.elevation[i - 2], i === 1 ? ki.sway[0] / 2 : ki.sway[i - 2]);
    if (i > 0) {
      const bootLine = Math.min(H - 2, ground - 3);
      planted.copy(pixels, bootLine * W * 4, bootLine * W * 4);
    }
    packCell('ki-' + i, pixels);
  }
  const comboContext = { fighter, cell, packCell, W, H, atlas };
  addCell(comboContext);
  addLeonardo(comboContext);
  addGear(comboContext);
  if (!/^(?:dio|tanjiro|kashimo|spiderman|batman|chapolim|ghostrider|doom)(?:_|$)/.test(fighter)) addPowerLaunch(comboContext);
  addJotaro(comboContext);
  const stockReplacements = new Map();
  const hasAuthoredStride = !!(atlas.contactGait && atlas.frames['stride-0'] && atlas.frames['stride-47']);
  if (!hasAuthoredStride) {
    const locomotion = rebuildAlternatingGait(fighter, Array.from({length:18}, (_,i)=>cell("walk-"+i)), W, H);
    atlas.contactGait = locomotion.cycle;
    const replaceStockPixels = (key, pixels) => stockReplacements.set(key, pixels);
    if (!addStockFollowThrough({ ...comboContext, locomotion, replaceStockPixels }))
      for (const [i,pixels] of locomotion.cels.entries()) packCell("stride-"+i, Buffer.from(pixels));
  }
  const restoredAliases = await restoreGokuArt(comboContext);
  const correctionAliases = await addGokuCorrections(comboContext);
  // Shelf pack new trimmed drawings below the existing PNG.
  const width = Math.max(info.width, fighter === "itachi_ssj" ? 1280 : 1024);
  let x = 0, y = info.height + 1, rowHeight = 0;
  for (const p of parts) {
    if (x + p.w > width) { x = 0; y += rowHeight + 1; rowHeight = 0; }
    p.x = x; p.y = y; x += p.w + 1; rowHeight = Math.max(rowHeight, p.h);
    atlas.frames[p.key] = { frame: { x:p.x, y:p.y, w:p.w, h:p.h }, rotated:false,
      trimmed:true, spriteSourceSize:{x:p.x0,y:p.y0,w:p.w,h:p.h}, sourceSize:{w:W,h:H} };
  }
  for (const [alias, frame] of [...restoredAliases, ...correctionAliases]) atlas.frames[alias] = atlas.frames[frame];
  const height = y + rowHeight;
  const output = Buffer.alloc(width * height * 4);
  for (let row = 0; row < info.height; row++) original.copy(output, row * width * 4, row * info.width * 4, (row + 1) * info.width * 4);
  // Stock transitions keep their source geometry and atlas slots. Only the
  // generated sheet gets retouched; the input PNG and metadata never change.
  for (const [key,pixels] of stockReplacements) {
    const {frame:r,spriteSourceSize:t}=atlas.frames[key];
    for(let row=0;row<r.h;row++){
      const source=((t.y+row)*W+t.x)*4;
      pixels.copy(output,((r.y+row)*width+r.x)*4,source,source+r.w*4);
    }
  }
  for (const p of parts) for (let row=0;row<p.h;row++) {
    p.pixels.copy(output, ((p.y+row)*width+p.x)*4, row*p.w*4, (row+1)*p.w*4);
  }
  if (atlas.meta.size) atlas.meta.size = { w:width, h:height };
  await sharp(output,{raw:{width,height,channels:4}}).png().toFile(fileURLToPath(new URL(atlas.meta.image,out)));
  await writeFile(new URL(file,out), JSON.stringify(atlas)+'\n');
}
console.log('Generated auxiliary motion for '+files.length+' atlases.');
