export const SPIDERMAN_WEB_VFX = "spiderman-web-vfx";
export const SPIDERMAN_IRON_VFX = "spiderman-iron-vfx";

export const SPIDERMAN_VFX_FRAMES = {
  web: {
    webArc1: 0,
    webArc2: 1,
    webSlam3: 2,
    webBolt: 3,
    webMuzzle: 4,
    webSplat: 5,
    webNet: 6,
    webLineSegment: 7,
    webCross1: 8,
    webCross2: 9,
    hitSpark: 10,
    webRing: 11,
  },
  iron: {
    ironSlash1: 0,
    ironSlash2: 1,
    ironPincerX: 2,
    ironBolt: 3,
    nanoBurst0: 4,
    nanoBurst1: 5,
    ironRing: 6,
    muzzleFlash: 7,
    maxBeamHead: 8,
    maxSlashCross: 9,
    goldNova: 10,
    sparkTrail: 11,
  },
} as const;

export const SPIDERMAN_LIMITS = {
  arenaMinX: 50,
  arenaMaxX: 1950,
  kiBlastRange: 580,
  kiBlastMaxHomY: 88,
  kiWaveDamage: 7,
  kiFinisherDamage: 14,
  webPullDamage: 40,
  ironWebDamage: 46,
  maxSpiderStrikes: 5,
  maxSpiderHitDamage: 20,
  ironMaxStrikes: 7,
  ironMaxHitDamage: 17,
  verticalHitTolerance: 102,
} as const;

export interface SpidermanKiWave {
  delayMs: number;
  yOffset: number;
  angleDeg: number;
  scale: number;
  damage: number;
  durationMs: number;
  kiGain: number;
}

export interface SpidermanKiBlastSpec {
  texture: string;
  waveFrame: number;
  muzzleFrame: number;
  hitFrame: number;
  animAction: "thwip";
  recoveryMs: number;
  kiGain: number;
  waves: readonly SpidermanKiWave[];
}

export function spidermanMoveNames(transformLevel: number): {
  special: string;
  superMove: string;
  formName: string;
} {
  if (transformLevel > 0) {
    return {
      special: "IRON WEB GRAPPLE",
      superMove: "MAXIMUM IRON",
      formName: "Iron Spider",
    };
  }
  return {
    special: "WEB PULL PUNCH",
    superMove: "MAXIMUM SPIDER",
    formName: "Classic Spider-Man",
  };
}

export function spidermanComboVfxFrame(
  transformLevel: number,
  slot: 0 | 1 | 2,
): { texture: string; frame: number; angleDeg: number } {
  if (transformLevel > 0) {
    const f = SPIDERMAN_VFX_FRAMES.iron;
    if (slot === 0) return { texture: SPIDERMAN_IRON_VFX, frame: f.ironSlash1, angleDeg: 0 };
    if (slot === 1) return { texture: SPIDERMAN_IRON_VFX, frame: f.ironSlash2, angleDeg: -10 };
    return { texture: SPIDERMAN_IRON_VFX, frame: f.ironPincerX, angleDeg: 0 };
  }
  const f = SPIDERMAN_VFX_FRAMES.web;
  if (slot === 0) return { texture: SPIDERMAN_WEB_VFX, frame: f.webArc1, angleDeg: 0 };
  if (slot === 1) return { texture: SPIDERMAN_WEB_VFX, frame: f.webArc2, angleDeg: -8 };
  return { texture: SPIDERMAN_WEB_VFX, frame: f.webSlam3, angleDeg: 4 };
}

/** 3-stage Web Ball / Nano-Lance Ki Blast combo (0 KI cost, grants KI on hit, 🤟 wrist-launcher thwip). */
export function spidermanKiBlastSpec(transformLevel: number, slot: 0 | 1 | 2): SpidermanKiBlastSpec {
  const isIron = transformLevel > 0;
  const texture = isIron ? SPIDERMAN_IRON_VFX : SPIDERMAN_WEB_VFX;
  const waveFrame = isIron ? SPIDERMAN_VFX_FRAMES.iron.ironBolt : SPIDERMAN_VFX_FRAMES.web.webBolt;
  const muzzleFrame = isIron ? SPIDERMAN_VFX_FRAMES.iron.muzzleFlash : SPIDERMAN_VFX_FRAMES.web.webMuzzle;
  const hitFrame = isIron ? SPIDERMAN_VFX_FRAMES.iron.goldNova : SPIDERMAN_VFX_FRAMES.web.webSplat;
  const baseDur = isIron ? 250 : 270;

  if (slot === 0) {
    return {
      texture,
      waveFrame,
      muzzleFrame,
      hitFrame,
      animAction: "thwip",
      recoveryMs: 360,
      kiGain: 4,
      waves: [
        {
          delayMs: 70,
          yOffset: -2,
          angleDeg: 0,
          scale: isIron ? 0.68 : 0.64,
          damage: SPIDERMAN_LIMITS.kiWaveDamage,
          durationMs: baseDur,
          kiGain: 4,
        },
      ],
    };
  }
  if (slot === 1) {
    return {
      texture,
      waveFrame,
      muzzleFrame,
      hitFrame,
      animAction: "thwip",
      recoveryMs: 395,
      kiGain: 6,
      waves: [
        {
          delayMs: 65,
          yOffset: -10,
          angleDeg: -6,
          scale: isIron ? 0.66 : 0.62,
          damage: Math.floor(SPIDERMAN_LIMITS.kiWaveDamage * 0.8),
          durationMs: baseDur - 10,
          kiGain: 3,
        },
        {
          delayMs: 140,
          yOffset: 8,
          angleDeg: 6,
          scale: isIron ? 0.72 : 0.68,
          damage: Math.ceil(SPIDERMAN_LIMITS.kiWaveDamage * 0.8),
          durationMs: baseDur - 5,
          kiGain: 3,
        },
      ],
    };
  }
  // Stage 3 finisher: triple web-shot / converging iron nano-lance barrage
  return {
    texture,
    waveFrame,
    muzzleFrame,
    hitFrame,
    animAction: "thwip",
    recoveryMs: 475,
    kiGain: 9,
    waves: [
      { delayMs: 60, yOffset: -18, angleDeg: 8, scale: isIron ? 0.68 : 0.64, damage: 5, durationMs: baseDur - 20, kiGain: 3 },
      { delayMs: 130, yOffset: 0, angleDeg: 0, scale: isIron ? 0.78 : 0.74, damage: 5, durationMs: baseDur - 15, kiGain: 3 },
      { delayMs: 200, yOffset: 16, angleDeg: -8, scale: isIron ? 0.72 : 0.68, damage: 4, durationMs: baseDur - 5, kiGain: 3 },
    ],
  };
}

export function spidermanBoundedAdvance(
  startX: number,
  targetX: number,
  facing: -1 | 1,
  maxAdvance: number,
  stopMargin = 62,
): number {
  const rawGoal = startX + facing * maxAdvance;
  const distToTarget = (targetX - startX) * facing;
  const goal =
    distToTarget > 0
      ? startX + facing * Math.min(maxAdvance, Math.max(24, distToTarget - stopMargin))
      : rawGoal;
  return Math.max(SPIDERMAN_LIMITS.arenaMinX, Math.min(SPIDERMAN_LIMITS.arenaMaxX, goal));
}

export function spidermanStrikeHits(
  attackerX: number,
  attackerY: number,
  targetX: number,
  targetY: number,
  facing: -1 | 1,
  reach: number,
): boolean {
  const dx = (targetX - attackerX) * facing;
  const dy = Math.abs(targetY - attackerY);
  return dx >= -16 && dx <= reach && dy <= SPIDERMAN_LIMITS.verticalHitTolerance;
}

export function spidermanProjectileHits(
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
export function spidermanProjectileHitsSweep(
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
