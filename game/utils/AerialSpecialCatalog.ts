export type AerialSpecialMode = "suspend" | "fall_cast" | "air_dash" | "ground_only";

export interface AerialSpecialProfile {
  mode: AerialSpecialMode;
  maxSuspendMs: number;
  gravityScale: number;
  maxFallSpeed: number;
  recoveryMs: number;
  horizontalDriftScale: number;
  allowDuringAscent: boolean;
  allowDuringApex: boolean;
  allowDuringDescent: boolean;
}

type ProfileOverrides = Partial<AerialSpecialProfile> & { mode: AerialSpecialMode };

interface FighterAerialEntry {
  special: ProfileOverrides | ((transformLevel: number) => ProfileOverrides);
  superMove: ProfileOverrides | ((transformLevel: number) => ProfileOverrides);
}

const DEFAULT_BY_MODE: Record<AerialSpecialMode, AerialSpecialProfile> = {
  suspend: {
    mode: "suspend",
    maxSuspendMs: 2600,
    gravityScale: 0,
    maxFallSpeed: 0,
    recoveryMs: 210,
    horizontalDriftScale: 0,
    allowDuringAscent: true,
    allowDuringApex: true,
    allowDuringDescent: true,
  },
  fall_cast: {
    mode: "fall_cast",
    maxSuspendMs: 1200,
    gravityScale: 0.22,
    maxFallSpeed: 280,
    recoveryMs: 160,
    horizontalDriftScale: 0.25,
    allowDuringAscent: true,
    allowDuringApex: true,
    allowDuringDescent: true,
  },
  air_dash: {
    mode: "air_dash",
    maxSuspendMs: 1800,
    gravityScale: 0.12,
    maxFallSpeed: 180,
    recoveryMs: 170,
    horizontalDriftScale: 0,
    allowDuringAscent: true,
    allowDuringApex: true,
    allowDuringDescent: true,
  },
  ground_only: {
    mode: "ground_only",
    maxSuspendMs: 0,
    gravityScale: 1,
    maxFallSpeed: 1350,
    recoveryMs: 0,
    horizontalDriftScale: 0,
    allowDuringAscent: false,
    allowDuringApex: false,
    allowDuringDescent: false,
  },
};

const resolve = (entry: ProfileOverrides): AerialSpecialProfile => ({
  ...DEFAULT_BY_MODE[entry.mode],
  ...entry,
});

/**
 * Classificação explícita de todos os lutadores do elenco usando apenas as
 * habilidades reais já implementadas no jogo.
 * Mini P.E.K.K.A. original permanece estritamente terrestre (`ground_only`).
 */
export const AERIAL_SPECIAL_CATALOG: Readonly<Record<string, FighterAerialEntry>> = {
  goku: {
    special: { mode: "suspend", maxSuspendMs: 2600, recoveryMs: 210 },
    superMove: { mode: "suspend", maxSuspendMs: 3800, recoveryMs: 220 },
  },
  vegeta: {
    special: { mode: "suspend", maxSuspendMs: 2500, recoveryMs: 200 },
    superMove: { mode: "suspend", maxSuspendMs: 3200, recoveryMs: 220 },
  },
  gohan: {
    special: { mode: "suspend", maxSuspendMs: 2500, recoveryMs: 200 },
    superMove: { mode: "suspend", maxSuspendMs: 3200, recoveryMs: 220 },
  },
  piccolo: {
    special: { mode: "suspend", maxSuspendMs: 2600, recoveryMs: 200 },
    superMove: { mode: "suspend", maxSuspendMs: 3200, recoveryMs: 220 },
  },
  cell: {
    special: { mode: "suspend", maxSuspendMs: 2500, recoveryMs: 200 },
    superMove: { mode: "suspend", maxSuspendMs: 2800, recoveryMs: 210 },
  },
  frieren: {
    special: { mode: "suspend", maxSuspendMs: 2600, recoveryMs: 200 },
    superMove: { mode: "suspend", maxSuspendMs: 3400, recoveryMs: 220 },
  },
  madara: {
    special: { mode: "suspend", maxSuspendMs: 2700, recoveryMs: 210 },
    superMove: { mode: "suspend", maxSuspendMs: 3600, recoveryMs: 230 },
  },
  gojo: {
    special: { mode: "suspend", maxSuspendMs: 2600, recoveryMs: 200 },
    superMove: { mode: "suspend", maxSuspendMs: 3200, recoveryMs: 220 },
  },
  static: {
    special: { mode: "suspend", maxSuspendMs: 2400, recoveryMs: 190 },
    superMove: { mode: "suspend", maxSuspendMs: 2800, recoveryMs: 200 },
  },
  thukuna: {
    special: { mode: "suspend", maxSuspendMs: 2400, recoveryMs: 190 },
    superMove: { mode: "ground_only" },
  },
  itachi: {
    special: { mode: "fall_cast", maxSuspendMs: 2000, recoveryMs: 170 },
    superMove: { mode: "ground_only" },
  },
  obito: {
    special: { mode: "air_dash", maxSuspendMs: 1800, recoveryMs: 170 },
    superMove: { mode: "suspend", maxSuspendMs: 3000, recoveryMs: 210 },
  },
  tanjiro: {
    special: { mode: "air_dash", maxSuspendMs: 1700, recoveryMs: 165 },
    superMove: { mode: "air_dash", maxSuspendMs: 2200, recoveryMs: 190 },
  },
  kashimo: {
    special: { mode: "air_dash", maxSuspendMs: 1600, recoveryMs: 165 },
    // Base (Trovão do Bastão Nyoi) finca o bastão no chão -> ground_only;
    // Besta Mítica Âmbar (Narukami) dispara no ar -> suspend.
    superMove: (level) =>
      level > 0
        ? { mode: "suspend", maxSuspendMs: 2900, recoveryMs: 200 }
        : { mode: "ground_only" },
  },
  spiderman: {
    special: { mode: "fall_cast", maxSuspendMs: 1600, recoveryMs: 160 },
    superMove: { mode: "air_dash", maxSuspendMs: 2200, recoveryMs: 180 },
  },
  batman: {
    special: { mode: "fall_cast", maxSuspendMs: 1600, recoveryMs: 160 },
    superMove: { mode: "air_dash", maxSuspendMs: 2200, recoveryMs: 180 },
  },
  ghostrider: {
    special: { mode: "ground_only" },
    superMove: { mode: "ground_only" },
  },
  naruto: {
    special: { mode: "air_dash", maxSuspendMs: 1800, recoveryMs: 170 },
    superMove: { mode: "fall_cast", maxSuspendMs: 2000, gravityScale: 0.1, maxFallSpeed: 130, recoveryMs: 180 },
  },
  cyberninja: {
    special: { mode: "air_dash", maxSuspendMs: 1600, recoveryMs: 165 },
    superMove: { mode: "air_dash", maxSuspendMs: 2100, recoveryMs: 185 },
  },
  leonardo: {
    special: { mode: "air_dash", maxSuspendMs: 1600, recoveryMs: 165 },
    superMove: { mode: "air_dash", maxSuspendMs: 2200, recoveryMs: 185 },
  },
  chapolim: {
    special: { mode: "fall_cast", maxSuspendMs: 1800, recoveryMs: 165 },
    superMove: { mode: "ground_only" },
  },
  luffy: {
    special: (level) =>
      level >= 2
        ? { mode: "suspend", maxSuspendMs: 2600, recoveryMs: 200 }
        : { mode: "fall_cast", maxSuspendMs: 1700, recoveryMs: 165 },
    superMove: (level) =>
      level >= 2
        ? { mode: "suspend", maxSuspendMs: 3200, recoveryMs: 220 }
        : { mode: "ground_only" },
  },
  dio: {
    special: (level) =>
      level === 0
        ? { mode: "fall_cast", maxSuspendMs: 1800, recoveryMs: 165 }
        : { mode: "suspend", maxSuspendMs: 2400, recoveryMs: 190 },
    superMove: (level) =>
      level === 0
        ? { mode: "fall_cast", maxSuspendMs: 2000, recoveryMs: 180 }
        : { mode: "ground_only" },
  },
  jotaro: {
    special: { mode: "fall_cast", maxSuspendMs: 1700, recoveryMs: 165 },
    superMove: { mode: "ground_only" },
  },
  optimus: {
    special: { mode: "fall_cast", maxSuspendMs: 1800, recoveryMs: 170 },
    superMove: { mode: "suspend", maxSuspendMs: 3200, recoveryMs: 210 },
  },
  saitama: {
    special: { mode: "air_dash", maxSuspendMs: 1700, recoveryMs: 170 },
    superMove: { mode: "ground_only" },
  },
  minipekka: {
    special: { mode: "ground_only" },
    superMove: { mode: "ground_only" },
  },
  doom: {
    special: { mode: "suspend", maxSuspendMs: 1850, recoveryMs: 185 },
    superMove: { mode: "ground_only" },
  },
};

export function normalizeAerialFighterKey(rawKey: string | undefined | null): string {
  return (rawKey || "").replace(/_(ssj|ui)$/, "");
}

export function getAerialSpecialProfile(
  fighterKey: string | undefined | null,
  isSuper: boolean,
  transformLevel = 0,
): AerialSpecialProfile {
  const key = normalizeAerialFighterKey(fighterKey);
  const entry = Object.hasOwn(AERIAL_SPECIAL_CATALOG, key)
    ? AERIAL_SPECIAL_CATALOG[key]
    : undefined;
  if (!entry) return DEFAULT_BY_MODE.ground_only;
  const spec = isSuper ? entry.superMove : entry.special;
  return resolve(typeof spec === "function" ? spec(transformLevel) : spec);
}

export function supportsAerialSpecial(
  fighterKey: string | undefined | null,
  isSuper: boolean,
  transformLevel = 0,
): boolean {
  return getAerialSpecialProfile(fighterKey, isSuper, transformLevel).mode !== "ground_only";
}
