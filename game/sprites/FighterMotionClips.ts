import { powerLaunchProfile } from './PowerLaunchProfiles';
import { WALK_FRAME_COUNT } from './WalkCycle';

export type MotionSocketMap = { punch: readonly [number, number]; special: readonly [number, number]; windup: readonly [number, number]; frames?: Readonly<Record<string, readonly [number, number]>> };

export function motionTextureKey(fighter: string): string {
  return 'fighter-motion:' + fighter;
}

export function isFighterMotionTexture(key: string): boolean {
  return key.startsWith(motionTextureKey(''));
}

let diskMotionAtlasChecker: ((fighter: string) => boolean) | undefined;

export function setDiskMotionAtlasChecker(checker: (fighter: string) => boolean): void {
  diskMotionAtlasChecker = checker;
}

export function hasFighterMotionAtlas(fighter: string): boolean {
  return diskMotionAtlasChecker ? diskMotionAtlasChecker(fighter) : false;
}

type ClipFrame = readonly [frame: string, duration: number];
type MotionClip = { frames: readonly ClipFrame[]; repeat?: number; yoyo?: boolean };

function strip(action: string, durations: readonly number[], start = 0): ClipFrame[] {
  return durations.map((duration, index) => [action + '-' + (start + index), duration]);
}

const punch = strip('punch', [24, 28, 29, 44, 39, 35]);
const kick = strip('kick', [25, 35, 25, 45, 41, 33]);

export const FIGHTER_MOTION_CLIPS: Record<string, MotionClip> = {
  idle: { frames: [['punch-0', 320], ['punch-5', 340]], repeat: -1 },
  walk: { frames: strip('walk', Array<number>(WALK_FRAME_COUNT).fill(24)), repeat: -1 },
  punch: { frames: punch },
  kick: { frames: kick },
  attack: { frames: kick },
  // Enter the stance once, then sustain the compressed pose. The loop never
  // returns to the initial preparation drawing while the player holds KI.
  chargestart: { frames: strip('charge', [70, 64]) },
  charge: { frames: [['charge-2', 84], ['charge-3', 100], ['charge-4', 76],
    ['charge-5', 92], ['charge-4', 80], ['charge-3', 90]], repeat: -1 },
  chargerecovery: { frames: [['charge-5', 42], ['charge-4', 42], ['charge-3', 44],
    ['charge-2', 48], ['charge-1', 55], ['charge-0', 64]] },
  special: { frames: strip('special', [16, 16, 16, 140]) },
  castwindup: { frames: strip('special', [90, 160, 180]) },
  castrelease: { frames: strip('special', [140], 3) },
  castrecovery: { frames: strip('special', [52, 58], 4) },
};

// Preserve the original total duration and preparation/impact boundary.
 // Change only the impact emphasis and the follow-through, so damage timers,
 // combo windows and network action timing remain compatible.
export function fighterMotionClip(fighter: string, action: string, clip: MotionClip): MotionClip {
  if (!['punch', 'kick', 'attack'].includes(action) || clip.frames.length !== 6) return clip;
  const base = fighter.replace(/_(ssj|ui)$/, '');
  const heavy = ['optimus', 'minipekka', 'madara', 'itachi'].includes(base);
  const agile = ['naruto', 'spiderman', 'cyberninja', 'leonardo'].includes(base);
  const armored = /^(madara|itachi)_(ssj|ui)$/.test(fighter);
  const emphasis = armored ? 12 : heavy ? 8 : agile ? -8 : 0;
  if (!emphasis) return clip;
  return { ...clip, frames: clip.frames.map(([frame, duration], index) =>
    [frame, duration + (index === 3 ? emphasis : index === 4 ? -emphasis : 0)] as const) };
}

/** Prefer reviewed launch cels, preserving the old network animation names. */
export function powerLaunchClips(fighter: string): Record<string, MotionClip> {
  const [entry, draw, hold, carry, extend] = powerLaunchProfile(fighter).spacing;
  if (fighter === 'luffy') return {
    castwindup: { frames: strip('punch', [entry, draw/2, hold/2]) },
    castrelease: { frames: [['punch-2', carry], ['punch-2', extend], ['punch-3', 160]] },
    castrecovery: { frames: [['punch-4', 48], ['punch-5', 62]] },
  };
  return {
    castwindup: { frames: strip('launch', [entry, draw, hold]) },
    castrelease: { frames: strip('launch', [carry, extend, 160], 3) },
    castrecovery: { frames: strip('launch', [38, 47, 52], 6) },
  };
}

export const FIGHTER_GENKI_CLIPS: Record<string, MotionClip> = {
  genki: { frames: strip('genki', [65, 80, 100, 120]) },
  genkirelease: { frames: strip('genki', [155, 75], 4) },
};

export const FIGHTER_AUXILIARY_CLIPS: Record<string, MotionClip> = {
  idle: { frames: strip('idle', [160, 140, 120, 160, 120, 140]), repeat: -1 },
  defend: { frames: strip('defend', [120, 118, 122], 1), repeat: -1, yoyo: true },
  dash: { frames: strip('dash', [30, 34, 38, 31]) },
  jump: { frames: strip('jump', [55, 65, 75, 80]) },
  fall: { frames: strip('fall', [65, 65, 65]) },
  land: { frames: strip('land', [35, 40, 45]) },
  hit: { frames: strip('hit', [35, 45, 50]) },
};
