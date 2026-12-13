import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { GAIT_CELS } from '../../game/sprites/AlternatingGait.ts';
import { measureFootContact } from '../../game/sprites/WalkCycle.ts';

const references = new URL('../../docs/art/roster/goku-restauracao/', import.meta.url);
const corrections = new URL('../../game/assets/goku-correction/', import.meta.url);
const supplements = new URL('../../game/assets/goku-visual/', import.meta.url);
const forms = {
  goku: { folder: 'base', prefix: '', guard: 'mestre-guarda', palms: [[108,91],[82,97],[86,96],[120,88],[100,93]] },
  goku_ssj: { folder: 'formas', prefix: 'ssj-', guard: 'guarda', palms: [[108,88],[83,95],[97,92],[110,85],[106,92]] },
  goku_ui: { folder: 'formas', prefix: 'ui-', guard: 'guarda', palms: [[108,90],[82,96],[98,91],[113,84],[106,92]] },
};

export default async function restoreGokuArt({ fighter, packCell, atlas, W, H }) {
  if (!Object.hasOwn(forms, fighter)) return [];
  const form = forms[fighter];
  const read = async url => {
    const input = await readFile(url);
    const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    if (info.width !== W || info.height !== H) throw Error('Unexpected Goku cel size: ' + url.pathname);
    return data;
  };
  const source = name => read(new URL(form.folder + '/' + form.prefix + name + '.png', references));
  const extra = name => read(new URL(fighter + '/' + name + '.png', supplements));
  const aliases = [];
  const store = (key, data) => {
    const name = 'restored-goku-' + key;
    packCell(name, data);
    return name;
  };
  const sequence = (namespace, frames) => frames.forEach((cel, i) => aliases.push([namespace + i, cel]));

  const base = fighter === 'goku';
  const ssj = fighter === 'goku_ssj';
  const guard = store('guard', await (base ? source(form.guard) : ssj
    ? read(new URL('goku_ssj/parado.png', corrections)) : extra('parado')));
  const breathe = fighter === 'goku' ? store('breath', await source('soco-recolhe')) : guard;
  const close = store('close', await source('defesa-proxima'));
  const ranged = store('ranged', await source('defesa-distante'));
  const strain = store('strain', await source('ki-esforco'));
  const prep = fighter === 'goku' ? store('prep', await source('ki-prepara')) : guard;

  if (fighter === 'goku_ui') {
    const dodge = await Promise.all(['entrada', 'desvio', 'retorno'].map(async name =>
      store('dodge-' + name, await extra('esquiva-' + name))));
    sequence('ui-dodge-', dodge);
  }
  if (fighter === 'goku') sequence('idle-', [guard,guard,breathe,breathe,breathe,guard]);
  sequence('defend-', [guard,close,close,close]);
  aliases.push(['defend-ranged', ranged]);
  sequence('ki-', [guard,prep,strain,strain,strain,strain]);
  aliases.push(['ki-recovery', prep]);
  sequence('transform-', [guard,prep,strain,strain,strain]);

  const casts = await Promise.all(['carrega','conduz','dispara','recolhe'].map(async stage =>
    store('cast-' + stage, await source('kame-' + stage))));
  const poses = [guard,...casts];
  const sockets = atlas.motions.frames ??= {};
  [0,1,1,2,2,3,4,4,0].forEach((step, i) => {
    aliases.push(['launch-' + i, poses[step]]);
    sockets['launch-' + i] = form.palms[step];
  });

  const movement = name => base ? source(name + '-chaves') : extra(name);
  const [jump, fall, land, dash, hit] = await Promise.all(
    ['salto', 'queda', 'pouso', 'dash', 'dano'].map(async name => store(name, await movement(name))),
  );
  sequence('goku-jump-', [land, jump, jump, fall]);
  sequence('goku-fall-', [jump, fall, fall]);
  sequence('goku-land-', [land, breathe, guard]);
  sequence('goku-dash-', [guard, dash, dash, breathe]);
  sequence('goku-hit-', [hit, hit, guard]);

  const recoil = ssj ? guard : store('recoil', await extra('soco-recolhe'));
  const punch = store('punch', await extra('soco-impacto'));
  const chamber = store('kick-prepare', await extra('chute-prepara'));
  const kick = store('kick-impact', await extra('chute-impacto'));
  sequence('goku-punch-', [guard, recoil, recoil, punch, recoil, guard]);
  sequence('goku-kick-', [guard, chamber, chamber, kick, chamber, guard]);
  [form.palms[0], [107,88], [108,88], [127,86], [107,88], form.palms[0]]
    .forEach((point,i) => { sockets['goku-punch-' + i] = point; });
  [
    [recoil, recoil, punch, recoil, guard],
    [chamber, chamber, kick, chamber, guard],
    [prep, recoil, punch, recoil, guard],
  ].forEach((combo, index) => {
    combo.forEach((cel, i) => aliases.push(['combo-' + (index + 1) + '-' + (i + 1), cel]));
  });

  // Preserve the corrected Super Saiyan gait in goku-corrections.
  if (!ssj) {
    const walkNames = base
      ? ['passo-contato','apoio-direito','passo-passagem','apoio-esquerdo']
      : ['parado','direito','respira','esquerdo'];
    {
      const drawings = await Promise.all(walkNames.map(base ? source : extra));
      if (!base) {
        const ready = store('idle-ui', drawings[0]);
        const breathing = store('idle-ui-breath', drawings[2]);
        sequence('idle-', [ready,ready,breathing,breathing,breathing,ready]);
      }
      const foots = drawings.map((data,i) => {
        const name = store('walk-' + i, data);
        const [left,right,sole] = measureFootContact(data,W,H);
        const support = i >= 2 ? left : right;
        const paint = Array.from({length:W}, (_,x)=>x)
          .filter(x=>Math.abs(x-support)<=6 && data[(sole*W+x)*4+3]>=140);
        return {name,sole,paint,support};
      });
      const center=98,step=25,half=GAIT_CELS/2, contacts=[];
      for(let i=0;i<GAIT_CELS;i++) {
        const phase=(i%half)/half;
        const desired=center+step*(.5-phase);
        const frame = phase < .27 ? foots[i < half ? 0 : 2] : foots[i < half ? 1 : 3];
        const x=frame.paint.reduce((best,x)=>Math.abs(x-desired)<Math.abs(best-desired)?x:best,frame.paint[0]??frame.support);
        aliases.push(['stride-'+i,frame.name]);
        contacts.push([x,frame.sole]);
      }
      atlas.contactGait={center,step,wheeled:false,maxOriginCorrection:7,contacts};
    }
  }
  return aliases;
}
