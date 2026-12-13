/** Visual phase only. Arena position, velocity, hitboxes and hit timing live outside this track. */
export function reflectPlantedPhase(position: number, step: number) {
  const half = position >= step ? step : 0;
  // Reflect within the same support leg. The mirrored drawing then keeps
  // the support's horizontal offset in world space when facing reverses.
  return half + Math.min(step - 0.0001, step - (position - half));
}

export function easePlantedRelease(position: number, step: number, progress: number) {
  const remainingOnFoot = step - (position % step);
  const travel = Math.max(0, Math.min(2.8, remainingOnFoot - 0.0001));
  // Free leg and upper body can finish settling while the support stays fixed.
  return travel * progress * (2 - progress);
}
