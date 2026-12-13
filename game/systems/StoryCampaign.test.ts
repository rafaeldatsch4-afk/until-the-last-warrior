import assert from "node:assert/strict";
import test from "node:test";
import { INITIAL_CHARACTERS } from "../data";
import type { GameState } from "../types";
import { activeStory, preserveLocalArchive } from "../utils/AvailableModes";
import { confirmStoryFighter, createStoryProgress, findStoryFighter, getStoryOpponent, mergeStoryCampaign, newerStoryFighterChoice } from "./StoryCampaign";

const characters = INITIAL_CHARACTERS.map(c => ({ ...c }));
const goku = characters.find(c => c.key === "goku")!;
const leonardo = characters.find(c => c.key === "leonardo")!;
const oldFighter = { ...goku, id: 999, key: "custom_999", name: "Old Workshop fighter" };
const legacy = { ...createStoryProgress(), stage: 8, level: 4, exp: 67,
  statPoints: 5, highestStageReached: 8, totalStoryWins: 7, bossesDefeated: 1, customCharacter: oldFighter };

test("only unlocked stock fighters can be confirmed; original stock rotation stays intact", () => {
  const state = { characters: [...characters, oldFighter], p1CharacterId: 2 } as GameState;
  for (const id of [999, -1, leonardo.id]) assert.equal(confirmStoryFighter(state, id), false);
  assert.equal(state.storyState, undefined);
  assert.equal(getStoryOpponent(state.characters, 1).id, goku.id);
  assert.equal(getStoryOpponent(state.characters, characters.length + 1).id, goku.id);
  assert.equal(confirmStoryFighter(state, goku.id), true);
  assert.equal(state.p1CharacterId, 2);
  assert.equal(state.storyState?.stage, 1);
});

test("switching a legacy campaign hero preserves progress, attributes and stored Workshop art", () => {
  const roster = characters.map(c => c.id === leonardo.id ? { ...c, unlocked: true } : c);
  const state = { characters: roster, storyState: activeStory(legacy) } as GameState;
  assert.equal(findStoryFighter(roster, state.storyState?.fighterId), undefined);
  assert.equal(confirmStoryFighter(state, goku.id), true);
  assert.equal(confirmStoryFighter(state, leonardo.id), true);
  assert.equal(state.storyState?.customCharacter, undefined);
  const saved = preserveLocalArchive({ characters: roster, storyState: state.storyState },
    { characters: [oldFighter], storyState: legacy }, {});
  const { fighterId, fighterSelectedAt, ...progress } = saved.storyState!;
  assert.equal(fighterId, leonardo.id);
  assert.ok(fighterSelectedAt);
  assert.deepEqual(progress, legacy);
  assert.deepEqual(saved.characters.at(-1), oldFighter);
});

test("sync restores the better progress and latest valid hero independently", () => {
  const local = { ...createStoryProgress(), stage: 2, fighterId: goku.id, fighterSelectedAt: 200 };
  const cloud = { ...activeStory(legacy)!, fighterId: 999, fighterSelectedAt: 100 };
  const imported = mergeStoryCampaign(undefined, cloud, characters);
  assert.equal(imported.stage, 8);
  assert.equal(imported.fighterId, undefined);
  const merged = mergeStoryCampaign(local, cloud, characters);
  assert.deepEqual([merged.stage, merged.level, merged.fighterId], [8, 4, goku.id]);
  const unlocked = characters.map(c => c.id === leonardo.id ? { ...c, unlocked: true } : c);
  const switched = { ...cloud, fighterId: leonardo.id, fighterSelectedAt: 300 };
  assert.equal(mergeStoryCampaign(local, switched, unlocked).fighterId, leonardo.id);
  assert.equal(mergeStoryCampaign(local, switched, characters).fighterId, goku.id);
  assert.equal(newerStoryFighterChoice(local, switched).fighterId, leonardo.id);
  assert.equal(mergeStoryCampaign(local, { ...cloud, fighterId: null, fighterSelectedAt: 400 }, unlocked).fighterId, null);
});
