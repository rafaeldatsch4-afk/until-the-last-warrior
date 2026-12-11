import { createCymbalLimb, gear5Shoulders } from "./LuffyGear5Arms";
import type { AttackParams } from "../characters/base/FighterTypes";
import type BattleScene from "../scenes/BattleScene";
import { getAttackSocket } from "../sprites/CombatPoses";
import { elasticArmPoints, elasticArtSocket, elasticFistHits, LUFFY_MOVES } from "../utils/LuffyElastic";
import {
  cymbalContact, lockCymbalPoint, LUFFY_CYMBAL_CLOSE_MS, LUFFY_JET_BAZOOKA_REACH,
  LUFFY_PALMS, type LuffySignature,
} from "../utils/LuffySignature";

type Point = {x:number;y:number};
const smooth=(n:number)=>{const t=Math.min(1,Math.max(0,n));return t*t*(3-2*t);};
const linear=(a:number,b:number,t:number)=>a+(b-a)*t;

export function playLuffyPalmMove(scene:BattleScene,p:AttackParams,move:LuffySignature) {
  const {attacker,defender,isPlayer,transformLevel}=p;
  const facing=attacker.flipX ? -1 : 1;
  const cymbal=move==="cymbal";
  const effect=cymbal?"luffy-dawn-cymbal":"luffy-jet-bazooka";
  const targetX=lockCymbalPoint(getAttackSocket(attacker,[117,80]).x,defender.x,facing);
  const aimY=cymbal?attacker.y+79:getAttackSocket(attacker,[96,92]).y;
  // Lock the visual grip on the sides of the ribs, not across the face.
  const palmGripY=defender.y+92;
  const palmGripHalfSpan=39;
  const holdUntil=LUFFY_CYMBAL_CLOSE_MS+60;
  const duration=cymbal?695:370;
  const mode=scene.gameState.settings?.lowPerformanceMode;
  let contactResolved=false;
  let landed=false;
  let interrupted=false;
  const old:[Point|undefined,Point|undefined]=[undefined,undefined];
  const rig=cymbal?gear5Shoulders(attacker,1,Math.max(attacker.depth,defender.depth)+.35):undefined;
  const clock={ms:0};
  const fx=scene.add.graphics().setName(effect).setDepth(attacker.depth+.2);
  const continuous=rig?[0,1].map(i=>createCymbalLimb(scene,isPlayer?"p1":"p2",i)):[];
  const arms=rig?[]:[0,1].map(i=>Array.from({length:6},()=>scene.add.image(0,0,"luffy-rubber-strike",3)
    .setName(effect+"-arm").setData("limb",i).setDepth(attacker.depth+(i===0?.01:-.03))
    .setVisible(false).setTint(0xffbcc9)));
  const palms=rig?[]:[0,1].map(i=>scene.add.image(0,0,LUFFY_PALMS,(cymbal?2:0)+i)
    .setName(effect+"-palm").setDepth(attacker.depth+(i===0?.32:.28)).setVisible(false));
  const clear = () => {
    if (!fx.active) return;
    rig?.clear();fx.destroy();continuous.forEach(limb=>limb.image.destroy());palms.forEach(o=>o.destroy());arms.flat().forEach(o=>o.destroy());
  };
  const dealDamage = () => {
    const damage = cymbal ? LUFFY_MOVES.special.damage[2] : LUFFY_MOVES.super.damage[1];
    const before=isPlayer?scene.enemyHp:scene.playerHp;
    scene.takeDamage(!isPlayer,Math.floor(damage*scene.getDamageMultiplier(transformLevel,isPlayer)));
    landed=(isPlayer?scene.enemyHp:scene.playerHp)<before;
  };
  function draw() {
    if (!scene.scene.isActive() || scene.isBattleOver || !attacker.active || !defender.active) {
      clear();return;
    }
    if (!fx.active) return;
    if (!(isPlayer?scene.p1ActionActive:scene.p2ActionActive)) {interrupted=true;clear();return;}
    fx.clear();
    const t=clock.ms;
    const route = cymbal ? smooth(t/245)*(1-smooth((t-holdUntil)/221))
      : (t<=165?1-(1-t/165)**2:1-smooth((t-165)/205));
    const squeeze=cymbal?smooth((t-242)/(LUFFY_CYMBAL_CLOSE_MS-242)):0;
    const spread=linear(111,40,squeeze);
    const anticipation=cymbal?smooth(t/115)*(1-smooth((t-110)/145)):0;
    const recoil=cymbal?smooth((t-LUFFY_CYMBAL_CLOSE_MS-28)/78):0;
    rig?.drive(-5*anticipation+8*squeeze*(1-recoil),-4*anticipation+4*squeeze*(1-recoil));
    for(let i=0;i<2;i++){
      const side=(i===0?-1:1);
      if (rig) {
        // Both palms meet at rib height on either side of the locked target.
        // Keep the wrists readable even while the defender overlaps the grip.
        const far=i===0;
        const from=rig.socket(99,far?69:78);
        const lane=far?facing:-facing;
        const room=Math.max(palmGripHalfSpan+6,Math.min(92,(targetX-from.x)*facing-22));
        const openSpread=linear(room,palmGripHalfSpan,squeeze)+23*recoil;
        const w=linear(23,57,route), h=linear(16,31,route);
        const px=linear(from.x+facing*(26-8*anticipation),targetX+lane*openSpread,route);
        const py=linear(from.y-15,linear(aimY,palmGripY,squeeze)+(far?-1:1)*10*(1-squeeze),route);
        const limb=continuous[i];
        limb.image.setDepth(Math.max(attacker.depth,defender.depth)+(far?.14:.30));
        limb.draw(from,{x:px,y:py},w,h,far===(facing<0));
        continue;
      }
      const wrist = cymbal
        ? (i===0?[118,63] as const:[114,80] as const)
        : (i===0?[113,73] as const:[119,84] as const);
      const from=getAttackSocket(attacker,wrist);
      const px=cymbal?linear(from.x,targetX+side*spread*facing,route)
        :from.x+(LUFFY_JET_BAZOOKA_REACH-i*10)*route*facing;
      const py=cymbal?linear(from.y,aimY+side*(13-13*squeeze),route)
        :from.y+side*6*route;
      const wide=cymbal?Math.max(18,(142-41*squeeze)*route):27+route*19;
      const tall=cymbal?Math.max(22,141*route):38+route*11;
      const handFacing=cymbal?-side*facing:facing;
      const lift=cymbal && i===1?52*route:0;
      const angle=cymbal?side*facing*(1-squeeze)*12:side*facing*7;
      const endpoint=elasticArtSocket(px,py,wide,tall,.07,cymbal?.83:.85,handFacing<0,angle*Math.PI/180);
      const anchors=elasticArmPoints(from,endpoint,lift,arms[i].length);
      for(let j=0;j<arms[i].length;j++) {
        const a=anchors[j],b=anchors[j+1];
        arms[i][j].setVisible(route>.075).setPosition((a.x+b.x)*.5,(a.y+b.y)*.5)
          .setRotation(Math.atan2(b.y-a.y,b.x-a.x))
          .setDisplaySize(Math.max(3,Math.hypot(b.x-a.x,b.y-a.y)+5),cymbal?12+route*9:12);
      }
      palms[i].setVisible(route>.075).setPosition(px,py)
        .setFlipX(handFacing<0).setDisplaySize(wide,tall).setAngle(angle);
      if(!cymbal && route>.2 && !mode){
        fx.lineStyle(2,0xffa0a9,.58);
        for(let k=0;k<3;k++) fx.lineBetween(px-facing*(38+k*10),py-29-k*4,px-facing*(67+k*17),py-28-k*4);
      }
      const previous=old[i]??from;old[i]={x:px,y:py};
      if (!cymbal&&!contactResolved&&t>0&&t<=180&&(defender.x-attacker.x)*facing>0&&
          elasticFistHits(defender.x,defender.y+78,previous.x,previous.y,px,py,47)) {
        contactResolved=true;dealDamage();
      }
    }
    if(cymbal && t>=LUFFY_CYMBAL_CLOSE_MS && !contactResolved) {
      contactResolved=true;
      if(cymbalContact(targetX,aimY,defender.x,defender.y+78,attacker.x,facing)) dealDamage();
    }
    if(cymbal&&landed&&t>=LUFFY_CYMBAL_CLOSE_MS&&t<holdUntil+110) {
      const a=1-(t-LUFFY_CYMBAL_CLOSE_MS)/(holdUntil+110-LUFFY_CYMBAL_CLOSE_MS);
      fx.lineStyle(3,0xfff3c4,a*.85);
      for (let k=0;k<(mode?4:8);k++){
        const theta=k*Math.PI/4, r=49+(1-a)*34;
        fx.lineBetween(targetX+Math.cos(theta)*r,aimY+Math.sin(theta)*r,
          targetX+Math.cos(theta)*(r+20*a),aimY+Math.sin(theta)*(r+20*a));
      }
    }
  }
  scene.tweens.add({targets:clock,ms:duration,duration,ease:"Linear",onUpdate:draw,
    onComplete:()=>{clear();if(!interrupted && attacker.active && scene.scene.isActive() && !scene.isBattleOver) scene.onSpecialComplete(isPlayer);}});
  draw();
}
