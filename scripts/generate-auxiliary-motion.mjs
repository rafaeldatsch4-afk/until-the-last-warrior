// Build-time auxiliary frames from the existing, reviewed motion artwork.
// Source atlas PNGs/JSON remain unchanged. No additional runtime canvas per fighter.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
const src = new URL('../game/assets/fighter-motion/', import.meta.url);
const out = new URL('../game/assets/fighter-motion-generated/', import.meta.url);
const W = 192, H = 128;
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
  for (const [action, poses] of Object.entries(plans)) {
    for (let i = 0; i < poses.length; i++) {
      const p = poses[i], key = action + '-' + i;
      const pixels = transform(cell(p.key), p.stretch, p.lean);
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
