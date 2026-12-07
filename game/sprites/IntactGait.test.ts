import assert from "node:assert/strict";
import { test } from "node:test";
import { analyzePaint, buildIntactStride, prefersIntactWalk } from "./IntactGait";

test("armored and caped artwork uses whole-pose gait, without overriding Gojo or Optimus' wheels",()=>{
  for(const key of ["spiderman","spiderman_ssj","madara_ssj","cell_ssj","leonardo","piccolo","batman"])
    assert.ok(prefersIntactWalk(key),key);
  for(const key of ["gojo","gojo_ssj","optimus_ssj"])
    assert.ok(!prefersIntactWalk(key),key);
});

test("a nearby floating boot reconnects, while the planted marker follows the real sole and the torso stays steady",()=>{
  const w=192,h=128,left=90;
  const source=Array.from({length:4},(_,i)=>{
    const pixels=new Uint8Array(w*h*4);
    function rect(x:number,y:number,width:number,height:number,value:number){
      for(let py=y;py<y+height;py++)for(let px=x;px<x+width;px++)pixels.set([value,42,60,255],(py*w+px)*4);
    }
    rect(left+i,65,18,34,95);
    rect(left+i,96,7,24,125);
    rect(left+10+i,96,7,25,90);
    rect(left+i,122,10,5,125); // Floating boot three pixels from its shin.
    rect(left+10+i,120,9,7,90);
    rect(left-7+i,79,10,30,115); // Coat remains part of the drawing.
    return pixels;
  });
  const gait=buildIntactStride(source,w,h,48,126,t=>96+Math.cos(t*Math.PI*4)*7);
  for(let i=0;i<gait.cels.length;i++){
    const p=analyzePaint(gait.cels[i],w,h),[x,y]=gait.contacts[i];
    assert.equal(p.size.length,2,String(i));
    assert.equal(p.tags[Math.round(y)*w+Math.round(x)],p.primary);
    const xs=[];
    for(let z=60*w;z<73*w;z++)if(p.tags[z]===p.primary)xs.push(z%w);
    assert.ok(Math.max(...xs)-Math.min(...xs)<=25);
    assert.ok(Math.abs(xs.reduce((a,b)=>a+b,0)/xs.length-100)<=3);
  }
});
