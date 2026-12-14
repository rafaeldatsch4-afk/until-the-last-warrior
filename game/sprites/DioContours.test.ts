import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import sharp from "sharp";

const asset=(name:string)=>new URL("../assets/"+name,import.meta.url);
const read=(name:string)=>JSON.parse(readFileSync(asset(name),"utf8"));
for(const form of ["dio","dio_ssj"]) {
 test(form+" keeps each combat pose and floor anchor while repainting the visual texture",async()=>{
  const original=read("fighter-motion-generated/"+form+".json");
  const atlas="fighter-illustration/"+form+"-hd";
  const base=read(atlas+".json");
  const ratio = base.renderRatio;
  assert.equal(ratio,3);
  assert.deepEqual(Object.keys(base.variants),Object.keys(original.frames));
  const pages=await Promise.all([...new Set<number>(Object.values(base.pageByFrame))]
    .sort((a,b)=>a-b).map(async i=>{
      const data=read(atlas+(i?"-page"+i:"")+".json");
      const pixels=await sharp(readFileSync(asset("fighter-illustration/"+data.meta.image)))
        .ensureAlpha().raw().toBuffer({resolveWithObject:true});
      return {atlasJson:data,...pixels};
    }));
  let originalHeadChanged=0;
  const native=await sharp(readFileSync(asset("fighter-motion-generated/"+form+".png")))
    .ensureAlpha().raw().toBuffer({resolveWithObject:true});
  for (const [n,s] of Object.entries(original.frames) as [string,any][]) {
   const frame=base.variants[n], p=pages[base.pageByFrame[frame]], tile=p.atlasJson.frames[frame];
   assert.deepEqual(tile.sourceSize,{w:192*ratio,h:128*ratio});
   const b=tile.spriteSourceSize;
   const stock=s.spriteSourceSize;
   assert.ok(Math.abs((b.y+b.h)/ratio-(stock.y+stock.h))<=2,n+" shifted floor alignment");
   if (n!=="idle-1")continue;
   for(let y=64;y<=69;y++) for(let x=96;x<=101;x++){
     const oldPx=((s.frame.y+y-stock.y)*native.info.width+s.frame.x+x-stock.x)*4;
     const newPx=((tile.frame.y+y*ratio+1-b.y)*p.info.width+tile.frame.x+x*ratio+1-b.x)*4;
     if(native.data[oldPx+3]===255 && p.data[newPx+3]>128 &&
        native.data.readUInt32LE(oldPx)!==p.data.readUInt32LE(newPx))originalHeadChanged++;
   }
  }
  assert.ok(originalHeadChanged>=15,"facial cels cannot be byte-preserving upscales");
 });
}
test("The World's prop carry texture has four HD cels and retains logical grip coordinates", async()=>{
 const meta=await sharp(readFileSync(asset("powers/dio-world-carry-hd.webp"))).metadata();
 assert.deepEqual([meta.width,meta.height,meta.hasAlpha],[2048,448,true]);
 const grip=read("powers/dio-world-grips.json");
 assert.deepEqual(grip,[[72.34,23.84],[63.14,19.87],[87.79,60.81],[86.49,71.04]]);
});
