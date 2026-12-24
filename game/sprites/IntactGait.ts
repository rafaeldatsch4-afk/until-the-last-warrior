// Walk artwork for fighters whose boots, cape or equipment overlap in 2D.
// Keep the original silhouette: don't divide the painting into left/right
// columns, since a boot, cape or staff can cross those columns mid-stride.
import { intactGaitInbetween } from "./GaitInbetween";

type Pixels=Uint8Array|Uint8ClampedArray;
type Contact=readonly [x:number,y:number];
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));

const protectedWalks = new Set([
  "spiderman","spiderman_ssj","batman","batman_ssj","piccolo",
  "madara_ssj","cell","cell_ssj","leonardo","jotaro","jotaro_ssj","obito_ssj",
  "frieren_ssj","optimus","minipekka_ssj","vegeta_ssj","vegeta_ui","gohan_ssj","cyberninja_ssj","naruto_ssj","thukuna_ssj","static_ssj","saitama_ssj",
  "tanjiro","tanjiro_ssj",
]);
export function prefersIntactWalk(key:string) { return protectedWalks.has(key); }

export function analyzePaint(pixels:Pixels,w:number,h:number) {
  let top=h,bottom=0,left=w,right=-1;
  const tags=new Uint16Array(w*h),size=[0],upper=[h],lower=[0];
  const queue=new Int32Array(w*h);
  let primary=0;
  for(let n=0;n<w*h;n++){
    if(tags[n]||pixels[n*4+3]<109)continue;
    const group=size.length;let length=1;queue[0]=n;tags[n]=group;
    let y0=h,y1=0;
    for(let i=0;i<length;i++){
      const x=queue[i]%w,y=(queue[i]/w)|0;
      top=Math.min(top,y);bottom=Math.max(bottom,y);left=Math.min(left,x);right=Math.max(right,x);
      y0=Math.min(y0,y);y1=Math.max(y1,y);
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        if(x+dx<0||x+dx>=w||y+dy<0||y+dy>=h)continue;
        const k=queue[i]+dy*w+dx;
        if(!tags[k]&&pixels[k*4+3]>=109){tags[k]=group;queue[length++]=k;}
      }
    }
    size.push(length);upper.push(y0);lower.push(y1);
    if(length>size[primary])primary=group;
  }
  return {tags,size,upper,lower,primary,top,bottom,left,right};
}

/** A complete painted key is preferable to a morph that leaves floating feet. */
function orphanedFoot(s:ReturnType<typeof analyzePaint>,scale:number) {
  const floor=s.lower[s.primary];
  let max=0;
  for(let i=1;i<s.size.length;i++){
    if(i!==s.primary && s.upper[i]>=floor-(floor-s.upper[s.primary])*.28 &&
      s.lower[i]>=floor-16*scale)max=Math.max(max,s.size[i]/(scale*scale));
  }
  return max;
}

function restoreConnectedBoots(source:Pixels,w:number,h:number,scale:number) {
  let paint=analyzePaint(source,w,h);
  if(orphanedFoot(paint,scale)<5)return new Uint8Array(source);
  let out=new Uint8Array(source);
  // Stock artwork can have a small raster break at the ankle after sampling.
  // Only join a near, substantial lower fragment to the matching painted leg.
  for(let pass=0;pass<4;pass++){
    const {tags,size,primary,upper,lower}=paint;
    const groups=size.map((n,i)=>[n,i] as const).filter(([n,i])=>i>0&&i!==primary&&n>=5*scale*scale&&
      upper[i]>=lower[primary]-(lower[primary]-upper[primary])*.28&&lower[i]>=lower[primary]-16*scale)
      .sort((a,b)=>b[0]-a[0]);
    if(!groups.length)break;
    let joined=false;
    for(const [count,id] of groups){
      const fringe:number[]=[];
      let closest=Infinity,first=-1,last=-1;
      for(let y=Math.max(0,upper[id]-1);y<=lower[id];y++)for(let x=1;x<w-1;x++){
        const at=y*w+x;
        if(tags[at]!==id)continue;
        fringe.push(at);
        // Scan toward the shin rather than bridging across to the other boot.
        for(let dy=-Math.ceil(5*scale);dy<0;dy++)for(let dx=-Math.ceil(3*scale);dx<=Math.ceil(3*scale);dx++){
          if(x+dx<1||x+dx>=w-1||y+dy<0)continue;
          const src=at+dy*w+dx;
          if(tags[src]!==primary)continue;
          const score=dy*dy+dx*dx*1.65;
          if(score<closest){closest=score;first=at;last=src;}
        }
      }
      if(first>=0&&count>=9*scale*scale){
        const x0=first%w,y0=(first/w)|0,x1=last%w,y1=(last/w)|0;
        for(let y=y1+1;y<y0;y++){
          const t=(y-y1)/(y0-y1), x=Math.round(x1+(x0-x1)*t);
          for(let i=x-Math.max(1,Math.round(scale));i<=x+Math.max(1,Math.round(scale));i++){
            const p=(y*w+i)*4;if(out[p+3]>=100)continue;
            const sample=(t<.5?last:first)*4;
            out[p]=out[sample];out[p+1]=out[sample+1];out[p+2]=out[sample+2];out[p+3]=out[sample+3];
          }
        }
        joined=true;
      }else if(count<13*scale*scale) {
        // A tiny detached edge isn't a foot. Don't connect it to clothing.
        for(const at of fringe)out[at*4+3]=0;
        joined=true;
      }
    }
    if(!joined)break;
    paint=analyzePaint(out,w,h);
  }
  return out;
}

function solidSole(p:ReturnType<typeof analyzePaint>,w:number,expected:number,scale:number):Contact {
  const bottom=p.lower[p.primary];
  const groups:Array<{x:number,y:number,dist:number,count:number}>=[];
  for(let y=bottom;y>=Math.max(p.top,bottom-Math.ceil(2*scale));y--){
    let start=-1;
    for(let x=Math.max(0,p.left);x<=Math.min(w-1,p.right+1);x++){
      if(p.tags[y*w+x]===p.primary && x<=p.right){if(start<0)start=x;continue}
      if(start<0)continue;
      const end=x-1,count=end-start+1,cx=clamp(expected,start,end);
      if(count>=Math.max(2,scale*2))groups.push({x:cx,y,dist:Math.abs(cx-expected)+(bottom-y)*1.2,count});
      start=-1;
    }
  }
  groups.sort((a,b)=>a.dist-b.dist||b.count-a.count);
  return groups.length?[groups[0].x,groups[0].y]:[Math.round((p.left+p.right)/2),bottom];
}

const safeCopy=(src:Pixels,w:number,h:number,dx:number,dy:number):Uint8Array=>{
  const out=new Uint8Array(src.length);
  const x0=Math.max(0,-dx),x1=Math.min(w,w-dx);
  if(x1<=x0)return out;
  for(let y=Math.max(0,-dy);y<Math.min(h,h-dy);y++){
    out.set(src.subarray((y*w+x0)*4,(y*w+x1)*4),((y+dy)*w+x0+dx)*4);
  }
  return out;
};

function uprightCenter(p:ReturnType<typeof analyzePaint>,w:number) {
  const cut=p.top+Math.max(8,Math.round((p.lower[p.primary]-p.top)*.43));
  let sum=0,n=0;
  for(let y=p.top;y<=cut;y++)for(let x=p.left;x<=p.right;x++){
    if(p.tags[y*w+x]===p.primary){sum+=x;n++;}
  }
  return n?sum/n:w/2;
}

function shiftPaintAsRows(src:Pixels,w:number,h:number,torso:number,foot:number,dy:number,hip:number,sole:number){
  const out=new Uint8Array(src.length);
  for(let y=Math.max(0,-dy);y<Math.min(h,h-dy);y++){
    const phase=clamp((y-hip)/Math.max(4,sole-hip),0,1);
    const dx=Math.round(torso+(foot-torso)*phase*phase*(3-2*phase));
    const x0=Math.max(0,-dx),x1=Math.min(w,w-dx);
    if(x0<x1)out.set(src.subarray((y*w+x0)*4,(y*w+x1)*4),((y+dy)*w+x0+dx)*4);
  }
  return out;
}

export function buildIntactStride(source:readonly Pixels[],w:number,h:number,count:number,ground:number,targetAt:(phase:number)=>number,shoeTaper=Infinity){
  const scale=w/192;
  const inspected=source.map(p=>restoreConnectedBoots(p,w,h,scale));
  const seq=inspected.map((p,i)=>{
    const box=analyzePaint(p,w,h);
    return safeCopy(p,w,h,0,ground-box.lower[box.primary]);
  });
  const boxes=seq.map(p=>analyzePaint(p,w,h));
  const centers=boxes.map(p=>uprightCenter(p,w)).sort((a,b)=>a-b);
  const bodyCenter=centers[centers.length>>1];
  const candidates=new Map<string,Uint8Array>();
  const cels:Uint8Array[]=[];
  const contacts:Contact[]=[];
  for(let i=0;i<count;i++){
    const phase=i/count, at=phase*seq.length,a=Math.floor(at),t=at-a;
    const b=(a+1)%seq.length, nearest=t<=.5?a:b;
    let pixels=seq[nearest];
    // Long authored sequences can use their original poses. For four-key
    // sequences, use guarded single-key motion without fading the silhouette.
    if(seq.length<10 && t>.06 && t<.94){
      const quarter=Math.round(t*6)/6,k=a+":"+quarter;
      let painted=candidates.get(k);
      if(!painted){
        const mid=restoreConnectedBoots(intactGaitInbetween(seq[a],seq[b],w,h,quarter),w,h,scale);
        const main=analyzePaint(mid,w,h),ref=boxes[nearest];
        const ratio=main.size[main.primary]/ref.size[ref.primary];
        const loss=ref.lower[ref.primary]-main.lower[main.primary];
        painted=ratio>=.91&&ratio<=1.13&&loss<=2*scale &&
          orphanedFoot(main,scale)<=Math.max(4,orphanedFoot(ref,scale))?mid:seq[nearest];
        candidates.set(k,painted);
      }
      pixels=painted;
    }
    const expected=targetAt(phase);
    const painted=analyzePaint(pixels,w,h);
    const [x,y]=solidSole(painted,w,expected,scale);
    // Move whole rows together instead of tearing off individual regions.
    // Hold the torso steady even when we select the other shoe at a transfer.
    const requested=Math.round(expected-x);
    const floor=painted.lower[painted.primary],dy=Math.round(ground-floor);
    const swept=uprightCenter(painted,w);
    const torso=bodyCenter+clamp((swept-bodyCenter)*.24,-2*scale,2*scale)-swept;
    const dx=Math.round(clamp(requested,torso-shoeTaper*scale,torso+shoeTaper*scale));
    const hip=painted.top+Math.round((floor-painted.top)*.50);
    const grounded=shiftPaintAsRows(pixels,w,h,torso,dx,dy,hip,y);
    for(let row=ground+1;row<h;row++)grounded.fill(0,row*w*4,(row+1)*w*4);
    cels.push(grounded);
    contacts.push([(x+dx)/scale,(y+dy)/scale]);
  }
  return {cels,contacts};
}
