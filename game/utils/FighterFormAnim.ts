export function getFormPrefix(baseKey: string, transLevel: number): string {
  if (transLevel >= 2) return `${baseKey}_ui`;
  if (transLevel === 1) return `${baseKey}_ssj`;
  return baseKey;
}

export const SAME_FORM_FALLBACKS: Readonly<Record<string, readonly string[]>> = {
  combo1: ["punch", "attack", "idle"],
  combo2: ["kick", "punch", "attack", "idle"],
  combo3: ["punch", "attack", "idle"],
  genkirelease: ["punch", "special", "idle"],
  genki: ["special", "charge", "idle"],
  aircastwindup: ["special", "charge", "idle"],
  aircastrelease: ["special", "punch", "idle"],
  aircastrecovery: ["fall", "idle"],
  castwindup: ["special", "charge", "idle"],
  castrelease: ["special", "punch", "idle"],
  castrecovery: ["idle"],
  chargestart: ["charge", "idle"],
  chargerecovery: ["idle"],
  guardrecovery: ["idle"],
  stepin: ["walk", "idle"],
  rush: ["walk", "idle"],
  brake: ["idle"],
  turn: ["idle"],
  parry: ["defend", "idle"],
  knockdown: ["hit", "idle"],
  getup: ["hit", "idle"],
};

export function hasActiveFormAnimations(
  prefix: string,
  exists: (key: string) => boolean,
): boolean {
  return (
    exists(`${prefix}_idle`) ||
    exists(`${prefix}_punch`) ||
    exists(`${prefix}_special`)
  );
}

export function resolveFormAnimKey(
  baseKey: string,
  transLevel: number,
  animType: string,
  exists: (key: string) => boolean,
): string {
  const prefix = getFormPrefix(baseKey, transLevel);
  const direct = `${prefix}_${animType}`;
  if (exists(direct)) return direct;

  if (transLevel > 0 && hasActiveFormAnimations(prefix, exists)) {
    const fallbacks = SAME_FORM_FALLBACKS[animType] ?? ["idle"];
    for (const fb of fallbacks) {
      const candidate = `${prefix}_${fb}`;
      if (exists(candidate)) return candidate;
    }
    return direct;
  }

  if (transLevel >= 2 && hasActiveFormAnimations(`${baseKey}_ssj`, exists)) {
    return resolveFormAnimKey(baseKey, 1, animType, exists);
  }

  return `${baseKey}_${animType}`;
}

export function resolvePlantedMeleeAnimKey(
  baseKey: string,
  transLevel: number,
  slot: 0 | 1 | 2,
  exists: (key: string) => boolean,
): { key: string; isAuthoredCombo: boolean } {
  const prefix = getFormPrefix(baseKey, transLevel);
  const comboAction = `combo${slot + 1}`;
  const directCombo = `${prefix}_${comboAction}`;
  if (exists(directCombo)) {
    return { key: directCombo, isAuthoredCombo: true };
  }

  if (transLevel > 0 && hasActiveFormAnimations(prefix, exists)) {
    const fallbackAction = slot === 1 ? "kick" : "punch";
    return {
      key: resolveFormAnimKey(baseKey, transLevel, fallbackAction, exists),
      isAuthoredCombo: false,
    };
  }

  const baseCombo = `${baseKey}_${comboAction}`;
  if (exists(baseCombo)) {
    return { key: baseCombo, isAuthoredCombo: true };
  }

  const fallbackAction = slot === 1 ? "kick" : "punch";
  return {
    key: resolveFormAnimKey(baseKey, transLevel, fallbackAction, exists),
    isAuthoredCombo: false,
  };
}
