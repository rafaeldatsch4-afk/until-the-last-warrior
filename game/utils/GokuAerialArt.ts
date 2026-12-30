export const GOKU_AERIAL_FORMS = ["goku", "goku_ssj", "goku_ui"] as const;
export type GokuAerialForm = (typeof GOKU_AERIAL_FORMS)[number];

/** Texturas PNG dedicadas de Kamehameha aéreo (768×256, 8 quadros de 192×128). */
export const GOKU_AERIAL_TEXTURES: Readonly<Record<GokuAerialForm, string>> = {
  goku: "goku-aerial-kamehameha",
  goku_ssj: "goku-ssj-aerial-kamehameha",
  goku_ui: "goku-ui-aerial-kamehameha",
};

export const GOKU_AERIAL_SHEET_FRAMES = ["0", "1", "2", "3", "4", "5", "6", "7"] as const;

/**
 * Todas as 3 folhas PNG dedicadas de Kamehameha aéreo estão geradas e integradas
 * em `game/assets/powers/`. Mantido vazio para compatibilidade de testes/docs.
 */
export const GOKU_AERIAL_PENDING_SHEETS: readonly string[] = [];

/**
 * Pontos exatos de emissão entre as palmas (coordenadas lógicas 192×128,
 * personagem olhando para a direita) medidos via `scripts/pack-goku-aerial.py`
 * e verificados visualmente na folha de contato com retículo.
 */
export const GOKU_AERIAL_SOCKETS: Readonly<
  Record<GokuAerialForm, Readonly<Record<string, readonly [number, number]>>>
> = {
  goku: {
    "0": [98, 83],
    "1": [85, 84],
    "2": [85, 86],
    "3": [85, 87],
    "4": [120, 84],
    "5": [116, 81],
    "6": [116, 81],
    "7": [101, 84],
  },
  goku_ssj: {
    "0": [98, 83],
    "1": [85, 83],
    "2": [84, 85],
    "3": [84, 85],
    "4": [120, 84],
    "5": [116, 80],
    "6": [115, 80],
    "7": [102, 83],
  },
  goku_ui: {
    "0": [98, 83],
    "1": [85, 83],
    "2": [84, 85],
    "3": [84, 85],
    "4": [121, 84],
    "5": [116, 80],
    "6": [116, 80],
    "7": [101, 83],
  },
};

export function getGokuAerialSocket(
  textureKey: string,
  frameName: string | number,
): readonly [number, number] | undefined {
  for (const form of GOKU_AERIAL_FORMS) {
    if (GOKU_AERIAL_TEXTURES[form] === textureKey) {
      return GOKU_AERIAL_SOCKETS[form][String(frameName)];
    }
  }
  return undefined;
}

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
