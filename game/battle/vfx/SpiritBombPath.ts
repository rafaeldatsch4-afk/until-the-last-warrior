export const SPIRIT_GATHER_MS = 1500;
export const SPIRIT_FLIGHT_MS = 700;
export const SPIRIT_IMPACT_MS = 300;

type Point = { x: number; y: number };

// This texture's visible lower edge is 51 pixels below center in a 108px cel.
export const SPIRIT_ART_BOTTOM = 51 / 54;

export function gatherSpiritBomb(palms: Point, progress: number, direction: number, bodyHeight: number) {
  const eased = progress * progress * (3 - 2 * progress);
  const radius = bodyHeight * (.41 + .79 * eased);
  return { x: palms.x + direction * 4 * eased, y: palms.y - radius * SPIRIT_ART_BOTTOM - 4, radius };
}

export function flySpiritBomb(start: Point, push: Point, end: Point, progress: number) {
  const t = 1 - (1 - progress) ** 1.4;
  const u = 1 - t;
  const controlX = Math.min(Math.max(start.x, end.x), Math.max(Math.min(start.x, end.x), push.x));
  return {
    x: u * u * start.x + 2 * u * t * controlX + t * t * end.x,
    y: u * u * start.y + 2 * u * t * push.y + t * t * end.y,
  };
}
