import test from "node:test";
import assert from "node:assert/strict";
import { elasticArmPoints, elasticArtSocket, elasticFistHits, luffyBarrageStroke, luffyBarrageArm, luffyBarrageShoulder, LUFFY_BARRAGE_BANDS, luffyForm, luffyWalkMultiplier, LUFFY_MOVES } from "./LuffyElastic";
import { maxTransformLevel } from "./FighterRules";
import { INITIAL_CHARACTERS } from "../data";
import { plantedClips, strikeProperties } from "../sprites/PlantedCombat";
import { readFileSync } from "node:fs";

test("Luffy is selectable without a purchase and has exactly two sequential transformations", () => {
  const data = INITIAL_CHARACTERS.find(c => c.key === "luffy");
  assert.ok(data?.unlocked && data.transformAvailable);
  assert.equal(INITIAL_CHARACTERS.filter(c => c.id === data.id).length, 1);
  assert.equal(maxTransformLevel(data), 2);
  assert.deepEqual([0,1,2].map(luffyForm), [0,1,2]);
  assert.equal(luffyWalkMultiplier("luffy", 0), 1);
  assert.equal(luffyWalkMultiplier("luffy", 1), 1.14);
  assert.equal(luffyWalkMultiplier("luffy", 2), 1);
  assert.equal(luffyWalkMultiplier("dio", 1), 1);
  assert.equal(LUFFY_MOVES.super.names[2], "Punho Bajrang");
});

test("elastic attacks check a swept contact in either direction, not global proximity", () => {
  assert.ok(elasticFistHits(200,85,100,80,290,80,15));
  assert.ok(elasticFistHits(200,85,290,80,100,80,15));
  assert.ok(!elasticFistHits(200,130,100,80,290,80,15));
  assert.ok(!elasticFistHits(315,80,100,80,290,80,15));
  assert.ok(elasticFistHits(0,0,0,0,0,0,1));
});

test("all three atlases have anchored walk cycles, drawn combo contacts and hand sockets", () => {
  for (const form of ["luffy","luffy_ssj","luffy_ui"]) {
    const {frames,motions,walk} = JSON.parse(readFileSync(
      new URL("../assets/fighter-motion/" + form + ".json", import.meta.url), "utf8"));
    assert.equal(walk.length, 18);
    assert.ok(walk.every(([, , y]: number[]) => y === 126));
    assert.notDeepEqual(walk[0], walk[5]);
    for (const clip of Object.values(plantedClips(form, name => Object.hasOwn(frames,name)))) {
      for (const [name] of clip) {
        assert.ok(frames[name]);
        assert.ok(motions.frames[name]);
      }
    }
    const [x, y] = motions.frames["launch-5"];
    assert.ok(x > 100 && x < 192 && y > 40 && y < 111);
  }
});

test("drawn wrist stays attached after rotation and horizontal mirroring",()=>{
  const a=elasticArtSocket(40,60,100,80,.07,.83,false,.25);
  const b=elasticArtSocket(140,60,100,80,.07,.83,true,-.25);
  assert.ok(Math.abs(a.x+b.x-180)<1e-9);
  assert.ok(Math.abs(a.y-b.y)<1e-9);
  assert.notEqual(a.y,60);
});

test("curved limb stays attached to both hand sockets through its sampled arc",()=>{
  const a={x:120,y:92}, b={x:270,y:102};
  const pts=elasticArmPoints(a,b,54,6);
  assert.deepEqual(pts[0],a);
  assert.deepEqual(pts.at(-1),b);
  assert.ok(pts[3].y<60);
  assert.ok(pts.every((p,i)=>i===0||p.x>pts[i-1].x));
});


test("base elastic pose reuses the punch art without its original fist or altered origins",()=>{
  const {frames,motions}=JSON.parse(readFileSync(new URL(
    "../assets/fighter-motion/luffy.json",import.meta.url),"utf8"));
  const cropped=frames["elastic-release"];
  assert.equal(cropped.frame.x,frames["punch-3"].frame.x);
  assert.equal(cropped.frame.y,frames["punch-3"].frame.y);
  assert.deepEqual(cropped.sourceSize,{w:192,h:128});
  assert.equal(cropped.frame.w,125);
  assert.deepEqual(motions.frames["elastic-release"],[124.5,77]);
  const original=frames["punch-3"].frame;
  assert.deepEqual(frames["elastic-barrage-swatch"].frame,{
    x:original.x+cropped.frame.w-1,y:original.y+72,w:1,h:10,
  });
  assert.deepEqual(frames["elastic-barrage-fist"].frame,{
    x:original.x+128,y:original.y+72,w:13,h:10,
  });
  assert.deepEqual([0,1,2].map(slot=>strikeProperties("luffy",slot as 0|1|2).reach),[147,162,147]);
});

test("all six barrage fists meet the front of the body and recoil on both sides",()=>{
  const hand={x:100,y:100}, body={x:320,y:130};
  for(let i=0;i<6;i++){
    const hit=luffyBarrageStroke(hand,body,1,36,400-i*14,1,true);
    const mirror=luffyBarrageStroke({x:-100,y:100},{x:-320,y:130},-1,36,400-i*14,1,true);
    assert.equal(hit.x,293);
    assert.equal(mirror.x,-293);
    assert.equal(mirror.y,hit.y);
    assert.equal(hit.y, hand.y);
    const returnPath=luffyBarrageStroke(hand,body,1,36,400-i*14,.5,false,hit.contactLimit);
    assert.equal(returnPath.y,hand.y);
    assert.ok(returnPath.x<hit.x && returnPath.x>hand.x);
  }
  const above=luffyBarrageStroke(hand,{x:320,y:7},1,36,400,1,true);
  assert.ok(Math.abs(above.y-7)>70);
  assert.equal(above.contactLimit,undefined);
});

test("Gatling shoulder drives forward and recovers with the lower body planted",()=>{
  assert.equal(luffyBarrageShoulder(0),-2.5);
  assert.ok(luffyBarrageShoulder(1)-luffyBarrageShoulder(0)>=11);
  assert.deepEqual([...LUFFY_BARRAGE_BANDS[4]],[72,82,1]);
  const {frames}=JSON.parse(readFileSync(new URL("../assets/fighter-motion/luffy.json",import.meta.url),"utf8"));
  assert.equal(frames["elastic-barrage-lower"].spriteSourceSize.y,106);
  assert.equal(frames["elastic-barrage-lower"].sourceSize.h,128);
});


test("the shoulder stops and returns together with the fist at a shortened contact",()=>{
  const hand={x:100,y:100}, body={x:220,y:130};
  const stroke=(p:number,out=true,limit?:number)=>luffyBarrageStroke(hand,body,1,36,400,p,out,limit);
  const capped=stroke(.3), later=stroke(.8,true,capped.contactLimit);
  assert.equal(capped.drive,1);
  assert.equal(later.drive,capped.drive);
  assert.equal(capped.x,later.x);
  assert.equal(stroke(.5,false,capped.contactLimit).drive,.5);
  assert.equal(stroke(0,false,capped.contactLimit).drive,0);
  assert.equal(luffyBarrageStroke(hand,{x:145,y:130},1,36,400,1,true).drive,0);
});


test("Gatling alternates independently drawn foreground and rear limbs",()=>{
  assert.deepEqual(Array.from({length:6},(_,i)=>luffyBarrageArm(i)),
    ["left","right","left","right","left","right"]);
  const {frames}=JSON.parse(readFileSync(new URL("../assets/fighter-motion/luffy.json",import.meta.url),"utf8"));
  assert.deepEqual(frames["elastic-barrage-rear-swatch"].frame,{x:1661,y:1864,w:1,h:7});
  assert.equal(frames["elastic-barrage-rear-body-4"].frame.x,1536);
  assert.notDeepEqual(frames["elastic-barrage-fist"].frame,frames["elastic-barrage-rear-fist"].frame);
});
