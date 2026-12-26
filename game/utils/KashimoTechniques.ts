export const KASHIMO_LIGHTNING_VFX = "kashimo-lightning-vfx";
export const KASHIMO_AMBER_VFX = "kashimo-amber-vfx";

export const KASHIMO_VFX_FRAMES = {
  lightning: {
    staffArc1: 0,
    staffArc2: 1,
    staffThrust3: 2,
    kiBolt: 3,
    chargeOrb1: 4,
    chargeOrb2: 5,
    nyoiRod: 6,
    returnStroke: 7,
    thunderPillarTop: 8,
    thunderPillarBase: 9,
    hitSpark: 10,
    staticRing: 11,
  },
  amber: {
    clawSlash1: 0,
    clawSlash2: 1,
    sonicRoar3: 2,
    emWave: 3,
    amberBurst0: 4,
    amberBurst1: 5,
    amberAuraRing: 6,
    xrayFlash: 7,
    railgunHead: 8,
    railgunBeam: 9,
    plasmaNova: 10,
    sparkTrail: 11,
  },
} as const;

export const KASHIMO_LIMITS = {
  arenaMinX: 50,
  arenaMaxX: 1950,
  maxCharges: 3,
  chargeBonusPerStack: 6,
  kiBlastRange: 560,
  kiBlastMaxHomY: 88,
  kiWaveDamage: 7,
  kiFinisherDamage: 14,
  dischargeReach: 440,
  dischargeBaseDamage: 32,
  emWaveReach: 520,
  emWaveDamage: 42,
  nyoiStormRange: 540,
  nyoiStormHitDamage: 20,
  narukamiRange: 640,
  narukamiHitDamage: 21,
  verticalHitTolerance: 98,
} as const;

export interface KashimoKiWave {
  delayMs: number;
  yOffset: number;
  angleDeg: number;
  scale: number;
  damage: number;
  durationMs: number;
  kiGain: number;
}

export interface KashimoKiBlastSpec {
  texture: string;
  waveFrame: number;
  muzzleFrame: number;
  hitFrame: number;
  animAction: "punch" | "kick";
  recoveryMs: number;
  kiGain: number;
  waves: readonly KashimoKiWave[];
}

export function advanceKashimoCharge(currentCharges: number, gained = 1): number {
  return Math.max(0, Math.min(KASHIMO_LIMITS.maxCharges, currentCharges + gained));
}

export function consumeKashimoChargeBonus(
  charges: number,
  baseDamage: number,
  perStackBonus: number = KASHIMO_LIMITS.chargeBonusPerStack,
): { bonusDamage: number; totalDamage: number; remainingCharges: number; sureHitTriggered: boolean } {
  const clamped = Math.max(0, Math.min(KASHIMO_LIMITS.maxCharges, charges));
  const bonusDamage = clamped * perStackBonus;
  return {
    bonusDamage,
    totalDamage: baseDamage + bonusDamage,
    remainingCharges: 0,
    sureHitTriggered: clamped >= KASHIMO_LIMITS.maxCharges,
  };
}

export function kashimoMoveNames(transformLevel: number): { special: string; superMove: string; formName: string } {
  if (transformLevel > 0) {
    return {
      special: "ONDAS ELETROMAGNÉTICAS",
      superMove: "NARUKAMI: BESTA MÍTICA ÂMBAR",
      formName: "Besta Mítica Âmbar",
    };
  }
  return {
    special: "DESCARGA DE RAIO",
    superMove: "TROVÃO DO BASTÃO NYOI",
    formName: "Deus do Relâmpago",
  };
}

export function kashimoComboVfxFrame(
  transformLevel: number,
  slot: 0 | 1 | 2,
): { texture: string; frame: number; angleDeg: number } {
  if (transformLevel > 0) {
    const f = KASHIMO_VFX_FRAMES.amber;
    if (slot === 0) return { texture: KASHIMO_AMBER_VFX, frame: f.clawSlash1, angleDeg: 0 };
    if (slot === 1) return { texture: KASHIMO_AMBER_VFX, frame: f.clawSlash2, angleDeg: -10 };
    return { texture: KASHIMO_AMBER_VFX, frame: f.sonicRoar3, angleDeg: 0 };
  }
  const f = KASHIMO_VFX_FRAMES.lightning;
  if (slot === 0) return { texture: KASHIMO_LIGHTNING_VFX, frame: f.staffArc1, angleDeg: 0 };
  if (slot === 1) return { texture: KASHIMO_LIGHTNING_VFX, frame: f.staffArc2, angleDeg: -8 };
  return { texture: KASHIMO_LIGHTNING_VFX, frame: f.staffThrust3, angleDeg: 4 };
}

/** 3-stage lightning/electromagnetic Ki Blast combo (0 KI cost, grants KI on hit). */
export function kashimoKiBlastSpec(transformLevel: number, slot: 0 | 1 | 2): KashimoKiBlastSpec {
  const isAmber = transformLevel > 0;
  const texture = isAmber ? KASHIMO_AMBER_VFX : KASHIMO_LIGHTNING_VFX;
  const waveFrame = isAmber ? KASHIMO_VFX_FRAMES.amber.emWave : KASHIMO_VFX_FRAMES.lightning.kiBolt;
  const muzzleFrame = isAmber ? KASHIMO_VFX_FRAMES.amber.xrayFlash : KASHIMO_VFX_FRAMES.lightning.chargeOrb1;
  const hitFrame = isAmber ? KASHIMO_VFX_FRAMES.amber.plasmaNova : KASHIMO_VFX_FRAMES.lightning.hitSpark;
  const baseDur = isAmber ? 255 : 275;

  if (slot === 0) {
    return {
      texture, waveFrame, muzzleFrame, hitFrame,
      animAction: "punch",
      recoveryMs: 360,
      kiGain: 4,
      waves: [{ delayMs: 65, yOffset: -6, angleDeg: 0, scale: isAmber ? 0.72 : 0.68, damage: KASHIMO_LIMITS.kiWaveDamage, durationMs: baseDur, kiGain: 4 }],
    };
  }
  if (slot === 1) {
    return {
      texture, waveFrame, muzzleFrame, hitFrame,
      animAction: "kick",
      recoveryMs: 390,
      kiGain: 5,
      waves: [{ delayMs: 65, yOffset: -14, angleDeg: -10, scale: isAmber ? 0.76 : 0.72, damage: KASHIMO_LIMITS.kiWaveDamage + 1, durationMs: baseDur - 10, kiGain: 5 }],
    };
  }
  // Stage 3 finisher: twin converging lightning bolts / electromagnetic waves
  const half = Math.floor(KASHIMO_LIMITS.kiFinisherDamage / 2);
  return {
    texture, waveFrame, muzzleFrame, hitFrame,
    animAction: "punch",
    recoveryMs: 470,
    kiGain: 8,
    waves: [
      { delayMs: 60, yOffset: -20, angleDeg: 7, scale: isAmber ? 0.78 : 0.74, damage: half, durationMs: baseDur - 20, kiGain: 4 },
      { delayMs: 145, yOffset: 10, angleDeg: -7, scale: isAmber ? 0.84 : 0.80, damage: KASHIMO_LIMITS.kiFinisherDamage - half, durationMs: baseDur - 10, kiGain: 4 },
    ],
  };
}

export function kashimoBoundedAdvance(
  startX: number,
  targetX: number,
  facing: -1 | 1,
  maxAdvance: number,
  stopMargin = 62,
): number {
  const rawGoal = startX + facing * maxAdvance;
  const distToTarget = (targetX - startX) * facing;
  const goal = distToTarget > 0
    ? startX + facing * Math.min(maxAdvance, Math.max(24, distToTarget - stopMargin))
    : rawGoal;
  return Math.max(KASHIMO_LIMITS.arenaMinX, Math.min(KASHIMO_LIMITS.arenaMaxX, goal));
}

export function kashimoStrikeHits(
  attackerX: number,
  attackerY: number,
  targetX: number,
  targetY: number,
  facing: -1 | 1,
  reach: number,
): boolean {
  const dx = (targetX - attackerX) * facing;
  const dy = Math.abs(targetY - attackerY);
  return dx >= -16 && dx <= reach && dy <= KASHIMO_LIMITS.verticalHitTolerance;
}

export function kashimoProjectileHits(
  projX: number,
  projY: number,
  targetX: number,
  targetY: number,
  halfW = 54,
  halfH = 74,
): boolean {
  return Math.abs(projX - targetX) <= halfW && Math.abs(projY - targetY) <= halfH;
}
