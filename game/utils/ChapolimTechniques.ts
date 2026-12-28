export const CHAPOLIM_VFX = "chapolim-vfx";

export const CHAPOLIM_VFX_FRAMES = {
  punchArc1: 0,
  malletArc2: 1,
  malletSlam3: 2,
  chHeartBolt: 3,
  chMuzzle: 4,
  chipoteSpin: 5,
  megaMallet: 6,
  bonkBurst: 7,
  antennaSpark: 8,
  craterWave: 9,
  hitSpark: 10,
  speedTrail: 11,
} as const;

export const CHAPOLIM_LIMITS = {
  arenaMinX: 50,
  arenaMaxX: 1950,
  kiBlastRange: 590,
  kiBlastMaxHomY: 88,
  kiWaveDamage: 8,
  chipoteSpecialDamage: 42,
  megaMarretaDamage: 110,
  megaCloseGap: 260,
  verticalHitTolerance: 104,
} as const;

export interface ChapolimKiWave {
  delayMs: number;
  yOffset: number;
  angleDeg: number;
  scale: number;
  damage: number;
  durationMs: number;
  kiGain: number;
}

export interface ChapolimKiBlastSpec {
  texture: string;
  waveFrame: number;
  muzzleFrame: number;
  hitFrame: number;
  animAction: "chblast";
  recoveryMs: number;
  kiGain: number;
  waves: readonly ChapolimKiWave[];
}

export function chapolimMoveNames(): {
  special: string;
  superMove: string;
  formName: string;
} {
  return {
    special: "CHIPOTE CHILLÓN",
    superMove: "MEGA MARRETA",
    formName: "Chapolin Colorado",
  };
}

export function chapolimComboVfxFrame(
  slot: 0 | 1 | 2,
): { texture: string; frame: number; angleDeg: number } {
  if (slot === 0) return { texture: CHAPOLIM_VFX, frame: CHAPOLIM_VFX_FRAMES.punchArc1, angleDeg: 0 };
  if (slot === 1) return { texture: CHAPOLIM_VFX, frame: CHAPOLIM_VFX_FRAMES.malletArc2, angleDeg: -6 };
  return { texture: CHAPOLIM_VFX, frame: CHAPOLIM_VFX_FRAMES.malletSlam3, angleDeg: 4 };
}

/** 3-stage CH Heart Bolt Ki Blast combo (0 KI cost, grants KI on hit). */
export function chapolimKiBlastSpec(slot: 0 | 1 | 2): ChapolimKiBlastSpec {
  const texture = CHAPOLIM_VFX;
  const waveFrame = CHAPOLIM_VFX_FRAMES.chHeartBolt;
  const muzzleFrame = CHAPOLIM_VFX_FRAMES.chMuzzle;
  const hitFrame = CHAPOLIM_VFX_FRAMES.bonkBurst;
  const animAction = "chblast" as const;
  const baseDur = 275;

  if (slot === 0) {
    return {
      texture, waveFrame, muzzleFrame, hitFrame, animAction,
      recoveryMs: 365,
      kiGain: 4,
      waves: [
        { delayMs: 85, yOffset: -6, angleDeg: 0, scale: 0.56, damage: CHAPOLIM_LIMITS.kiWaveDamage, durationMs: baseDur, kiGain: 4 },
      ],
    };
  }
  if (slot === 1) {
    return {
      texture, waveFrame, muzzleFrame, hitFrame, animAction,
      recoveryMs: 405,
      kiGain: 6,
      waves: [
        { delayMs: 75, yOffset: -14, angleDeg: -5, scale: 0.50, damage: 6, durationMs: baseDur - 10, kiGain: 3 },
        { delayMs: 150, yOffset: 10, angleDeg: 5, scale: 0.58, damage: 6, durationMs: baseDur - 5, kiGain: 3 },
      ],
    };
  }
  return {
    texture, waveFrame, muzzleFrame, hitFrame, animAction,
    recoveryMs: 485,
    kiGain: 9,
    waves: [
      { delayMs: 70, yOffset: -22, angleDeg: 7, scale: 0.50, damage: 5, durationMs: baseDur - 20, kiGain: 3 },
      { delayMs: 140, yOffset: 0, angleDeg: 0, scale: 0.64, damage: 6, durationMs: baseDur - 15, kiGain: 3 },
      { delayMs: 210, yOffset: 18, angleDeg: -7, scale: 0.54, damage: 5, durationMs: baseDur - 5, kiGain: 3 },
    ],
  };
}

export function chapolimBoundedAdvance(
  startX: number,
  targetX: number,
  facing: -1 | 1,
  maxAdvance: number,
  stopMargin = 64,
): number {
  const rawGoal = startX + facing * maxAdvance;
  const distToTarget = (targetX - startX) * facing;
  const goal =
    distToTarget > 0
      ? startX + facing * Math.min(maxAdvance, Math.max(24, distToTarget - stopMargin))
      : rawGoal;
  return Math.max(CHAPOLIM_LIMITS.arenaMinX, Math.min(CHAPOLIM_LIMITS.arenaMaxX, goal));
}

export function chapolimStrikeHits(
  attackerX: number,
  attackerY: number,
  targetX: number,
  targetY: number,
  facing: -1 | 1,
  reach: number,
): boolean {
  const dx = (targetX - attackerX) * facing;
  const dy = Math.abs(targetY - attackerY);
  return dx >= -16 && dx <= reach && dy <= CHAPOLIM_LIMITS.verticalHitTolerance;
}

export function chapolimProjectileHits(
  projX: number,
  projY: number,
  targetX: number,
  targetY: number,
  halfW = 54,
  halfH = 74,
): boolean {
  return Math.abs(projX - targetX) <= halfW && Math.abs(projY - targetY) <= halfH;
}

/** Exact 2D slab intersection between segment (prevX,prevY)->(projX,projY) and target AABB to prevent tunneling. */
export function chapolimProjectileHitsSweep(
  prevX: number,
  prevY: number,
  projX: number,
  projY: number,
  targetX: number,
  targetY: number,
  halfW = 54,
  halfH = 74,
): boolean {
  const minX = targetX - halfW;
  const maxX = targetX + halfW;
  const minY = targetY - halfH;
  const maxY = targetY + halfH;
  const dx = projX - prevX;
  const dy = projY - prevY;
  let tMin = 0;
  let tMax = 1;

  if (dx === 0) {
    if (prevX < minX || prevX > maxX) return false;
  } else {
    let t1 = (minX - prevX) / dx;
    let t2 = (maxX - prevX) / dx;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  if (dy === 0) {
    if (prevY < minY || prevY > maxY) return false;
  } else {
    let t1 = (minY - prevY) / dy;
    let t2 = (maxY - prevY) / dy;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  return true;
}
