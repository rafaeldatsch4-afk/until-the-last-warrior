type Strike = "punch" | "kick" | "power";
type Trio<T> = readonly [T, T, T];
type Phase = readonly [string, number];
type Clip = readonly Phase[];
type Implement = "blade" | "staff" | "hammer" | "tail";
type Profile = {
  styles: Trio<Strike>; damage: Trio<number>; rhythm: Trio<number>;
  windup: number; recovery: number; guard: number; reach: Trio<number>; ki?: Trio<number>;
};

function fighter(styles: Trio<Strike>, damage: Trio<number>, rhythm: Trio<number>, windup: number,
  recovery: number, guard: number, reach: Trio<number>, ki?: Trio<number>): Profile {
  return { styles, damage, rhythm, windup, recovery, guard, reach, ki };
}

// Rhythm is authored per fighter and per place in the string. Light blows
// retract quickly; the finisher develops and closes out the motion.
const profiles: Record<string, Profile> = {
  goku:       fighter(["punch","kick","power"], [10,10,20], [30,37,46], 27,34,34,[35,39,37],[5,5,5]),
  vegeta:     fighter(["punch","power","kick"], [10,10,20], [25,28,41], 23,29,31,[35,36,40],[4,4,8]),
  gohan:      fighter(["kick","punch","power"], [12,12,20], [32,31,49], 28,34,34,[38,35,39]),
  piccolo:    fighter(["punch","power","kick"], [10,10,18], [32,40,42], 29,37,38,[37,38,40]),
  madara:     fighter(["punch","kick","power"], [12,12,24], [40,38,57], 35,44,42,[36,38,39]),
  cell:       fighter(["punch","kick","power"], [12,12,22], [45,48,53], 33,41,42,[36,36,45]),
  leonardo:   fighter(["punch","power","kick"], [12,12,20], [35,37,50], 28,36,33,[51,56,53]),
  frieren:    fighter(["punch","power","kick"], [8,8,15], [38,47,53], 34,40,39,[43,46,49]),
  optimus:    fighter(["punch","power","kick"], [15,15,25], [43,49,58], 37,47,46,[38,40,45]),
  minipekka:  fighter(["punch","power","kick"], [15,15,30], [38,48,59], 34,43,41,[43,46,48]),
  cyberninja: fighter(["punch","power","kick"], [12,12,22], [24,30,39], 23,30,32,[44,46,47]),
  chapolim:   fighter(["punch","power","kick"], [15,15,25], [31,39,53], 30,37,36,[40,44,46],[5,5,6]),
  naruto:     fighter(["punch","kick","power"], [12,12,20], [26,32,42], 22,31,30,[34,39,36]),
  batman:     fighter(["punch","kick","power"], [10,10,18], [31,42,46], 27,35,37,[35,40,39]),
  thukuna:    fighter(["punch","kick","power"], [12,12,30], [28,35,51], 25,37,34,[36,39,40]),
  gojo:       fighter(["punch","kick","power"], [12,12,22], [24,29,42], 22,30,29,[34,36,38]),
  obito:      fighter(["kick","punch","power"], [12,12,22], [36,40,50], 32,39,39,[38,36,39]),
  itachi:     fighter(["punch","power","kick"], [12,12,22], [30,40,49], 28,38,36,[35,38,40]),
  luffy:      fighter(["punch","kick","power"], [10,11,19], [29,37,48], 25,34,33,[63,58,70]),
  dio:        fighter(["punch","punch","power"], [12,12,21], [33,35,52], 26,38,38,[38,38,42]),
  jotaro:     fighter(["punch","power","kick"], [15,15,25], [36,29,50], 24,38,41,[38,38,40]),
  spiderman:  fighter(["kick","punch","power"], [12,12,24], [27,29,43], 22,29,30,[39,35,40]),
  saitama:    fighter(["punch","power","kick"], [18,18,35], [24,39,55], 25,43,34,[37,40,42]),
  static:     fighter(["punch","kick","power"], [10,10,45], [28,33,47], 24,35,33,[35,39,40]),
  tanjiro:    fighter(["punch","power","kick"], [12,12,22], [38,42,54], 29,39,32,[51,53,56],[5,5,6]),
  kashimo:    fighter(["punch","kick","power"], [12,13,22], [32,36,48], 25,35,31,[52,54,57],[5,5,6]),
  ghostrider: fighter(["punch","punch","kick"], [13,14,24], [32,35,50], 26,36,33,[50,52,58],[5,5,6]),
  doom:       fighter(["punch","punch","power"], [14,16,22], [32,34,48], 26,36,34,[52,54,58],[5,5,6]),
  custom_999: fighter(["punch","kick","power"], [10,10,20], [30,37,46], 27,34,34,[35,39,37]),
};

const base = (key: string) => key.replace(/_(ssj|ui)$/, "");
const profileFor = (key: string) => Object.hasOwn(profiles, base(key)) ? profiles[base(key)] : profiles.custom_999;
export const usesPlantedCombat = (key: string) => Object.hasOwn(profiles, base(key));
export const comboSlot = (count: number): 0 | 1 | 2 => Math.max(0, count - 1) % 3 as 0 | 1 | 2;
export const comboContactIndex = 3;

const ready = "idle-0";
const mid = (kind: "punch" | "kick") => Array.from({length: 5}, (_, i) => kind + "-" + (i + 1));
const gestures: Record<Strike, readonly string[]> = {
  punch: mid("punch"),
  kick: mid("kick"),
  power: ["charge-1", "punch-2", "punch-3", "punch-4", "punch-5"],
};

export function plantedClips(fighterKey: string, has: (frame: string) => boolean, equippedSword = false): Record<string, Clip> {
  if (!usesPlantedCombat(fighterKey)) return {};
  const p = profileFor(fighterKey);
  const clips: Record<string, Clip> = {};
  p.styles.forEach((style, i) => {
    const handMade = Array.from({ length: 5 }, (_, n) => `combo-${i+1}-${n+1}`);
    // Wardrobe swords are drawn on the original attack/guard sheet. Use
    // those composed frames rather than painting a second weapon over it.
    const sword: readonly string[][] = [mid("punch"), ["punch-1","punch-2","punch-3","punch-4","punch-5"],
      ["defend-1","punch-2","punch-3","punch-4","defend-0"]];
    const frames = handMade.every(has) ? handMade
      : equippedSword ? sword[i] : base(fighterKey) === "batman" && i === 2
        ? ["defend-0","punch-2","punch-3","punch-4","punch-3"]
        : base(fighterKey) === "spiderman" && i === 2
          // Use the existing shoulder draw-back instead of flashing a KI
          // charge cel between the jab and the extended finisher.
          ? ["punch-1","punch-2","punch-3","punch-4","punch-5"]
          : gestures[style];
    const beat = p.rhythm[i];
    const timings = [p.windup - 3 + 3*i, p.windup + (i === 2 ? 7 : 0), beat, p.recovery + (i === 2 ? 9 : 0), p.recovery - 6];
    clips["combo" + (i+1)] = [[ready, 10], ...frames.map((f, n) => [f, timings[n]] as const), [ready, 8]];
  });
  clips.defend = [[ready, 10], ["defend-0", p.guard], ["defend-1", p.guard], ["defend-2", 30]];
  clips.guardrecovery = [["defend-2", 16], ["defend-1", 24], ["defend-0", p.guard], [ready, 12]];
  return clips;
}

export function guardReleaseFrame(frame: string): number {
  return frame === "defend-2" ? 0 : frame === "defend-1" ? 1 : frame === "defend-0" ? 2 : 3;
}

export function comboImplement(fighter: string, slot: 0 | 1 | 2, equippedSword = false): Implement | undefined {
  const key = base(fighter);
  if (equippedSword || ["leonardo", "minipekka", "tanjiro"].includes(key) || (key === "cyberninja" && slot > 0)) return "blade";
  if (key === "frieren" || (key === "obito" && fighter !== key) || (key === "kashimo" && fighter === key)) return "staff";
  if (key === "chapolim" && slot > 0) return "hammer";
  if (key === "cell" && slot === 2) return "tail";
  if (["madara","itachi"].includes(key) && fighter !== key && slot === 2) return "blade";
}

// The new poses keep the root fixed. These horizontal reaches follow
// the impact drawing (art tip relative to x=96, plus body contact padding).
const authoredReach: Record<string, Trio<number>> = {
  luffy: [49,54,49], // drawn knuckles / sandal + five art pixels of contact
  frieren: [50,48,49], frieren_ssj: [56,54,55], obito_ssj: [59,57,58],
  minipekka: [47,45,48], minipekka_ssj: [62,60,62],
  cyberninja: [35,55,57], cyberninja_ssj: [35,63,65],
  chapolim: [44,52,56], madara_ssj: [47,51,73], itachi_ssj: [49,52,75],
  tanjiro: [50,52,54], tanjiro_ssj: [53,55,58],
  kashimo: [52,54,57], kashimo_ssj: [48,51,56],
  ghostrider: [44,46,52], ghostrider_ssj: [46,48,54],
  doom: [46,48,54], doom_ssj: [46,48,54],
  spiderman: [44,46,50], spiderman_ssj: [48,50,56],
  batman: [46,48,52], batman_ssj: [48,50,56],
};

export function strikeProperties(fighter: string, slot: 0 | 1 | 2, scale = 3, equippedSword = false) {
  const profile = profileFor(fighter);
  const implement = comboImplement(fighter, slot, equippedSword);
  const nominal = equippedSword ? 45 : authoredReach[fighter]?.[slot] ?? profile.reach[slot];
  return { reach: nominal * Math.abs(scale), damage: profile.damage[slot], ki: profile.ki?.[slot] ?? 0, implement, style: equippedSword ? "punch" as const : profile.styles[slot] };
}

export function inPlantedReach(dx: number, dy: number, facing: -1 | 1, reach: number): boolean {
  return dx * facing >= 0 && Math.abs(dx) <= reach && Math.abs(dy) <= 68;
}
