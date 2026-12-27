export type GuardStyle = "standard" | "staff" | "cross" | "blade" | "dodge" | "absorb" | "shield";
export type GuardReaction = "standard" | "staff-break" | "blade-break" | "dodge" | "absorb" | "shield";

export const CLOSE_GUARD_RANGE = 225;
export const SIGNATURE_WINDOW_MS = 250;
export const SIGNATURE_REARM_MS = 550;

export function guardStyle(key: string, level: number, equipment?: string): GuardStyle {
  if (key === "custom_999") {
    if (equipment === "sword" || equipment === "katana") return "blade";
    if (equipment === "staff") return "staff";
    return "standard";
  }
  switch (key) {
    case "frieren": case "chapolim": return "staff";
    case "kashimo": return level === 0 ? "staff" : "standard";
    case "leonardo": case "batman": return "cross";
    case "spiderman": return "dodge";
    case "cyberninja": case "minipekka": case "tanjiro": return "blade";
    case "madara": case "itachi": return level > 0 ? "blade" : "standard";
    case "goku": case "gohan": return level === 2 ? "dodge" : "standard";
    case "vegeta": return level === 2 ? "absorb" : "standard";
    case "optimus": return "shield";
    default: return "standard";
  }
}

export function guardReaction(input: {
  style: GuardStyle;
  distance: number;
  ranged: boolean;
  grounded: boolean;
  guardAge: number;
  sinceUse: number;
  alreadyUsed: boolean;
}): GuardReaction {
  if (!input.grounded) return "standard";
  if (input.style === "shield") return "shield";
  if (!input.ranged) return "standard";
  if (input.style === "absorb") return "absorb";
  if (input.guardAge < 0 || input.guardAge >= SIGNATURE_WINDOW_MS ||
      input.sinceUse < SIGNATURE_REARM_MS || input.alreadyUsed) return "standard";
  if (input.style === "dodge") return "dodge";
  if (input.distance <= CLOSE_GUARD_RANGE) return "standard";
  if (input.style === "staff") return "staff-break";
  if (input.style === "cross" || input.style === "blade") return "blade-break";
  return "standard";
}

export function splitAbsorption(damage: number) {
  const incoming = Math.max(0, damage);
  // Ultra Ego takes slightly more chip than a plain guard in exchange for Ki.
  return { damage: incoming * 0.375, ki: incoming * 0.25 };
}
