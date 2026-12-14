import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { test } from "node:test";
import { INITIAL_CHARACTERS } from "../data";
import { maxTransformLevel } from "../utils/FighterRules";

const atlasBased = new Set(["batman", "spiderman", "leonardo", "frieren", "chapolim", "optimus", "itachi", "obito", "dio"]);
const generatedFromStock = new Set(["saitama", "jotaro"]);

test("the 11 requested fighters cover 19 stock forms without including Mini P.E.K.K.A.", () => {
  const requested = INITIAL_CHARACTERS.filter(c => atlasBased.has(c.key) || generatedFromStock.has(c.key));
  const levels = (c: typeof INITIAL_CHARACTERS[number]) => c.transformAvailable ? maxTransformLevel(c) + 1 : 1;
  assert.equal(requested.length, 11);
  assert.equal(requested.reduce((sum, c) => sum + levels(c), 0), 19);
  const names = ["", "_ssj", "_ui"];
  const expected = requested.filter(c => atlasBased.has(c.key)).flatMap(c =>
    names.slice(0, levels(c)).map(s => c.key + s + "-hd.json"));
  const actual = readdirSync(new URL("../assets/fighter-illustration/", import.meta.url))
    .filter(path => path.endsWith("-hd.json"));
  assert.equal(expected.length, 16);
  assert.deepEqual(actual.sort(), expected.sort());
});
