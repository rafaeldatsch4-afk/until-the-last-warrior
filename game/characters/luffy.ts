import { playLuffyBajrang } from "../battle/LuffyBajrang";
import { gear5Shoulders, renderGear5Arm } from "../battle/LuffyGear5Arms";
import { getAttackSocket } from "../sprites/CombatPoses";
import { playLuffyPalmMove } from "../battle/LuffyPalmMoves";
import { LUFFY_PALMS } from "../utils/LuffySignature";
import { Fighter } from "./base/Fighter";
import type { AttackParams } from "./base/FighterTypes";
import type BattleScene from "../scenes/BattleScene";
import { elasticArmPoints, elasticArtSocket, elasticFistHits, luffyBarrageStroke, luffyBarrageArm, luffyBarrageBand, luffyBarrageShoulder, luffyForm, LUFFY_BARRAGE_BANDS, LUFFY_BARRAGE_REAR_BANDS, LUFFY_BARRAGE_LOWER, LUFFY_MOVES } from "../utils/LuffyElastic";
import { arenaFighterEnvelope } from "../battle/FighterFootprint";
import { computeLuffyAerialDropY, envelopeCenter, isFighterAirborneForAim, sweptCircleHitsEnvelope } from "../utils/AerialProjectile";

type Move = keyof typeof LUFFY_MOVES;
type Point = { x: number; y: number };
const PALE = 0xfff5f9;

export class LuffyFighter extends Fighter {
  readonly key = "luffy";
  readonly specialName = LUFFY_MOVES.special.names[0];
  readonly superName = LUFFY_MOVES.super.names[0];
  readonly specialColor = 0xe75954;

  // The standard battle transformation swaps base -> Gear 2 -> Gear 5.
  performTransform() {}

  performAttack(p: AttackParams) {
    const scene = p.scene as BattleScene;
    if (p.attackType === "melee") {
      scene.playPlantedMelee(p.isPlayer, p.transformLevel, p.comboCount);
    } else {
      this.elastic(scene, p, "jab");
    }
  }

  performSpecial(p: AttackParams) {
    const scene=p.scene as BattleScene;
    if (p.transformLevel===2 && scene.textures.exists(LUFFY_PALMS)) playLuffyPalmMove(scene,p,"cymbal");
    else this.elastic(scene,p,"special");
  }
  performSuper(p: AttackParams) {
    const scene=p.scene as BattleScene;
    if (p.transformLevel===1 && scene.textures.exists(LUFFY_PALMS)) playLuffyPalmMove(scene,p,"bazooka");
    else if (p.transformLevel!==2 || !playLuffyBajrang(scene,p)) this.elastic(scene,p,"super");
  }

  private elastic(scene: BattleScene, p: AttackParams, move: Move) {
    const { attacker, defender, isPlayer, transformLevel } = p;
    const form = luffyForm(transformLevel);
    const spec = LUFFY_MOVES[move];
    const isBajrang = form === 2 && move === "super";
    const whip = form === 2 && move === "special";
    const facing = attacker.flipX ? -1 : 1;
    const low = !!scene.gameState.settings?.lowPerformanceMode;
    const accent = form === 2 ? PALE : form === 1 ? 0xffc7d8 : 0xffe0a7;
    const isGatling = form === 0 && move === "super";
    const extendMs = isBajrang ? 335 : isGatling ? 68 : whip ? 220 : form === 1 ? 100 : 135;
    const pullMs = isBajrang ? 245 : isGatling ? 55 : form === 1 ? 103 : 145;
    // Show one fully retracting fist at a time; successive strikes are not clones.
    const gap = isGatling ? extendMs+pullMs : move === "super" && !isBajrang ? 62 : 0;
    const count = isBajrang ? 1 : isGatling ? 6 : spec.heads;
    const originalHand=scene.getHandPosition(isPlayer);
    const aimX = originalHand.x;
    const travel = isBajrang
      ? Math.max(46, Math.min(spec.reach[form], (defender.x - aimX) * facing))
      : spec.reach[form];
    const aerialState = isPlayer ? scene.p1Aerial : scene.p2Aerial;
    const startPosY = isPlayer ? scene.p1StartPos.y : scene.p2StartPos.y;
    const isAirborne = isFighterAirborneForAim(aerialState, attacker.y, startPosY);
    const aerialDrop = (!isBajrang && !whip && !isGatling)
      ? computeLuffyAerialDropY(originalHand.x, originalHand.y, facing, travel, arenaFighterEnvelope(defender), isAirborne, scene.arenaGroundY())
      : { targetY: originalHand.y, isDiagonal: false, pitchRad: 0 };
    const side = isPlayer ? 0 : 1;
    if (scene.effects) {
      const endX = originalHand.x + facing * travel;
      const dy = aerialDrop.targetY - originalHand.y;
      const dist = Math.hypot(facing * travel, dy) || 1;
      scene.effects.lastProjectileBySide[side] = {
        originX: originalHand.x, originY: originalHand.y, endX, endY: aerialDrop.targetY,
        dx: (facing * travel) / dist, dy: dy / dist, distance: dist,
        pitchRad: aerialDrop.pitchRad, bodyTiltRad: 0, direction: facing,
        isDiagonal: aerialDrop.isDiagonal, visualAngleRad: Math.atan2(dy, facing * travel),
        hitApplied: false, moveTag: `luffy_${move}_f${form}`,
      };
    }
    const tick = { ms: 0 };
    let hit = false;
    let interrupted = false;
    const base = form === 0 && attacker.texture.has("elastic-release");
    const straightBarrage=base && isGatling;
    const matchedBarrage=straightBarrage && attacker.texture.has("elastic-barrage-swatch") &&
      attacker.texture.has("elastic-barrage-fist");
    const alternateArt=matchedBarrage && attacker.texture.has("elastic-barrage-rear-swatch") &&
      attacker.texture.has("elastic-barrage-rear-fist") &&
      LUFFY_BARRAGE_REAR_BANDS.every((_,i)=>attacker.texture.has(luffyBarrageBand(i,true)));
    const shoulderArt=matchedBarrage && attacker.texture.has(LUFFY_BARRAGE_LOWER) &&
      LUFFY_BARRAGE_BANDS.every((_,i)=>attacker.texture.has(luffyBarrageBand(i)))
      ? LUFFY_BARRAGE_BANDS.map((_,i)=>scene.add.image(0,0,attacker.texture.key,luffyBarrageBand(i))
        .setName(i===4?"luffy-barrage-shoulder":"luffy-barrage-body")
        .setDepth(attacker.depth+.004).setVisible(false))
      : undefined;
    const strikeLimits:Array<number | undefined>=Array(count);
    let previous: (Point | undefined)[] = Array(count);
    const fx = scene.add.graphics().setDepth(attacker.depth + 1).setName("luffy-elastic-" + move);
    const art = Array.from({length:count}, (_,i) => {
      const arm=luffyBarrageArm(i);
      const rear=alternateArt && arm==="right";
      const texture = matchedBarrage ? attacker.texture.key : "luffy-rubber-strike";
      const arms = Array.from({length:straightBarrage||isBajrang?1:base?6:whip?7:3},() => scene.add.image(0,0,texture,matchedBarrage?(rear?"elastic-barrage-rear-swatch":"elastic-barrage-swatch"):3)
        .setName(straightBarrage?"luffy-barrage-arm":isBajrang?"luffy-bajrang-arm":"luffy-elastic-arm")
        .setDepth(attacker.depth + 2).setVisible(false));
      if (form === 1) arms.forEach(piece => piece.setTint(0xffc7d4));
      const fist = scene.add.image(0,0,texture,matchedBarrage?(rear?"elastic-barrage-rear-fist":"elastic-barrage-fist"):isBajrang ? 2 : form === 1 ? 1 : 0)
        .setName("luffy-elastic-fist").setData("stroke",i).setFlipX(facing < 0).setDepth(attacker.depth + 3).setVisible(false);
      if (matchedBarrage) fist.setData("arm",arm);
      return {fist,arms,rear};
    });
    let bajrangRig:ReturnType<typeof gear5Shoulders>;
    const clear = () => {
      if (fx.active) fx.destroy();
      bajrangRig?.clear();
      shoulderArt?.forEach(layer=>layer.destroy());
      // Never replace a newer hit/recovery animation after interruption.
      if (shoulderArt && attacker.active && attacker.frame.name===LUFFY_BARRAGE_LOWER) {
        attacker.setFrame("elastic-release");
      }
      art.forEach(({fist,arms}) => { fist.destroy(); arms.forEach(piece=>piece.destroy()); });
    };

    // A held launch pose keeps the socket stable; the arm is attached to that
    // socket each frame, even if an interrupted caster is pushed or falls.
    const hold = scene.getAnimKey(this.key, transformLevel, "castrelease");
    const short = move === "jab";
    // Use the launch pose for ranged jabs too, with a shorter casting action.
    if (scene.anims.exists(hold) && (short || attacker.anims.currentAnim?.key !== hold)) {
      attacker.play({key:hold, startFrame:2});
    }
    // Reuse the generated local punch pose, but render only through the forearm
    // seam; the animated wrist and fist replace the original tip, not overlay it.
    if (base) {
      attacker.anims.stop();
      attacker.setFrame(shoulderArt?LUFFY_BARRAGE_LOWER:"elastic-release");
    }
    if(isBajrang) bajrangRig=gear5Shoulders(attacker,0);
    const draw = () => {
      if (!fx.active) return;
      if (!attacker.active || !defender.active || scene.isBattleOver || !scene.scene.isActive()) {
        clear(); return;
      }
      if (!(isPlayer?scene.p1ActionActive:scene.p2ActionActive)) {interrupted=true;clear();return;}
      fx.clear();
      const hand = bajrangRig?bajrangRig.socket(119,77,false):scene.getHandPosition(isPlayer);
      const restLength = base ? 12*Math.abs(attacker.scaleX) : 0;
      const targetY = aerialDrop.isDiagonal
        ? envelopeCenter(arenaFighterEnvelope(defender)).y
        : defender.y+(base?68:78);
      for (let i = 0; i < count; i++) {
        const age = tick.ms - i * gap;
        const {fist, arms, rear} = art[i];
        if (age < 0 || age >= extendMs + pullMs) {
          fist.setVisible(false);
          arms.forEach(piece=>piece.setVisible(false));
          continue;
        }
        const out = age <= extendMs;
        const raw = out ? age / extendMs : (age - extendMs) / pullMs;
        const s = out ? 1 - (1 - raw) ** (isBajrang ? 1.5 : 2) : 1 - raw * raw * (3 - 2 * raw);
        const radius = isBajrang ? 14 + 58 * s : short ? 10 : 14;
        const lane = i === 0 ? 0 : (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 16;
        // Bajrang rises on an arc and comes down at full extension. Aerial
        // stretched punches dip toward the locked torso altitude without stabbing into the floor.
        const maxFloorY = scene.arenaGroundY() - 24;
        const liveDrop = aerialDrop.isDiagonal ? Math.max(0, aerialDrop.targetY - hand.y) : 0;
        let endY = Math.min(
          maxFloorY,
          hand.y + lane * s + liveDrop * s -
            (isBajrang ? 183 * Math.sin(Math.PI * s) : whip ? 96 * Math.sin(Math.PI * s) : 8 * Math.sin(Math.PI * s)),
        );
        let extension=(travel-i*14)*s;
        let endX=hand.x+facing*(restLength+extension);
        let drive=0;
        if (straightBarrage) {
          const path=luffyBarrageStroke(hand,{x:defender.x,y:targetY},facing,
            restLength,travel-i*14,s,out,strikeLimits[i]);
          strikeLimits[i]=path.contactLimit;
          endX=path.x;endY=path.y;drive=path.drive;
        } else if (base) {
          const opponentNearEdge=(defender.x-hand.x)*facing-16;
          const available=Math.max(0,opponentNearEdge-restLength);
          const aligned=Math.abs(endY-targetY)<=radius+28;
          if (out && aligned && opponentNearEdge>=0 && extension>=available) {
            strikeLimits[i] ??= available;
          }
          if (strikeLimits[i]!==undefined) {
            // Stop on the target's near edge and return from that point. Later
            // punches are separate visual strokes, not extra damage events.
            extension=out ? Math.min(extension,strikeLimits[i]!) : strikeLimits[i]!*s;
          }
        }
        if (!straightBarrage) endX=hand.x+facing*(restLength+extension);
        const lift = straightBarrage ? 0 : isBajrang ? 68 * s : whip ? 42 * s : base ? -4*s : -lane*.28*s;
        const turn=isBajrang?facing*(s-.48)*.92:0;
        const width=radius*2,height=radius*1.73;
        const wristV=isBajrang?.53:.61;
        // Align the actual drawn wrist, not the centre of the fist sprite.
        if (straightBarrage) endY-=(wristV-.5)*height;
        // One unmodified column from the original art continues the forearm
        // at the same vertical scale. The fist is cropped from that same cel.
        const armY=rear?75.5:77;
        const armX=rear?125.5:124.5;
        const poseWidth=rear?126:125;
        const socket=getAttackSocket(attacker,[armX,armY]);
        const paintY=matchedBarrage?socket.y:endY;
        const paintHeight=matchedBarrage?(rear?7:10)*Math.abs(attacker.scaleY):height;
        const wrist=elasticArtSocket(endX,paintY,width,paintHeight,.06,matchedBarrage?.5:wristV,facing<0,turn);
        const shoulderDrive=Math.min(luffyBarrageShoulder(drive),
          ((wrist.x-socket.x)*facing)/Math.abs(attacker.scaleX)-1);
        // Moving the painted shoulder changes where the arm starts, not where
        // it lands or how damage is resolved. The lower body never translates.
        const armStart=shoulderArt?getAttackSocket(attacker,[armX+shoulderDrive,armY]):hand;
        shoulderArt?.forEach((layer,index)=>{
          const [from,to,weight]=(rear?LUFFY_BARRAGE_REAR_BANDS:LUFFY_BARRAGE_BANDS)[index];
          const name=luffyBarrageBand(index,rear);
          if (layer.frame.name!==name) layer.setFrame(name);
          const anchor=getAttackSocket(attacker,[poseWidth*.5+shoulderDrive*weight,(from+to)*.5]);
          layer.setPosition(anchor.x,anchor.y).setScale(Math.abs(attacker.scaleX),Math.abs(attacker.scaleY))
            .setFlip(attacker.flipX,attacker.flipY).setRotation(attacker.rotation)
            .setAlpha(attacker.alpha).setVisible(attacker.visible);
          if(attacker.isTinted) layer.setTint(attacker.tintTopLeft,attacker.tintTopRight,
            attacker.tintBottomLeft,attacker.tintBottomRight);
          else layer.clearTint();
        });
        if(bajrangRig) {
          bajrangRig.drive(-2+8*s);
          const shoulder=bajrangRig.socket(104,77);
          renderGear5Arm(arms[0],shoulder,wrist,14+9*s);
        }
        const points=bajrangRig?[]:elasticArmPoints(armStart,wrist,lift,arms.length);
        for(let j=0;!bajrangRig && j<arms.length;j++) {
          const a=points[j], b=points[j+1];
          const thickness=matchedBarrage?paintHeight:straightBarrage?17:base?19-7*j/Math.max(1,arms.length-1):isBajrang?18:11;
          arms[j].setVisible(base || s>.025).setPosition((a.x+b.x)*.5,(a.y+b.y)*.5)
            .setRotation(Math.atan2(b.y-a.y,b.x-a.x))
            .setDisplaySize(Math.max(3,Math.hypot(b.x-a.x,b.y-a.y)+4),thickness);
        }
        fist.setVisible(!!bajrangRig || base || s>.055).setPosition(endX,paintY).setDisplaySize(width,paintHeight).setRotation(turn);
        if (s > .18 && !low) {
          for (let k=0;k<3;k++) {
            const tail = facing * (22 + k*14) * s;
            fx.lineStyle(2-k*.28, accent, .62 - k*.12)
              .lineBetween(endX-tail, endY-radius-k*4, endX-tail-21*s*facing, endY-radius-k*4);
          }
        }
        const last = previous[i] ?? {x:hand.x,y:hand.y};
        previous[i] = {x:endX,y:endY};
        // One damage event per action, not one for every visual barrage fist.
        const inside = (defender.x - attacker.x) * facing >= 0;
        const hitNow = aerialDrop.isDiagonal
          ? sweptCircleHitsEnvelope(last.x, last.y, endX, endY, radius + 18, arenaFighterEnvelope(defender)).hit
          : elasticFistHits(defender.x, targetY, last.x, last.y, endX, endY, radius + 28);
        if (!hit && inside && (out || (isBajrang && age<=extendMs+40)) &&
            (isBajrang?s>=.82:(s > .11 || last.x !== hand.x)) &&
            hitNow) {
          hit = true;
          if (scene.effects?.lastProjectileBySide[side]) scene.effects.lastProjectileBySide[side]!.hitApplied = true;
          const damage = Math.floor(spec.damage[form] * scene.getDamageMultiplier(transformLevel, isPlayer));
          // Physical rubber limbs can be blocked or dodged but not erased like a projectile.
          scene.takeDamage(!isPlayer, damage);
        }
      }
    };
    const duration = extendMs + pullMs + (count - 1) * gap;
    scene.tweens.add({
      targets: tick, ms: duration, duration, ease: "Linear", onUpdate: draw,
      onComplete: () => {
        clear();
        if (!interrupted && attacker.active && scene.scene.isActive() && !scene.isBattleOver) {
          if (move === "jab") scene.finishKiRecovery(isPlayer, transformLevel);
          else scene.onSpecialComplete(isPlayer);
        }
      },
    });
    draw();
  }
}
