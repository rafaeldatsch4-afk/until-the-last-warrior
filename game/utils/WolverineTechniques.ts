/**
 * Wolverine (UTLW V7.43) — constants, VFX frame map, calibrated melee balance,
 * and pure locked-dash / short-range claw hitbox helpers.
 *
 * Standalone module (opt-in only; zero side effects on existing fighters).
 */

export const WOLVERINE_CLAW_VFX = "wolverine-claw-vfx";

export const WOLVERINE_VFX_FRAMES = {
  slashSingle: 0,
  slashCross: 1,
  sniktGlint: 2,
  berserkImpact: 3,
} as const;

/**
 * Calibrated against current UTLW melee / close-range roster:
 * - Batman:      maxHp 240, 50KI 40/48, 100KI ~102/114
 * - Tanjiro:     maxHp 225, 50KI 40/42, 100KI 84/90
 * - Saitama:     maxHp 350, 50KI 110,   100KI 130
 * - Ghost Rider: maxHp 245, 50KI 44/58, 100KI 115/145
 * - Doom:        maxHp 255, 50KI 54/68, 100KI 115/145
 *
 * Single form (`transformAvailable: false`, multiplier always 1.0x — zero double scaling).
 * Compact brawler with capped Healing Factor (max 28 HP/round at 235 maxHp).
 */
export const WOLVERINE_LIMITS = {
  baseMaxHp: 235,
  targetBodyHeightPx: 62, // ~91% of Goku/Batman/Doom (68px) — compact & stocky
  meleeBase: [13, 15, 20] as readonly [number, number, number],
  meleeReach: [96, 98, 106] as readonly [number, number, number],
  verticalHitTol: 88,
  kiCost: 0,
  kiLungeDist: 72,
  kiReach: 118,
  kiDamage: 15,
  kiHitGain: 7,
  specialCost: 50,
  specialDashDist: 195,
  specialReach: 114,
  specialHits: [14, 14, 18] as readonly [number, number, number], // total 46
  superCost: 100,
  superDashDist: 170,
  superReach: 122,
  superHits: [16, 16, 18, 20, 38] as readonly [number, number, number, number, number], // total 108
  minGapToOpponent: 68,
  introDurationMs: 1150,
  introSniktMs: 320,
  introSkipUnlockMs: 250,
} as const;

export interface WolverineEnvelope {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * Lock dash destination at move start (no homing after launch).
 * Clamps cleanly within arena walls and stops before passing through the rival.
 */
export function computeWolverineLockedDashX(
  attackerX: number,
  defenderX: number,
  facing: 1 | -1,
  dashDist: number,
  arenaMinX = 68,
  arenaMaxX = 1932,
  minGap = WOLVERINE_LIMITS.minGapToOpponent,
): number {
  const rawTarget = attackerX + facing * Math.max(0, dashDist);
  const clampedWall = Math.max(arenaMinX, Math.min(arenaMaxX, rawTarget));
  const rivalInFront = (defenderX - attackerX) * facing > 0;
  if (!rivalInFront) return clampedWall;
  const stopBeforeRival = defenderX - facing * minGap;
  if (facing > 0) {
    return Math.max(attackerX, Math.min(clampedWall, stopBeforeRival));
  }
  return Math.min(attackerX, Math.max(clampedWall, stopBeforeRival));
}

/**
 * Strict short-range directional & vertical envelope hit test for physical claw
 * slashes (zero long-range projectile reach, zero phantom hits behind Wolverine).
 */
export function wolverineSlashHits(
  attackerX: number,
  attackerY: number,
  facing: 1 | -1,
  reach: number,
  targetEnv: WolverineEnvelope,
  verticalTol = WOLVERINE_LIMITS.verticalHitTol,
): boolean {
  const targetEdgeX = facing > 0 ? targetEnv.left : targetEnv.right;
  const targetCenterX = (targetEnv.left + targetEnv.right) * 0.5;
  const dxEdge = (targetEdgeX - attackerX) * facing;
  const dxCenter = (targetCenterX - attackerX) * facing;
  const inFrontRange =
    dxCenter >= -18 && dxEdge <= reach;
  const targetCenterY = (targetEnv.top + targetEnv.bottom) * 0.5;
  const overlapsY =
    targetEnv.bottom >= attackerY - verticalTol &&
    targetEnv.top <= attackerY + verticalTol;
  const closeY = Math.abs(targetCenterY - attackerY) <= verticalTol + 48;
  return inFrontRange && (overlapsY || closeY);
}
