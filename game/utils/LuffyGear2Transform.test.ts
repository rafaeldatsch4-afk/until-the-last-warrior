import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { LUFFY_GEAR2_CONTACT_FRAME, LUFFY_GEAR2_POSE_MS, luffyGear2StartsGrounded } from "./LuffyGear2Transform";

test("only Luffy's base to Gear 2 uses grounded transformation",()=>{
  assert.ok(luffyGear2StartsGrounded("luffy",0));
  assert.ok(!luffyGear2StartsGrounded("luffy",1));
  assert.ok(!luffyGear2StartsGrounded("goku",0));
});

test("generated pose puts the palm on the baseline at the exact steam cue, then lifts it", async()=>{
  const {data,info} = await sharp(readFileSync(new URL("../assets/powers/luffy-gear2-poses.png",import.meta.url)))
    .ensureAlpha().raw().toBuffer({resolveWithObject:true});
  assert.equal(info.width,768);
  assert.equal(info.height,256);
  assert.equal(LUFFY_GEAR2_POSE_MS.length,8);
  const centerGround=(i:number)=>{
    let opaque=0;
    for(let x=87;x<108;x++){
      const row=(Math.floor(i/4)*128+126)*info.width;
      if(data[(row+i%4*192+x)*4+3]>110) opaque++;
    }
    return opaque;
  };
  assert.ok(centerGround(LUFFY_GEAR2_CONTACT_FRAME-1)<5);
  assert.ok(centerGround(LUFFY_GEAR2_CONTACT_FRAME)>=10);
  assert.ok(centerGround(LUFFY_GEAR2_CONTACT_FRAME+1)>=10);
  assert.ok(centerGround(LUFFY_GEAR2_CONTACT_FRAME+2)<5);
});
