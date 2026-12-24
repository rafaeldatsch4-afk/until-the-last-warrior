export const TANJIRO_WATER_VFX = "tanjiro-water-vfx";
export const TANJIRO_HINOKAMI_VFX = "tanjiro-hinokami-vfx";

export const TANJIRO_VFX_FRAMES = {
  water: {
    slashDown: 0,
    slashRev: 1,
    slashUp: 2,
    kiWave: 3,
    wheel0: 4,
    wheel1: 5,
    wheel2: 6,
    wheel3: 7,
    dragonHead: 8,
    dragonBody: 9,
    splash: 10,
    mistRing: 11,
  },
  hinokami: {
    slashDown: 0,
    slashWide: 1,
    slashUp: 2,
    kiWave: 3,
    dance0: 4,
    dance1: 5,
    dance2: 6,
    transRing: 7,
    dragonHead: 8,
    dragonBody: 9,
    solarBurst: 10,
    emberRing: 11,
  },
} as const;

export const TANJIRO_LIMITS = {
  arenaMinX: 66,
  arenaMaxX: 1934,
  baseHp: 225,
  kiCostSpecial: 50,
  kiCostSuper: 100,
  kiBlastDamage: 9,
  kiFinisherDamage: 15,
  kiBlastRange: 580,
  kiBlastSpeedMs: 245,
  kiBlastKiGain: 4,
  kiFinisherKiGain: 6,
  kiBlastMaxHomY: 48,
  // Special (50 KI)
  waterWheelDamage: 40,
  waterWheelReach: 195,
  waterWheelAdvance: 130,
  waterWheelLiftY: 42,
  waterWheelDurationMs: 740,
  danceDamage: 42,
  danceReach: 205,
  danceAdvance: 135,
  danceDurationMs: 680,
  // Super (100 KI)
  constantFluxHits: [16, 16, 18] as const,
  constantFluxFinisher: 34, // total base = 84 (Leonardo Ninja Barrage = 80)
  constantFluxReach: 205,
  constantFluxStep: 72,
  solarDragonHits: [18, 18, 20] as const,
  solarDragonFinisher: 34, // total base = 90 (×1.5 transform = 135 effective)
  solarDragonReach: 215,
  solarDragonStep: 78,
  transformWindupMs: 1180,
  transformRecoveryMs: 240,
} as const;

export type TanjiroKiWave = {
  delayMs: number;
  scale: number;
  angleDeg: number;
  yOffset: number;
  damage: number;
};

export type TanjiroKiBlastSpec = {
  texture: string;
  waveFrame: number;
  muzzleFrame: number;
  impactFrame: number;
  animAction: "combo1" | "combo2" | "combo3";
  color: number;
  releaseMs: number;
  recoverMs: number;
  kiGain: number;
  waves: readonly TanjiroKiWave[];
};

export function tanjiroKiBlastSpec(transformLevel: number, slot: 0 | 1 | 2): TanjiroKiBlastSpec {
  const isSolar = transformLevel > 0;
  const texture = isSolar ? TANJIRO_HINOKAMI_VFX : TANJIRO_WATER_VFX;
  const waveFrame = isSolar ? TANJIRO_VFX_FRAMES.hinokami.kiWave : TANJIRO_VFX_FRAMES.water.kiWave;
  const impactFrame = isSolar ? TANJIRO_VFX_FRAMES.hinokami.solarBurst : TANJIRO_VFX_FRAMES.water.splash;
  const color = isSolar ? 0xff8c1a : 0x38bdf8;
  const muzzleFrames = isSolar
    ? [TANJIRO_VFX_FRAMES.hinokami.slashDown, TANJIRO_VFX_FRAMES.hinokami.slashWide, TANJIRO_VFX_FRAMES.hinokami.slashUp]
    : [TANJIRO_VFX_FRAMES.water.slashDown, TANJIRO_VFX_FRAMES.water.slashRev, TANJIRO_VFX_FRAMES.water.slashUp];
  const animAction = (["combo1", "combo2", "combo3"] as const)[slot];

  if (slot === 2) {
    return {
      texture,
      waveFrame,
      muzzleFrame: muzzleFrames[2],
      impactFrame,
      animAction,
      color,
      releaseMs: 75,
      recoverMs: 265,
      kiGain: TANJIRO_LIMITS.kiFinisherKiGain,
      waves: [
        { delayMs: 0, scale: 0.96, angleDeg: 10, yOffset: -10, damage: 8 },
        { delayMs: 65, scale: 0.84, angleDeg: -10, yOffset: 8, damage: 7 },
      ],
    };
  }

  return {
    texture,
    waveFrame,
    muzzleFrame: muzzleFrames[slot],
    impactFrame,
    animAction,
    color,
    releaseMs: 70,
    recoverMs: 210,
    kiGain: TANJIRO_LIMITS.kiBlastKiGain,
    waves: [
      {
        delayMs: 0,
        scale: slot === 0 ? 0.80 : 0.82,
        angleDeg: slot === 0 ? (isSolar ? 6 : 8) : (isSolar ? -6 : -8),
        yOffset: slot === 0 ? -6 : 4,
        damage: TANJIRO_LIMITS.kiBlastDamage,
      },
    ],
  };
}

export function tanjiroMoveNames(transformLevel: number): { special: string; superMove: string; formName: string } {
  if (transformLevel > 0) {
    return {
      formName: "Hinokami Kagura",
      special: "DANÇA",
      superMove: "DANÇA DO DRAGÃO SOLAR",
    };
  }
  return {
    formName: "Respiração da Água",
    special: "RODA D'ÁGUA",
    superMove: "FLUXO CONSTANTE",
  };
}

export function tanjiroComboVfxFrame(transformLevel: number, slot: 0 | 1 | 2): { texture: string; frame: number; angleDeg: number } {
  if (transformLevel > 0) {
    const frames = [
      { frame: TANJIRO_VFX_FRAMES.hinokami.slashDown, angleDeg: 6 },
      { frame: TANJIRO_VFX_FRAMES.hinokami.slashWide, angleDeg: 0 },
      { frame: TANJIRO_VFX_FRAMES.hinokami.slashUp, angleDeg: -12 },
    ] as const;
    return { texture: TANJIRO_HINOKAMI_VFX, ...frames[slot] };
  }
  const frames = [
    { frame: TANJIRO_VFX_FRAMES.water.slashDown, angleDeg: 8 },
    { frame: TANJIRO_VFX_FRAMES.water.slashRev, angleDeg: -8 },
    { frame: TANJIRO_VFX_FRAMES.water.slashUp, angleDeg: -14 },
  ] as const;
  return { texture: TANJIRO_WATER_VFX, ...frames[slot] };
}

export function tanjiroBoundedAdvance(
  startX: number,
  targetX: number,
  facing: -1 | 1,
  maxStep: number,
  stopGap = 62,
): number {
  const rawGoal = startX + facing * maxStep;
  const distToTarget = (targetX - startX) * facing;
  const goal = distToTarget > 0
    ? startX + facing * Math.min(maxStep, Math.max(24, distToTarget - stopGap))
    : rawGoal;
  return Math.max(TANJIRO_LIMITS.arenaMinX, Math.min(TANJIRO_LIMITS.arenaMaxX, goal));
}

export function tanjiroSlashHits(
  attackerX: number,
  attackerY: number,
  targetX: number,
  targetY: number,
  facing: -1 | 1,
  reach: number,
  maxVertical = 115,
): boolean {
  const dx = (targetX - attackerX) * facing;
  const dy = Math.abs(targetY - attackerY);
  // Allow slight rear overlap for tight melee clashes, strictly bounded by reach and height
  return dx >= -36 && dx <= reach && dy <= maxVertical;
}

export function tanjiroKiProjectileHits(
  projectileX: number,
  projectileY: number,
  targetX: number,
  targetCenterY: number,
  halfWidth = 48,
  halfHeight = 68,
): boolean {
  return Math.abs(projectileX - targetX) <= halfWidth && Math.abs(projectileY - targetCenterY) <= halfHeight;
}
