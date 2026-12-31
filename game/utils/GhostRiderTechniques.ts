import { ARENA_WALL_LEFT, ARENA_WALL_RIGHT } from "../battle/ArenaPlacement";

export const GHOSTRIDER_HELLCYCLE = "ghostrider-hellcycle";
export const GHOSTRIDER_HELLFIRE_VFX = "ghostrider-hellfire-vfx";
export const GHOSTRIDER_BLUEFIRE_VFX = "ghostrider-bluefire-vfx";
export const GHOSTRIDER_CINEMATIC_VFX = "ghostrider-cinematic-vfx";
export const GHOSTRIDER_CINEMATIC_BLUE_VFX = "ghostrider-cinematic-blue-vfx";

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

export const GHOSTRIDER_CINEMATIC_VFX_FRAMES = {
  snapSpark: 0,
  penanceSmoke: 1,
  soulRise: 2,
  soulDissolve: 3,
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

export function ghostriderCinematicVfxTexture(transformLevel: number): string {
  return transformLevel > 0 ? GHOSTRIDER_CINEMATIC_BLUE_VFX : GHOSTRIDER_CINEMATIC_VFX;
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

export interface IntroBikeTrajectoryParams {
  startX: number;
  dir: 1 | -1;
  groundY: number;
  opponentLeft: number;
  opponentRight: number;
  opponentTop: number;
  exitX: number;
  extraArcHeight?: number;
}

export interface IntroBikeSample {
  x: number;
  y: number;
  phase: "accel" | "jump" | "land_exit";
  angleRad: number;
  altitude: number;
}

/**
 * Deterministic trajectory for the empty Hellcycle after Ghost Rider snaps his fingers.
 * Accelerates forward, leaps strictly OVER the opponent's head envelope (zero collision/damage),
 * touches back down when room permits, and exits past the opposite viewport edge.
 */
export function computeIntroBikeTrajectory(params: IntroBikeTrajectoryParams): {
  takeoffX: number;
  landX: number;
  apexY: number;
  exitX: number;
  sample: (progress01: number) => IntroBikeSample;
} {
  const { startX, dir, groundY, opponentLeft, opponentRight, opponentTop, exitX } = params;
  const extraArc = Math.max(0, params.extraArcHeight ?? 0);
  const oppFront = dir > 0 ? opponentLeft : opponentRight;
  const oppBack = dir > 0 ? opponentRight : opponentLeft;

  const minLead = 64;
  const rawTakeoff = oppFront - dir * 92;
  const takeoffX =
    dir > 0
      ? Math.max(startX + minLead, rawTakeoff)
      : Math.min(startX - minLead, rawTakeoff);

  const rawLand = oppBack + dir * 138;
  const landX =
    dir > 0
      ? Math.max(takeoffX + 180, Math.min(exitX - 110, rawLand))
      : Math.min(takeoffX - 180, Math.max(exitX + 110, rawLand));

  // Ensure bike body/tires clear even tall opponents cleanly without passing through head/torso.
  const requiredApexY = opponentTop - 58 - extraArc;
  const minJumpHeight = 195 + extraArc;
  const apexY = Math.min(groundY - minJumpHeight, requiredApexY);
  const peakHeight = Math.max(120, groundY - apexY);

  const dAccel = Math.max(1, Math.abs(takeoffX - startX));
  const dJump = Math.max(1, Math.abs(landX - takeoffX));
  const dExit = Math.max(1, Math.abs(exitX - landX));
  const totalDist = dAccel + dJump + dExit;
  const tTakeoff = Math.min(0.32, Math.max(0.14, dAccel / totalDist));
  const tLand = Math.min(0.84, Math.max(tTakeoff + 0.32, (dAccel + dJump) / totalDist));

  const sample = (progress01: number): IntroBikeSample => {
    const p = Math.max(0, Math.min(1, progress01));
    if (p < tTakeoff) {
      const u = p / tTakeoff;
      const eased = u * u * (1.25 - 0.25 * u);
      return {
        x: startX + (takeoffX - startX) * eased,
        y: groundY,
        phase: "accel",
        angleRad: -dir * 0.04 * u,
        altitude: 0,
      };
    }
    if (p < tLand) {
      const u = (p - tTakeoff) / (tLand - tTakeoff);
      const x = takeoffX + (landX - takeoffX) * u;
      // Smooth parabolic arc peaking at u=0.5 with zero clipping over opponent
      const arc = 4 * u * (1 - u);
      const altitude = peakHeight * arc;
      // Pitch nose up on ascent, level at apex, nose slightly down approaching landing
      const pitch = dir * (-0.34 * (1 - 2 * u));
      return {
        x,
        y: groundY - altitude,
        phase: "jump",
        angleRad: pitch,
        altitude,
      };
    }
    const u = (p - tLand) / Math.max(0.001, 1 - tLand);
    const x = landX + (exitX - landX) * u;
    const bounce = u < 0.22 ? Math.sin((u / 0.22) * Math.PI) * 3 : 0;
    return {
      x,
      y: groundY + bounce,
      phase: "land_exit",
      angleRad: u < 0.22 ? dir * 0.06 * (1 - u / 0.22) : 0,
      altitude: 0,
    };
  };

  return { takeoffX, landX, apexY, exitX, sample };
}

export interface PenanceAnchor {
  grabX: number;
  handTargetX: number;
  handTargetY: number;
  eyeTargetX: number;
  eyeTargetY: number;
}

/**
 * Computes exact non-overlapping collar-grab position and eye alignment for Penance Stare
 * based on defender's real world envelope so small and large fighters stay properly anchored.
 */
export function computePenanceAnchor(
  defenderEnv: { left: number; right: number; top: number; bottom: number },
  facing: 1 | -1,
): PenanceAnchor {
  const defW = Math.max(36, defenderEnv.right - defenderEnv.left);
  const defH = Math.max(72, defenderEnv.bottom - defenderEnv.top);
  const defCenterX = (defenderEnv.left + defenderEnv.right) / 2;
  const frontEdgeX = facing > 0 ? defenderEnv.left : defenderEnv.right;

  // Position Ghost Rider so his outstretched gloved hand (~112px ahead of center) lands on the defender's front collar/shoulder
  const handTargetX = frontEdgeX + facing * Math.min(20, defW * 0.24);
  const handTargetY = defenderEnv.top + defH * 0.34;
  const desiredGrabX = handTargetX - facing * 116;
  const grabX = Math.max(ARENA_WALL_LEFT + 54, Math.min(ARENA_WALL_RIGHT - 54, desiredGrabX));

  return {
    grabX,
    handTargetX,
    handTargetY,
    eyeTargetX: defCenterX - facing * Math.min(8, defW * 0.1),
    eyeTargetY: defenderEnv.top + defH * 0.21,
  };
}

export type PenanceOutcome = "whiff" | "blocked" | "normal_hit" | "ko_finisher";

/**
 * Strictly separates Penance Stare visual outcomes based on authoritative combat results.
 * Never triggers soul-extraction finisher when target survived, guarded/parried, whiffed, or in training mode.
 */
export function resolvePenanceOutcome(params: {
  hitConnected: boolean;
  wasGuarded: boolean;
  isTraining: boolean;
  defenderHpAfter: number;
}): PenanceOutcome {
  if (!params.hitConnected) return "whiff";
  if (params.wasGuarded) return "blocked";
  if (!params.isTraining && params.defenderHpAfter <= 0) return "ko_finisher";
  return "normal_hit";
}
