// Native-resolution pixel edits worked over the stock Jotaro atlases. The
// original coat, cap, chain, footing, Stand head, torso and shoulder stay.
const RGBA={
  ink:[30,19,39,255],shade:[61,37,86,255],purple:[103,66,149,255],
  rim:[154,107,195,255],goldDark:[97,60,29,255],gold:[194,128,53,255],glint:[225,166,76,255],
};
const range=(n,l,h)=>Math.max(l,Math.min(h,n));
export function polishJotaro(original) {
  const out=Buffer.from(original);
  // Preserve pure outline pixels, alpha, hue order and the dark coat. Lift
  // interior midtones just enough that cloth and gold read at arena scale.
  for(let i=0;i<out.length;i+=4) {
    const [r,g,b,a]=[out[i],out[i+1],out[i+2],out[i+3]];
    if(a < 170) continue;
    const hi=Math.max(r,g,b),lo=Math.min(r,g,b),l=(r+2*g+b)/4;
    let delta=0;
    if(l>=38 && l<=116 && hi-lo<=36) delta=Math.round(4.5*Math.sin((l-38)*Math.PI/78));
    else if(r>100 && r>g*1.05 && g>b*1.25) delta=3;
    else if(b>r*1.14 && r>g*1.11 && l>45 && b<214) delta=4;
    for(let c=0;c<3;c++)out[i+c]=range(out[i+c]+delta,0,255);
  }
  return out;
}
function polygon(p,W,H,pts,color){
  for(let y=Math.max(0,Math.min(...pts.map(q=>q[1])));y<=Math.min(H-1,Math.max(...pts.map(q=>q[1])));y++) {
    for(let x=Math.max(0,Math.min(...pts.map(q=>q[0])));x<=Math.min(W-1,Math.max(...pts.map(q=>q[0])));x++) {
      let inside=false;
      for(let i=0,j=pts.length-1;i<pts.length;j=i++) {
        const [ax,ay]=pts[i],[bx,by]=pts[j];
        if((ay>y+.5)!==(by>y+.5) && x+.5<(bx-ax)*(y+.5-ay)/(by-ay)+ax)inside=!inside;
      }
      if(inside)p.set(RGBA[color],(y*W+x)*4);
    }
  }
}
function nativeArm(p,W,H,point,{gesture='finger',near=false}={}) {
  const [x,y]=point;
  const stock=Buffer.from(p);
  if(near) {
    // The near arm is being unfolded, not duplicated: clear its old bent
    // gauntlet and elbow below the original gold shoulder in this source cel.
    for(let ay=62;ay<84;ay++)for(let ax=49;ax<76;ax++) {
      const n=(ay*W+ax)*4;
      if(ax<70 || ay>=67) p.fill(0,n,n+4);
    }
  }
  const hand=(pos)=>pos.map(([dx,dy])=>[x+dx,y+dy]);
  // Two trajectories share the established release point, preserving both
  // directions and runtime sockets. The far arm grows out from the scarf
  // edge; the near arm swings from the original gold shoulder.
  const shoulder=near?[70,57]:[86,61];
  const [sx,sy]=shoulder;
  const elbow=near?[102,74]:[105,57];
  const [ex,ey]=elbow;
  const wrist=x-9;
  polygon(p,W,H,[[sx-3,sy-4],[sx+5,sy-6],[ex+2,ey-5],[wrist+3,y-5],[wrist+3,y+5],[ex+3,ey+6],[ex-3,ey+5],[sx-3,sy+5]],'ink');
  polygon(p,W,H,[[sx-2,sy-3],[sx+4,sy-5],[ex+2,ey-4],[wrist+2,y-4],[wrist+2,y+2],[ex+1,ey+4],[ex-3,ey+3],[sx-2,sy+4]],'shade');
  polygon(p,W,H,[[sx+1,sy-3],[sx+5,sy-3],[ex+2,ey-2],[wrist+1,y-2],[wrist+1,y+1],[ex,ey+2],[sx,sy+2]],'purple');
  // Resample the real painted deltoid into the near/far extension, so the
  // new pixels inherit the lilac facet texture instead of adding a flat
  // geometric band. Keep hard outlines characteristic of the stock cel.
  for(let ax=Math.max(0,sx);ax<wrist;ax++) {
    const center=ax<=ex?sy+(ey-sy)*(ax-sx)/Math.max(ex-sx,1):ey+(y-ey)*(ax-ex)/Math.max(wrist-ex,1);
    for(let ay=Math.floor(center)-5;ay<=Math.floor(center)+5;ay++) {
      const n=(ay*W+ax)*4;
      if(p[n]!==RGBA.purple[0]&&p[n]!==RGBA.shade[0]) continue;
      const sample=((59+Math.min(5,Math.max(0,Math.floor(ay-center+3))))*W+(63+(ax-sx)%7))*4;
      if(stock[sample+3]>160 && stock[sample+2]>stock[sample] && stock[sample]>stock[sample+1]) {
        const t=p[n]===RGBA.purple[0]?.78:.58;
        for(let c=0;c<3;c++)p[n+c]=Math.round(p[n+c]*(1-t)+stock[sample+c]*t);
      }
    }
  }
  // Jotaro stays in front of the Stand. The brim, face and gold detail
  // remain intact even when the arm passes through the same screen area.
  for(let ay=48;ay<=65;ay++)for(let ax=93;ax<=109;ax++) {
    const n=(ay*W+ax)*4;
    const shape=(ay<=57 && ax>=94)||(ay>57 && ax>=95 && ax<=107);
    if(shape&&stock[n+3]>110)stock.copy(p,n,n,n+4);
  }
  polygon(p,W,H,hand([[-13,-4],[-9,-5],[-6,-3],[-7,4],[-11,5],[-14,2]]),'ink');
  polygon(p,W,H,hand([[-12,-3],[-9,-4],[-7,-2],[-8,3],[-11,4],[-13,1]]),'goldDark');
  polygon(p,W,H,hand([[-11,-3],[-9,-3],[-8,-1],[-9,2],[-11,2],[-12,0]]),'gold');
  if(gesture==='finger') {
    polygon(p,W,H,hand([[-9,-3],[-6,-4],[-1,-3],[2,-2],[2,1],[-4,1],[-5,4],[-8,4],[-10,2]]),'ink');
    polygon(p,W,H,hand([[-8,-2],[-5,-3],[-1,-2],[1,-1],[1,0],[-5,0],[-6,2],[-8,2],[-9,1]]),'rim');
    polygon(p,W,H,hand([[-7,-1],[-5,1],[-6,3],[-8,2]]),'purple');
  } else {
    polygon(p,W,H,hand([[-9,-3],[-6,-5],[-2,-6],[2,-4],[4,-1],[4,2],[1,5],[-4,6],[-8,4],[-10,0]]),'ink');
    polygon(p,W,H,hand([[-8,-2],[-5,-4],[-2,-5],[1,-3],[3,-1],[3,1],[0,4],[-4,5],[-7,3],[-9,0]]),'purple');
    polygon(p,W,H,hand([[-3,-4],[-1,-4],[2,-2],[2,0],[-1,2],[-4,0]]),'rim');
    polygon(p,W,H,hand([[-2,-3],[0,-3],[1,-1],[0,0],[-2,-1]]),'glint');
  }
}

export function jotaroLaunch({cell,W,H,atlas},i,point) {
  if(i<4 || i>6) return null;
  const out=Buffer.from(cell('special-2'));
  nativeArm(out,W,H,i===5 ? atlas.motions.punch : point,{gesture:'finger'});
  return out;
}

export default function addJotaro({fighter,cell,packCell,W,H,atlas}) {
  if(fighter!=='jotaro_ssj') return;
  for(const [index,near] of [[0,false],[1,true],[2,false]]) {
    const out=Buffer.from(cell(index===1?'special-1':'special-2'));
    nativeArm(out,W,H,atlas.motions.punch,{gesture:'fist',near});
    packCell('jotaro-ora-'+index,out);
    atlas.motions.frames['jotaro-ora-'+index]=atlas.motions.punch;
  }
}
