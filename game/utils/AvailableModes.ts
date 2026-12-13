import type { GameState } from "../types";

/** The Workshop stays archived independently of the roster-based campaign. */
export const AVAILABLE_MODES = Object.freeze({ workshop: false, story: true });

type SavedCharacter = { id?: number; key?: string };
type SavedGame = {
  characters?: SavedCharacter[];
  storyState?: GameState["storyState"];
  gameMode?: string;
  p1CharacterId?: number;
  p2CharacterId?: number;
};

export function isWorkshopCharacter(character: SavedCharacter | null | undefined): boolean {
  return character?.id === 999 || character?.key === "custom_999";
}

export function activeStory(story: GameState["storyState"]): GameState["storyState"] {
  if (!AVAILABLE_MODES.story || !story) return undefined;
  if (AVAILABLE_MODES.workshop) return story;
  const { customCharacter: _archived, ...active } = story;
  return active;
}

export function enforceAvailableModes(state: GameState) {
  if (!AVAILABLE_MODES.story) {
    if (state.gameMode === "story") state.gameMode = "single";
    if (state.storyState) state.storyState = undefined;
  }
  if (AVAILABLE_MODES.workshop) return;
  if (state.characters.some(isWorkshopCharacter)) state.characters = state.characters.filter(c => !isWorkshopCharacter(c));
  const first = state.characters.find(c => c.unlocked)?.id ?? 0;
  const second = state.characters.find(c => c.unlocked && c.id !== first)?.id ?? first;
  if (state.p1CharacterId === 999) state.p1CharacterId = first;
  if (state.p2CharacterId === 999) state.p2CharacterId = second;
  if (state.selectedCharacterId === 999) state.selectedCharacterId = first;
  if (state.tournamentPlayerCharId === 999) state.tournamentPlayerCharId = first;
  if (state.storyState?.customCharacter) state.storyState = activeStory(state.storyState);
}

/** Stock unlocks can still be saved. Preserve retired records already in that store. */
export function preserveWorkshopRecords(incoming: SavedCharacter[], previous?: SavedCharacter[]) {
  if (AVAILABLE_MODES.workshop) return incoming;
  return [...incoming.filter(c => !isWorkshopCharacter(c)), ...(previous ?? []).filter(isWorkshopCharacter)];
}

export function preserveLocalArchive<T extends SavedGame>(incoming: T, previous: SavedGame, initial: SavedGame): T {
  if (!AVAILABLE_MODES.workshop && incoming.characters) {
    incoming.characters = preserveWorkshopRecords(incoming.characters, previous.characters);
    if (previous.p1CharacterId === 999 && incoming.p1CharacterId === initial.p1CharacterId) incoming.p1CharacterId = 999;
    if (previous.p2CharacterId === 999 && incoming.p2CharacterId === initial.p2CharacterId) incoming.p2CharacterId = 999;
  }
  if (!AVAILABLE_MODES.story) {
    incoming.storyState = previous.storyState;
    if (previous.gameMode === "story" && incoming.gameMode === initial.gameMode) incoming.gameMode = "story";
  } else if (!AVAILABLE_MODES.workshop && incoming.storyState && previous.storyState) {
    const { customCharacter, fighterId } = previous.storyState;
    if (customCharacter) incoming.storyState = { ...incoming.storyState, customCharacter };
    if (incoming.storyState.fighterId === undefined && fighterId !== undefined) {
      incoming.storyState = { ...incoming.storyState, fighterId };
    }
  }
  return incoming;
}
