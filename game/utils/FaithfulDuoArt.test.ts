import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import sharp from "sharp";

const requiredCombat = ["idle-0","punch-1","punch-3","punch-4","kick-2","kick-4","charge-3","defend-2","dash-2","jump-2","fall-2","land-2","hit-2","launch-5","special-3","transform-3","ki-2"];

for (const form of ["batman", "batman_ssj", "spiderman", "spiderman_ssj", "chapolim"]) {
  test(form + " ships native 192×128 fighter-motion combat and crossing-walk cels", async () => {
    const base = "../assets/fighter-motion-generated/" + form;
    const atlas = JSON.parse((await readFile(new URL(base + ".json", import.meta.url))).toString("utf-8"));
    const image = await sharp(await readFile(new URL(base + ".png", import.meta.url))).metadata();
    assert.equal(image.hasAlpha, true);
    assert.ok(image.width! <= 2048 && image.height! <= 2048);
    const keys = (form === "chapolim" ? requiredCombat.filter(k => k !== "transform-3") : requiredCombat)
      .concat(Array.from({ length: 48 }, (_, i) => "stride-" + i));
    for (const logical of keys) {
      const cel = atlas.frames[logical];
      assert.ok(cel, `${form} missing ${logical}`);
      assert.deepEqual(cel.sourceSize, { w: 192, h: 128 });
    }
    assert.equal(atlas.contactGait?.contacts?.length, 48);
  });
}
