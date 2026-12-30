import { ARENA_WALL_LEFT, ARENA_WALL_RIGHT, type FighterEnvelope } from "../battle/ArenaPlacement";

export const DIAGONAL_MIN_DROP_PX = 56;
export const MIN_DIAGONAL_PITCH_RAD = 0.14; // ~8 deg
export const MAX_DIAGONAL_PITCH_RAD = 1.05; // ~60 deg
export const MAX_BEAM_BODY_TILT_RAD = 0.42; // ~24 deg

export interface BeamTrajectory {
  originX: number;
  originY: number;
  dx: number;
  dy: number;
  pitchRad: number;
  bodyTiltRad: number;
  direction: 1 | -1;
  isDiagonal: boolean;
  length: number;
  endX: number;
  endY: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Limita o comprimento do feixe para nunca atravessar indevidamente os muros da arena. */
export function clampBeamLengthToArena(
  originX: number,
  direction: 1 | -1,
  desiredLength: number,
): number {
  const maxLen =
    direction > 0
      ? Math.max(0, ARENA_WALL_RIGHT - originX)
      : Math.max(0, originX - ARENA_WALL_LEFT);
  return Math.max(0, Math.min(Math.max(0, desiredLength), maxLen));
}

/** Verifica sobreposição vertical estrita entre feixe horizontal e o corpo do alvo. */
export function beamOverlapsTargetY(
  beamY: number,
  halfHeight: number,
  target: Pick<FighterEnvelope, "top" | "bottom">,
): boolean {
  const h = Math.max(1, halfHeight);
  return beamY + h >= target.top && beamY - h <= target.bottom;
}

/**
 * Colisão contínua (swept) entre o segmento do feixe horizontal no passo
 * [prevLen -> nextLen] e o envelope real do oponente, evitando tunneling em FPS baixo
 * e impedindo que feixes altos no ar acertem oponentes parados no chão.
 */
export function horizontalBeamIntersectsEnvelope(
  originX: number,
  beamY: number,
  halfHeight: number,
  direction: 1 | -1,
  prevLen: number,
  nextLen: number,
  target: FighterEnvelope,
): boolean {
  if (!beamOverlapsTargetY(beamY, halfHeight, target)) return false;
  const startLen = Math.max(0, Math.min(prevLen, nextLen));
  const endLen = Math.max(0, Math.max(prevLen, nextLen));
  // Cobre também o corpo já atravessado pelo feixe caso o alvo pule dentro dele durante a extensão.
  const xA = originX;
  const xB = originX + direction * Math.max(startLen, endLen);
  const segMinX = Math.min(xA, xB);
  const segMaxX = Math.max(xA, xB);
  return segMaxX >= target.left && segMinX <= target.right;
}

/**
 * Calcula a extensão final de um feixe horizontal considerando a altura real:
 * - Se o alvo está à frente e na faixa vertical: para próximo ao impacto (+ reach).
 * - Se o feixe passa acima/abaixo do alvo (ex.: ataque aéreo contra alvo no chão):
 *   atravessa limpo até o muro da arena sem travar no X do adversário.
 */
export function horizontalBeamTargetDistance(
  originX: number,
  beamY: number,
  halfHeight: number,
  direction: 1 | -1,
  target: FighterEnvelope,
  reach = 50,
  targetCenterX?: number,
): { willHitAtCurrentPos: boolean; length: number; impactX: number } {
  const targetMidX = targetCenterX ?? (target.left + target.right) * 0.5;
  const inFront = (targetMidX - originX) * direction >= -24;
  const alignedY = beamOverlapsTargetY(beamY, halfHeight, target);
  const wallMax =
    direction > 0
      ? Math.max(24, ARENA_WALL_RIGHT - originX)
      : Math.max(24, originX - ARENA_WALL_LEFT);

  if (inFront && alignedY) {
    const raw = Math.max(24, direction * (targetMidX - originX)) + reach;
    const length = clampBeamLengthToArena(originX, direction, Math.max(24, raw));
    const impactX = Math.max(
      ARENA_WALL_LEFT,
      Math.min(ARENA_WALL_RIGHT, targetMidX),
    );
    return { willHitAtCurrentPos: true, length: Math.max(24, length), impactX };
  }

  // Sem alinhamento vertical/frontal: atravessa a arena respeitando os limites do mapa.
  const travel = Math.min(wallMax, Math.max(520, Math.abs(targetMidX - originX) + 180));
  const clamped = Math.max(24, clampBeamLengthToArena(originX, direction, travel));
  return {
    willHitAtCurrentPos: false,
    length: clamped,
    impactX: originX + direction * clamped,
  };
}

/**
 * Calcula a inclinação diagonal para baixo no estilo Z Legends 3 apenas quando o
 * atacante está no ar acima do adversário à frente. No chão ou no mesmo nível,
 * retorna pitch 0 (raio estritamente horizontal).
 */
export function computeAerialBeamPitch(
  originX: number,
  originY: number,
  direction: 1 | -1,
  target: FighterEnvelope,
  isAirborne: boolean,
): { isDiagonal: boolean; pitchRad: number; bodyTiltRad: number } {
  if (!isAirborne) {
    return { isDiagonal: false, pitchRad: 0, bodyTiltRad: 0 };
  }
  const targetCenterX = (target.left + target.right) * 0.5;
  const targetCenterY = (target.top + target.bottom) * 0.5;
  const forwardX = (targetCenterX - originX) * direction;
  const dropY = targetCenterY - originY;
  if (forwardX < -24 || dropY < DIAGONAL_MIN_DROP_PX) {
    return { isDiagonal: false, pitchRad: 0, bodyTiltRad: 0 };
  }
  const rawPitch = Math.atan2(dropY, Math.max(70, forwardX));
  const pitchRad = clamp(rawPitch, MIN_DIAGONAL_PITCH_RAD, MAX_DIAGONAL_PITCH_RAD);
  const bodyTiltRad = Math.min(MAX_BEAM_BODY_TILT_RAD, pitchRad * 0.65);
  return { isDiagonal: true, pitchRad, bodyTiltRad };
}

/**
 * Fonte única da trajetória do raio (renderização, hitbox e impacto), travada no
 * instante do disparo — sem perseguição automática após lançar.
 */
export function computeBeamTrajectory(
  originX: number,
  originY: number,
  direction: 1 | -1,
  target: FighterEnvelope,
  options: {
    isAirborne: boolean;
    halfHeight: number;
    reach?: number;
    groundY: number;
    targetCenterX?: number;
    forcedPitchRad?: number;
  },
): BeamTrajectory {
  const aim =
    options.forcedPitchRad !== undefined
      ? {
          isDiagonal: options.forcedPitchRad > 1e-4,
          pitchRad: options.forcedPitchRad > 1e-4 ? options.forcedPitchRad : 0,
          bodyTiltRad:
            options.forcedPitchRad > 1e-4
              ? Math.min(MAX_BEAM_BODY_TILT_RAD, options.forcedPitchRad * 0.65)
              : 0,
        }
      : computeAerialBeamPitch(originX, originY, direction, target, options.isAirborne);

  if (!aim.isDiagonal) {
    const plan = horizontalBeamTargetDistance(
      originX,
      originY,
      options.halfHeight,
      direction,
      target,
      options.reach ?? 50,
      options.targetCenterX,
    );
    return {
      originX,
      originY,
      dx: direction,
      dy: 0,
      pitchRad: 0,
      bodyTiltRad: 0,
      direction,
      isDiagonal: false,
      length: plan.length,
      endX: originX + direction * plan.length,
      endY: originY,
    };
  }

  const dx = direction * Math.cos(aim.pitchRad);
  const dy = Math.sin(aim.pitchRad);
  const tWall =
    dx > 0
      ? Math.max(0, (ARENA_WALL_RIGHT - originX) / dx)
      : Math.max(0, (ARENA_WALL_LEFT - originX) / dx);
  const tFloor =
    dy > 1e-4 ? Math.max(0, (options.groundY - originY) / dy) : Infinity;
  const length = Math.max(24, Math.min(tWall, tFloor));

  return {
    originX,
    originY,
    dx,
    dy,
    pitchRad: aim.pitchRad,
    bodyTiltRad: aim.bodyTiltRad,
    direction,
    isDiagonal: true,
    length,
    endX: originX + dx * length,
    endY: originY + dy * length,
  };
}

function pointToSegmentDistSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-8) {
    const dx = px - ax;
    const dy = py - ay;
    return dx * dx + dy * dy;
  }
  const t = clamp(((px - ax) * vx + (py - ay) * vy) / lenSq, 0, 1);
  const cx = ax + vx * t;
  const cy = ay + vy * t;
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy;
}

function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): boolean {
  const orient = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) =>
    (qx - px) * (ry - py) - (qy - py) * (rx - px);
  const onSeg = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) =>
    qx >= Math.min(px, rx) - 1e-6 &&
    qx <= Math.max(px, rx) + 1e-6 &&
    qy >= Math.min(py, ry) - 1e-6 &&
    qy <= Math.max(py, ry) + 1e-6;

  const o1 = orient(ax, ay, bx, by, cx, cy);
  const o2 = orient(ax, ay, bx, by, dx, dy);
  const o3 = orient(cx, cy, dx, dy, ax, ay);
  const o4 = orient(cx, cy, dx, dy, bx, by);

  if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) {
    return true;
  }
  if (Math.abs(o1) < 1e-8 && onSeg(ax, ay, cx, cy, bx, by)) return true;
  if (Math.abs(o2) < 1e-8 && onSeg(ax, ay, dx, dy, bx, by)) return true;
  if (Math.abs(o3) < 1e-8 && onSeg(cx, cy, ax, ay, dx, dy)) return true;
  if (Math.abs(o4) < 1e-8 && onSeg(cx, cy, bx, by, dx, dy)) return true;
  return false;
}

function segmentToSegmentDistSq(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): number {
  if (segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy)) return 0;
  return Math.min(
    pointToSegmentDistSq(ax, ay, cx, cy, dx, dy),
    pointToSegmentDistSq(bx, by, cx, cy, dx, dy),
    pointToSegmentDistSq(cx, cy, ax, ay, bx, by),
    pointToSegmentDistSq(dx, dy, ax, ay, bx, by),
  );
}

function segmentIntersectsAabb(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  box: FighterEnvelope,
): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dy = by - ay;
  const checks: readonly [number, number][] = [
    [-dx, ax - box.left],
    [dx, box.right - ax],
    [-dy, ay - box.top],
    [dy, box.bottom - ay],
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-8) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

/**
 * Teste exato cápsula-vs-AABB entre o feixe (horizontal ou diagonal) e o envelope
 * real do alvo, usando exatamente a mesma origem, vetor (dx, dy) e extensão do render.
 */
export function beamSegmentIntersectsEnvelope(
  originX: number,
  originY: number,
  dx: number,
  dy: number,
  halfHeight: number,
  prevLen: number,
  nextLen: number,
  target: FighterEnvelope,
): { hit: boolean; impactX: number; impactY: number } {
  const maxLen = Math.max(0, prevLen, nextLen);
  const tcx = (target.left + target.right) * 0.5;
  const tcy = (target.top + target.bottom) * 0.5;
  const proj = clamp((tcx - originX) * dx + (tcy - originY) * dy, 0, maxLen);
  const impactX = originX + dx * proj;
  const impactY = originY + dy * proj;

  if (Math.abs(dy) < 1e-6) {
    const dir: 1 | -1 = dx >= 0 ? 1 : -1;
    const hit = horizontalBeamIntersectsEnvelope(
      originX,
      originY,
      halfHeight,
      dir,
      prevLen,
      nextLen,
      target,
    );
    return { hit, impactX, impactY: originY };
  }

  const endX = originX + dx * maxLen;
  const endY = originY + dy * maxLen;
  const h = Math.max(1, halfHeight);

  if (segmentIntersectsAabb(originX, originY, endX, endY, target)) {
    return { hit: true, impactX, impactY };
  }

  const edges: readonly [number, number, number, number][] = [
    [target.left, target.top, target.right, target.top],
    [target.right, target.top, target.right, target.bottom],
    [target.right, target.bottom, target.left, target.bottom],
    [target.left, target.bottom, target.left, target.top],
  ];
  let minSq = Infinity;
  for (const [cx, cy, ex, ey] of edges) {
    const dSq = segmentToSegmentDistSq(originX, originY, endX, endY, cx, cy, ex, ey);
    if (dSq < minSq) minSq = dSq;
    if (minSq <= h * h) return { hit: true, impactX, impactY };
  }
  return { hit: false, impactX, impactY };
}
