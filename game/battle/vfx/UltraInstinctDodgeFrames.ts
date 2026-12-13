export const ULTRA_INSTINCT_DODGE_FRAMES = ["ui-dodge-0", "ui-dodge-1", "ui-dodge-2"] as const;

/** Temporary art only, independent of the timed guard's gameplay window. */
export function ultraInstinctDodgeFrame(elapsed: number) {
  if (elapsed < 0 || elapsed >= 186) return;
  return ULTRA_INSTINCT_DODGE_FRAMES[elapsed < 36 ? 0 : elapsed < 119 ? 1 : 2];
}

export function canShowUltraInstinctDodge(animation: string | undefined): boolean {
  return !!animation && /^goku_ui_(defend|guardrecovery|idle)$/.test(animation);
}

export type UltraInstinctContact = "punch" | "kick" | "power";

export function ultraInstinctContactFrame(elapsed: number, contact: UltraInstinctContact) {
  if (contact === "power") return ultraInstinctDodgeFrame(elapsed);
  if (contact === "punch") {
    if (elapsed < 0 || elapsed >= 144) return;
    return ULTRA_INSTINCT_DODGE_FRAMES[elapsed < 72 ? 0 : 2];
  }
  if (elapsed < 0 || elapsed >= 168) return;
  return ULTRA_INSTINCT_DODGE_FRAMES[elapsed < 110 ? 1 : 2];
}
