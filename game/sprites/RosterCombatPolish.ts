/** The V7.23 review does not affect other fighters or their approved artwork. */
const reviewed = new Set([
  "batman", "spiderman", "leonardo", "frieren", "chapolim", "optimus",
  "saitama", "dio", "itachi", "obito", "jotaro", "tanjiro", "kashimo", "ghostrider", "doom",
]);
export const hasRosterCombatPolish = (fighter: string) => reviewed.has(fighter);

export function attackSide(x: number, targetX: number, current: 1 | -1): 1 | -1 {
  return targetX === x ? current : targetX > x ? 1 : -1;
}

type Point = readonly [number, number];
/** Fixed landmarks on the reviewed cels (untrimmed 192×128 coordinates). */
export const ROSTER_LANDMARKS: Readonly<Record<string, Readonly<Record<string, Point>>>> = {
  frieren: { "punch-3": [108, 73], "punch-4": [108, 73], "launch-5": [115, 78] },
  frieren_ssj: { "punch-3": [115, 74], "punch-4": [117, 76], "launch-5": [115, 74] },
  optimus_ssj: { "punch-3": [126, 105], "punch-4": [126, 105] },
  dio: { "punch-3": [132, 76] },
  dio_ssj: { "punch-3": [106, 51] },
  saitama: { "head": [94, 69] },
  obito: { "kamui": [101, 76] },
  obito_ssj: { "kamui": [99, 72] },
};
