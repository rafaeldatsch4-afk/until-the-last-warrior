import Phaser from "phaser";
import { Fighter } from "./base/Fighter";
import type { AttackParams } from "./base/FighterTypes";
import type BattleScene from "../scenes/BattleScene";
import { DIO_ALARM_DAMAGE, DIO_ALARM_ADVANCE_MS, DIO_ALARM_RANGE, dioAlarmMotion, dioAlarmHits, DIO_TIME_STOP_MS } from "../utils/DioTimeStop";
import { dioRollerHits, dioRollerMotion, DIO_ROLLER_IMPACT_MS, DIO_ROLLER_RECOVERY_MS } from "../utils/DioRollerMotion";
import { DIO_CARRY_DENSITY } from "../sprites/DioWorldCarryArt";
import { getAttackDirection } from "../sprites/CombatPoses";
import { spriteAngleForDirection } from "../utils/AerialProjectile";
import gripByFrame from "../assets/powers/dio-world-grips.json";

const GOLD = 0xfac454;
const KNIFE = 0xe8edf8;

export class DioFighter extends Fighter {
  readonly key = "dio";
  readonly specialName = "FACAS DO VAMPIRO";
  readonly superName = "CHUVA DE FACAS";
  readonly specialColor = GOLD;

  performTransform() {} // The arena uses the same one-stage form swap as Jotaro.

  performAttack(p: AttackParams) {
    const scene = p.scene as BattleScene;
    if (p.attackType === "melee") {
      scene.playPlantedMelee(p.isPlayer, p.transformLevel, p.comboCount);
    } else if (p.transformLevel > 0) {
      this.standBarrage(scene, p);
    } else {
      scene.playMeleeAnimation(p.attacker, p.transformLevel, 1, false, "punch", true);
      this.knives(scene, p, 1, 12, 470);
    }
  }

  performSpecial(p: AttackParams) {
    const scene = p.scene as BattleScene;
    if (!p.transformLevel) {
      this.knives(scene, p, 3, 39, 560);
      return;
    }
    if (scene.startDioTimeStop(p.isPlayer)) this.clock(scene, p.defender, !p.isPlayer);
    // Resolve the casting action now so DIO can move and attack during the stop.
    scene.onSpecialComplete(p.isPlayer);
  }

  performSuper(p: AttackParams) {
    const scene = p.scene as BattleScene;
    if (p.transformLevel > 0) this.roadRoller(scene, p);
    else this.knives(scene, p, 6, 67, 665);
  }

  performAlarm(scene: BattleScene, p: AttackParams, remoteVisual = false) {
    const {attacker, defender, isPlayer, transformLevel} = p;
    // The roller cels show DIO without the baked Stand; the carried Stand
    // below is the single visible The World throughout this move.
    if(scene.anims.exists("dio_ssj_roller"))attacker.play("dio_ssj_roller");
    const facing = attacker.flipX ? -1 : 1;
    const hand = scene.getHandPosition(isPlayer);
    const reaches = dioAlarmHits(defender.x - attacker.x, defender.y - attacker.y);
    const goalX = reaches ? defender.x - facing * 26 : attacker.x + facing * DIO_ALARM_RANGE * .63;
    const goalY = reaches ? defender.y + 82 : hand.y + 16;
    const dial = scene.add.image(0,0,"dio-alarm").setOrigin(.5,.72).setDepth(11).setName("dio-alarm-clock");
    const stand = scene.add.image(0,0,"dio-world-carry",0).setDepth(12)
      .setScale(facing * 1.8 / DIO_CARRY_DENSITY, 1.8 / DIO_CARRY_DENSITY).setName("dio-alarm-stand");
    const cursor={t:0};
    const animateCarry=()=>{
      const shot=dioAlarmMotion(hand.x,hand.y-28,goalX,goalY,facing,cursor.t);
      const [gx,gy]=gripByFrame[shot.frame];
      stand.setFrame(shot.frame).setDisplayOrigin(gx * DIO_CARRY_DENSITY, gy * DIO_CARRY_DENSITY).setPosition(shot.x,shot.y);
      dial.setPosition(shot.x,shot.y).setAngle(shot.angle).setFlipX(facing<0)
        .setDisplaySize(125*shot.scale,125*shot.scale);
    };
    animateCarry();
    scene.soundManager?.playSwordSlash(false);
    // Damage resolves at the actual input timestamp. The cosmetic swing may
    // finish after the freeze, but it cannot extend it or bypass its half damage.
    if(reaches && !remoteVisual) {
      scene.takeRangedDamage(!isPlayer,Math.floor(DIO_ALARM_DAMAGE*scene.getDamageMultiplier(transformLevel,isPlayer)));
    }
    scene.tweens.add({
      targets:cursor,t:DIO_ALARM_ADVANCE_MS,duration:DIO_ALARM_ADVANCE_MS,ease:"Linear",onUpdate:animateCarry,
      onComplete:()=>{
        if(!scene.scene.isActive()||!dial.active)return;
        cursor.t=DIO_ALARM_ADVANCE_MS;animateCarry();
        const ring=scene.add.graphics().setPosition(goalX,goalY).setDepth(9).setName("dio-alarm-ring");
        ring.lineStyle(3,GOLD,.82).strokeCircle(0,0,44);
        ring.lineStyle(2,0xfff0cb,.64).strokeCircle(0,0,54);
        for(const d of [-1,1]){
          ring.lineBetween(d*28,-44,d*38,-56);ring.lineBetween(d*42,-36,d*58,-44);
        }
        scene.soundManager?.playWithVariation("sfx_dio_alarm", .85, 0, 70);
        scene.time.delayedCall(62,()=>{
          if(scene.scene.isActive() && dial.active)scene.soundManager?.playWithVariation("sfx_dio_alarm", .77, 0, -50);
        });
        scene.tweens.add({targets:ring,scale:1.38,alpha:0,duration:135,onComplete:()=>ring.destroy()});
        scene.tweens.add({targets:dial,rotation:{from:-.16,to:.16},yoyo:true,repeat:2,duration:22,
          onComplete:()=>{
            if(!scene.scene.isActive()||!dial.active)return;
            dial.destroy();
            const [gx,gy]=gripByFrame[3];
            stand.setFrame(3).setDisplayOrigin(gx * DIO_CARRY_DENSITY, gy * DIO_CARRY_DENSITY);
            scene.tweens.add({targets:stand,alpha:0,duration:48,onComplete:()=>stand.destroy()});
            scene.soundManager?.playWithVariation("sfx_explosion", .47, 40, 160);
            const puff=scene.add.graphics().setDepth(10).setPosition(goalX,goalY).setName("dio-alarm-pop");
            puff.fillStyle(0xe9d5bd,.82);
            for(const [x,y,r] of [[-24,4,21],[-11,-12,25],[13,-15,24],[26,-1,19],[9,12,24]])puff.fillCircle(x,y,r);
            puff.fillStyle(0xfffae1,.96).fillCircle(-12,-8,18).fillCircle(12,-9,15);
            scene.tweens.add({targets:puff,scale:1.6,alpha:0,duration:177,onComplete:()=>puff.destroy()});
            for(let i=0;i<7;i++){
              const angle=i*Math.PI*2/7, r=(i%2===0?67:51);
              const part=scene.add.graphics().setPosition(goalX,goalY).setDepth(11).setScale(.85);
              if(i%2===0){
                part.fillStyle(0xb8744b).fillCircle(0,0,7);
                part.fillStyle(GOLD).fillRect(-9,-2,18,4).fillRect(-2,-9,4,18).fillCircle(0,0,6);
                part.fillStyle(0x593d49).fillCircle(0,0,2);
              }else{
                part.lineStyle(2,0x59445a,.95);
                for(let j=-2;j<2;j++)part.lineBetween(j*3,j%2===0?-4:4,(j+1)*3,j%2===0?4:-4);
              }
              scene.tweens.add({targets:part,x:goalX+r*Math.cos(angle),y:goalY+r*Math.sin(angle),
                rotation:angle+1,alpha:0,duration:190,ease:"Quad.Out",onComplete:()=>part.destroy()});
            }
          },
        });
      },
    });
    scene.time.delayedCall(DIO_ALARM_ADVANCE_MS+194,()=>{
      if(!scene.scene.isActive()||scene.isBattleOver)return;
      if(!remoteVisual)scene.onSpecialComplete(isPlayer);
      else if(attacker.anims.currentAnim?.key==="dio_ssj_roller")
        scene.playFighterAnimation(attacker,transformLevel,"idle");
    });
  }

  private clock(scene: BattleScene, target: Phaser.GameObjects.Sprite, victim: boolean) {
    const ink = scene.add.graphics().setDepth(6);
    const ms = Math.max(1, DIO_TIME_STOP_MS);
    const start = scene.time.now;
    const draw = () => {
      if (!target.active || !scene.isDioTimeFrozen(victim)) { clean(); return; }
      const x = target.x, y = target.y + target.height * .62;
      const life = Phaser.Math.Clamp(1 - (scene.time.now - start) / ms, .12, 1);
      ink.clear();
      ink.lineStyle(2, 0xe9d1a1, .62 * life).strokeCircle(x, y, 63);
      ink.lineStyle(2, GOLD, .72 * life);
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6;
        ink.lineBetween(x + Math.cos(a) * 52, y + Math.sin(a) * 52,
          x + Math.cos(a) * 59, y + Math.sin(a) * 59);
      }
      ink.lineBetween(x, y, x + 27, y - 24);
      ink.lineBetween(x, y, x, y - 41);
    };
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, draw);
    const clean = () => {
      scene.events.off(Phaser.Scenes.Events.POST_UPDATE, draw);
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, clean);
      if (ink.active) ink.destroy();
    };
    draw();
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, clean);
    scene.time.delayedCall(ms, clean);
  }

  private knives(scene: BattleScene, p: AttackParams, count: number, damage: number, range: number) {
    const facing = getAttackDirection(p.attacker);
    const dmg = Math.floor(damage * scene.getDamageMultiplier(p.transformLevel, p.isPlayer));
    let hit = false;
    let last = 0;
    for (let i = 0; i < count; i++) {
      const spread = i - (count - 1) / 2;
      const delay = i * (count > 3 ? 28 : 41);
      last = Math.max(last, delay);
      const fireKnife = () => {
        if (!scene.scene.isActive() || scene.isBattleOver || !p.attacker.active || !p.defender.active) return;
        const hand = scene.getHandPosition(p.isPlayer);
        const knife = scene.add.graphics().setPosition(hand.x, hand.y + spread * 9)
          .setDepth(9).setScale(facing, 1);
        knife.fillStyle(0x262235).fillTriangle(-13, -3, 16, 0, -9, 4);
        knife.fillStyle(KNIFE).fillTriangle(-11, -2, 15, 0, -7, 2);
        knife.fillStyle(GOLD).fillRect(-16, -3, 6, 6);
        const traj = scene.effects?.launchFreeProjectile({
          isPlayer: p.isPlayer,
          attacker: p.attacker,
          target: p.defender,
          origin: { x: hand.x, y: hand.y + spread * 9 },
          direction: facing,
          maxDistance: Math.max(120, range - Math.abs(spread) * 13),
          radius: 15,
          damage: dmg,
          duration: 315,
          pitchOffsetRad: spread * 0.045,
          moveTag: count === 1 ? "dio_knife_ki" : count <= 3 ? "dio_knives_50" : "dio_knives_100",
          impactColor: KNIFE,
          applyDamage: false,
          skipImpactEffect: true,
          createVisual: (t) => {
            knife.setRotation(spriteAngleForDirection(t.dx, t.dy, facing < 0));
            return knife;
          },
          onHit: (ix, iy) => {
            if (hit) return;
            hit = true;
            const absorbed = scene.takeRangedDamage(!p.isPlayer, dmg);
            if (!absorbed) scene.createImpactEffect(ix, iy, KNIFE);
          },
        });
        if (!traj) knife.destroy();
      };
      if (delay === 0) fireKnife();
      else scene.time.delayedCall(delay, fireKnife);
    }
    scene.time.delayedCall(345 + last, () => {
      if (!scene.scene.isActive() || scene.isBattleOver) return;
      if (count === 1) scene.finishKiRecovery(p.isPlayer, p.transformLevel);
      else scene.onSpecialComplete(p.isPlayer);
    });
    scene.soundManager?.playSwordSlash(count > 1);
  }

  private standBarrage(scene: BattleScene, p: AttackParams) {
    scene.playMeleeAnimation(p.attacker, p.transformLevel, 1, false, "punch", true);
    const hand = scene.getHandPosition(p.isPlayer);
    const facing = p.attacker.flipX ? -1 : 1;
    for (let i = 0; i < 4; i++) {
      const streak = scene.add.graphics().setPosition(hand.x - facing * 24, hand.y + (i - 1.5) * 14)
        .setDepth(8).setScale(facing, 1).setAlpha(0);
      streak.fillStyle(GOLD, .53).fillTriangle(-29, 0, 25, -4, 25, 4);
      streak.fillStyle(0xffffbe).fillRoundedRect(16, -6, 18, 12, 3);
      scene.tweens.add({ targets: streak, delay: i * 26, x: hand.x + facing * (69 + i * 9),
        alpha: { from: .8, to: 0 }, duration: 145, onComplete: () => streak.destroy() });
    }
    scene.time.delayedCall(104, () => {
      if (!scene.scene.isActive() || scene.isBattleOver || !p.defender.active) return;
      const d = (p.defender.x - p.attacker.x) * facing;
      if (d >= 0 && d <= 192 && Math.abs(p.defender.y - p.attacker.y) < 80) {
        scene.takeDamage(!p.isPlayer, Math.floor(14 * scene.getDamageMultiplier(p.transformLevel, p.isPlayer)));
        scene.createImpactEffect(p.defender.x, p.defender.y + 76, GOLD, "clash");
      }
    });
    scene.time.delayedCall(265, () => {
      if (scene.scene.isActive() && !scene.isBattleOver) scene.onSpecialComplete(p.isPlayer);
    });
  }

  private roadRoller(scene: BattleScene, p: AttackParams) {
    const { attacker, defender, isPlayer } = p;
    const facing = attacker.flipX ? -1 : 1;
    if (scene.anims.exists("dio_ssj_roller")) attacker.play("dio_ssj_roller");
    const goal = Phaser.Math.Clamp(defender.x, Math.max(66, attacker.x - 510), Math.min(1934, attacker.x + 510));
    const floor = (isPlayer ? scene.p2StartPos.y : scene.p1StartPos.y) + 171;
    const glitter = scene.add.graphics().setDepth(10);
    const roller = scene.add.image(0, 0, "dio-road-roller").setOrigin(.5, .65).setDepth(11);
    const stand = scene.add.image(0, 0, "dio-world-carry", 0).setDepth(12).setScale(facing * 2.45 / DIO_CARRY_DENSITY, 2.45 / DIO_CARRY_DENSITY);
    stand.setName("dio-world-carry");
    const targetMark = scene.add.ellipse(goal, floor, 176, 23, 0x22161d, .45)
      .setStrokeStyle(2, GOLD, .55).setDepth(0);
    const cursor = { t: 0 };
    const launchX = attacker.x;
    const render = () => {
      const s = dioRollerMotion(launchX, goal, floor, facing, cursor.t);
      const [gx, gy] = gripByFrame[s.frame];
      stand.setFrame(s.frame).setDisplayOrigin(gx * DIO_CARRY_DENSITY, gy * DIO_CARRY_DENSITY);
      stand.setPosition(s.gripX, s.gripY).setAlpha(s.phase === "summon" ? .4 + .6 * s.opacity : s.opacity);
      roller.setPosition(s.gripX, s.gripY).setDisplaySize(183 * s.rollerScale, 123 * s.rollerScale)
        .setFlipX(facing < 0).setAngle(s.angle).setAlpha(s.opacity);
      glitter.clear();
      if (s.phase === "summon") {
        glitter.lineStyle(2, GOLD, Math.sin(s.opacity * Math.PI) * .85);
        for (let k = 0; k < 5; k++) {
          const a = Math.PI * 2 * k / 5;
          const x = s.gripX + (34 + s.opacity * 36) * Math.cos(a);
          const y = s.gripY - 21 + (18 + s.opacity * 15) * Math.sin(a);
          glitter.lineBetween(x - 5, y, x + 5, y).lineBetween(x, y - 5, x, y + 5);
        }
      }
    };
    const clean = () => {
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, clean);
      [glitter, roller, stand, targetMark].forEach(obj => { if (obj.active) obj.destroy(); });
    };
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, clean);
    render();
    scene.tweens.add({
      targets: cursor, t: DIO_ROLLER_IMPACT_MS, duration: DIO_ROLLER_IMPACT_MS, ease: "Linear", onUpdate: render,
      onComplete: () => {
        targetMark.destroy();
        if (!scene.scene.isActive() || scene.isBattleOver) { clean(); return; }
        cursor.t = DIO_ROLLER_IMPACT_MS;
        render();
        scene.createImpactEffect(goal, floor - 22, GOLD, "clash");
        scene.soundManager?.playExplosion(true);
        scene.battleCamera?.shake(210, .013);
        if (defender.active && dioRollerHits(goal, floor, defender.x, defender.y)) {
          scene.takeDamage(!isPlayer, Math.floor(66 * scene.getDamageMultiplier(p.transformLevel, isPlayer)), false, false, "dio-roller");
        }
        scene.tweens.add({
          targets: cursor, t: DIO_ROLLER_IMPACT_MS + DIO_ROLLER_RECOVERY_MS,
          duration: DIO_ROLLER_RECOVERY_MS, ease: "Linear", onUpdate: render,
          onComplete: () => {
            clean();
            if (scene.scene.isActive() && !scene.isBattleOver) scene.onSpecialComplete(isPlayer);
          },
        });
      },
    });
  }
}
