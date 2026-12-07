import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { CHARGE_STYLES, kiChargeProfile, kiChargeRecoveryIndex } from "./KiChargeProfiles";
import { INITIAL_CHARACTERS } from "../data";

test("the roster and the Oficina have explicitly authored charge profiles", () => {
  const keys = INITIAL_CHARACTERS.map(c => c.key);
  assert.equal(new Set(keys).size, keys.length, "unique roster keys");
  for (const k of [...keys, "custom_999"]) assert.ok(Object.hasOwn(CHARGE_STYLES, k), k);
  const signatures = keys.map(k => {
    const p = kiChargeProfile(k);
    assert.equal(p.cels.length,6);
    assert.ok(p.beat.every(ms => ms > 40));
    return [p.style,p.anchor,p.primary,p.highlight,p.beat].join("/");
  });
  assert.equal(new Set(signatures).size,keys.length);
  for (const form of ["goku_ui","vegeta_ui","gohan_ui","naruto_ui","batman_ssj","spiderman_ssj"]) {
    assert.notEqual(kiChargeProfile(form).primary,kiChargeProfile(form.replace(/_(ssj|ui)$/,"")).primary);
  }
});

test("all generated art has six Ki cels at the original stage origin", () => {
  const folder = new URL("../assets/fighter-motion-generated/", import.meta.url);
  const files = readdirSync(folder).filter(name => name.endsWith(".json"));
  assert.ok(files.length >= INITIAL_CHARACTERS.length);
  for (const name of files) {
    const a = JSON.parse(readFileSync(new URL(name, folder),"utf8"));
    for (let i=0;i<6;i++) {
      const c=a.frames["ki-"+i];
      assert.ok(c,name+': ki-'+i);
      assert.deepEqual(c.sourceSize,{w:192,h:128});
      assert.equal(c.spriteSourceSize.y+c.spriteSourceSize.h,
        a.frames["ki-0"].spriteSourceSize.y+a.frames["ki-0"].spriteSourceSize.h,name+' footline');
    }
  }
});

test("both the original and the replacement pose names resolve to matching release frames", () => {
  for(let i=0;i<=5;i++) {
    assert.equal(kiChargeRecoveryIndex("charge-"+i),5-i);
    assert.equal(kiChargeRecoveryIndex("ki-"+i),5-i);
  }
  assert.equal(kiChargeRecoveryIndex("idle-1"),undefined);
});

test("Ultra Ego lifts debris, Optimus uses thrusters and Super Choque has blue/white lightning", () => {
  assert.equal(kiChargeProfile("vegeta").style,"jets");
  assert.equal(kiChargeProfile("vegeta_ui").style,"gravity");
  assert.equal(kiChargeProfile("optimus").style,"thrusters");
  assert.equal(kiChargeProfile("optimus_ssj").style,"thrusters");
  const electric = kiChargeProfile("static");
  assert.equal(electric.style,"storm");
  assert.equal(electric.primary,0x2b91ff);
  assert.equal(electric.highlight,0xffffff);
});
