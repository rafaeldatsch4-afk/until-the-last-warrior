import { ROSTER_LANDMARKS } from '../../game/sprites/RosterCombatPolish.ts';
import { jotaroLaunch } from './jotaro.mjs';
import { POWER_HAND_TRACKS, powerLaunchProfile } from '../../game/sprites/PowerLaunchProfiles.ts';

const mix = (a,b,t) => [Math.round(a[0] + (b[0]-a[0])*t), Math.round(a[1] + (b[1]-a[1])*t)];

function setPixel(pixels, W, x, y, color) {
  if (x >= 0 && x < W && y >= 0 && y < pixels.length / 4 / W) pixels.set(color, (y*W+x)*4);
}

// Restrict the striking accent to the extended forearm/palm and to its artist
// coordinates. No color flashes or drawn energy in the sprite atlas.
function gokuHandArt(W, pixels, point, fighter, phase) {
  const [x,y] = point;
  const ink=[39,23,30,255], shadow=[138,77,57,255];
  const warm=[224,153,105,255], skin=[247,184,129,255], glint=[255,214,158,255];
  // The forward cel carries two separate palms; the far hand sits two pixels
  // higher, leaving a narrow slit of negative space ahead of the near hand.
  const far = [
    [[-2,-5],ink],[[-1,-6],ink],[[0,-6],ink],[[1,-5],ink],[[2,-5],ink],
    [[-3,-4],ink],[[-2,-4],warm],[[-1,-4],skin],[[0,-4],glint],[[1,-4],warm],[[2,-4],ink],
    [[-3,-3],shadow],[[-2,-3],skin],[[-1,-3],glint],[[0,-3],skin],[[1,-3],shadow],[[2,-3],ink],
    [[-2,-2],shadow],[[-1,-2],warm],[[0,-2],shadow],[[1,-2],ink],
  ];
  if (phase === 5) for(const [[dx,dy],c] of far) setPixel(pixels,W,x+dx,y+dy,c);
  // Two distinct thumb knuckles when the body twists through the carry.
  if(phase === 3 || phase === 4) {
    const ui = fighter.endsWith('_ui');
    for (const [[dx,dy],c] of far) if(dx<=1 && dy>=-5) setPixel(pixels,W,x+dx-(ui?1:0),y+dy+1,c);
  }
}

// Reposition at most three logical pixels of upper body weight while leaving
// all art below the belt untouched. This adds readable in-betweens to authored
// clothing and gear without crossfading two outlines or drifting feet.
function upperWeight(pixels,W,H,dx,holdY) {
  if (!dx && !holdY) return Buffer.from(pixels);
  const out=Buffer.alloc(pixels.length);
  for(let y=0;y<H;y++){
    const body=Math.max(0,Math.min(1,(103-y)/17));
    const sy=Math.max(0,Math.min(H-1,y-Math.round(holdY*body)));
    const shift=Math.round(dx*body);
    for(let x=0;x<W;x++){
      const sx=x-shift;
      if(sx>=0&&sx<W) pixels.copy(out,(y*W+x)*4,(sy*W+sx)*4,(sy*W+sx+1)*4);
    }
  }
  return out;
}

// Bent elbows place the intermediate cupped hands closer to the belt. Warp
// only the released forearm strip of the authored in-between; the face, shoulders,
// belt and boots are identical to the corresponding source drawing.
function bendCarry(pixel,W,fighter) {
  const ui=fighter.endsWith('_ui');
  const y0=ui?83:85, y1=ui?98:101;
  const pivot=fighter==='goku'?92:94;
  const src=Buffer.from(pixel);
  for(let y=y0;y<=y1;y++){
    const weight=Math.max(0,Math.min(1,(y-y0)/2,(y1-y)/2));
    const compression=1-.47*weight;
    for(let x=pivot;x<Math.min(160,W);x++){
      const sample=pivot+Math.round((x-pivot)/compression);
      const to=(y*W+x)*4;
      if(sample>=W) pixel.fill(0,to,to+4);
      else src.copy(pixel,to,(y*W+sample)*4,(y*W+sample+1)*4);
    }
  }
}

export default function addPowerLaunch({fighter,atlas,cell,packCell,W,H}) {
  const { shapes }=powerLaunchProfile(fighter);
  const shape=shapes??[5,0,1,2,2,3,4,4,5];
  const track=POWER_HAND_TRACKS[fighter]??[atlas.motions.windup,atlas.motions.windup,atlas.motions.special];
  const [back, middle, front]=track;
  const weight=fighter==='optimus_ssj'?[0,0,0,0,0,0,0,0,0]:[0,-1,-2,0,3,0,1,-1,0];
  const drop=fighter==='optimus_ssj'?[0,0,0,0,0,0,0,0,0]:[0,0,1,0,0,0,0,1,0];
  const points=[atlas.motions.windup,mix(atlas.motions.windup,back,.68),back,middle,mix(middle,front,.48),front,mix(front,back,.25),mix(front,back,.65),atlas.motions.windup];
  const allHands=atlas.motions.frames??={};
  for (let i=0;i<shape.length;i++){
    const key='launch-'+i;
    const staffRelease = fighter === 'frieren_ssj' && i === 5;
    // The transformed special-3 painting omits the staff. Keep the intact
    // jeweled staff from the extension cel for the actual beam release.
    const px=staffRelease ? Buffer.from(cell('punch-3')) : upperWeight(cell('special-'+shape[i]),W,H,weight[i],drop[i]);
    const p=(fighter.startsWith("minipekka") ? allHands["special-"+shape[i]] : undefined) ?? points[i];
    const w=Math.max(0,Math.min(1,(103-p[1])/17));
    const point=[p[0]+Math.round(weight[i]*w),p[1]+Math.round(drop[i]*w)];
    if(/^goku(?:_ssj|_ui)?$/.test(fighter)) {
      if(i===3) {
        bendCarry(px,W,fighter);
        point[0]=fighter==='goku'?101:104;
        // Remove the old far-arm tips that might survive the eased boundaries.
        for(let y=84;y<=99;y++) {
          const from=(y*W+point[0]+8)*4;
          px.fill(0,from,(y*W+W)*4);
        }
        point[1]=fighter==='goku'?91:fighter.endsWith('_ssj')?93:89;
      } else if(i===4) {
        point[0]=fighter==='goku'?115:fighter.endsWith('_ssj')?112:114;
        point[1]=fighter==='goku'?87:fighter.endsWith('_ssj')?91:87;
      }
      gokuHandArt(W,px,point,fighter,i);
    }
    allHands[key]=ROSTER_LANDMARKS[fighter]?.[key] ?? point;
    const paint = fighter === 'jotaro_ssj' ? jotaroLaunch({cell,W,H,atlas},i,point) : null;
    packCell(key,paint ?? px);
  }
}
