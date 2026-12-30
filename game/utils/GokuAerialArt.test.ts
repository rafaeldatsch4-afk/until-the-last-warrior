import assert from "node:assert/strict";
import { test } from "node:test";
import { animIdToSuffix, animKeyToId } from "../systems/AnimKeyMap";
import {
  GOKU_AERIAL_FALLBACK_CLIPS,
  GOKU_AERIAL_FORMS,
  GOKU_AERIAL_PENDING_SHEETS,
  GOKU_AERIAL_SHEET_FRAMES,
  GOKU_AERIAL_SOCKETS,
  GOKU_AERIAL_TEXTURES,
  getGokuAerialSocket,
  gokuAerialCastKey,
  gokuFormForLevel,
} from "./GokuAerialArt";

test("maps Goku transform levels to aerial form keys and cast clip keys", () => {
  assert.deepEqual([...GOKU_AERIAL_FORMS], ["goku", "goku_ssj", "goku_ui"]);
  assert.equal(gokuFormForLevel(0), "goku");
  assert.equal(gokuFormForLevel(1), "goku_ssj");
  assert.equal(gokuFormForLevel(2), "goku_ui");
  assert.equal(gokuAerialCastKey("goku", "windup"), "goku_aircastwindup");
  assert.equal(gokuAerialCastKey("goku_ssj", "release"), "goku_ssj_aircastrelease");
  assert.equal(gokuAerialCastKey("goku_ui", "recovery"), "goku_ui_aircastrecovery");
  assert.equal(GOKU_AERIAL_TEXTURES.goku, "goku-aerial-kamehameha");
  assert.equal(GOKU_AERIAL_TEXTURES.goku_ssj, "goku-ssj-aerial-kamehameha");
  assert.equal(GOKU_AERIAL_TEXTURES.goku_ui, "goku-ui-aerial-kamehameha");
  assert.equal(GOKU_AERIAL_PENDING_SHEETS.length, 0);
});

test("exposes measured palm sockets for all 3 aerial sheets and 8 frames", () => {
  for (const form of GOKU_AERIAL_FORMS) {
    const tex = GOKU_AERIAL_TEXTURES[form];
    for (const f of GOKU_AERIAL_SHEET_FRAMES) {
      const sock = getGokuAerialSocket(tex, f);
      assert.ok(sock, `missing socket for ${tex}#${f}`);
      assert.deepEqual(sock, GOKU_AERIAL_SOCKETS[form][f]);
      assert.ok(sock[0] > 60 && sock[0] < 140);
      assert.ok(sock[1] > 60 && sock[1] < 110);
    }
  }
  assert.equal(getGokuAerialSocket("fighter-motion:goku", "5"), undefined);
});

test("defines authored fallback sequences for all cast phases", () => {
  assert.ok(GOKU_AERIAL_FALLBACK_CLIPS.windup.length >= 3);
  assert.ok(GOKU_AERIAL_FALLBACK_CLIPS.release.length >= 2);
  assert.ok(GOKU_AERIAL_FALLBACK_CLIPS.recovery.length >= 2);
  assert.equal(GOKU_AERIAL_FALLBACK_CLIPS.windup[0][0], "goku-jump-2");
  assert.ok(GOKU_AERIAL_FALLBACK_CLIPS.release.some(([f]) => f === "launch-5"));
});

test("preserves AnimKeyMap indices 0..31 and appends aircast* at 32..34", () => {
  assert.equal(animKeyToId("goku_idle"), 0);
  assert.equal(animKeyToId("goku_castwindup"), 14);
  assert.equal(animKeyToId("goku_castrelease"), 15);
  assert.equal(animKeyToId("goku_castrecovery"), 16);
  assert.equal(animKeyToId("goku_brake"), 31);
  assert.equal(animIdToSuffix(31), "brake");

  assert.equal(animKeyToId("goku_aircastwindup"), 32);
  assert.equal(animKeyToId("goku_aircastrelease"), 33);
  assert.equal(animKeyToId("goku_aircastrecovery"), 34);
  assert.equal(animIdToSuffix(32), "aircastwindup");
  assert.equal(animIdToSuffix(33), "aircastrelease");
  assert.equal(animIdToSuffix(34), "aircastrecovery");
});
