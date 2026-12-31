/**
 * Doctor Doom / God Emperor Doom (UTLW V7.42) — texture keys, frame maps,
 * calibrated balance constants, and pure deterministic geometry helpers.
 *
 * Standalone module (opt-in only; zero side effects on existing fighters).
 */

import { spriteAngleForDirection, sweptCircleHitsEnvelope } from "./AerialProjectile";

export const DOOM_SHIELD_VFX = "doom-shield-vfx";
export const DOOM_GOD_SHIELD_VFX = "doom-god-shield-vfx";
export const DOOM_POWERS_VFX = "doom-powers-vfx";
export const DOOM_GOD_POWERS_VFX = "doom-god-powers-vfx";

export const DOOM_SHIELD_FRAMES = {
  open0: 0,
  open1: 1,
  open2: 2,
  loopA: 3,
  loopB: 4,
  impact: 5,
  parry: 6,
  shatter: 7,
} as const;

export const DOOM_POWER_FRAMES = {
  arcaneOrb: 0,
  arcaneImpact: 1,
  runicRing: 2,
  beamCore: 3,
  groundSeal: 4,
  portalOpen: 5,
  portalFull: 6,
  cosmicColumn: 7,
} as const;

/**
 * Calibrated against current UTLW roster:
 * - Ghost Rider: maxHp 245, chain 13/20, 50KI charge, 100KI penance 115/145
 * - Batman:      maxHp 240
 * - Gojo:        maxHp 280
 * Doom is regal and resilient without eclipsing existing fighters.
 */
export const DOOM_LIMITS = {
  baseMaxHp: 255,
  formNames: {
    base: "Doutor Destino",
    god: "Deus Imperador Destino",
  },
  meleeBase: [14, 16, 22] as readonly [number, number, number],
  meleeGod: [17, 19, 26] as readonly [number, number, number],
  kiCost: 0,
  kiBaseDamage: 15,
  kiGodDamage: 21,
  kiHitGain: 8,
  kiSpeed: 640,
  kiRange: 620,
  specialCost: 50,
  specialBaseDamage: 54,
  specialGodDamage: 68,
  specialRange: 540,
  superCost: 100,
  superBaseDamage: 115,
  superGodDamage: 145,
  superMaxRange: 440,
  baseSealRadius: 125,
  godColumnRadius: 135,
  shieldForwardOffset: 24,
  shieldBaseScaleX: 0.92,
  shieldBaseScaleY: 1.06,
  shieldOpenFrameMs: 65,
  shieldLoopFrameMs: 135,
  shieldImpactFlashMs: 150,
  shieldParryFlashMs: 210,
  shieldShatterMs: 360,
  shieldReleaseMs: 140,
  portalDurationMs: 2650,
  portalSkipUnlockMs: 250,
} as const;

export function doomShieldTexture(transformLevel: number): string {
  return transformLevel > 0 ? DOOM_GOD_SHIELD_VFX : DOOM_SHIELD_VFX;
}

export function doomPowersTexture(transformLevel: number): string {
  return transformLevel > 0 ? DOOM_GOD_POWERS_VFX : DOOM_POWERS_VFX;
}

export interface DoomEnvelope {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface DoomShieldPlacement {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  flipX: boolean;
}

/**
 * Anchor the perspective magical barrier cleanly in front of Doom's live
 * forearm/palm socket covering roughly shoulder-to-knee height without
 * swallowing the opponent or HUD.
 */
export function computeDoomShieldPlacement(
  palmSocket: { x: number; y: number },
  facing: 1 | -1,
  fighterEnv: DoomEnvelope,
): DoomShieldPlacement {
  const bodyH = Math.max(80, fighterEnv.bottom - fighterEnv.top);
  const coverH = bodyH * 0.92;
  const scaleY = Math.max(0.68, Math.min(1.22, coverH / 168));
  const scaleX = scaleY * (DOOM_LIMITS.shieldBaseScaleX / DOOM_LIMITS.shieldBaseScaleY);
  const clampedY = Math.max(
    fighterEnv.top + bodyH * 0.24,
    Math.min(fighterEnv.bottom - bodyH * 0.34, palmSocket.y + 4),
  );
  return {
    x: palmSocket.x + facing * DOOM_LIMITS.shieldForwardOffset,
    y: clampedY,
    scaleX,
    scaleY,
    flipX: facing < 0,
  };
}

export interface DoomAreaStrikeBox {
  centerX: number;
  groundY: number;
  left: number;
  right: number;
  radius: number;
  top: number;
  bottom: number;
}

/**
 * Lock the 100 KI ground seal (Domínio Arcano) or cosmic column
 * (Julgamento do Deus Imperador) at cast start — strictly no homing after locking.
 */
export function computeDoomAreaStrikeBox(
  attackerX: number,
  defenderX: number,
  facing: 1 | -1,
  groundY: number,
  maxRange: number = DOOM_LIMITS.superMaxRange,
  radius: number = DOOM_LIMITS.baseSealRadius,
  arenaMinX = 70,
  arenaMaxX = 890,
): DoomAreaStrikeBox {
  const rawDelta = defenderX - attackerX;
  const signedDist = Math.abs(rawDelta) <= 1 ? facing * 130 : rawDelta;
  const clampedOffset = Math.max(-maxRange, Math.min(maxRange, signedDist));
  const inFrontOffset = Math.sign(clampedOffset) === facing ? clampedOffset : facing * Math.min(maxRange, 130);
  const centerX = Math.max(arenaMinX, Math.min(arenaMaxX, attackerX + inFrontOffset));
  return {
    centerX,
    groundY,
    left: centerX - radius,
    right: centerX + radius,
    radius,
    top: groundY - 340,
    bottom: groundY + 12,
  };
}

/**
 * Authoritative hit test against the locked 100 KI area strike.
 * Respects honest whiffing when the opponent dashes outside the signaled circle.
 */
export function isTargetInsideDoomArea(targetEnv: DoomEnvelope, area: DoomAreaStrikeBox): boolean {
  const overlapsX = targetEnv.right >= area.left && targetEnv.left <= area.right;
  const overlapsY = targetEnv.bottom >= area.top && targetEnv.top <= area.bottom;
  return overlapsX && overlapsY;
}

export interface DoomPortalStepSample {
  x: number;
  portalAlpha: number;
  portalFrame: number;
  walkActive: boolean;
  finished: boolean;
}

/**
 * Deterministic 2-3 stride walk-out progression for Doom's optional portal intro.
 * No teleportation, no hitbox/damage, mirrored symmetrically for P1/P2.
 */
export function resolveDoomPortalSteps(
  startX: number,
  dir: 1 | -1,
  progress: number,
): DoomPortalStepSample {
  const p = Math.max(0, Math.min(1, progress));
  const portalX = startX - dir * 74;
  if (p < 0.22) {
    return {
      x: portalX,
      portalAlpha: p / 0.22,
      portalFrame: p < 0.12 ? DOOM_POWER_FRAMES.portalOpen : DOOM_POWER_FRAMES.portalFull,
      walkActive: false,
      finished: false,
    };
  }
  if (p < 0.72) {
    const walkU = (p - 0.22) / 0.5;
    const ease = 1 - Math.pow(1 - walkU, 1.5);
    return {
      x: portalX + dir * 74 * ease,
      portalAlpha: 1,
      portalFrame: DOOM_POWER_FRAMES.portalFull,
      walkActive: true,
      finished: false,
    };
  }
  if (p < 0.94) {
    const closeU = (p - 0.72) / 0.22;
    return {
      x: startX,
      portalAlpha: Math.max(0, 1 - closeU),
      portalFrame: closeU > 0.55 ? DOOM_POWER_FRAMES.portalOpen : DOOM_POWER_FRAMES.portalFull,
      walkActive: false,
      finished: false,
    };
  }
  return {
    x: startX,
    portalAlpha: 0,
    portalFrame: DOOM_POWER_FRAMES.portalOpen,
    walkActive: false,
    finished: true,
  };
}

export interface DoomBeamVisualLayout {
  originX: number;
  originY: number;
  impactX: number;
  impactY: number;
  midX: number;
  midY: number;
  beamLen: number;
  beamAngleRad: number;
  ringX: number;
  ringY: number;
  ringDist: number;
  ringAngleRad: number;
}

/**
 * Derive palm glow, hollow runic ring, beam core, and impact point strictly from
 * the single locked world-space ray `(originX, originY) -> (endX, endY)`.
 * The ring always sits between the palm and destination, oriented perpendicular
 * to the trajectory (`runicRing` is vertical at rotation 0, so matching
 * `beamAngleRad` keeps its normal collinear with `(dx, dy)` in both directions).
 */
export function computeDoomBeamVisualLayout(
  originX: number,
  originY: number,
  dx: number,
  dy: number,
  endX: number,
  endY: number,
  facing: 1 | -1,
): DoomBeamVisualLayout {
  const beamLen = Math.max(24, Math.hypot(endX - originX, endY - originY));
  const beamAngleRad = spriteAngleForDirection(dx, dy, facing < 0);
  const ringDist = Math.min(34, Math.max(14, beamLen * 0.24));
  return {
    originX,
    originY,
    impactX: endX,
    impactY: endY,
    midX: (originX + endX) * 0.5,
    midY: (originY + endY) * 0.5,
    beamLen,
    beamAngleRad,
    ringX: originX + dx * ringDist,
    ringY: originY + dy * ringDist,
    ringDist,
    ringAngleRad: beamAngleRad,
  };
}

export interface DoomBeamContact {
  hit: boolean;
  endX: number;
  endY: number;
  impactX: number;
  impactY: number;
  distance: number;
}

/**
 * Resolve 50 KI beam contact using the exact swept radius (24) against the
 * rival's real envelope while keeping the endpoint strictly along the locked ray.
 * When hit, projects the contact point to the rival's body center along the ray
 * (clamped between entry and max wall/ground distance) so the impact VFX lands on
 * the opponent rather than floating short in empty air.
 */
export function resolveDoomBeamContact(
  originX: number,
  originY: number,
  dx: number,
  dy: number,
  maxDistance: number,
  targetEnv: DoomEnvelope | null,
  options: {
    radius?: number;
    arenaMinX: number;
    arenaMaxX: number;
    groundY: number;
  },
): DoomBeamContact {
  const radius = options.radius ?? 24;
  const tWall =
    dx > 1e-6
      ? Math.max(0, (options.arenaMaxX - originX) / dx)
      : dx < -1e-6
        ? Math.max(0, (options.arenaMinX - originX) / dx)
        : Infinity;
  const tFloor =
    dy > 1e-6 ? Math.max(0, (options.groundY - 6 - originY) / dy) : Infinity;
  const tMax = Math.max(24, Math.min(maxDistance, tWall, tFloor));
  const maxEndX = originX + dx * tMax;
  const maxEndY = originY + dy * tMax;

  if (targetEnv) {
    const check = sweptCircleHitsEnvelope(originX, originY, maxEndX, maxEndY, radius, targetEnv);
    if (check.hit) {
      const enterDist = Math.hypot(check.impactX - originX, check.impactY - originY);
      const tcx = (targetEnv.left + targetEnv.right) * 0.5;
      const tcy = (targetEnv.top + targetEnv.bottom) * 0.5;
      const projDist = (tcx - originX) * dx + (tcy - originY) * dy;
      const contactDist = Math.max(24, Math.min(tMax, Math.max(enterDist, projDist)));
      const endX = originX + dx * contactDist;
      const endY = originY + dy * contactDist;
      return { hit: true, endX, endY, impactX: endX, impactY: endY, distance: contactDist };
    }
  }

  return { hit: false, endX: maxEndX, endY: maxEndY, impactX: maxEndX, impactY: maxEndY, distance: tMax };
}

