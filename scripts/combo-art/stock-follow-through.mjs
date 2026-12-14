// For Saitama only. Work in the original 192×128
// pixel grid: no interpolation, no invented pixels, no runtime drawing.
const style = {
  saitama: {walk: 3, hang: 0.55, near: [2, 3, -2], kick: [-2, -3, 2]},
};

const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const smooth=t=>t*t*(3-2*t);

/** Shear shoulders/upper torso, retaining the exact face, neckline and legs. */
export function stockShoulder(pixels,w,h,amount,bounds) {
  if(!amount) return Buffer.from(pixels);
  let top=h, bottom=-1;
  for(let y=0;y<h;++y) for(let x=0;x<w;++x) {
    if(pixels[(y*w+x)*4+3]>=120) {top=Math.min(top,y);bottom=Math.max(bottom,y);}
  }
  if(bottom-top<30) return Buffer.from(pixels);
  const height=bottom-top+1;
  const hairline=top+Math.ceil(height*.23);
  const shoulder=top+Math.ceil(height*.42);
  const hip=top+Math.floor(height*.59);
  const span=w*4;
  const result=Buffer.from(pixels);
  for(let y=hairline+1;y<hip;y++) {
    const weight=y<=shoulder
      ? smooth(clamp((y-hairline)/(shoulder-hairline),0,1))
      : smooth(clamp((hip-y)/(hip-shoulder),0,1));
    let dx=Math.round(weight*amount);
    if(bounds && dx) {
      const row=y*span;
      let left=w,right=-1;
      for(let x=bounds.x;x<bounds.x+bounds.w;x++) if(pixels[row+x*4+3]) {
        left=Math.min(left,x); right=x;
      }
      if(right<0) continue;
      dx=clamp(dx,bounds.x-left,bounds.x+bounds.w-1-right);
    }
    if(!dx) continue;
    const row=y*span;
    // Leave the stock frame intact rather than crop a reaching arm.
    for(let x=dx<0?0:w-dx;x<(dx<0?-dx:w);x++)
      if(pixels[row+x*4+3]) return Buffer.from(pixels);
    result.fill(0,row,row+span);
    const start=Math.max(0,-dx), end=Math.min(w,w-dx);
    Buffer.from(pixels.buffer,pixels.byteOffset,pixels.byteLength).copy(
      result,row+(start+dx)*4,row+start*4,row+end*4);
  }
  return result;
}

export default function addStockFollowThrough({fighter,cell,packCell,replaceStockPixels,atlas,W,H,locomotion}) {
  const spec=style[fighter];
  if(!spec) return false;
  for(let i=0;i<locomotion.cels.length;i++){
    const phase=i/locomotion.cels.length*2*Math.PI;
    // The second harmonic places the shoulder before or after the weight
    // transfer rather than mirroring a static full-body bob.
    const amount=spec.walk*(.82*Math.cos(phase)+.18*Math.sin(phase*2+spec.hang));
    packCell('stride-'+i,stockShoulder(locomotion.cels[i],W,H,amount));
  }
  for(const [name,samples] of [['punch',spec.near],['kick',spec.kick]]){
    // Leave the contact, sockets, ready and complete recovery originals alone.
    const [wind,commit,recover]=samples;
    for(const [index,amount] of [[1,-wind],[2,commit],[4,recover]]) {
      if(fighter==='saitama' && name==='punch' && index<4) continue; // Pressure pulse launches on these cels.
      const key=name+'-'+index;
      replaceStockPixels(key,stockShoulder(cell(key),W,H,amount,atlas.frames[key].spriteSourceSize));
    }
  }
  return true;
}
