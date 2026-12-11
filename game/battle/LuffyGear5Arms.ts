import type Phaser from "phaser";
import { getAttackSocket } from "../sprites/CombatPoses";
import { elasticArtSocket, type ElasticPoint } from "../utils/LuffyElastic";

export const GEAR5_SHOULDERS="luffy_ui_shoulders";
export const GEAR5_LIMBS="luffy-gear5-limbs";
export const BAJRANG_LIMB_PALETTE="luffy-bajrang-palette";
export const rise=(t:number)=>{const x=Math.min(1,Math.max(0,t));return x*x*(3-2*x);};
type Sprite=Phaser.GameObjects.Sprite;
type Image=Phaser.GameObjects.Image;

/** One continuous piece of the original generated arm art, not jointed bars.
 * The hand has a painted wrist: both renderers use the same world point. */
export function renderGear5Arm(image:Image, from:ElasticPoint, wrist:ElasticPoint, thick:number, flushWrist=false) {
  const dx=wrist.x-from.x, dy=wrist.y-from.y;
  // Anchor the painted voluminous shoulder and narrow end, not the image box.
  const mirror=dx<0;
  const artDy=(mirror?-1:1)*.036*thick;
  const run=Math.sqrt(Math.max(4,dx*dx+dy*dy-artDy*artDy));
  const width=run/(flushWrist?.89:.82);
  const angle=Math.atan2(dy,dx)-Math.atan2(artDy,run);
  const ax=-width*.39, ay=(mirror?-1:1)*.01*thick;
  image.setPosition(from.x-(Math.cos(angle)*ax-Math.sin(angle)*ay),
    from.y-(Math.sin(angle)*ax+Math.cos(angle)*ay))
    .setRotation(angle).setFlipY(mirror)
    .setDisplaySize(width,thick)
    .setVisible(true).setData("join",[from.x,from.y,wrist.x,wrist.y]);
}
export function limbWrist(hand:Image,u:number,v:number) {
  return elasticArtSocket(hand.x,hand.y,hand.displayWidth,hand.displayHeight,u,v,hand.flipX,hand.rotation);
}

/** Keep the body and feet planted. The shoulder patch replaces the pose's
 * embedded cast hand; clean up only if it is still the active pose. */
export function gear5Shoulders(sprite:Sprite,index:0|1,overlayDepth=sprite.depth+.004) {
  const scene=sprite.scene;
  if(!scene.textures.exists(GEAR5_SHOULDERS)) return undefined;
  const previous=sprite.texture.key, frame=sprite.frame.name;
  const texture=scene.textures.get(GEAR5_SHOULDERS);
  const bands=[[0,59,.38],[59,72,.84],[72,83,1],[83,91,.82],[91,99,.42],[99,106,.12]] as const;
  const lower="lower-"+index;
  const baseX=index*192;
  if(!texture.has(lower)){
    texture.add(lower,0,baseX,106,192,22)?.setTrim(192,128,0,106,192,22);
    bands.forEach(([y,end],i)=>texture.add(index+"-band-"+i,0,baseX,y,192,end-y));
  }
  sprite.anims.stop();
  sprite.setTexture(GEAR5_SHOULDERS,lower);
  let lean=0, dip=0;
  const layers=bands.map((_,i)=>scene.add.image(0,0,GEAR5_SHOULDERS,index+"-band-"+i)
    .setName("luffy-gear5-shoulder-"+i).setDepth(overlayDepth));
  return {
    drive:(amount:number, vertical=0)=>{
      lean=Math.max(-8,Math.min(11,amount));
      dip=Math.max(-8,Math.min(9,vertical));
      layers.forEach((layer,i)=>{
        const [y,end,weight]=bands[i];
        const topShift=y<59?dip:dip*Math.max(0,(106-y)/47);
        const bottomShift=end<59?dip:dip*Math.max(0,(106-end)/47);
        const height=end-y+bottomShift-topShift;
        const center=getAttackSocket(sprite,[96+lean*weight,(y+end+topShift+bottomShift)*.5]);
        layer.setPosition(center.x,center.y).setDisplaySize(192*Math.abs(sprite.scaleX),height*Math.abs(sprite.scaleY))
          .setFlip(sprite.flipX,sprite.flipY).setRotation(sprite.rotation)
          .setAlpha(sprite.alpha).setVisible(sprite.visible);
        if(sprite.isTinted) layer.setTint(sprite.tintTopLeft,sprite.tintTopRight,sprite.tintBottomLeft,sprite.tintBottomRight);
        else layer.clearTint();
      });
    },
    socket:(x:number,y:number,follow=true)=>{
      const weight=bands.find(([a,b])=>a<=y && y<b)?.[2]??0;
      return getAttackSocket(sprite,[x+(follow?lean*weight:0),y+(follow?dip*Math.min(1,Math.max(0,(106-y)/47)):0)]);
    },
    clear:()=>{
      layers.forEach(o=>o.destroy());
      if(sprite.active && sprite.texture.key===GEAR5_SHOULDERS)
        sprite.setTexture(previous,frame);
    }
  };
}

/** Stretch the generated pixels, with a tapered transition into the hand's
 * cuff. One texture and one depth per limb: no separate palm can pop in
 * front of the defender while the arm that owns it is behind. */
export function createCymbalLimb(scene:Phaser.Scene, side:string, index:number) {
  const key=`luffy-cymbal-${side}-continuous-${index}`;
  const original=scene.textures.get(GEAR5_LIMBS).getSourceImage() as HTMLImageElement;
  // Texture is reused across casts; it is small and no longer drawn on clear.
  const texture=scene.textures.exists(key)
    ? scene.textures.get(key) as Phaser.Textures.CanvasTexture
    : scene.textures.createCanvas(key,1,1)!;
  const image=scene.add.image(0,0,key).setName("luffy-dawn-cymbal-limb").setData("limb",index);
  let last="";
  return {
    image,
    draw(from:ElasticPoint, hand:ElasticPoint, palmWidth:number, height:number, flipY:boolean) {
      const dx=hand.x-from.x,dy=hand.y-from.y, distance=Math.hypot(dx,dy);
      const angle=Math.atan2(dy,dx);
      const w=Math.round(palmWidth*2), reach=Math.max(2,Math.round(distance*2-w*.39));
      const root=Math.max(10,Math.round(height*.36*2));
      const width=root+reach+w, h=Math.round(height*2);
      const stretchKey=`${reach}:${w}:${h}:${root}`;
      if(last!==stretchKey) {
        last=stretchKey;
        // Crop and resample the existing ImageGen sheet; no new line art.
        texture.setSize(width,h);
        const context=texture.context;
        context.clearRect(0,0,width,h);
        context.imageSmoothingEnabled=true;
        const start=root+reach;
        const armH=Math.round(h*.84);
        const artTop=Math.round((h-armH)*.5);
        context.drawImage(original,0,0,43,80,0,artTop,root,armH);
        context.drawImage(original,43,0,84,80,root,artTop,reach,armH);
        const blend=Math.ceil(w*.19);
        const cuffW=115;
        // The cuff begins at the same thickness and center as the arm ends.
        // Widen to the ordinary palm silhouette over the next few pixels.
        for(let i=0;i<blend;i++){
          const x=i/blend, t=x*x*(3-2*x);
          const scale=.51+.49*t;
          const center= h*(.58-.08*t);
          context.drawImage(original,140+i*cuffW/w,0,cuffW/w,80,
            start+i,center-h*scale*.5,1,h*scale);
        }
        context.drawImage(original,140+blend*cuffW/w,0,cuffW*(1-blend/w),80,
          start+blend,0,w-blend,h);
        texture.refresh();
        image.setFrame("__BASE");
      }
      const x=(width/2-root)/2;
      image.setPosition(from.x+Math.cos(angle)*x,from.y+Math.sin(angle)*x)
        .setRotation(angle).setFlipY(flipY).setDisplaySize(width/2,h/2)
        .setData("pose",{from,hand,palmWidth,join:(root+reach)/width});
    },
  };
}

/** Compose the existing forearm and Haki art in one image. The first few
 * columns of the Haki cuff inherit the narrow end of the painted forearm
 * and broaden into the fist, instead of laying a detached fist over it. */
export function createBajrangLimb(scene:Phaser.Scene, side:string) {
  const key=`luffy-bajrang-${side}-continuous`;
  const original=scene.textures.get(BAJRANG_LIMB_PALETTE).getSourceImage() as HTMLImageElement;
  const texture=scene.textures.exists(key)
    ? scene.textures.get(key) as Phaser.Textures.CanvasTexture
    : scene.textures.createCanvas(key,1,1)!;
  const image=scene.add.image(0,0,key).setName("luffy-bajrang-limb");
  let last="";
  return {
    image,
    draw(shoulder:ElasticPoint,fist:ElasticPoint,fistWidth:number,fistHeight:number,thick:number,flipY:boolean) {
      const angle=Math.atan2(fist.y-shoulder.y,fist.x-shoulder.x);
      const distance=Math.hypot(fist.x-shoulder.x,fist.y-shoulder.y);
      const w=Math.max(2,Math.round(Math.min(fistWidth,distance*2-2)*2)), fH=Math.round(fistHeight*2);
      const armH=Math.round(thick*2), h=Math.max(fH,armH)+6;
      const root=Math.max(10,Math.round(armH*.23));
      const reach=Math.max(2,Math.round(distance*2-w*.5));
      const join=root+reach, width=join+w;
      const stretchKey=`${root}:${reach}:${w}:${fH}:${armH}`;
      if(stretchKey!==last){
        last=stretchKey;
        texture.setSize(width,h);
        const context=texture.context;
        context.clearRect(0,0,width,h);
        context.imageSmoothingEnabled=true;
        // At the cut (x=126), the painted forearm spans y=33..61.
        const armTop=h*.5-armH*.5875;
        context.drawImage(original,0,0,43,80,0,armTop,root,armH);
        context.drawImage(original,43,0,84,80,root,armTop,reach,armH);
        const blend=Math.max(2,Math.round(w*.20));
        const cuffHeight=armH*.35/(15/80);
        for(let i=0;i<blend;i++){
          const u=i/blend, t=u*u*(3-2*u);
          const scaledH=cuffHeight+(fH-cuffHeight)*t;
          // Align the centerline of the dark cuff with the skin edge,
          // then transition to the fist's own artwork and proportions.
          const top=h*.5-(scaledH*(.55-.05*t));
          context.drawImage(original,258+i*126/w,0,126/w,80,join+i,top,1,scaledH);
        }
        context.drawImage(original,258+blend*126/w,0,126*(1-blend/w),80,join+blend,(h-fH)*.5,w-blend,fH);
        texture.refresh();
        image.setFrame("__BASE");
      }
      const offset=(width*.5-root)*.5;
      image.setPosition(shoulder.x+Math.cos(angle)*offset,shoulder.y+Math.sin(angle)*offset)
        .setRotation(angle).setFlipY(flipY).setDisplaySize(width*.5,h*.5)
        .setData("pose",{shoulder,fist,fistWidth,join,centerY:Math.floor(h*.5)});
    },
  };
}
