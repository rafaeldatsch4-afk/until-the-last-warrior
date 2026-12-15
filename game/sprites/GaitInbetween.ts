// Body-local mapping between consecutive drawings, not whole-sprite fades.
// A coarse bidirectional flow avoids a double limb and costs nothing once the atlas is built.
type RGBA = Uint8Array | Uint8ClampedArray;
type Area = { l: number; t: number; r: number; b: number };
type Vector = readonly [number, number];

function bounds(a: RGBA,b: RGBA,w: number,h: number): Area {
  let l=w,r=0,t=h,bottom=0;
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    if((a[(y*w+x)*4+3]|b[(y*w+x)*4+3])<48)continue;
    l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);bottom=Math.max(bottom,y);
  }
  return {l:Math.max(0,l-9),r:Math.min(w-1,r+9),t:Math.max(0,t-9),b:Math.min(h-1,bottom+9)};
}
function fields(a: RGBA,b: RGBA,w: number,h: number,box: Area,sampleStep: number,range: number) {
  const {l,r,t,b:bot}=box;
  const cw=Math.ceil((r-l)/sampleStep)+1,ch=Math.ceil((bot-t)/sampleStep)+1;
  const vec=new Float32Array(cw*ch*2);
  for(let j=0;j<ch;j++)for(let i=0;i<cw;i++){
    const x=l+i*sampleStep,y=t+j*sampleStep;
    const probes:number[][]=[];
    let occupied=0;
    for(let oy=-4;oy<=4;oy+=2)for(let ox=-4;ox<=4;ox+=2){
      const px=x+ox,py=y+oy;
      if(px<0||py<0||px>=w||py>=h)continue;
      const n=(py*w+px)*4, alpha=a[n+3];
      occupied+=alpha>=64?1:0;probes.push([px,py,n,alpha]);
    }
    if(!occupied)continue;
    let best=Infinity, dxBest=0,dyBest=0;
    for(let dy=-range;dy<=range;dy+=2)for(let dx=-range;dx<=range;dx+=2){
      const s=costFor(dx,dy);
      if(s<best){best=s;dxBest=dx;dyBest=dy}
    }
    const bx=dxBest,by=dyBest;
    for(let dy=by-1;dy<=by+1;dy++)for(let dx=bx-1;dx<=bx+1;dx++){
      if(Math.abs(dx)>range || Math.abs(dy)>range)continue;
      const s=costFor(dx,dy);
      if(s<best){best=s;dxBest=dx;dyBest=dy}
    }
    function costFor(dx:number,dy:number){
      // Penalize windfall matches with large displacement when the neighborhood
      // is flat. Silhouette edges matter more than small palette variations.
      let cost=(Math.abs(dx)*1.7+Math.abs(dy)*2.1)*occupied;
      for(const [px,py,n,alpha] of probes){
        const xx=px+dx,yy=py+dy;
        const inside=xx>=0&&xx<w&&yy>=0&&yy<h;
        const m=(yy*w+xx)*4,beta=inside?b[m+3]:0;
        cost+=Math.abs(alpha-beta)*1.05;
        if(alpha>96&&beta>96)cost+=(Math.abs(a[n]-b[m])+Math.abs(a[n+1]-b[m+1])+Math.abs(a[n+2]-b[m+2]))*.20;
      }
      return cost;
    }
    const k=(j*cw+i)*2;vec[k]=dxBest;vec[k+1]=dyBest;
  }
  return (x:number,y:number): Vector => {
    const fx=Math.max(0,Math.min(cw-1,(x-l)/sampleStep)), fy=Math.max(0,Math.min(ch-1,(y-t)/sampleStep));
    const ix=Math.floor(fx),iy=Math.floor(fy),sx=Math.min(cw-1,ix+1),sy=Math.min(ch-1,iy+1);
    const u=fx-ix,v=fy-iy;
    const k=(iy*cw+ix)*2,m=(iy*cw+sx)*2,n=(sy*cw+ix)*2,o=(sy*cw+sx)*2;
    const val=(c:number) => vec[k+c]*(1-u)*(1-v)+vec[m+c]*u*(1-v)+vec[n+c]*(1-u)*v+vec[o+c]*u*v;
    return [val(0),val(1)];
  };
}

export function gaitInbetween(a: RGBA,b: RGBA,w: number,h: number): Uint8Array {
  const area=bounds(a,b,w,h);
  const scale=w/192,grid=Math.max(7,Math.round(9*scale)),range=Math.min(16,Math.max(6,Math.round(8*scale)));
  const af=fields(a,b,w,h,area,grid,range),bf=fields(b,a,w,h,area,grid,range);
  const out=new Uint8Array(w*h*4);
  const offset=(x:number,y:number)=> {
    x=Math.round(x);y=Math.round(y);
    return x<0||y<0||x>=w||y>=h?-1:(y*w+x)*4;
  };
  for(let y=area.t;y<=area.b;y++) for(let x=area.l;x<=area.r;x++){
    const [ax,ay]=af(x,y), [bx,by]=bf(x,y);
    const xa=x-ax*.5,ya=y-ay*.5,xb=x-bx*.5,yb=y-by*.5;
    const i=offset(xa,ya),j=offset(xb,yb);
    const aa=i<0?0:a[i+3],ba=j<0?0:b[j+3],sum=aa+ba;
    if(sum<132)continue;
    // A limb can uncover new contour pixels, but distant unmatched pixels
    // are ghost edges. Keep a clean opaque outline instead of twin soles.
    const nearby=(pixels:RGBA,sx:number,sy:number)=>{
      for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]]){
        const n=offset(sx+dx,sy+dy);
        if(n>=0 && pixels[n+3]>=124)return true;
      }
      return false;
    };
    if(aa<70 && ba>150 && !nearby(a,xa,ya))continue;
    if(ba<70 && aa>150 && !nearby(b,xb,yb))continue;
    const p=(y*w+x)*4;
    const dominant=aa<90 || ba<90;
    const preferred=aa>=ba?a:b;
    const q=aa>=ba?i:j;
    out[p]=dominant?preferred[q]:Math.round((a[i]*aa+b[j]*ba)/sum);
    out[p+1]=dominant?preferred[q+1]:Math.round((a[i+1]*aa+b[j+1]*ba)/sum);
    out[p+2]=dominant?preferred[q+2]:Math.round((a[i+2]*aa+b[j+2]*ba)/sum);
    out[p+3]=dominant?Math.min(255,Math.round(sum*.89)):Math.min(255,Math.round(sum/2));
  }
  return out;
}

/** Warp a single painted key instead of cross-fading feet, straps or hems. */
export function intactGaitInbetween(a:RGBA,b:RGBA,w:number,h:number,t:number, protectedUpper?: readonly [start: number, end: number]):Uint8Array {
  const forward=t<=.5, pixels=forward?a:b, next=forward?b:a;
  const amount=forward?t:1-t;
  const box=bounds(a,b,w,h),scale=w/192;
  const vectors=fields(pixels,next,w,h,box,Math.max(6,Math.round(8*scale)),Math.max(6,Math.round(8*scale)));
  const out=new Uint8Array(w*h*4);
  for(let y=box.t;y<=box.b;y++)for(let x=box.l;x<=box.r;x++){
    let sx=x,sy=y;
    const ramp=protectedUpper ? Math.max(0,Math.min(1,(y-protectedUpper[0])/(protectedUpper[1]-protectedUpper[0]))) : 1;
    const travel=amount*ramp*ramp*(3-2*ramp);
    for(let j=0;j<2;j++){
      const [vx,vy]=vectors(sx,sy);
      sx=x-vx*travel;sy=y-vy*travel;
    }
    const xx=Math.round(sx),yy=Math.round(sy);
    if(xx<0||xx>=w||yy<0||yy>=h)continue;
    const from=(yy*w+xx)*4,to=(y*w+x)*4;
    for(let j=0;j<4;j++)out[to+j]=pixels[from+j];
  }
  return out;
}
