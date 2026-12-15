/** Fill holds in the original Spider-Man walk, without redrawing a model or a key cel.
 * Invoke with node --import tsx scripts/pack-spiderman-inbetweens.ts.
 */
import sharp from "sharp";
import { readFile, writeFile } from "node:fs/promises";
import { intactGaitInbetween } from "../game/sprites/GaitInbetween";
import { analyzePaint } from "../game/sprites/IntactGait";

const folder = new URL("../game/assets/fighter-illustration/", import.meta.url);
const strideCount = 48;
const w=576,h=384, scale=3;
const dims=1024;
const keys = Array.from({ length: strideCount }, (_, i) => "stride-" + i);

type Area = { x: number; y: number; w: number; h: number };
type Frame = { frame: Area; spriteSourceSize: Area; sourceSize: { w: number; h: number }; rotated: boolean; trimmed: boolean };
type Atlas = {
  frames: Record<string, Frame>;
  variants: Record<string, string>;
  pageByFrame: Record<string, number>;
  strideSources?: Record<string, string>;
  renderRatio: number;
};

function difference(a: Uint8Array,b: Uint8Array) {
  // Compare both outline and suit detail. Transparent fringes have zero color weight.
  let d=0;
  for (let i=0;i<a.length;i+=4) {
    const alpha=Math.min(a[i+3],b[i+3])/255;
    d+=Math.abs(a[i+3]-b[i+3]) + alpha * .46 * (
      Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]));
  }
  return d;
}

function shifted(src: Uint8Array, dx: number, dy: number) {
  const out=new Uint8Array(src.length);
  const a=Math.max(0,-dx),z=Math.min(w,w-dx);
  for(let y=Math.max(0,-dy);y<Math.min(h,h-dy);y++) {
    out.set(src.subarray((y*w+a)*4,(y*w+z)*4),((y+dy)*w+a+dx)*4);
  }
  return out;
}

for (const form of ["spiderman","spiderman_ssj"]) {
  const out = (suffix: string) => new URL(form+"-hd"+suffix,folder);
  const atlas: Atlas = JSON.parse(await readFile(out(".json"),"utf8"));
  const old=atlas.strideSources ?? Object.fromEntries(keys.map(k=>[k,atlas.variants[k]]));
  const png=await readFile(out(".png"));
  const raw=new Map<string, Uint8Array>();
  for (const name of new Set(Object.values(old))) {
    const { frame:f, spriteSourceSize:s }=atlas.frames[name];
    const p=await sharp(png).extract({left:f.x,top:f.y,width:f.w,height:f.h}).ensureAlpha().raw().toBuffer();
    const assembled=new Uint8Array(w*h*4);
    for(let y=0;y<f.h;y++) assembled.set(p.subarray(y*f.w*4,(y+1)*f.w*4),((s.y+y)*w+s.x)*4);
    raw.set(name,assembled);
  }
  for(const [k,v] of Object.entries(old))atlas.variants[k]=v;
  atlas.strideSources=old;
  // The final old fall alias crouched in midair. Let the scene select the
  // original crouch only after the fighter's vertical tween touches down.
  atlas.variants["fall-2"]=atlas.variants["fall-0"];
  atlas.pageByFrame=Object.fromEntries(Object.entries(atlas.pageByFrame).filter(([key])=>!key.startsWith("spider-step-")));
  const frames: Record<string, Frame> = {};
  const sheet=new Uint8Array(dims*dims*4);
  let x=2,y=2,row=0,diffOld=0,diffNew=0;
  for(let i=0;i<strideCount;i++) {
    const from=keys[i], source=old[from];
    if (i===keys.indexOf(source)) continue; // Every original drawing stays byte-identical.
    let back=i, next=i;
    do {back=(back+strideCount-1)%strideCount;} while(keys[back]!==old[keys[back]] && back!==i);
    do {next=(next+1)%strideCount;} while(keys[next]!==old[keys[next]] && next!==i);
    const a=raw.get(old[keys[back]])!, b=raw.get(old[keys[next]])!;
    const span=(next-back+strideCount)%strideCount,t=((i-back+strideCount)%strideCount)/span;
    if(!Number.isFinite(t) || span>5) continue;
    const near=t<=.5?a:b;
    const start=analyzePaint(a,w,h),end=analyzePaint(b,w,h);
    const stable=near===a?start:end;
    const stableY=stable.lower[stable.primary];
    const desiredFloor=Math.round(start.lower[start.primary]*(1-t)+end.lower[end.primary]*t);
    const candidates: Uint8Array[]=[];
    const cut=Math.round(stable.upper[stable.primary]+(stableY-stable.upper[stable.primary])*.30);
    candidates.push(intactGaitInbetween(a,b,w,h,t, [cut,cut+8*scale]));
    // If the limb silhouettes are very far apart, a small rigid sub-cel
    // shift is safer than stretching a boot, lens or mechanical arm.
    for(let xx=-4;xx<=4;xx+=2) candidates.push(shifted(near,xx,desiredFloor-stableY));
    const before=difference(a,b);
    let best: Uint8Array|undefined,bestCost=before*.995;
    for(let option of candidates) {
      let p=analyzePaint(option,w,h);
      let py=p.lower[p.primary];
      if(Math.abs(py-desiredFloor)>4*scale)continue;
      if(py!==desiredFloor){option=shifted(option,0,desiredFloor-py);p=analyzePaint(option,w,h);}
      const total=p.size[p.primary],ref=stable.size[stable.primary];
      if(total/ref<.96||total/ref>1.045)continue;
      const foot=p.size.some((count,j)=>j>0&&j!==p.primary&&count>=5*scale*scale&&p.lower[j]>=desiredFloor-13*scale);
      if(foot)continue;
      const cost=Math.max(difference(a,option),difference(option,b));
      if(cost<bestCost){best=option;bestCost=cost;}
    }
    if(!best)continue;
    const bbox=analyzePaint(best,w,h);
    const l=Math.max(0,bbox.left-1),r=Math.min(w,bbox.right+2);
    const t0=Math.max(0,bbox.top-1),b0=Math.min(h,bbox.bottom+2);
    const cw=r-l,ch=b0-t0;
    if(x+cw+2>dims){x=2;y+=row+4;row=0;}
    if(y+ch+2>dims)throw new Error(form+" exceeds animation page");
    const frame="spider-step-"+i;
    for(let yy=0;yy<ch;yy++){
      sheet.set(best.subarray(((t0+yy)*w+l)*4,((t0+yy)*w+l+cw)*4),((y+yy)*dims+x)*4);
    }
    frames[frame]={frame:{x,y,w:cw,h:ch},trimmed:true,rotated:false,
      spriteSourceSize:{x:l,y:t0,w:cw,h:ch},sourceSize:{w,h}};
    atlas.variants[from]=frame;
    atlas.pageByFrame[frame]=1;
    x+=cw+4;row=Math.max(row,ch);
    diffOld+=before;diffNew+=bestCost;
  }
  if(Object.keys(frames).length<5)throw new Error(form+" too few safe transitions");
  const height=y+row+2;
  await sharp(sheet.subarray(0,dims*height*4),{raw:{width:dims,height,channels:4}}).webp({lossless:true}).toFile(out("-page1.webp").pathname);
  await writeFile(out("-page1.json"),JSON.stringify({frames,
    meta:{image:form+"-hd-page1.webp",format:"RGBA8888",size:{w:dims,h:height},scale:"1"}})+"\n");
  await writeFile(out(".json"),JSON.stringify(atlas)+"\n");
  console.log(form,Object.keys(frames).length,((1-diffNew/diffOld)*100).toFixed(1)+"% reduced peak change in accepted segments");
}
