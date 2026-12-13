import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { GAIT_CELS } from '../../game/sprites/AlternatingGait.ts';
import { measureFootContact } from '../../game/sprites/WalkCycle.ts';

const root = new URL('../../game/assets/goku-correction/', import.meta.url);
const palms = {
  goku: [[103, 84], [96, 64], [96, 64], [114, 66], [120, 68], [108, 89]],
  goku_ssj: [[103, 83], [97, 62], [97, 62], [114, 66], [120, 66], [108, 89]],
  goku_ui: [[103, 81], [96, 59], [96, 59], [114, 66], [120, 63], [108, 89]],
};

export default async function addGokuCorrections({ fighter, packCell, atlas, W, H }) {
  if (!Object.hasOwn(palms, fighter)) return [];
  const load = async name => {
    const raw = await readFile(new URL(fighter + '/' + name + '.png', root));
    const { data, info } = await sharp(raw).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    if (info.width !== W || info.height !== H) throw Error('Invalid authored cel ' + name);
    return data;
  };
  const names = ['levanta', 'carrega', 'carrega', 'transfere', 'solta', 'recupera'];
  const art = new Map();
  for (const name of new Set(names)) {
    const key = 'goku-spirit-' + name;
    packCell(key, await load(name));
    art.set(name, key);
  }
  const aliases = [];
  const sockets = atlas.motions.frames ??= {};
  for (const [i, name] of names.entries()) {
    const frame = 'spirit-' + i;
    aliases.push([frame, art.get(name)]);
    sockets[frame] = palms[fighter][i];
  }

  if (fighter !== 'goku_ssj') return aliases;
  const track = [];
  for (const [name, foot] of [['parado', 1], ['direito', 1], ['respira', 0], ['esquerdo', 0]]) {
    const frame = await load(name);
    packCell('ssj-' + name, frame);
    const [left, right, floor] = measureFootContact(frame, W, H);
    const center = foot ? right : left;
    const sole = Array.from({ length: W }, (_, x) => x)
      .filter(x => Math.abs(x - center) <= 6 && frame[(floor * W + x) * 4 + 3] >= 140);
    track.push({ name, center, floor, sole });
  }

  ['parado','parado','respira','respira','respira','parado']
    .forEach((name, i) => aliases.push(['idle-' + i, 'ssj-' + name]));
  const step = 25;
  const center = 98;
  const contacts = [];
  const half = GAIT_CELS / 2;
  for (let i = 0; i < GAIT_CELS; i++) {
    const phase = (i % half) / half;
    const point = center + step * (.5 - phase);
    // Land on the leading boot, roll through one painted support and shift to the next.
    const choice = phase < .22 ? track[i < half ? 0 : 2] : phase < .54 ? track[1] : track[3];
    const x = choice.sole.reduce((best, x) => Math.abs(x - point) < Math.abs(best - point) ? x : best,
      choice.sole[0] ?? choice.center);
    contacts.push([x, choice.floor]);
    aliases.push(['stride-' + i, 'ssj-' + choice.name]);
  }
  atlas.contactGait = { center, step, wheeled: false, maxOriginCorrection: 7, contacts };
  return aliases;
}
