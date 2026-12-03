// Build-time auxiliary frames from the existing, reviewed motion artwork.
// Source atlas PNGs/JSON remain unchanged. No additional runtime canvas per fighter.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { createAtlasWalkCycle, advanceWalkCycle, measureFootContact } from '../game/sprites/WalkCycle.ts';
const src = new URL('../game/assets/fighter-motion/', import.meta.url);
const out = new URL('../game/assets/fighter-motion-generated/', import.meta.url);
const W = 192, H = 128;
const walkReview = new Set(['madara_ssj','jotaro_ssj','leonardo','vegeta_ui','gojo','itachi_ssj']);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
function walkScore(fighter, contacts) {
  const cycle = createAtlasWalkCycle(fighter, contacts);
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
const files = (await readdir(src)).filter(f => f.endsWith('.json')).sort();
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
  const { data: original, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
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
  if (walkReview.has(fighter)) {
    const baseline = walkScore(fighter, atlas.walk);
    let best = { rms: baseline.rms, contacts: atlas.walk, modified: new Map() };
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
    for (const limit of [1,2,3]) {
      const contacts = atlas.walk.map(p => [...p]);
      const modified = new Map();
      let offset = 0;
      for (const step of baseline.cycle.steps) {
        for (let i=1;i<step.centers.length;i++) {
          const index = (offset+i+baseline.cycle.frameOffset)%contacts.length;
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
      const score = walkScore(fighter,contacts);
      if (score.jump < 2.75 && score.rms < best.rms*.98) best = {rms:score.rms,contacts,modified};
    }
    for (const [key,pixels] of best.modified) packCell(key,pixels);
    atlas.walk = best.contacts;
    atlas.walkRefinement = { before: baseline.rms, after: best.rms, frames: [...best.modified.keys()] };
    console.log(fighter + ' foot RMS: ' + baseline.rms.toFixed(3) + ' -> ' + best.rms.toFixed(3) + ' ('+best.modified.size+' refined cels)');
  }
  for (const [action, poses] of Object.entries(plans)) {
    for (let i = 0; i < poses.length; i++) {
      const p = poses[i], key = action + '-' + i;
      packCell(key, transform(cell(p.key), p.stretch, p.lean));
    }
  }
  // Shelf pack new trimmed drawings below the existing PNG.
  const width = Math.max(info.width, W);
  let x = 0, y = info.height + 1, rowHeight = 0;
  for (const p of parts) {
    if (x + p.w > width) { x = 0; y += rowHeight + 1; rowHeight = 0; }
    p.x = x; p.y = y; x += p.w + 1; rowHeight = Math.max(rowHeight, p.h);
    atlas.frames[p.key] = { frame: { x:p.x, y:p.y, w:p.w, h:p.h }, rotated:false,
      trimmed:true, spriteSourceSize:{x:p.x0,y:p.y0,w:p.w,h:p.h}, sourceSize:{w:W,h:H} };
  }
  const height = y + rowHeight;
  const output = Buffer.alloc(width * height * 4);
  for (let row = 0; row < info.height; row++) original.copy(output, row * width * 4, row * info.width * 4, (row + 1) * info.width * 4);
  for (const p of parts) for (let row=0;row<p.h;row++) {
    p.pixels.copy(output, ((p.y+row)*width+p.x)*4, row*p.w*4, (row+1)*p.w*4);
  }
  if (atlas.meta.size) atlas.meta.size = { w:width, h:height };
  await sharp(output,{raw:{width,height,channels:4}}).png().toFile(new URL(atlas.meta.image,out).pathname);
  await writeFile(new URL(file,out), JSON.stringify(atlas)+'\n');
}
console.log('Generated auxiliary motion for '+files.length+' atlases.');
