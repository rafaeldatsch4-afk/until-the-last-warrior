/**
 * Deadpool (UTLW V7.43 WIP) — Single-form agile hybrid kit specification,
 * calibrated balance constants, and pure deterministic geometry helpers.
 *
 * Calibrated against Batman / Spider-Man / Tanjiro in game/data.ts:
 * - Tanjiro:    maxHp 225 (transformAvailable: true)
 * - Batman:     maxHp 240 (transformAvailable: true)
 * - Spider-Man: maxHp 240 (transformAvailable: true)
 * - Deadpool:   maxHp 230 (transformAvailable: false — single form, zero stacked multipliers)
 *
 * Standalone module (opt-in only; zero side effects on existing fighters).
 */

import type { FighterEnvelope } from "../battle/ArenaPlacement";
import { computeProjectileTrajectory, type ProjectileTrajectory } from "./AerialProjectile";

export const DEADPOOL_COMIC_VFX = "deadpool-comic-vfx";

export const DEADPOOL_VFX_FRAMES = {
  pistolBullet: 0,
  muzzleFlash: 1,
  katanaSlashA: 2,
  katanaSlashB: 3,
  comicBurst: 4,
  sparkPop: 5,
} as const;

export const DEADPOOL_LIMITS = {
  maxHp: 230,
  speed: 4.55,
  jumpForce: 12.6,
  transformAvailable: false,
  /** 3-hit alternating katana slashes + crossed twin-katana finisher (total 45). */
  meleeDamages: [12, 14, 19] as readonly [number, number, number],
  meleeReachPx: 88,
  /** Normal KI: stylized fictional pistol shot with brief visual recoil. */
  kiCost: 12,
  kiDamage: 12,
  kiSpeed: 760,
  kiRange: 560,
  kiRecoilPx: 6,
  /** 50 KI: short hybrid sequence (close katana slash + stylized pistol shot = 44). */
  specialCost: 50,
  specialSubHits: [16, 14, 14] as readonly [number, number, number],
  specialReachPx: 140,
  specialRecoveryMs: 320,
  /** 100 KI: ground-only comic twin-katana flurry (total 104, camera only on confirmed hit). */
  superCost: 100,
  superTotalDamage: 104,
  superHits: [18, 18, 22, 22, 24] as readonly [number, number, number, number, number],
  superMaxRangePx: 185,
  superMode: "ground_only" as const,
  superCameraZoomOnHit: 1.12,
  /** Comic intro: waves to camera, draws twin katanas from back scabbards. */
  introDurationMs: 2250,
  introSkipUnlockMs: 250,
} as const;

export function getDeadpoolMeleeTotal(): number {
  return DEADPOOL_LIMITS.meleeDamages.reduce((acc, v) => acc + v, 0);
}

export function getDeadpoolSpecialTotal(): number {
  return DEADPOOL_LIMITS.specialSubHits.reduce((acc, v) => acc + v, 0);
}

export function getDeadpoolSuperTotal(): number {
  return DEADPOOL_LIMITS.superHits.reduce((acc, v) => acc + v, 0);
}

/**
 * Returns true when the scabbards on Deadpool's back should render empty
 * (whenever either katana is actively drawn during combat, intro finish, or flurry).
 */
export function areDeadpoolScabbardsEmpty(animState: string): boolean {
  return (
    animState === "atk1" ||
    animState === "atk2" ||
    animState === "atk3" ||
    animState === "special_slash" ||
    animState === "super_flurry" ||
    animState === "intro_drawn" ||
    animState === "victory"
  );
}

/**
 * Computes locked muzzle-origin trajectory for Deadpool's stylized fictional pistol KI.
 * - Grounded or same-level: strictly horizontal (pitchRad === 0).
 * - Airborne above opponent ahead: locked diagonal aim down following V7.38 rules.
 * - Never chases/retargets after firing.
 */
export function computeDeadpoolPistolTrajectory(
  muzzleX: number,
  muzzleY: number,
  direction: 1 | -1,
  target: FighterEnvelope,
  options: { isAirborne: boolean; groundY: number },
): ProjectileTrajectory {
  return computeProjectileTrajectory(muzzleX, muzzleY, direction, target, {
    isAirborne: options.isAirborne,
    maxDistance: DEADPOOL_LIMITS.kiRange,
    groundY: options.groundY,
    stopAtWall: true,
  });
}

/**
 * Resolves camera zoom strictly for Deadpool's 100 KI flurry:
 * zooms modestly ONLY on a confirmed hit, and restores to null otherwise.
 */
export function resolveDeadpoolSuperCameraZoom(
  hitConfirmed: boolean,
  isFinishedOrInterrupted: boolean,
): number | null {
  if (isFinishedOrInterrupted || !hitConfirmed) return null;
  return DEADPOOL_LIMITS.superCameraZoomOnHit;
}
