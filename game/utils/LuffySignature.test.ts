import test from "node:test";
import assert from "node:assert/strict";
import { animIdToSuffix,animKeyToId } from "../systems/AnimKeyMap";
import { cymbalContact, lockCymbalPoint, luffySignature, signatureCastKey, LUFFY_SIGNATURE_POSES } from "./LuffySignature";
import { isGear5RibbonForm } from "./Gear5RibbonMotion";

test("anime specials are limited to their correct form and Ki tier",()=>{
  assert.equal(luffySignature(0,false),undefined);
  assert.equal(luffySignature(0,true),undefined);
  assert.equal(luffySignature(1,false),undefined);
  assert.equal(luffySignature(1,true),"bazooka");
  assert.equal(luffySignature(2,false),"cymbal");
  assert.equal(luffySignature(2,true),undefined);
  assert.ok(isGear5RibbonForm(LUFFY_SIGNATURE_POSES.cymbal));
  assert.ok(!isGear5RibbonForm(LUFFY_SIGNATURE_POSES.bazooka));
  for(const move of ["bazooka","cymbal"] as const) {
    for(const phase of ["windup","release","recovery"] as const) {
      assert.equal(animIdToSuffix(animKeyToId(signatureCastKey(move,phase))),"cast"+phase);
    }
  }
});
test("Dawn Cymbal has a fixed telegraph, distance, direction and height limits",()=>{
  assert.equal(lockCymbalPoint(600,740,1),740);
  assert.equal(lockCymbalPoint(1200,1060,-1),1060);
  assert.equal(lockCymbalPoint(600,1600,1),960);
  assert.equal(lockCymbalPoint(1840,2500,1),1955);
  assert.ok(cymbalContact(950,310,951,350,650,1));
  assert.ok(cymbalContact(650,310,662,340,920,-1));
  assert.ok(!cymbalContact(950,310,1070,310,650,1));
  assert.ok(!cymbalContact(950,310,943,206,650,1));
  assert.ok(!cymbalContact(700,310,650,310,650,1));
});
