export const GOKU_AERIAL_FORMS = ["goku", "goku_ssj", "goku_ui"] as const;
export type GokuAerialForm = (typeof GOKU_AERIAL_FORMS)[number];

/** Texturas PNG dedicadas de Kamehameha aéreo (carregamento plug-and-play quando disponíveis). */
export const GOKU_AERIAL_TEXTURES: Readonly<Record<GokuAerialForm, string>> = {
  goku: "goku-aerial-kamehameha",
  goku_ssj: "goku-ssj-aerial-kamehameha",
  goku_ui: "goku-ui-aerial-kamehameha",
};

/**
 * Quadros dedicados de pernas flexionadas no ar pendentes de geração após o
 * reset de cota do gerador de imagens (gemini-nano-banana-3).
 * Enquanto ausentes, o sistema utiliza automaticamente os quadros oficiais
 * já autorados do Goku (`goku-jump-2`, `launch-0..7`, `goku-fall-0`).
 */
export const GOKU_AERIAL_PENDING_SHEETS: readonly string[] = [
  "game/assets/powers/goku-aerial-kamehameha.png",
  "game/assets/powers/goku-ssj-aerial-kamehameha.png",
  "game/assets/powers/goku-ui-aerial-kamehameha.png",
];

export type GokuAerialCastPhase = "windup" | "release" | "recovery";

export function gokuAerialCastKey(
  form: GokuAerialForm,
  phase: GokuAerialCastPhase,
): string {
  return `${form}_aircast${phase}`;
}

export function gokuFormForLevel(level: number): GokuAerialForm {
  if (level >= 2) return "goku_ui";
  if (level === 1) return "goku_ssj";
  return "goku";
}

export const GOKU_AERIAL_FALLBACK_CLIPS: Readonly<
  Record<GokuAerialCastPhase, readonly (readonly [string, number])[]>
> = {
  windup: [
    ["goku-jump-2", 60],
    ["launch-0", 55],
    ["launch-1", 95],
    ["launch-2", 180],
  ],
  release: [
    ["launch-3", 48],
    ["launch-4", 36],
    ["launch-5", 170],
  ],
  recovery: [
    ["launch-6", 55],
    ["launch-7", 65],
    ["goku-fall-0", 75],
  ],
};

export const GOKU_AERIAL_SHEET_CLIPS: Readonly<
  Record<GokuAerialCastPhase, readonly (readonly [string, number])[]>
> = {
  windup: [
    ["0", 75],
    ["1", 110],
    ["2", 165],
    ["3", 185],
  ],
  release: [
    ["4", 70],
    ["5", 160],
    ["6", 175],
  ],
  recovery: [["7", 175]],
};
