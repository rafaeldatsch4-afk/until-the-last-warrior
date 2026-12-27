import type { UltraInstinctContact } from "./vfx/UltraInstinctDodgeFrames";

export const SPIDER_SENSE_DODGE_FRAMES = [
  "sense-dodge-0",
  "sense-dodge-1",
  "sense-dodge-2",
] as const;

export function isLocalSpiderSenseGuard(key: string, online: boolean): boolean {
  return key === "spiderman" && !online;
}

export function canShowSpiderSenseDodge(animation: string | undefined): boolean {
  return !!animation && /^spiderman(?:_ssj)?_(defend|guardrecovery|idle)$/.test(animation);
}

/** Temporary visual dodge cel sequence, mirroring Ultra Instinct's timing windows. */
export function spiderSenseContactFrame(elapsed: number, contact: UltraInstinctContact) {
  if (contact === "power") {
    if (elapsed < 0 || elapsed >= 195) return;
    return SPIDER_SENSE_DODGE_FRAMES[elapsed < 45 ? 0 : elapsed < 125 ? 1 : 2];
  }
  if (contact === "punch") {
    if (elapsed < 0 || elapsed >= 156) return;
    return SPIDER_SENSE_DODGE_FRAMES[elapsed < 82 ? 0 : 2];
  }
  if (elapsed < 0 || elapsed >= 178) return;
  return SPIDER_SENSE_DODGE_FRAMES[elapsed < 114 ? 1 : 2];
}
