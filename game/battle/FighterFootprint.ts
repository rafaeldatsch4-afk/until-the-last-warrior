import type Phaser from "phaser";
import type { FighterEnvelope } from "./ArenaPlacement";

type Art={left:number;right:number;top:number;bottom:number};
const cache=new WeakMap<Phaser.Textures.Frame,Art>();
let scratch:CanvasRenderingContext2D|null|undefined;

/** Measure pixels, not the full transparent frame around a small fighter. */
function measure(frame:Phaser.Textures.Frame):Art {
  const saved=cache.get(frame);
  if(saved)return saved;
  const w=frame.realWidth,h=frame.realHeight;
  let art:Art;
  if(frame.trimmed) {
    art={left:frame.x,right:frame.x+frame.width,top:frame.y,bottom:frame.y+frame.height-1};
  }else{
    art={left:w*.36,right:w*.64,top:h*.37,bottom:h*126/128};
    // Legacy fighters and the Workshop have untrimmed source images.
    // Cache the silhouette once per frame and estimate on a small raster.
    try{
      if(scratch===undefined){
        const c=document.createElement("canvas");c.width=96;c.height=64;
        scratch=c.getContext("2d",{willReadFrequently:true});
      }
      const c=scratch;
      if(c){
        c.clearRect(0,0,96,64);
        const img = frame.source.image as HTMLImageElement | HTMLCanvasElement;
        const imgW = (img as HTMLImageElement).naturalWidth || img.width || frame.source.width;
        const imgH = (img as HTMLImageElement).naturalHeight || img.height || frame.source.height;
        const useUv = imgW !== frame.realWidth || imgH !== frame.realHeight;
        const sx = useUv ? Math.round(frame.u0 * imgW) : frame.cutX;
        const sy = useUv ? Math.round(frame.v0 * imgH) : frame.cutY;
        const sw = useUv ? Math.max(1, Math.round((frame.u1 - frame.u0) * imgW)) : frame.cutWidth;
        const sh = useUv ? Math.max(1, Math.round((frame.v1 - frame.v0) * imgH)) : frame.cutHeight;
        c.drawImage(img,sx,sy,sw,sh,0,0,96,64);
        const p=c.getImageData(0,0,96,64).data;
        let l=96,r=-1,t=64,b=-1;
        for(let y=0;y<64;y++){
          let row=0;
          for(let x=0;x<96;x++)if(p[(y*96+x)*4+3]>=136){l=Math.min(l,x);r=Math.max(r,x);row++;}
          if(row>=2){t=Math.min(t,y);b=Math.max(b,y);}
        }
        if(r>=l&&b>=t)art={left:l*w/96,right:(r+1)*w/96,top:t*h/64,bottom:(b+1)*h/64-1};
      }
    }catch{ /* Keep fallback for non-canvas textures. */ }
  }
  cache.set(frame,art);
  return art;
}
export function arenaFighterEnvelope(sprite:Phaser.GameObjects.Sprite,frame=sprite.frame):FighterEnvelope {
  const art=measure(frame),sx=Math.abs(sprite.scaleX),sy=Math.abs(sprite.scaleY);
  const dx=sprite.displayOriginX,dy=sprite.displayOriginY;
  const left=sprite.flipX?frame.realWidth-art.right:art.left;
  const right=sprite.flipX?frame.realWidth-art.left:art.right;
  return {left:sprite.x+(left-dx)*sx,right:sprite.x+(right-dx)*sx,
    top:sprite.y+(art.top-dy)*sy,bottom:sprite.y+(art.bottom-dy)*sy};
}
export function standingOriginY(sprite:Phaser.GameObjects.Sprite) {
  const h=sprite.frame.realHeight;
  const foot=measure(sprite.frame).bottom;
  return h*.5+Math.max(-h*.14,Math.min(h*.04,foot-h*126/128));
}
