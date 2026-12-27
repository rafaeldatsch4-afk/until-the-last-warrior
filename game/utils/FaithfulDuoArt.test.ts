import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import sharp from "sharp";

const requiredCombat = ["idle-0","punch-1","punch-3","punch-4","kick-2","kick-4","charge-3","defend-2","dash-2","jump-2","fall-2","land-2","hit-2","launch-5","special-3","transform-3","ki-2"];

for (const form of ["batman", "batman_ssj"]) {
  test(form + " preserves the native 192×128 animation entry points", async () => {
    const base="../assets/fighter-illustration/"+form+"-hd";
    const read=(suffix:string)=>readFile(new URL(base+suffix,import.meta.url));
    const first=JSON.parse((await read(".json")).toString("utf-8"));
    assert.equal(first.renderRatio,3);
    assert.equal(Object.keys(first.variants).length, 120);
    const pages=[first];
    for(let i=1;i<=Math.max(...Object.values(first.pageByFrame).map(Number));i++) {
      pages.push(JSON.parse((await read("-page"+i+".json")).toString("utf-8")));
    }
    for (let i=0;i<pages.length;i++) {
      const tag=i===0?"":"-page"+i;
      const ext = pages[i].meta.image.endsWith(".webp") ? ".webp" : ".png";
      const image=await sharp(await read(tag+ext)).metadata();
      assert.equal(image.hasAlpha,true);
      assert.ok(image.width!<=2048&&image.height!<=2048);
      for (const cel of Object.values(pages[i].frames) as Array<{sourceSize:{w:number,h:number}; frame:{x:number,y:number,w:number,h:number};spriteSourceSize:{x:number,y:number,w:number,h:number}}>) {
        assert.deepEqual(cel.sourceSize,{w:576,h:384});
        assert.ok(cel.frame.x>=2 && cel.frame.y>=2 && cel.frame.x+cel.frame.w+2<=image.width! && cel.frame.y+cel.frame.h+2<=image.height!);
        assert.ok(cel.spriteSourceSize.x>=0 && cel.spriteSourceSize.y>=0 &&
                  cel.spriteSourceSize.x+cel.spriteSourceSize.w<=576 && cel.spriteSourceSize.y+cel.spriteSourceSize.h<=384);
      }
    }
    const keys=requiredCombat.concat(Array.from({length:48},(_,i)=>"stride-"+i));
    for (const logical of keys) {
      const frame=first.variants[logical];
      assert.ok(frame && pages[first.pageByFrame[frame] ?? 0].frames[frame], logical + " resolves to visible art");
    }
    assert.ok(new Set(keys.slice(-48).map(k=>first.variants[k])).size>=45);
    const throwFrame="combo3:6:punch-3";
    assert.equal(first.variants[throwFrame],first.variants["launch-5"]);
    assert.notEqual(first.variants[throwFrame],first.variants["punch-3"]);
    assert.deepEqual(first.offsets[throwFrame],form==="batman"?[-1,0]:[-1,1]);
  });
}

for (const form of ["spiderman", "spiderman_ssj"]) {
  test(form + " ships native 192×128 fighter-motion combat and crossing-walk cels", async () => {
    const base = "../assets/fighter-motion-generated/" + form;
    const atlas = JSON.parse((await readFile(new URL(base + ".json", import.meta.url))).toString("utf-8"));
    const image = await sharp(await readFile(new URL(base + ".png", import.meta.url))).metadata();
    assert.equal(image.hasAlpha, true);
    assert.ok(image.width! <= 2048 && image.height! <= 2048);
    const keys = requiredCombat.concat(Array.from({ length: 48 }, (_, i) => "stride-" + i));
    for (const logical of keys) {
      const cel = atlas.frames[logical];
      assert.ok(cel, `${form} missing ${logical}`);
      assert.deepEqual(cel.sourceSize, { w: 192, h: 128 });
    }
    assert.equal(atlas.contactGait?.contacts?.length, 48);
  });
}
