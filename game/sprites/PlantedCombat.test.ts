import assert from "node:assert/strict";
import { test } from "node:test";
import { INITIAL_CHARACTERS } from "../data";
import { inPlantedReach, plantedClips, comboContactIndex, comboSlot, comboImplement, strikeProperties, guardReleaseFrame, usesPlantedCombat } from "./PlantedCombat";
import { animIdToSuffix, animKeyToId } from "../systems/AnimKeyMap";
import { readdirSync, readFileSync } from "node:fs";

test("all roster fighters and forms have a three-hit chain with one contact pose and a shared recovery", () => {
  const dir = new URL("../assets/fighter-motion-generated/", import.meta.url);
  const files = readdirSync(dir).filter(name => name.endsWith(".json"));
  for (const {key} of INITIAL_CHARACTERS) assert.ok(usesPlantedCombat(key), key);
  for (const file of [...files, "spiderman.virtual", "batman.virtual", "chapolim.virtual", "custom_999.virtual"]) {
    const key = file.split(".")[0];
    const atlas = file.endsWith(".json") ? JSON.parse(readFileSync(new URL(file, dir), "utf8")) : null;
    const has = (f: string) => atlas ? f in atlas.frames : /^(idle|punch|kick|charge|defend)-/.test(f);
    const clips = plantedClips(key, has, key === "custom_999");
    for (let i = 1; i <= 3; i++) {
      const strike = clips["combo"+i].map(([frame]) => frame);
      assert.equal(strike[0], "idle-0");
      assert.equal(strike.at(-1), "idle-0");
      assert.ok(strike[comboContactIndex].endsWith("-3"));
    }
    for (const frames of Object.values(clips)) for (const [frame, duration] of frames) assert.ok(has(frame) && duration > 0, key + ": " + frame);
    for (const [frame] of clips.defend) assert.equal(clips.guardrecovery[guardReleaseFrame(frame)][0], frame);
  }
  assert.deepEqual([1,2,3,4,5,6].map(comboSlot), [0,1,2,0,1,2]);
});

test("specific weapon and tail strikes load their drawn contact cels", () => {
  for (const [key, expected] of [
    ["cell", ["punch-3","kick-3","combo-3-3"]],
    ["cell_ssj", ["punch-3","kick-3","combo-3-3"]],
    ["leonardo", ["combo-1-3","combo-2-3","combo-3-3"]],
    ["frieren", ["combo-1-3","combo-2-3","combo-3-3"]],
    ["frieren_ssj", ["combo-1-3","combo-2-3","combo-3-3"]],
    ["minipekka", ["combo-1-3","combo-2-3","combo-3-3"]],
    ["minipekka_ssj", ["combo-1-3","combo-2-3","combo-3-3"]],
    ["cyberninja", ["punch-3","combo-2-3","combo-3-3"]],
    ["cyberninja_ssj", ["punch-3","combo-2-3","combo-3-3"]],
    ["chapolim", ["combo-1-3","combo-2-3","combo-3-3"]],
    ["obito_ssj", ["combo-1-3","combo-2-3","combo-3-3"]],
    ["madara_ssj", ["punch-3","kick-3","combo-3-3"]],
    ["itachi_ssj", ["punch-3","punch-3","combo-3-3"]],
  ] as const) {
    const atlas = JSON.parse(readFileSync(new URL(`../assets/fighter-motion-generated/${key}.json`, import.meta.url), "utf8"));
    const clips = plantedClips(key, frame => frame in atlas.frames);
    assert.deepEqual([1,2,3].map(i => clips["combo"+i][comboContactIndex][0]), expected);
  }
  assert.equal(comboImplement("cell",2),"tail");
  assert.equal(comboImplement("frieren",0),"staff");
  assert.equal(comboImplement("custom_999",2,true),"blade");
});

test("a grounded strike hits only in front and within its current reach at contact", () => {
  const reach = strikeProperties("goku",0).reach;
  assert.equal(inPlantedReach(reach, 0, 1, reach), true);
  assert.equal(inPlantedReach(-reach, 0, -1, reach), true);
  assert.equal(inPlantedReach(-reach, 0, 1, reach), false);
  assert.equal(inPlantedReach(reach + 1, 0, 1, reach), false);
  assert.equal(inPlantedReach(30, -69, 1, reach), false);
  assert.ok(strikeProperties("leonardo",2).reach > reach);
});

test("three-strike IDs are appended without shifting older network animations", () => {
  assert.equal(animKeyToId("goku_land"), 21);
  assert.equal(animKeyToId("goku_guardrecovery"), 24);
  for (const phase of ["combo1","combo2","combo3"]) {
    assert.equal(animIdToSuffix(animKeyToId("goku_"+phase)), phase);
  }
});
