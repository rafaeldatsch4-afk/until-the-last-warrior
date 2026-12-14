import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import sharp from "sharp";
const art=new URL("../assets/fighter-illustration/",import.meta.url);
const old=new URL("../assets/fighter-motion-generated/",import.meta.url);
const json=(dir:URL,name:string)=>JSON.parse(readFileSync(new URL(name+".json",dir),"utf8"));
for(const name of ["frieren","frieren_ssj","optimus","optimus_ssj"])test(name+" revised visual keeps the native form and sockets",async()=>{
 const n=json(old,name),a=json(art,name+"-hd");
 const src=readFileSync(new URL(name+".png",old));
 assert.equal(createHash("sha256").update(src).digest("hex"),a.nativeSourceSha256);
 assert.equal(a.renderRatio,2);
 const A=await sharp(readFileSync(new URL(a.meta.image,art))).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const B=await sharp(src).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 assert.ok(A.info.width<=2048 && A.info.height<=2048);
 function pixel(d:typeof A,dsc:{frame:{x:number;y:number;w:number;h:number};spriteSourceSize:{x:number;y:number}},lx:number,ly:number){
  const p=dsc.frame, x=lx-dsc.spriteSourceSize.x, y=ly-dsc.spriteSourceSize.y;
  if(x<0||y<0||x>=p.w||y>=p.h)return [0,0,0,0];
  const i=4*((p.y+y)*d.info.width+p.x+x); return d.data[i+3]===0?[0,0,0,0]:Array.from(d.data.subarray(i,i+4));
 }
 let changed=0;
 for(const [k,frame] of Object.entries(n.frames) as [string,Parameters<typeof pixel>[1]][]){
  const h=a.frames[a.variants[k]];
  assert.deepEqual(h.sourceSize,{w:384,h:256});
  let l=B.info.width,t=B.info.height,r=0,b=0;
  for(let y=0;y<frame.frame.h;y++)for(let x=0;x<frame.frame.w;x++){
   if(B.data[4*((y+frame.frame.y)*B.info.width+x+frame.frame.x)+3]>0){
    l=Math.min(l,x);r=Math.max(r,x+1);t=Math.min(t,y);b=Math.max(b,y+1);
   }
  }
  assert.ok(Math.abs(h.spriteSourceSize.w/2-(r-l))<=3 && Math.abs(h.spriteSourceSize.h/2-(b-t))<=3,k+" native silhouette");
  changed+=a.detail[k].changedSubpixels;
  const q=n.motions.frames[k]??(k.startsWith("punch-")?n.motions.punch:undefined);
  if(q)assert.deepEqual(pixel(A,h,q[0]*2,q[1]*2),pixel(B,frame,q[0],q[1]),k+" original socket");
  if(k.startsWith("stride-")&&name!=="optimus_ssj"){
   const [x,y]=n.contactGait.contacts[Number(k.slice(7))].map(Math.round);
   assert.deepEqual(pixel(A,h,x*2,y*2),pixel(B,frame,x,y),k+" allocated sole");
  }
 }
 assert.ok(changed>1000,"art is not just filtering or scaling");
});
