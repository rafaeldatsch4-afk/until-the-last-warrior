import assert from "node:assert/strict";
import { test } from "node:test";
import { inPlantedReach, plantedClips, plantedReach, guardReleaseFrame, usesPlantedCombat } from "./PlantedCombat";
import { animIdToSuffix, animKeyToId } from "../systems/AnimKeyMap";
import { readFileSync } from "node:fs";

test("grounded attacks show preparation, contact once and return to the same ready drawing", () => {
  const dir = new URL("../assets/fighter-motion-generated/", import.meta.url);
  for (const fighter of ["goku", "goku_ssj", "goku_ui", "cell", "cell_ssj", "gojo", "gojo_ssj"]) {
    assert.ok(usesPlantedCombat(fighter));
    const clips = plantedClips(fighter);
    const atlas = JSON.parse(readFileSync(new URL(fighter + ".json", dir), "utf8"));
    for (const move of ["punch","kick"]) {
      const strike = clips["close" + move].map(([frame]) => frame);
      assert.deepEqual(strike, ["idle-0", move+"-1", move+"-2", move+"-3", move+"-4", move+"-5", "idle-0"]);
    }
    for (const frames of Object.values(clips)) for (const [frame] of frames) assert.ok(frame in atlas.frames, fighter + ": " + frame);
    for (const [frame] of clips.defend) assert.equal(clips.guardrecovery[guardReleaseFrame(frame)][0], frame);
  }
  assert.notDeepEqual(plantedClips("gojo").closepunch, plantedClips("cell").closepunch);
  assert.deepEqual(plantedClips("vegeta"), {});
});

test("a grounded strike hits only in front and within its own reach at contact", () => {
  const punch = plantedReach("goku", "punch");
  assert.equal(inPlantedReach(punch, 0, 1, punch), true);
  assert.equal(inPlantedReach(-punch, 0, -1, punch), true);
  assert.equal(inPlantedReach(-punch, 0, 1, punch), false);
  assert.equal(inPlantedReach(punch + 1, 0, 1, punch), false);
  assert.equal(inPlantedReach(30, -69, 1, punch), false);
  assert.ok(plantedReach("goku", "kick") > punch);
});

test("new motion IDs do not shift the existing network mapping", () => {
  assert.equal(animKeyToId("goku_land"), 21);
  for (const phase of ["closepunch", "closekick", "guardrecovery"]) {
    assert.equal(animIdToSuffix(animKeyToId("goku_"+phase)), phase);
  }
});
