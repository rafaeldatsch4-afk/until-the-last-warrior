import { ARENA_WALL_LEFT, ARENA_WALL_RIGHT } from "../battle/ArenaPlacement";

export const GHOSTRIDER_HELLCYCLE = "ghostrider-hellcycle";
export const GHOSTRIDER_HELLFIRE_VFX = "ghostrider-hellfire-vfx";
export const GHOSTRIDER_BLUEFIRE_VFX = "ghostrider-bluefire-vfx";

export const GHOSTRIDER_VFX_FRAMES = {
  punchArc: 0,
  hookArc: 1,
  chainWhipArc: 2,
  chainLink: 3,
  chainTip: 4,
  groundFireTrail: 5,
  summonPillar: 6,
  penanceEyes: 7,
  compressRing: 8,
  flameBurst: 9,
  hitSpark: 10,
  groundAuraRing: 11,
} as const;

export const GHOSTRIDER_LIMITS = {
  chainRange: 490,
  chainTipRadius: 24,
  chainExtendMs: 175,
  chainRetractMs: 185,
  chainBaseDamage: 12,
  chainBlueDamage: 16,
  chainKiGain: 6,
  hellcycleChargeDist: 470,
  hellcycleMinWallMargin: 70,
  hellcycleRadius: 46,
  hellcycleBaseDamage: 44,
  hellcycleBlueDamage: 58,
  penanceMaxAdvance: 190,
  penanceStopGap: 92,
  penanceValidRangeX: 215,
  penanceValidRangeY: 135,
  penanceBaseDamage: 115,
  penanceBlueDamage: 145,
} as const;

export function ghostriderVfxTexture(transformLevel: number): string {
  return transformLevel > 0 ? GHOSTRIDER_BLUEFIRE_VFX : GHOSTRIDER_HELLFIRE_VFX;
}

export function ghostriderMoveNames(transformLevel: number): {
  special: string;
  superMove: string;
  formName: string;
} {
  if (transformLevel > 0) {
    return {
      special: "INVESTIDA INFERNAL AZUL",
      superMove: "OLHAR DA PENITÊNCIA AZUL",
      formName: "Chamas Azuis",
    };
  }
  return {
    special: "INVESTIDA INFERNAL",
    superMove: "OLHAR DA PENITÊNCIA",
    formName: "Espírito da Vingança",
  };
}

export function ghostriderComboVfxFrame(
  transformLevel: number,
  slot: 0 | 1 | 2,
): { texture: string; frame: number; angleDeg: number } {
  const texture = ghostriderVfxTexture(transformLevel);
  if (slot === 0) return { texture, frame: GHOSTRIDER_VFX_FRAMES.punchArc, angleDeg: 0 };
  if (slot === 1) return { texture, frame: GHOSTRIDER_VFX_FRAMES.hookArc, angleDeg: -8 };
  return { texture, frame: GHOSTRIDER_VFX_FRAMES.chainWhipArc, angleDeg: 0 };
}

export function ghostriderHellcycleRideFrames(transformLevel: number): [number, number] {
  return transformLevel > 0 ? [4, 5] : [0, 1];
}

/** Computes evenly spaced articulated chain link positions connecting hand -> tip with zero gaps. */
export function computeChainLinkPoints(
  hand: { x: number; y: number },
  tip: { x: number; y: number },
  linkSpacing = 34,
): Array<{ x: number; y: number; angleRad: number }> {
  const dx = tip.x - hand.x;
  const dy = tip.y - hand.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return [];
  const angleRad = Math.atan2(dy, dx);
  const count = Math.max(1, Math.min(20, Math.ceil(dist / Math.max(12, linkSpacing))));
  const pts: Array<{ x: number; y: number; angleRad: number }> = [];
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    pts.push({
      x: hand.x + dx * t,
      y: hand.y + dy * t,
      angleRad,
    });
  }
  return pts;
}

/** Clamps motorcycle charge destination safely inside arena walls. */
export function computeHellcycleChargeTargetX(
  startX: number,
  direction: 1 | -1,
  distance: number = GHOSTRIDER_LIMITS.hellcycleChargeDist,
): number {
  const minX = ARENA_WALL_LEFT + GHOSTRIDER_LIMITS.hellcycleMinWallMargin;
  const maxX = ARENA_WALL_RIGHT - GHOSTRIDER_LIMITS.hellcycleMinWallMargin;
  const raw = startX + direction * Math.max(80, distance);
  return Math.max(minX, Math.min(maxX, raw));
}

/** Validates short-range Penance Stare contact (prevents guaranteed full-screen damage). */
export function isPenanceStareInRange(
  attackerX: number,
  attackerY: number,
  defenderX: number,
  defenderY: number,
  facing: 1 | -1,
): boolean {
  const forwardX = (defenderX - attackerX) * facing;
  const dy = Math.abs(defenderY - attackerY);
  return (
    forwardX >= -24 &&
    forwardX <= GHOSTRIDER_LIMITS.penanceValidRangeX &&
    dy <= GHOSTRIDER_LIMITS.penanceValidRangeY
  );
}
