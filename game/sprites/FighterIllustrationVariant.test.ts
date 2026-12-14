import assert from "node:assert/strict";
import { test } from "node:test";
import { illustrationVariantKey } from "./FighterIllustrationVariant";

const atlas = {
  variants: { "launch-5": "beam", "castrelease:3:launch-5": "normal-contact", "idle-0": "idle" },
  superVariants: { "launch-5": "super", "castrelease:3:launch-5": "super-contact" },
};
test("optional special-move cels use the existing logical/action keys", () => {
  assert.deepEqual(illustrationVariantKey(atlas, "launch-5", "castrelease:3:launch-5", true),
    { key: "castrelease:3:launch-5", frame: "super-contact" });
  assert.deepEqual(illustrationVariantKey(atlas, "launch-5", "castrelease:3:launch-5", false),
    { key: "castrelease:3:launch-5", frame: "normal-contact" });
});
test("missing super artwork falls back without altering the existing shape", () => {
  assert.equal(illustrationVariantKey(atlas, "idle-0", undefined, true).frame, "idle");
  assert.equal(illustrationVariantKey({variants: atlas.variants}, "launch-5", undefined, true).frame, "beam");
});
