export const DIO_ROLLER_IMPACT_MS = 840;
export const DIO_ROLLER_RECOVERY_MS = 249;
export const DIO_ROLLER_HIT_X = 108;
export const DIO_ROLLER_HIT_Y = 84;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const unit = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => x*x*(3-2*x);

export function dioRollerMotion(start: number, goal: number, floor: number, facing: 1 | -1, elapsed: number) {
  const from = start + facing * Math.min(96, Math.max(48, Math.abs(goal - start) * .48));
  const arcX = mix(from, goal, .45);
  const baseY = floor - 178;
  const peakY = floor - 305;
  const endY = floor - 43;
  if (elapsed < 160) {
    const p = ease(unit(elapsed / 160));
    return { gripX: mix(start - facing * 20, from, p), gripY: mix(baseY + 25, baseY, p),
      frame: 0, opacity: p, rollerScale: .34 + p * .66, angle: -facing * 12, phase: "summon" as const };
  }
  if (elapsed < 460) {
    const p = ease(unit((elapsed - 160) / 300));
    return { gripX: mix(from, arcX, p), gripY: mix(baseY, peakY, p),
      frame: 1, opacity: 1, rollerScale: 1, angle: mix(-facing * 12, -facing * 7, p), phase: "rise" as const };
  }
  if (elapsed < DIO_ROLLER_IMPACT_MS) {
    const p = unit((elapsed - 460) / (DIO_ROLLER_IMPACT_MS - 460));
    return { gripX: mix(arcX, goal, ease(p)), gripY: mix(peakY, endY, p * p),
      frame: 2, opacity: 1, rollerScale: 1, angle: mix(-facing * 7, 0, p), phase: "dive" as const };
  }
  const p = unit((elapsed - DIO_ROLLER_IMPACT_MS) / DIO_ROLLER_RECOVERY_MS);
  return { gripX: goal, gripY: endY, frame: 3, opacity: 1 - p * p,
    rollerScale: 1, angle: 0, phase: "land" as const };
}

export function dioRollerHits(aimX: number, floorY: number, victimX: number, victimY: number) {
  return Math.abs(victimX - aimX) <= DIO_ROLLER_HIT_X && Math.abs(victimY + 160 - floorY) <= DIO_ROLLER_HIT_Y;
}
