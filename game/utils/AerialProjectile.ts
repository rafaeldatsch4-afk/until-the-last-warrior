import { ARENA_WALL_LEFT, ARENA_WALL_RIGHT, type FighterEnvelope } from "../battle/ArenaPlacement";
import { isAirborneState, type AerialFighterState } from "../systems/AerialCombat";
import {
  computeAerialBeamPitch,
  DIAGONAL_MIN_DROP_PX,
  MAX_DIAGONAL_PITCH_RAD,
  MIN_DIAGONAL_PITCH_RAD,
} from "./AerialHitbox";

export interface ProjectileTrajectory {
  originX: number;
  originY: number;
  endX: number;
  endY: number;
  dx: number;
  dy: number;
  distance: number;
  pitchRad: number;
  bodyTiltRad: number;
  direction: 1 | -1;
  isDiagonal: boolean;
  visualAngleRad: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function envelopeCenter(env: FighterEnvelope): { x: number; y: number } {
  return {
    x: (env.left + env.right) * 0.5,
    y: (env.top + env.bottom) * 0.5,
  };
}

/**
 * Verdadeiro quando o atacante está no ar por estado aéreo ativo OU já ganhou
 * altura relevante acima da sua posição de solo.
 */
export function isFighterAirborneForAim(
  aerialState: AerialFighterState | undefined | null,
  spriteY: number,
  startPosY: number,
): boolean {
  const heightAboveFloor = startPosY - spriteY;
  if (heightAboveFloor < 12) return false;
  return (Boolean(aerialState) && isAirborneState(aerialState!)) || heightAboveFloor >= 24;
}

/**
 * Calcula o ângulo visual de um sprite de projétil para acompanhar (dx, dy)
 * sem deixá-lo de cabeça para baixo quando espelhado horizontalmente.
 */
export function spriteAngleForDirection(
  dx: number,
  dy: number,
  spriteFlippedX: boolean,
): number {
  if (Math.abs(dy) < 1e-6) return 0;
  const pitch = Math.atan2(dy, Math.max(1e-6, Math.abs(dx)));
  const facingSign = dx >= 0 ? 1 : -1;
  return spriteFlippedX ? -pitch : facingSign * pitch;
}

function wallDistance(originX: number, dx: number): number {
  if (Math.abs(dx) < 1e-6) return Infinity;
  return dx > 0
    ? Math.max(0, (ARENA_WALL_RIGHT - originX) / dx)
    : Math.max(0, (ARENA_WALL_LEFT - originX) / dx);
}

/**
 * Fonte única da trajetória de projéteis livres (KI blasts, batarangs, shurikens,
 * facas, teias, flechas de fogo, ondas de lâmina, orbes, discos, mísseis, etc.).
 * - No chão ou no mesmo nível: estritamente horizontal (`pitchRad = 0`).
 * - No ar acima do alvo à frente: mira diagonal para baixo travada no instante do disparo.
 * - Nunca persegue o alvo após sair.
 */
export function computeProjectileTrajectory(
  originX: number,
  originY: number,
  direction: 1 | -1,
  target: FighterEnvelope,
  options: {
    isAirborne: boolean;
    maxDistance: number;
    groundY: number;
    stopAtWall?: boolean;
    forcedHorizontal?: boolean;
    forcedPitchRad?: number;
    pitchOffsetRad?: number;
  },
): ProjectileTrajectory {
  const maxDist = Math.max(24, options.maxDistance);
  const stopAtWall = options.stopAtWall !== false;

  const baseAim =
    options.forcedHorizontal
      ? { isDiagonal: false, pitchRad: 0, bodyTiltRad: 0 }
      : options.forcedPitchRad !== undefined
        ? {
            isDiagonal: Math.abs(options.forcedPitchRad) > 1e-4,
            pitchRad: options.forcedPitchRad,
            bodyTiltRad: Math.min(0.28, Math.max(-0.28, options.forcedPitchRad * 0.55)),
          }
        : computeAerialBeamPitch(originX, originY, direction, target, options.isAirborne);

  const offset = options.pitchOffsetRad ?? 0;
  let pitchRad = baseAim.pitchRad;
  const isDiagonal = baseAim.isDiagonal;
  let bodyTiltRad = baseAim.bodyTiltRad;

  if (isDiagonal && Math.abs(offset) > 1e-5) {
    pitchRad = clamp(pitchRad + offset, MIN_DIAGONAL_PITCH_RAD * 0.5, MAX_DIAGONAL_PITCH_RAD);
    bodyTiltRad = clamp(pitchRad * 0.55, -0.28, 0.28);
  } else {
    bodyTiltRad = isDiagonal ? clamp(bodyTiltRad, -0.28, 0.28) : 0;
  }

  if (!isDiagonal) {
    const tWall = stopAtWall ? wallDistance(originX, direction) : Infinity;
    const distance = Math.max(24, Math.min(maxDist, tWall));
    return {
      originX,
      originY,
      endX: originX + direction * distance,
      endY: originY,
      dx: direction,
      dy: 0,
      distance,
      pitchRad: 0,
      bodyTiltRad: 0,
      direction,
      isDiagonal: false,
      visualAngleRad: direction > 0 ? 0 : Math.PI,
    };
  }

  const dx = direction * Math.cos(pitchRad);
  const dy = Math.sin(pitchRad);
  const tWall = stopAtWall ? wallDistance(originX, dx) : Infinity;
  const tFloor =
    dy > 1e-4
      ? Math.max(0, (options.groundY - originY) / dy)
      : dy < -1e-4
        ? Math.max(0, (originY - (options.groundY - 520)) / (-dy))
        : Infinity;
  const distance = Math.max(24, Math.min(maxDist, tWall, tFloor));

  return {
    originX,
    originY,
    endX: originX + dx * distance,
    endY: originY + dy * distance,
    dx,
    dy,
    distance,
    pitchRad,
    bodyTiltRad,
    direction,
    isDiagonal: true,
    visualAngleRad: Math.atan2(dy, dx),
  };
}

/**
 * Teste contínuo (swept) entre o segmento [prev -> curr] de um projétil circular
 * e o envelope real do oponente. Evita tunneling em FPS baixo (ex.: 20 FPS).
 */
export function sweptCircleHitsEnvelope(
  prevX: number,
  prevY: number,
  currX: number,
  currY: number,
  radius: number,
  target: FighterEnvelope,
): { hit: boolean; impactX: number; impactY: number } {
  const r = Math.max(1, radius);
  const exp: FighterEnvelope = {
    left: target.left - r,
    right: target.right + r,
    top: target.top - r,
    bottom: target.bottom + r,
  };

  let t0 = 0;
  let t1 = 1;
  const dx = currX - prevX;
  const dy = currY - prevY;
  const checks: readonly [number, number][] = [
    [-dx, prevX - exp.left],
    [dx, exp.right - prevX],
    [-dy, prevY - exp.top],
    [dy, exp.bottom - prevY],
  ];

  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-8) {
      if (q < 0) return { hit: false, impactX: currX, impactY: currY };
    } else {
      const ratio = q / p;
      if (p < 0) {
        if (ratio > t1) return { hit: false, impactX: currX, impactY: currY };
        if (ratio > t0) t0 = ratio;
      } else {
        if (ratio < t0) return { hit: false, impactX: currX, impactY: currY };
        if (ratio < t1) t1 = ratio;
      }
    }
  }

  if (t0 > t1) return { hit: false, impactX: currX, impactY: currY };
  const tHit = clamp(t0, 0, 1);
  return {
    hit: true,
    impactX: prevX + dx * tHit,
    impactY: prevY + dy * tHit,
  };
}

/**
 * Calcula a altura alvo do punho elástico do Luffy mantendo o braço sempre preso
 * ao ombro/corpo e mirando no tronco (sem passar por cima de alvos próximos
 * nem mergulhar no chão).
 */
export function computeLuffyAerialDropY(
  handX: number,
  handY: number,
  direction: 1 | -1,
  reach: number,
  target: FighterEnvelope,
  isAirborne: boolean,
  groundY: number,
): { targetY: number; travelX: number; isDiagonal: boolean; pitchRad: number } {
  if (!isAirborne) {
    return { targetY: handY, travelX: reach, isDiagonal: false, pitchRad: 0 };
  }
  const center = envelopeCenter(target);
  const forwardX = (center.x - handX) * direction;
  const dropY = center.y - handY;
  if (forwardX < -24 || dropY < DIAGONAL_MIN_DROP_PX) {
    return { targetY: handY, travelX: reach, isDiagonal: false, pitchRad: 0 };
  }
  const rawPitch = Math.atan2(dropY, Math.max(55, forwardX));
  const pitchRad = clamp(rawPitch, MIN_DIAGONAL_PITCH_RAD, 1.22);
  const travelX = Math.max(64, Math.min(reach, forwardX + 20));
  const projectedDrop = Math.tan(pitchRad) * Math.max(travelX, Math.min(reach, 140));
  const targetY = Math.min(groundY - 24, center.y, handY + projectedDrop);
  return {
    targetY,
    travelX,
    isDiagonal: targetY - handY >= 8,
    pitchRad,
  };
}
