import { createBajrangLimb, gear5Shoulders, rise } from "./LuffyGear5Arms";
import type { AttackParams } from "../characters/base/FighterTypes";
import type BattleScene from "../scenes/BattleScene";
import { elasticFistHits, LUFFY_MOVES } from "../utils/LuffyElastic";

export const BAJRANG = { drop: 275, contact: 405, release: 470, end: 740 } as const;

/** The fist winds above the target and falls. The launcher and the collision
 * share that exact motion. Targeting is locked once; no snap or homing. */
export function playLuffyBajrang(scene: BattleScene, p: AttackParams) {
  const {attacker, defender, isPlayer, transformLevel}=p;
  const layer=Math.max(attacker.depth,defender.depth);
  const rig=gear5Shoulders(attacker,0,layer+.34);
  if (!rig) return false;
  const facing=attacker.flipX?-1:1;
  const origin=rig.socket(104,77);
  const rest={x:origin.x+27*facing,y:origin.y+4};
  const reach=LUFFY_MOVES.super.reach[2];
  const lockedX=origin.x+facing*Math.max(76,Math.min(reach,(defender.x-origin.x)*facing));
  const lockedY=attacker.y+72;
  const limb=createBajrangLimb(scene,isPlayer?"p1":"p2");
  limb.image.setDepth(layer+.30);
  // Existing launch-pose cel, isolated to the free arm. Anchor at the
  // rear shoulder so the fist stays near the hip instead of getting
  // covered by the cast arm or the cloud collar.
  const freeArm=scene.add.image(0,0,"luffy-bajrang-free-arm").setName("luffy-bajrang-free-arm")
    .setDepth(layer+.345);
  const fx=scene.add.graphics().setName("luffy-elastic-super").setDepth(attacker.depth+.35);
  const clock={ms:0};
  let landed=false, stopped=false, hitAt=-1;
  let previous:{x:number;y:number}|undefined;
  const mix=(from:number,to:number,t:number)=>from+(to-from)*t;
  function clear() {
    if (stopped) return;
    stopped=true; limb.image.destroy(); freeArm.destroy(); fx.destroy(); rig?.clear();
  }
  function draw() {
    if(stopped || !rig) return;
    if(!scene.scene.isActive()||scene.isBattleOver||!attacker.active||!defender.active||
      !(isPlayer?scene.p1ActionActive:scene.p2ActionActive)){clear();return;}
    const ms=clock.ms;
    const prep=rise(ms/155), crest=rise((ms-105)/170);
    const fall=Math.max(0,Math.min(1,(ms-BAJRANG.drop)/(BAJRANG.contact-BAJRANG.drop)));
    const drop=fall*fall;
    const rebound=rise((ms-BAJRANG.contact)/(BAJRANG.release-BAJRANG.contact));
    const retract=rise((ms-BAJRANG.release)/(BAJRANG.end-BAJRANG.release));
    rig.drive((-5*prep+5*crest+9*drop)*(1-retract),(-8*crest+15*drop)*(1-retract));
    const from=rig.socket(104,77);
    const anchor=rig.socket(92,78);
    const sx=Math.abs(attacker.scaleX),sy=Math.abs(attacker.scaleY);
    const brace=(-.12*crest+.16*drop)*(1-retract);
    const angle=attacker.rotation+facing*brace;
    const dx=-5*facing*sx,dy=9*sy;
    freeArm.setPosition(anchor.x+Math.cos(angle)*dx-Math.sin(angle)*dy,
        anchor.y+Math.sin(angle)*dx+Math.cos(angle)*dy)
      .setScale(sx,sy).setRotation(angle).setFlip(facing<0,attacker.flipY)
      .setAlpha(attacker.alpha).setVisible(attacker.visible)
      .setData("shoulder",anchor);
    if(attacker.isTinted)freeArm.setTint(attacker.tintTopLeft);
    else freeArm.clearTint();
    // Wind up close, grow above the target, then travel mostly DOWN.
    const x=mix(mix(rest.x-14*facing*prep,lockedX,crest),from.x+19*facing,retract);
    const topY=mix(rest.y-43*prep,lockedY-172,crest);
    const y=mix(mix(topY,lockedY-12,drop)-9*rebound,from.y+3,retract);
    const giant=crest*(1-retract);
    const width=22+158*giant, height=17+118*giant;
    limb.draw(from,{x,y},width,height,18+28*giant,facing<0);
    fx.clear();
    const hitY=defender.y+78;
    if (ms>=BAJRANG.drop && ms<=BAJRANG.contact+48 && !landed &&
        (defender.x-attacker.x)*facing>=0 &&
        elasticFistHits(defender.x,hitY,previous?.x??x,previous?.y??y,x,y,64)) {
      landed=true;
      const before=isPlayer?scene.enemyHp:scene.playerHp;
      scene.takeDamage(!isPlayer,Math.floor(LUFFY_MOVES.super.damage[2]*scene.getDamageMultiplier(transformLevel,isPlayer)));
      if ((isPlayer?scene.enemyHp:scene.playerHp)<before) hitAt=ms;
    }
    if(hitAt>=0 && ms-hitAt<135){
      const age=(ms-hitAt)/135;
      fx.lineStyle(2.5,0xfff0c8,.88*(1-age));
      for(let i=0;i<6;i++){
        const a=Math.PI*(i+.5)/3;
        const rr=36+age*36;
        fx.lineBetween(lockedX+Math.cos(a)*rr,hitY+Math.sin(a)*rr,
          lockedX+Math.cos(a)*(rr+23*(1-age)),hitY+Math.sin(a)*(rr+23*(1-age)));
      }
    }
    previous={x,y};
  }
  scene.tweens.add({targets:clock,ms:BAJRANG.end,duration:BAJRANG.end,ease:"Linear",onUpdate:draw,
    onComplete:()=>{const finish=!stopped;clear();if(finish && attacker.active && scene.scene.isActive() && !scene.isBattleOver) scene.onSpecialComplete(isPlayer);}});
  draw();
  return true;
}
