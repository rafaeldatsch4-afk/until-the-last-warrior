import { ARENA_WALL_LEFT, ARENA_WALL_RIGHT, type FighterEnvelope } from "../battle/ArenaPlacement";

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
