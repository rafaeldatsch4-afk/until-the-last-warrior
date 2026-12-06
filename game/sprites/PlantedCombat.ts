type Timing = readonly [number, number, number, number, number, number];
type Move = "punch" | "kick";

const profiles: Record<string, { punch: Timing; kick: Timing; reach: readonly [number, number]; guard: number }> = {
  goku: { punch: [14, 24, 28, 32, 34, 23], kick: [14, 31, 29, 39, 40, 26], reach: [35, 39], guard: 34 },
  cell: { punch: [17, 34, 35, 47, 39, 26], kick: [17, 37, 34, 51, 48, 27], reach: [36, 36], guard: 42 },
  gojo: { punch: [12, 19, 26, 27, 31, 21], kick: [14, 29, 25, 32, 38, 25], reach: [34, 36], guard: 29 },
};

const base = (key: string) => key.replace(/_(ssj|ui)$/, "");
export const usesPlantedCombat = (key: string) => !!profiles[base(key)];

const ready = "idle-0";
type Clip = readonly (readonly [string, number])[];

export function plantedClips(fighter: string): Record<string, Clip> {
  const profile = profiles[base(fighter)];
  if (!profile) return {};
  const strike = (move: Move): Clip => [
    [ready, profile[move][0]],
    ...[1, 2, 3, 4, 5].map(i => [move + "-" + i, profile[move][i]] as const),
    [ready, 8],
  ];
  return {
    closepunch: strike("punch"),
    closekick: strike("kick"),
    defend: [[ready, 10], ["defend-0", profile.guard], ["defend-1", profile.guard], ["defend-2", 30]],
    // Ordered for resuming from whichever pose was reached when releasing.
    guardrecovery: [["defend-2", 16], ["defend-1", 24], ["defend-0", profile.guard], [ready, 12]],
  };
}

export function guardReleaseFrame(frame: string): number {
  return frame === "defend-2" ? 0 : frame === "defend-1" ? 1 : frame === "defend-0" ? 2 : 3;
}

export function plantedReach(fighter: string, move: Move, scale = 3): number {
  const reach = profiles[base(fighter)]?.reach[move === "punch" ? 0 : 1];
  return (reach ?? 35) * Math.abs(scale);
}

export function inPlantedReach(dx: number, dy: number, facing: -1 | 1, reach: number): boolean {
  return dx * facing >= 0 && Math.abs(dx) <= reach && Math.abs(dy) <= 68;
}
