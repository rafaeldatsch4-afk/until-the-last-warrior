export const BATMAN_GADGET_VFX = "batman-gadget-vfx";
export const BATMAN_KNIGHT_VFX = "batman-knight-vfx";

export const BATMAN_VFX_FRAMES = {
  gadget: {
    gauntletArc1: 0,
    gauntletArc2: 1,
    capeStrike3: 2,
    batarangSpin: 3,
    throwFlash: 4,
    smokeCloud: 5,
    batExplode: 6,
    shockRing: 7,
    shadowSlash1: 8,
    shadowSlash2: 9,
    batEmblemBurst: 10,
    smokeRing: 11,
  },
  knight: {
    armorArc1: 0,
    armorArc2: 1,
    shockSlam3: 2,
    plasmaBatarang: 3,
    armorBurst0: 4,
    armorBurst1: 5,
    empRing: 6,
    muzzleFlash: 7,
    knightBeamHead: 8,
    knightSlashCross: 9,
    goldBatNova: 10,
    sparkTrail: 11,
  },
} as const;

export const BATMAN_LIMITS = {
  arenaMinX: 50,
  arenaMaxX: 1950,
  kiBlastRange: 590,
  kiBlastMaxHomY: 88,
  kiWaveDamage: 7,
  batarangSpecialCount: 4,
  batarangSpecialDamage: 40,
  empSpecialDamage: 48,
  darkKnightStrikes: 6,
  darkKnightHitDamage: 17,
  knightfallStrikes: 6,
  knightfallHitDamage: 19,
  verticalHitTolerance: 104,
} as const;

export interface BatmanKiWave {
  delayMs: number;
  yOffset: number;
  angleDeg: number;
  scale: number;
  damage: number;
  durationMs: number;
  kiGain: number;
  spinDeg: number;
}

export interface BatmanKiBlastSpec {
  texture: string;
  waveFrame: number;
  muzzleFrame: number;
  hitFrame: number;
  animAction: "batarang" | "batemp";
  recoveryMs: number;
  kiGain: number;
  waves: readonly BatmanKiWave[];
}

export function batmanMoveNames(transformLevel: number): {
  special: string;
  superMove: string;
  formName: string;
} {
  if (transformLevel > 0) {
    return {
      special: "EMP BATARANG STORM",
      superMove: "KNIGHTFALL PROTOCOL",
      formName: "Armored Dark Knight",
    };
  }
  return {
    special: "BATARANG BARRAGE",
    superMove: "THE DARK KNIGHT",
    formName: "Classic Batman",
  };
}

export function batmanComboVfxFrame(
  transformLevel: number,
  slot: 0 | 1 | 2,
): { texture: string; frame: number; angleDeg: number } {
  if (transformLevel > 0) {
    const f = BATMAN_VFX_FRAMES.knight;
    if (slot === 0) return { texture: BATMAN_KNIGHT_VFX, frame: f.armorArc1, angleDeg: 0 };
    if (slot === 1) return { texture: BATMAN_KNIGHT_VFX, frame: f.armorArc2, angleDeg: -8 };
    return { texture: BATMAN_KNIGHT_VFX, frame: f.shockSlam3, angleDeg: 4 };
  }
  const f = BATMAN_VFX_FRAMES.gadget;
  if (slot === 0) return { texture: BATMAN_GADGET_VFX, frame: f.gauntletArc1, angleDeg: 0 };
  if (slot === 1) return { texture: BATMAN_GADGET_VFX, frame: f.gauntletArc2, angleDeg: -8 };
  return { texture: BATMAN_GADGET_VFX, frame: f.capeStrike3, angleDeg: 4 };
}

/** 3-stage spinning Batarang / Plasma-Batarang Ki Blast combo (0 KI cost, grants KI on hit). */
export function batmanKiBlastSpec(transformLevel: number, slot: 0 | 1 | 2): BatmanKiBlastSpec {
  const isArmored = transformLevel > 0;
  const texture = isArmored ? BATMAN_KNIGHT_VFX : BATMAN_GADGET_VFX;
  const waveFrame = isArmored ? BATMAN_VFX_FRAMES.knight.plasmaBatarang : BATMAN_VFX_FRAMES.gadget.batarangSpin;
  const muzzleFrame = isArmored ? BATMAN_VFX_FRAMES.knight.muzzleFlash : BATMAN_VFX_FRAMES.gadget.throwFlash;
  const hitFrame = isArmored ? BATMAN_VFX_FRAMES.knight.empRing : BATMAN_VFX_FRAMES.gadget.batExplode;
  const animAction = isArmored ? "batemp" : "batarang";
  const baseDur = isArmored ? 250 : 275;

  if (slot === 0) {
    return {
      texture, waveFrame, muzzleFrame, hitFrame, animAction,
      recoveryMs: 365,
      kiGain: 4,
      waves: [
        { delayMs: 75, yOffset: -6, angleDeg: 0, scale: isArmored ? 0.56 : 0.52, damage: BATMAN_LIMITS.kiWaveDamage, durationMs: baseDur, kiGain: 4, spinDeg: 720 },
      ],
    };
  }
  if (slot === 1) {
    return {
      texture, waveFrame, muzzleFrame, hitFrame, animAction,
      recoveryMs: 400,
      kiGain: 6,
      waves: [
        { delayMs: 70, yOffset: -14, angleDeg: -6, scale: isArmored ? 0.52 : 0.48, damage: 5, durationMs: baseDur - 10, kiGain: 3, spinDeg: 840 },
        { delayMs: 145, yOffset: 10, angleDeg: 6, scale: isArmored ? 0.58 : 0.54, damage: 6, durationMs: baseDur - 5, kiGain: 3, spinDeg: 900 },
      ],
    };
  }
  return {
    texture, waveFrame, muzzleFrame, hitFrame, animAction,
    recoveryMs: 480,
    kiGain: 9,
    waves: [
      { delayMs: 65, yOffset: -22, angleDeg: 8, scale: isArmored ? 0.52 : 0.48, damage: 5, durationMs: baseDur - 20, kiGain: 3, spinDeg: 960 },
      { delayMs: 135, yOffset: 0, angleDeg: 0, scale: isArmored ? 0.62 : 0.58, damage: 5, durationMs: baseDur - 15, kiGain: 3, spinDeg: 1080 },
      { delayMs: 205, yOffset: 18, angleDeg: -8, scale: isArmored ? 0.56 : 0.52, damage: 4, durationMs: baseDur - 5, kiGain: 3, spinDeg: 960 },
    ],
  };
}

export function batmanBoundedAdvance(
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
  return Math.max(BATMAN_LIMITS.arenaMinX, Math.min(BATMAN_LIMITS.arenaMaxX, goal));
}

export function batmanStrikeHits(
  attackerX: number,
  attackerY: number,
  targetX: number,
  targetY: number,
  facing: -1 | 1,
  reach: number,
): boolean {
  const dx = (targetX - attackerX) * facing;
  const dy = Math.abs(targetY - attackerY);
  return dx >= -16 && dx <= reach && dy <= BATMAN_LIMITS.verticalHitTolerance;
}

export function batmanProjectileHits(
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
export function batmanProjectileHitsSweep(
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
