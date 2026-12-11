import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { GAIT_CELS, GAIT_GROUND, gaitPose, sampleAlternatingGait, type AlternatingGait } from "./AlternatingGait";

test("right and left exchange roles, with one planted foot and continuous sole contact", () => {
  for (const stride of [18,25,33]) {
    const begin = gaitPose(0,stride,10,96);
    const passing = gaitPose(.25,stride,10,96);
    const exchange = gaitPose(.5,stride,10,96);
    const next = gaitPose(.75,stride,10,96);
    assert.equal(begin.side,0);
    assert.equal(exchange.side,1);
    assert.equal(exchange.plant.x,begin.plant.x);
    assert.equal(passing.plant.y,GAIT_GROUND);
    assert.equal(next.plant.y,GAIT_GROUND);
    assert.ok(passing.swing.y<passing.plant.y);
    assert.ok(next.swing.y<next.plant.y);
    assert.equal(begin.plant.x,passing.plant.x+stride/2);
    assert.ok(Math.abs(gaitPose(.499999,stride,10,96).plant.x - exchange.swing.x)<.001);
  }
});

test("every roster form with authored motion gets 48 ground-tracked gait drawings", () => {
  const src=new URL("../assets/fighter-motion/", import.meta.url);
  const gen=new URL("../assets/fighter-motion-generated/", import.meta.url);
  if (!existsSync(gen)) return; // Builds generate the atlas, unit-only runs need no generated binaries.
  for(const file of readdirSync(src).filter(f=>f.endsWith(".json"))) {
    const a=JSON.parse(readFileSync(new URL(file,/^luffy(?:_ssj|_ui)?\.json$/.test(file)?src:gen),"utf8")) as { frames: Record<string,unknown>; contactGait: AlternatingGait };
    assert.equal(a.contactGait.contacts.length,GAIT_CELS,file);
    if (!a.contactGait.wheeled) assert.ok(new Set(a.contactGait.contacts.map(c=>c[0])).size>8,file);
    for(let i=0;i<GAIT_CELS;i++){
      assert.ok(a.frames["stride-"+i],file);
      assert.ok(a.contactGait.contacts[i][1]>=121 && a.contactGait.contacts[i][1]<=126,file);
    }
    const c=a.contactGait;
    for(let d=0;d<c.step*2;d+=.1) {
      const q=sampleAlternatingGait(c,0,d);
      assert.ok(Math.abs(q.correction)<=7,file);
      if(c.wheeled)assert.equal(q.correction,0,file);
    }
  }
});


import { gaitInbetween } from "./GaitInbetween";
test("the intermediate sprite moves a painted boot rather than fading two boots",()=>{
  const w=192,h=128, a=new Uint8Array(w*h*4), b=new Uint8Array(w*h*4);
  for(let y=100;y<113;y++)for(let x=77;x<88;x++){
    a.set([89,44,161,255],(y*w+x)*4);
    b.set([89,44,161,255],(y*w+x+6)*4);
  }
  const half=gaitInbetween(a,b,w,h);
  const xs=[];
  for(let x=0;x<w;x++)if(half[(106*w+x)*4+3]>200)xs.push(x);
  assert.ok(xs[0]>=78 && xs[0]<84);
  assert.ok(xs.at(-1)! > 87 && xs.at(-1)! < 93);
  assert.ok(xs.every((x,i)=>i===0 || x-xs[i-1]===1));
});

test("both feet take the same step and transfer weight without teleporting", () => {
  const stride=27, ground=126, center=96, lift=6;
  const feet=(phase:number)=>{
    const p=gaitPose(phase,stride,lift,center,ground);
    return p.side===0?[p.swing,p.plant]:[p.plant,p.swing];
  };
  for (let i=0;i<24;i++){
    const p=feet(i/48), q=feet((i+24)/48);
    for(let leg=0;leg<2;leg++){
      assert.ok(Math.abs(p[leg].x-q[1-leg].x)<1e-8);
      assert.ok(Math.abs(p[leg].y-q[1-leg].y)<1e-8);
    }
    const contact=gaitPose(i/48,stride,lift,center,ground).plant;
    assert.ok(Math.abs(contact.x+i*stride/24-(center+stride/2))<1e-8);
  }
  for (const boundary of [.5,1]){
    const before=feet(boundary-1e-6),after=feet(boundary);
    before.forEach((f,i)=>{
      assert.ok(Math.hypot(f.x-after[i].x,f.y-after[i].y)<.001);
    });
  }
});

test("Gojo's painted boots stay connected and retain a floor contact in all 96 walking cels", async () => {
  const gen=new URL("../assets/fighter-motion-generated/", import.meta.url);
  if (!existsSync(gen)) return;
  const {default:sharp}=await import("sharp");
  type Frame={frame:{x:number;y:number;w:number;h:number};spriteSourceSize:{x:number;y:number}};
  for(const form of ["gojo","gojo_ssj"]){
    const {frames,contactGait}=JSON.parse(readFileSync(new URL(form+".json",gen),"utf8")) as
      {frames:Record<string,Frame>;contactGait:AlternatingGait};
    const {data,info}=await sharp(readFileSync(new URL(form+".png",gen))).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    for(let i=0;i<GAIT_CELS;i++){
      const {frame:r,spriteSourceSize:s}=frames["stride-"+i];
      const opaque=new Uint8Array(r.w*r.h);
      let planted=0;
      const support=contactGait.contacts[i][0];
      for(let y=0;y<r.h;y++)for(let x=0;x<r.w;x++){
        if(data[((r.y+y)*info.width+r.x+x)*4+3]<=120)continue;
        opaque[y*r.w+x]=1;
        const Y=s.y+y;
        assert.ok(Y<=GAIT_GROUND,form+" below floor at "+i);
        if(Y===GAIT_GROUND && Math.abs(s.x+x-support)<=5)planted++;
      }
      assert.ok(planted>=2,form+" missing support at "+i);
      // Both Gojo paintings have their jacket/trouser overlap in this
      // central band; assert the visible join, not just its metadata.
      for(let y=98;y<=102;y++)for(let x=92;x<=100;x++){
        const px=x-s.x,py=y-s.y;
        assert.ok(px>=0 && px<r.w && py>=0 && py<r.h &&
          opaque[py*r.w+px],form+" waist gap at "+i+" ("+x+","+y+")");
      }
      for(let j=0;j<opaque.length;j++){
        if(!opaque[j])continue;
        opaque[j]=0;
        const queue=[j];
        let top=r.h;
        for(let k=0;k<queue.length;k++){
          const x=queue[k]%r.w,y=Math.floor(queue[k]/r.w);
          top=Math.min(top,y);
          for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
            if(x+dx<0||x+dx>=r.w||y+dy<0||y+dy>=r.h)continue;
            const n=(y+dy)*r.w+x+dx;
            if(opaque[n]){opaque[n]=0;queue.push(n)}
          }
        }
        assert.ok(queue.length<6 || s.y+top<95,form+" detached boot at "+i);
      }
    }
  }
});
