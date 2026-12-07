import { gaitInbetween } from "./GaitInbetween";
import { buildIntactStride, prefersIntactWalk } from "./IntactGait";

const GAIT_KEYS = 24;
export const GAIT_CELS = GAIT_KEYS * 2;
export const GAIT_GROUND = 126;

export type GaitContact = readonly [supportX: number, groundY: number];
export type AlternatingGait = {
  step: number;
  center: number;
  wheeled: boolean;
  maxOriginCorrection?: number;
  contacts: readonly GaitContact[];
};

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const ease = (x: number) => x * x * (3 - 2 * x);
const lerp = (x: number, y: number, t: number) => x + (y - x) * t;
const frac = (x: number) => { const r = x % 1; return r < 0 ? r + 1 : r; };
type Point = { x: number; y: number };
type Feet = { plant: Point; swing: Point; body: number; side: 0 | 1 };

export function gaitPose(phase: number, step: number, lift: number, center: number, ground = GAIT_GROUND): Feet {
  const at = frac(phase) * 2;
  const t = at % 1;
  const side = (at < 1 ? 0 : 1) as 0 | 1;
  return {
    // While one foot is down it travels backwards in torso coordinates by
    // exactly the distance the torso advances in world coordinates.
    plant: { x: center + step * (.5 - t), y: ground },
    swing: { x: center + step * (-.5 + ease(t)), y: ground - lift * Math.sin(Math.PI * t) ** 1.15 },
    body: -.65 * (Math.sin(Math.PI * t) ** 2),
    side,
  };
}

export function sampleAlternatingGait(gait: AlternatingGait, previous: number, travel: number) {
  const length = gait.step * 2;
  const position = frac((previous + Math.max(0, travel)) / length) * length;
  const phase = position / length;
  const half = gait.contacts.length / 2;
  const pass = phase * 2;
  const side = pass >= 1 ? 1 : 0;
  // Use the exact same contact-half boundary as gaitPose, including at
  // fractional displacements near the change of supporting leg.
  const index = side * half + Math.min(half - 1, Math.floor((pass - side) * half));
  const [drawnSupport, ground] = gait.contacts[index];
  const target = gaitPose(phase, gait.step, 0, gait.center);
  return { position, frameIndex: index, ground: gait.wheeled ? GAIT_GROUND : ground,
    correction: gait.wheeled ? 0 : clamp(target.plant.x - drawnSupport, -(gait.maxOriginCorrection??Infinity), gait.maxOriginCorrection??Infinity),
    shadow: gait.center,
  };
}

type KeyPose = {
  pixels: Uint8Array | Uint8ClampedArray;
  footA: Point;
  footB: Point;
  hip: number;
  mid: number;
  height: number;
  width: number;
  h: number;
  frame: number;
  headX: number;
  top: number;
};

function analyze(pixels: KeyPose["pixels"], w: number, h: number, frame: number): KeyPose {
  const alpha = (x: number, y: number) => pixels[(y * w + x) * 4 + 3];
  let top = h, bottom = -1, left = w, right = -1;
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) if (alpha(x,y)>=140) {
    top=Math.min(top,y);bottom=Math.max(bottom,y);left=Math.min(left,x);right=Math.max(right,x);
  }
  const height = Math.max(22, bottom-top+1);
  const hip = Math.round(bottom - height*.43);
  const torsoXs: number[]=[];
  const torsoY = Math.max(0,hip-4);
  for(let x=0;x<w;x++) if(alpha(x,torsoY)>=140 && Math.abs(x-w/2)<height*.40) torsoXs.push(x);
  const center = torsoXs.length ? torsoXs[(torsoXs.length/2)|0] : (left+right)/2;
  const mid = Number.isFinite(center) ? clamp(center, w*.34, w*.66) : w/2;
  const points: Array<readonly [number,number]> = [];
  const floor = Math.max(0,bottom);
  const maxSpan = Math.max(18,height*.42);
  for (let y=Math.max(0,floor-Math.max(9,Math.round(height*.21)));y<=floor;y++) {
    const weight = 1 + (y-floor+11)*.043;
    for (let x=Math.max(1,Math.ceil(mid-maxSpan));x<Math.min(w-1,mid+maxSpan);x++) {
      if (alpha(x,y)>=140) points.push([x,weight]);
    }
  }
  let a=mid-height*.12,b=mid+height*.12;
  for(let i=0;i<4;i++){
    let al=0, bl=0, aw=0, bw=0;
    for(const [x,k] of points) {
      if(Math.abs(x-a)<=Math.abs(x-b)){al+=x*k;aw+=k}else{bl+=x*k;bw+=k}
    }
    if(aw)a=al/aw;if(bw)b=bl/bw;
  }
  if(Math.abs(a-b)<Math.max(6,height*.09)){a=mid-height*.11;b=mid+height*.11}
  const split=(a+b)/2;
  const getFoot=(x:number, side:number): Point=>{
    for(let y=floor;y>=hip;y--){
      const cols:number[]=[];
      for(let k=Math.max(1,Math.floor(x-height*.18));k<=Math.min(w-2,Math.ceil(x+height*.18));k++){
        if((side===0?k<=split:k>split)&&alpha(k,y)>=125&&(alpha(k-1,y)+alpha(k+1,y))>=150) cols.push(k);
      }
      if(cols.length>=2)return {x:(cols[0]+cols.at(-1)!)/2,y};
    }
    return {x,y:floor};
  };
  let headSum=0,headN=0;
  const headDepth=Math.max(5,Math.round(height*.15));
  for(let y=top;y<Math.min(h,top+headDepth);y++)for(let x=Math.max(0,Math.floor(mid-height*.28));x<Math.min(w,mid+height*.28);x++){
    if(alpha(x,y)>=130){headN++;headSum+=x;}
  }
  return {pixels,footA:getFoot(a,0),footB:getFoot(b,1),hip,mid,height,width:w,h,frame,headX:headN?headSum/headN:mid,top};
}

function family(key: string) {
  const base=key.replace(/_(ssj|ui)$/,"");
  if (/^optimus_ssj$/.test(key)) return {stride:.44,lift:0,wheel:true};
  if (["minipekka","optimus","madara"].includes(base)) return {stride:.32,lift:.109,wheel:false};
  if (["naruto","spiderman","cyberninja","leonardo"].includes(base)) return {stride:.45,lift:.181,wheel:false};
  if (base==="gojo") return {stride:.42,lift:.089,wheel:false};
  if (["frieren","jotaro","itachi"].includes(base)) return {stride:.42,lift:.152,wheel:false};
  return {stride:.42,lift:.156,wheel:false};
}
const rank = (ordered: readonly Point[]) => ordered[0].x <= ordered[1].x ? ordered : [ordered[1],ordered[0]];

// Each leg keeps its own painted pixels as it moves through the other leg's
// screen position. Sorting left-to-right every cel swaps the boots at the
// crossing. That can make one knee seem to kick back or skip a step.
function articulateGojoFeet(frames: readonly KeyPose[], torso: KeyPose["pixels"],
  phase: number, stride: number, lift: number, center: number, ground: number, refineTransformedBoot = false) {
  const {width:w,h} = frames[0];
  const scale=w/192;
  const body=analyze(torso,w,h,0);
  const model=frames.reduce((a,b) => separation(b)>separation(a)?b:a);
  function separation(f:KeyPose) {
    return f.footB.x-f.footA.x-2.1*Math.abs(f.footA.y-f.footB.y)
      -Math.abs(f.mid-w/2)*.4;
  }
  if (separation(model)<model.height*.20) return null;
  const pose=gaitPose(phase,stride,lift,center,ground);
  const feet=pose.side===0?[pose.swing,pose.plant]:[pose.plant,pose.swing];
  const sourceFeet=[model.footA,model.footB];
  const pelvis=ground-Math.round(model.height*.43);
  // Overlap the painted jacket and the posed trousers over the hip.
  // A hard cutoff at one raster row leaves a visible line during a stride.
  const joinStart=pelvis-1;
  const joinEnd=pelvis+Math.round(model.height*.143);
  const srcSplitY=model.hip-1;
  const bottom=Math.max(body.footA.y,body.footB.y);
  const oldHip=body.hip+ground-bottom;
  const torsoShift=pelvis-oldHip;
  const out=new Uint8Array(w*h*4);
  const alphaAt=(pixels: KeyPose["pixels"],x:number,y:number) =>
    x>=0&&x<w&&y>=0&&y<h?pixels[(y*w+x)*4+3]:0;
  const skinAt=(pixels:KeyPose["pixels"],x:number,y:number) => {
    if(alphaAt(pixels,x,y)<85)return false;
    const j=(y*w+x)*4;
    return pixels[j]>75&&pixels[j]>pixels[j+2]*1.34&&pixels[j+1]>pixels[j+2]*1.06;
  };
  const paint=(pixels:KeyPose["pixels"],x:number,y:number,dx:number,dy:number) => {
    x=Math.round(x);y=Math.round(y);
    if(alphaAt(pixels,x,y)<55)return;
    const si=(y*w+x)*4,di=(dy*w+dx)*4;
    out[di]=pixels[si];out[di+1]=pixels[si+1];out[di+2]=pixels[si+2];out[di+3]=pixels[si+3];
  };
  for (const leg of [0,1] as const) {
    const old=sourceFeet[leg], target=feet[leg];
    const liftPx=ground-target.y;
    const hipX=leg===0?-model.height*.023:model.height*.023;
    const sourceLane=(f:number,sy:number)=>{
      const base=lerp(model.mid,old.x,f);
      const divider=lerp(model.mid,(sourceFeet[0].x+sourceFeet[1].x)/2,f);
      let left=w,right=-1;
      for(let sx=Math.max(0,Math.floor(base-model.height*.19));sx<=Math.min(w-1,Math.ceil(base+model.height*.19));sx++){
        if((leg===0?sx<=divider:sx>=divider) && alphaAt(model.pixels,sx,sy)>=135){
          left=Math.min(left,sx);right=Math.max(right,sx);
        }
      }
      if(right<left)return base;
      return lerp(base,(left+right)/2,ease(clamp((f-.24)*2.15,0,1)));
    };
    const shoe=sourceFeet[1];
    const shoeHeight=Math.max(3,Math.round(model.height*.085));
    const cuff=shoe.y-shoeHeight;
    const anklePixels:number[]=[];
    for(let u=Math.round(shoe.x-model.height*.11);u<=shoe.x+model.height*.11;u++)
      if(alphaAt(model.pixels,u,cuff+1)>=135)anklePixels.push(u);
    const cuffX=anklePixels[anklePixels.length>>1]??Math.round(shoe.x);
    const swingProgress=frac(phase)*2%1;
    // Raise the heel as this foot leaves the floor, then bring the toes up
    // before it lands. The planted boot stays flat and anchored.
    const pitch=leg===pose.side
      ? .38*Math.sin(2*Math.PI*swingProgress)*Math.sin(Math.PI*swingProgress) : 0;
    const cos=Math.cos(pitch),sin=Math.sin(pitch);
    const soleY=Math.round(target.y);
    const ankleY=soleY-shoeHeight*.67;
    for(let y=joinStart;y<=Math.min(ground,soleY+Math.ceil(Math.abs(sin)*model.height*.12));y++){
      const f=clamp((y-pelvis)/Math.max(5,target.y-pelvis),0,1);
      const linear=lerp(center+hipX,target.x,f);
      for(let x=Math.max(0,Math.floor(linear-model.height*.24));x<=Math.min(w-1,Math.ceil(linear+model.height*.24));x++){
        // Rotate through the ankle and ease the rotation into the shin, so
        // the boot stays joined to the leg instead of swiveling by itself.
        const ankleBlend=ease(clamp(1+(y-ankleY)/Math.max(3,shoeHeight*1.55),0,1));
        const dx=x-target.x,dy=y-ankleY;
        const localX=x+ankleBlend*(dx*(cos-1)+dy*sin);
        const localY=y+ankleBlend*(dy*(cos-1)-dx*sin);
        if(localY>soleY+.5)continue;
        const q=clamp((localY-pelvis)/Math.max(5,soleY-pelvis),0,1);
        const sy=Math.round(lerp(model.hip,old.y,q));
        const lane=sourceLane(q,sy);
        const shift=lerp(center+hipX,target.x,q)+Math.sin(Math.PI*q)*liftPx*.62-lane;
        const divider=lerp(model.mid,(sourceFeet[0].x+sourceFeet[1].x)/2,q);
        const shoeY=shoe.y-(soleY-localY);
        const sole=shoeY>shoe.y-shoeHeight;
        let sx=sole?shoe.x+(localX-target.x)*1.08:localX-shift;
        if(sole && refineTransformedBoot) {
          // Taper only the toe of the transformed boot, keeping the ankle
          // and the centre of the support exactly where the rig put them.
          // Blend the narrowing from cuff to sole so it doesn't pop mid-step.
          const nearSole=ease(clamp((shoeY-cuff)/shoeHeight,0,1));
          const toe=Math.max(0,sx-Math.max(cuffX,shoe.x-1.2*scale));
          sx+=toe*.53*nearSole;
        }
        let sampleY=sole?shoeY:sy;
        const valid=sole?Math.abs(sx-shoe.x)<=model.height*.125
          : (leg===0?sx<=divider+.6*scale:sx>=divider-.6*scale) &&
            Math.abs(sx-lane)<=model.height*.14 && sy>=srcSplitY-2*scale;
        if(!valid || alphaAt(model.pixels,Math.round(sx),Math.round(sampleY))<80){
          // The rear-leg raster sometimes ends before the shared boot starts.
          // Continue the cuff through that tiny junction using its own paint.
          const cuffT=ease(clamp((shoeY-cuff+4)/5,0,1));
          const ankle=lerp(shift+lane,target.x+cuffX-shoe.x,cuffT);
          if(shoeY<cuff-4 || shoeY>cuff+1 || Math.abs(localX-ankle)>model.height*.044)continue;
          sx=cuffX;sampleY=cuff+1;
        }
        if(skinAt(model.pixels,Math.round(sx),Math.round(sampleY)))continue;
        // Slight depth contrast with the far leg, without changing costume.
        if(leg===0){
          const ix=Math.round(sx), n=(y*w+x)*4;
          if(alphaAt(model.pixels,ix,sampleY)<55)continue;
          paint(model.pixels,sx,sampleY,x,y);
          out[n]*=.90;out[n+1]*=.90;out[n+2]*=.93;
        } else paint(model.pixels,sx,sampleY,x,y);
      }
    }
  }
  for(let y=0;y<=Math.min(ground,joinEnd+5*scale);y++){
    const sourceY=y-ground+bottom-torsoShift;
    const feather=ease(clamp((y-joinStart)/Math.max(1,joinEnd-joinStart),0,1));
    for(let x=0;x<w;x++){
      const sourceX=Math.round(x-(center-body.mid));
      if(alphaAt(torso,sourceX,sourceY)<55)continue;
      const si=(sourceY*w+sourceX)*4,di=(y*w+x)*4;
      // Arms and fists may pass in front of the jacket seam.
      if(y<joinStart){paint(torso,sourceX,sourceY,x,y);continue}
      const dist=Math.abs(x-center);
      if(dist>model.height*.135 && y<=pelvis+Math.round(model.height*.102)){
        paint(torso,sourceX,sourceY,x,y);
        continue;
      }
      let fistOrCuff=skinAt(torso,sourceX,sourceY);
      if(!fistOrCuff && dist>model.height*.075){
        const reach=Math.max(3,Math.round(model.height*.102));
        cuff: for(let dy=0;dy<=reach;dy++)for(let dx=-2;dx<=2;dx++){
          if(skinAt(torso,sourceX+dx,sourceY+dy)){fistOrCuff=true;break cuff}
        }
      }
      if(fistOrCuff){paint(torso,sourceX,sourceY,x,y);continue}
      if(y>joinEnd)continue;
      if(out[di+3]<55){
        // Keep the core of the hips connected on narrowing/crossing poses,
        // but don't keep an old thigh outside the articulated silhouette.
        if(dist<model.height*.14*(1-feather*.64) && feather<.82)paint(torso,sourceX,sourceY,x,y);
        continue;
      }
      const t=feather*.95;
      for(let c=0;c<3;c++)out[di+c]=Math.round(lerp(torso[si+c],out[di+c],t));
      out[di+3]=Math.max(out[di+3],Math.round(torso[si+3]*(1-t)));
    }
  }
  // The overlap can expose a handful of orphaned pixels from either
  // original pose. Keep anything connected to the figure; remove specks.
  const cleanTop=Math.max(0,joinStart-2),cleanBottom=Math.min(ground,joinEnd+7);
  const seen=new Uint8Array(w*(cleanBottom-cleanTop+1));
  for(let y=cleanTop;y<=cleanBottom;y++)for(let x=0;x<w;x++){
    const seed=(y-cleanTop)*w+x;
    if(seen[seed] || alphaAt(out,x,y)<48)continue;
    seen[seed]=1;
    const patch=[seed];
    let joinsBody=false;
    for(let i=0;i<patch.length;i++){
      const px=patch[i]%w,py=cleanTop+Math.floor(patch[i]/w);
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        const nx=px+dx,ny=py+dy;
        if(alphaAt(out,nx,ny)<48)continue;
        if(ny<cleanTop||ny>cleanBottom){joinsBody=true;continue}
        const n=(ny-cleanTop)*w+nx;
        if(!seen[n]){seen[n]=1;patch.push(n)}
      }
    }
    if(!joinsBody && patch.length<=12)for(const point of patch)out[(cleanTop*w+point)*4+3]=0;
  }
  return out;
}

export function rebuildAlternatingGait(key: string, source: readonly KeyPose["pixels"][], W=192, H=128) {
  const scale = W / 192;
  const ground = Math.round((GAIT_GROUND + 1) * scale) - 1;
  const frames=source.map((p,i)=>analyze(p,W,H,i));
  const sorted=frames.map(f=>f.height).sort((a,b)=>a-b);
  const height=sorted[sorted.length>>1];
  const median=(a:number[])=>a.sort((x,y)=>x-y)[a.length>>1];
  const headOffset=median(frames.map(f=>f.headX-f.mid));
  const bodyTop=median(frames.map(f=>f.top-Math.max(f.footA.y,f.footB.y)));
  const style=family(key);
  const center=Math.round(W/2), stride=clamp(height*style.stride,16*scale,36*scale);
  const cycle: AlternatingGait={center:center/scale,step:stride/scale,wheeled:style.wheel,contacts:[]};
  if (prefersIntactWalk(key)) {
    const narrowBoots=key.startsWith("spiderman");
    const rebuilt=buildIntactStride(source,W,H,GAIT_CELS,ground,
      phase=>gaitPose(phase,stride,height*style.lift,center,ground).plant.x,narrowBoots?4:Infinity);
    return {...rebuilt,cycle:{...cycle,...(narrowBoots?{maxOriginCorrection:2}:{}),contacts:rebuilt.contacts}};
  }
  const contacts: GaitContact[]=[];
  const cels: Uint8Array[]=[];

  const needsArticulatedFeet = /^gojo(?:_ssj)?$/.test(key);
  const riggedTorso: Uint8Array[]=[];
  let lastSelected=0;
  for(let i=0;i<GAIT_KEYS;i++) {
    const phase=i/GAIT_KEYS;
    const dst=gaitPose(phase,stride,height*style.lift,center,ground);
    const p=rank([dst.plant,dst.swing]);
    // Use a paint source whose articulated ankles already resemble the rig.
    // A phase penalty retains opposite arm swings instead of recycling a pose.
    const expected=phase*frames.length;
    const loopDistance=(n:number)=>Math.min(Math.abs(n-expected),frames.length-Math.abs(n-expected));
    const value=(f:KeyPose)=>{
      const left=f.footA,right=f.footB;
      const leftLift=Math.max(left.y,right.y)-left.y, rightLift=Math.max(left.y,right.y)-right.y;
      const dist=Math.abs((left.x-f.mid)-(p[0].x-center))+
        Math.abs((right.x-f.mid)-(p[1].x-center));
      return dist*.66 + Math.abs(leftLift-(ground-p[0].y))*.72+
        Math.abs(rightLift-(ground-p[1].y))*.72 + loopDistance(f.frame)*.83*scale;
    };
    let src=frames[Math.max(lastSelected,Math.floor(expected))%frames.length];
    if(!style.wheel) {
      // Preserve the chronological order of the two existing arm/hip swings.
      // Do not jump across a half stride just because a boot was closer there.
      const expectedHalf = i < GAIT_KEYS / 2 ? 0 : 1;
      const window = Math.max(1.5, frames.length * .09);
      for(const f of frames) {
        const half = f.frame < frames.length / 2 ? 0 : 1;
        if(half===expectedHalf && f.frame>=lastSelected && f.frame<=lastSelected+2 && loopDistance(f.frame)<=window && value(f)<value(src)) src=f;
      }
    }
    lastSelected=src.frame;
    const buffer=new Uint8Array(W*H*4);
    const bodyShift=clamp(center-src.mid,-height*.10,height*.10);
    const groundShift=ground - Math.max(src.footA.y,src.footB.y);
    const sample=(x:number,y:number,j:number,write=true)=>{
      const X=Math.round(x),Y=Math.round(y);
      if(X<0||X>=W||Y<0||Y>=H)return false;
      const s=(Y*W+X)*4;
      if(src.pixels[s+3]<56)return false;
      if(write) {buffer[j]=src.pixels[s];buffer[j+1]=src.pixels[s+1];buffer[j+2]=src.pixels[s+2];buffer[j+3]=src.pixels[s+3]}
      return true;
    };
    const pelvis=src.hip+groundShift;
    const legs=[src.footA,src.footB].map((old,l)=>{
      const desired=p[l];
      return {old,newX:old.x+bodyShift+clamp(desired.x-(old.x+bodyShift),-height*.31,height*.31),
        newY:desired.y, left:l===0};
    });
    const preserveArmor = /^(itachi_ssj|madara_ssj|jotaro_ssj|dio_ssj|optimus|frieren_ssj|leonardo)$/.test(key);
    const narrow = Math.abs(src.footA.x - src.footB.x) < height*.12;
    const preserveSilhouette = preserveArmor || narrow;
    const compensateHead=!preserveArmor && !style.wheel;
    const headX=compensateHead?clamp((headOffset-(src.headX-src.mid))*.76,-4.2*scale,4.2*scale):0;
    const headY=compensateHead?clamp((bodyTop-(src.top-Math.max(src.footA.y,src.footB.y)))*.65,-3.2*scale,3.2*scale):0;
    const originalSupport = [src.footA,src.footB].sort((a,b)=>
      (Math.abs(a.x + bodyShift - dst.plant.x) + (Math.max(src.footA.y,src.footB.y)-a.y)*2) -
      (Math.abs(b.x + bodyShift - dst.plant.x) + (Math.max(src.footA.y,src.footB.y)-b.y)*2))[0];
    const supportShift=clamp(dst.plant.x-originalSupport.x-bodyShift,-height*.25,height*.25);
    for(let y=0;y<=ground;y++) for(let x=0;x<W;x++){
      const j=(y*W+x)*4;
      if(style.wheel||y<=pelvis+1){
        const t=clamp((pelvis-y)/Math.max(1,height*.48),0,1);
        const lean=Math.sin(phase*Math.PI*4)*height*.036*t;
        const wheelBob=style.wheel ? Math.sin(phase*Math.PI*4)*.75*scale : 0;
        sample(x-bodyShift-lean-headX*t*t,y-groundShift-dst.body*t*scale-wheelBob*t-headY*t*t,j);
        continue;
      }
      if (preserveSilhouette) {
        const weight=ease(clamp((y-pelvis)/Math.max(3,ground-pelvis),0,1));
        sample(x-bodyShift-supportShift*weight,y-groundShift,j);
        continue;
      }
      // Skirts, capes, wings and swords outside the calf lanes keep their
      // painted silhouette. Each leg has its own continuous anchored warp.
      const alphaOutside=Math.abs(x-center)>height*.44;
      if(alphaOutside) sample(x-bodyShift,y-groundShift,j);
      for(const leg of legs) {
        const span=Math.max(5,leg.newY-pelvis);
        const fraction=clamp((y-pelvis)/span,0,1.12);
        const wx=Math.min(1,fraction)**1.30;
        const sy=src.hip+fraction*(leg.old.y-src.hip);
        const sx=x-bodyShift-(leg.newX-leg.old.x-bodyShift)*wx;
        const lane=(src.footA.x+src.footB.x)*.5;
        const activeBoundary=lerp(src.mid,lane,Math.min(1,fraction));
        if((leg.left?sx<=activeBoundary+.55*scale:sx>=activeBoundary-.55*scale)&&
           Math.abs(sx-src.mid)<height*.49) sample(sx,sy,j);
      }
    }

    const planted = style.wheel ? center : dst.plant.x;
    // Measure the rendered foot lane after resampling to keep the drawn
    // contact attached to the physically computed plant as video advances.
    let groundPainted=ground;
    let anchor=planted;
    for(let y=ground;y>=ground-5*scale;y--){
      const foot:number[]=[];
      for(let x=Math.max(0,Math.floor(planted-height*.16));x<=Math.min(W-1,Math.ceil(planted+height*.16));x++){
        if(buffer[(y*W+x)*4+3]>=125)foot.push(x);
      }
      if(foot.length>=2){
        groundPainted=y;
        anchor=clamp((foot[0]+foot.at(-1)!)/2,planted-3*scale,planted+3*scale);
        break;
      }
    }
    // Use normalized art for the torso. Feet are independent of source frame
    // selection and are rendered afresh for all 48 phases below.
    if (needsArticulatedFeet) {
      const plain = frames[Math.floor(expected) % frames.length];
      const fixed = new Uint8Array(W*H*4);
      const normalX=Math.round(center-plain.mid);
      const normalY=ground-Math.max(plain.footA.y,plain.footB.y);
      for(let y=0;y<=ground;y++){
        const sy=y-normalY;
        if(sy<0||sy>=H)continue;
        for(let x=0;x<W;x++){
          const sx=x-normalX;
          if(sx<0||sx>=W)continue;
          const n=(sy*W+sx)*4;
          const j=(y*W+x)*4;
          for(let c=0;c<4;c++)fixed[j+c]=plain.pixels[n+c];
        }
      }
      riggedTorso.push(fixed);
    }
    contacts.push([anchor/scale,groundPainted/scale]);
    cels.push(buffer);
  }
  const dense: Uint8Array[] = [];
  const denseContacts: GaitContact[] = [];
  for (let i=0;i<GAIT_KEYS;i++) {
    dense.push(cels[i]);
    denseContacts.push(contacts[i]);
    const next=(i+1)%GAIT_KEYS;
    const blend=gaitInbetween(cels[i],cels[next],W,H);
    // The in-between owns its support marker. At the heel transfer don't
    // average two different feet, which would drag the character sideways.
    const phase=(i+.5)/GAIT_KEYS;
    const target=gaitPose(phase,stride,height*style.lift,center,ground).plant.x;
    let measured=target, line=ground;
    for(let y=ground;y>=ground-5*scale;y--){
      const foot:number[]=[];
      for(let x=Math.max(0,Math.floor(target-height*.17));x<=Math.min(W-1,Math.ceil(target+height*.17));x++){
        if(blend[(y*W+x)*4+3]>=115)foot.push(x);
      }
      if(foot.length>=2){
        line=y;measured=clamp((foot[0]+foot.at(-1)!)/2,target-2.6*scale,target+2.6*scale);break;
      }
    }
    // There is no art underneath the stage's foot line.
    for(let y=ground+1;y<H;y++)blend.fill(0,y*W*4,(y+1)*W*4);
    dense.push(blend);
    denseContacts.push([measured/scale,line/scale]);
  }
  if (needsArticulatedFeet) {
    const lift=height*style.lift;
    for(let i=0;i<GAIT_CELS;i++){
      const a=i>>1,b=(a+1)%GAIT_KEYS;
      const torso=i%2 ? gaitInbetween(riggedTorso[a],riggedTorso[b],W,H) : riggedTorso[a];
      const clean=articulateGojoFeet(frames,torso,i/GAIT_CELS,stride,lift,center,ground,key==="gojo_ssj");
      if (!clean) break;
      const {plant}=gaitPose(i/GAIT_CELS,stride,lift,center,ground);
      dense[i]=clean;
      denseContacts[i]=[plant.x/scale,ground/scale];
    }
  }
  return { cycle:{...cycle,contacts:denseContacts},cels:dense };
}
