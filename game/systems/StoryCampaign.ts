import type { GameState } from "../types";
import { isWorkshopCharacter } from "../utils/AvailableModes";

export type StoryState = NonNullable<GameState["storyState"]>;
export type StorySelectionSource = "mode" | "hub";

export function createStoryProgress(): StoryState {
  return {
    level: 0, exp: 0, statPoints: 0, stage: 1,
    stats: { attack: 10, defense: 10, ki: 10, speed: 10, health: 100 },
  };
}

export function findStoryFighter(characters: GameState["characters"], id: unknown) {
  return characters.find(c => c.id === id && c.unlocked && !isWorkshopCharacter(c));
}

export function confirmStoryFighter(state: GameState, id: number) {
  if (!findStoryFighter(state.characters, id)) return false;
  state.storyState ??= createStoryProgress();
  state.storyState.fighterId = id;
  state.storyState.fighterSelectedAt = Math.max(Date.now(), (state.storyState.fighterSelectedAt ?? 0) + 1);
  return true;
}

export function getStoryOpponent(characters: GameState["characters"], stage: number) {
  const roster = characters.filter(c => !isWorkshopCharacter(c));
  return roster[Math.max(0, (stage - 1) % roster.length)];
}

export function storyFighterChoice(story?: StoryState) {
  return { fighterId: story?.fighterId, fighterSelectedAt: story?.fighterSelectedAt };
}

export function newerStoryFighterChoice(local?: StoryState, cloud?: StoryState) {
  const localChoice = storyFighterChoice(local);
  const cloudChoice = storyFighterChoice(cloud);
  const hasChoice = (choice: ReturnType<typeof storyFighterChoice>) =>
    choice.fighterId === null
      ? typeof choice.fighterSelectedAt === "number"
      : Number.isInteger(choice.fighterId) && choice.fighterId !== 999;
  if (!hasChoice(cloudChoice)) return hasChoice(localChoice) ? localChoice : storyFighterChoice();
  if (!hasChoice(localChoice)) return cloudChoice;
  return (cloudChoice.fighterSelectedAt ?? 0) > (localChoice.fighterSelectedAt ?? 0) ? cloudChoice : localChoice;
}

function compareStoryProgress(left: StoryState, right: StoryState) {
  return ((left.stage || 1) - (right.stage || 1))
    || ((left.level || 0) - (right.level || 0))
    || ((left.exp || 0) - (right.exp || 0));
}

export function mergeStoryCampaign(local: StoryState | undefined, cloud: StoryState, characters: GameState["characters"]) {
  const useCloud = !local || compareStoryProgress(cloud, local) >= 0;
  const usable = (story?: StoryState) => {
    if (!story || story.fighterId === null || findStoryFighter(characters, story.fighterId)) return story;
    return undefined;
  };
  const progress = useCloud ? { ...local, ...cloud, stats: cloud.stats ?? local?.stats } : local;
  return { ...progress, ...newerStoryFighterChoice(usable(local), usable(cloud)) };
}

export function storyForCloudSave(local: StoryState, cloud?: StoryState) {
  const choice = newerStoryFighterChoice(local, cloud);
  const reset = local.fighterId === null && local.fighterSelectedAt !== undefined
    && choice.fighterSelectedAt === local.fighterSelectedAt;
  const progress = !reset && cloud && compareStoryProgress(cloud, local) > 0 ? cloud : local;
  return { ...progress, ...choice };
}
