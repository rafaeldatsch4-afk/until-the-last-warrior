import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";
import type { GameState } from "../types";
import { confirmStoryFighter, findStoryFighter } from "../systems/StoryCampaign";
import { AVAILABLE_MODES, enforceAvailableModes, preserveLocalArchive } from "./AvailableModes";

const archived = { id: 999, key: "custom_999", name: "Fixture antiga", customData: { gi1: 0x123456 } };
const roster = [{ id: 0, key: "goku", unlocked: true }, { id: 1, key: "vegeta", unlocked: true }];
const story = { level: 3, exp: 40, stage: 5, statPoints: 2, customCharacter: archived,
  stats: { attack: 12, defense: 10, ki: 11, speed: 10, health: 100 } };

test("retired fighters and selections leave runtime without touching fixtures", () => {
  const state = { characters: [...roster, archived], p1CharacterId: 999, p2CharacterId: 999,
    selectedCharacterId: 999, tournamentPlayerCharId: 999, gameMode: "story", storyState: story } as unknown as GameState;
  enforceAvailableModes(state);
  assert.deepEqual(state.characters, roster);
  assert.deepEqual([state.p1CharacterId, state.p2CharacterId, state.selectedCharacterId, state.tournamentPlayerCharId], [0,1,0,0]);
  assert.equal(state.gameMode, AVAILABLE_MODES.story ? "story" : "single");
  assert.equal(state.storyState?.customCharacter, undefined);
  assert.equal(story.customCharacter, archived);
});

test("normal local saves preserve Workshop data and the inactive selection", () => {
  const initial = { characters: roster, p1CharacterId: 0, p2CharacterId: 1,
    gameMode: AVAILABLE_MODES.story ? "story" : "single" };
  const old = { characters: [archived], p1CharacterId: 999, p2CharacterId: 999,
    storyState: story as unknown as GameState["storyState"], gameMode: "story" };
  const next = preserveLocalArchive({ ...initial, coins: 13, storyState: AVAILABLE_MODES.story
    ? { ...old.storyState, customCharacter: undefined } : undefined }, old, initial);
  assert.deepEqual(next.characters, [...roster, archived]);
  assert.deepEqual(next.storyState, story);
  assert.equal(next.gameMode, "story");
  assert.deepEqual([next.p1CharacterId, next.p2CharacterId], [999,999]);
  assert.equal(next.coins, 13);
});

test("login projection and subsequent cloud save preserve archived records on the account", async () => {
  const code = await build({ entryPoints: ["game/systems/CloudSave.ts"], bundle: true, format: "esm", write: false,
    plugins: [{ name: "mock-account-store", setup(b) {
      b.onResolve({ filter: /^(firebase\/firestore|.*\/firebase\/init)$/ },
        args => ({ path: args.path === "firebase/firestore" ? "api" : "init", namespace: "fixture" }));
      b.onLoad({ filter: /.*/, namespace: "fixture" }, args => ({ contents: args.path === "init"
        ? "export const db={},auth={currentUser:{uid:'fixture'}};"
        : `export const doc=(_,...path)=>path.join('/');
          export const serverTimestamp=()=>0;
          export const getDoc=async()=>({exists:()=>true,data:()=>globalThis.cloudFixture.previous});
          export const setDoc=async(...args)=>globalThis.cloudFixture.writes.push(args);
          export const runTransaction=async(_,cb)=>cb({get:getDoc,set:(...args)=>globalThis.cloudFixture.writes.push(args)});` }));
    } }] });
  const cloud = await import("data:text/javascript;base64," + Buffer.from(code.outputFiles[0].text).toString("base64"));
  const context = globalThis as unknown as {
    window?: unknown; cloudFixture?: { previous: unknown; writes: [string, any, unknown][] };
  };
  const previous = { coins: 700, storyState: story, characters: [archived, { id: 1, unlocked: true }] };
  const stored = JSON.stringify(previous);
  const state = { coins: 500, characters: roster.map(c => ({ ...c, unlocked: c.id === 0 })), gameMode: "training",
    p1CharacterId: 999, p2CharacterId: 1 };
  context.cloudFixture = { previous, writes: [] };
  context.window = { UTLW: { state, save: () => {} }, dispatchEvent: () => true };
  try {
    const read = await cloud.loadFromCloud("fixture");
    assert.equal(cloud.mergeCloudSaveIntoLocal(read), true);
    assert.equal(state.coins, 700);
    assert.equal(state.gameMode, "training");
    assert.equal(state.p1CharacterId, 0);
    assert.deepEqual(state.characters, roster);
    const game = state as unknown as GameState;
    assert.equal(game.storyState?.customCharacter, undefined);
    assert.equal(game.storyState?.stage, 5);
    assert.equal(findStoryFighter(game.characters, game.storyState?.fighterId), undefined);
    assert.equal(confirmStoryFighter(game, 1), true);
    context.cloudFixture.previous = { ...previous, storyState: { ...story, stage: 7 } };
    await cloud.syncStorySelection(game.storyState);
    const [choicePath, choicePayload] = context.cloudFixture.writes[0];
    assert.equal(choicePath, "users/fixture/save/progress");
    assert.equal(choicePayload.characters, undefined);
    assert.equal(choicePayload.coins, undefined);
    assert.equal(choicePayload.storyState.fighterId, 1);
    assert.equal(choicePayload.storyState.stage, 7);
    await cloud.saveToCloud("fixture", state);
    const [path,payload,opts] = context.cloudFixture.writes[1];
    assert.equal(path, "users/fixture/save/progress");
    assert.deepEqual(payload.characters, [...roster, archived]);
    assert.equal(payload.storyState?.customCharacter, undefined);
    assert.equal(payload.storyState?.fighterId, 1);
    assert.equal(payload.storyState?.stage, 7);
    assert.deepEqual({ ...story, ...payload.storyState }.customCharacter, archived);
    assert.deepEqual(opts, { merge: true });
    assert.equal(JSON.stringify(previous), stored);
  } finally {
    delete context.window;
    delete context.cloudFixture;
  }
});
