import Phaser from "phaser";
import { getAttackDirection } from "../sprites/CombatPoses";
import { arenaFighterEnvelope } from "../battle/FighterFootprint";
import {
  envelopeCenter,
  spriteAngleForDirection,
  sweptCircleHitsEnvelope,
} from "../utils/AerialProjectile";
import { Fighter } from "./base/Fighter";
import { AttackParams, AttackResult } from "./base/FighterTypes";

export class OptimusFighter extends Fighter {
  readonly key = "optimus";
  readonly specialName = "MISSILE STRIKE";
  readonly superName = "MATRIX BLAST";
  readonly specialColor = 0x3498db;

  performTransform(scene: any, isPlayer: boolean): void {}

  performAttack(params: AttackParams): AttackResult {
    const {
      scene,
      attacker,
      defender: target,
      isPlayer,
      attackType,
      isComboFinisher,
      transformLevel,
    } = params;
    const bs = scene as any;
    const transLevel = transformLevel;

    if (attackType === "melee") {
      bs.playPlantedMelee(isPlayer, transformLevel, params.comboCount);
    } else {
      // Optimus Ki: Ion Blaster
      bs.playFighterAnimation(attacker, transLevel, "punch");
      const dir = getAttackDirection(attacker);
      const dmg = Math.floor((isComboFinisher ? 20 : 12) * bs.getDamageMultiplier(transLevel));
      bs.time.delayedCall(100, () => {
        if (!bs.scene.isActive() || !attacker.active || !target.active) return;
        if (bs.soundManager) bs.soundManager.playBeamFire();

        const hand = bs.getHandPosition(isPlayer);
        const blast = bs.add
          .rectangle(hand.x, hand.y, 30, 8, 0x00ffff)
          .setDepth(5);

        const traj = bs.effects?.launchFreeProjectile({
          isPlayer,
          attacker,
          target,
          origin: hand,
          direction: dir,
          maxDistance: 1000,
          radius: 16,
          damage: dmg,
          duration: 195,
          moveTag: "optimus_ion_blaster_ki",
          impactColor: 0x00ffff,
          createVisual: (t) => {
            blast.setRotation(spriteAngleForDirection(t.dx, t.dy, dir < 0));
            return blast;
          },
        });
        if (!traj) blast.destroy();

        bs.time.delayedCall(300, () => {
          if (!bs.scene.isActive()) return;
          bs.finishKiRecovery(isPlayer, transLevel);
        });
      });
    }

    return null as any;
  }

  performSpecial(params: AttackParams): AttackResult {
    const {
      scene,
      attacker,
      defender: target,
      isPlayer,
      transformLevel,
    } = params;
    const bs = scene as any;
    const transLevel = transformLevel;

    // specialMissiles (locked arc target at release + continuous swept collision)
    const count = 6;
    const dmg = Math.floor(12 * bs.getDamageMultiplier(transLevel));

    const fireOne = (delay: number) => {
      bs.time.delayedCall(delay, () => {
        if (!bs.scene.isActive() || !attacker.active || !target.active) return;

        const hand = bs.getHandPosition(isPlayer);
        const m = bs.add.rectangle(hand.x, hand.y, 20, 8, 0xffffff).setDepth(5);
        const mGlow = bs.add
          .rectangle(hand.x, hand.y, 30, 12, 0xffaa00)
          .setDepth(4)
          .setAlpha(0.6)
          .setBlendMode(Phaser.BlendModes.ADD);

        let smoke: any;
        try {
          smoke = bs.add.particles(0, 0, "particle", {
            follow: m,
            scale: { start: 1.2, end: 0 },
            lifespan: 600,
            tint: [0xffaa00, 0x555555, 0x222222],
            frequency: 15,
            blendMode: "ADD",
          });
        } catch (e) {}

        const locked = envelopeCenter(arenaFighterEnvelope(target));
        const targetX = locked.x + Phaser.Math.Between(-24, 24);
        const targetY = locked.y + Phaser.Math.Between(-32, 32);

        const midX = (hand.x + targetX) / 2 + Phaser.Math.Between(-100, 100);
        const midY = Math.min(hand.y, targetY) - Phaser.Math.Between(160, 320);

        const curve = new Phaser.Curves.QuadraticBezier(
          new Phaser.Math.Vector2(hand.x, hand.y),
          new Phaser.Math.Vector2(midX, midY),
          new Phaser.Math.Vector2(targetX, targetY),
        );

        let prevX = hand.x;
        let prevY = hand.y;
        let hitApplied = false;
        const t = { val: 0 };

        const spawnBurst = (bx: number, by: number) => {
          const ring = bs.add
            .circle(bx, by, 10, 0xffaa00)
            .setStrokeStyle(3, 0xffaa00)
            .setDepth(20)
            .setAlpha(0)
            .setBlendMode(Phaser.BlendModes.ADD);
          ring.isFilled = false;
          bs.tweens.add({
            targets: ring,
            scale: 4,
            alpha: { start: 1, end: 0 },
            duration: 200,
            ease: "Cubic.easeOut",
            onComplete: () => ring.destroy(),
          });
          const explosion = bs.add
            .circle(bx, by, 5, 0xffaa00)
            .setDepth(20)
            .setBlendMode(Phaser.BlendModes.ADD);
          bs.tweens.add({
            targets: explosion,
            scale: 5,
            alpha: 0,
            duration: 200,
            onComplete: () => explosion.destroy(),
          });
          if (bs.soundManager) bs.soundManager.playExplosion(true);
        };

        const cleanupMissile = () => {
          m.destroy();
          mGlow.destroy();
          if (smoke) {
            try { smoke.stop?.(); } catch {}
            bs.time.delayedCall(600, () => {
              try { smoke.destroy(); } catch {}
            });
          }
        };

        const tw = bs.tweens.add({
          targets: t,
          val: 1,
          duration: Phaser.Math.Between(500, 800),
          ease: "Sine.easeIn",
          onUpdate: () => {
            if (!bs.scene.isActive() || bs.isBattleOver) {
              tw.stop();
              cleanupMissile();
              return;
            }
            const pos = curve.getPoint(t.val);
            m.setPosition(pos.x, pos.y);
            mGlow.setPosition(pos.x, pos.y);
            const angle = curve.getTangent(t.val).angle();
            m.rotation = angle;
            mGlow.rotation = angle;

            if (!hitApplied && target.active) {
              const check = sweptCircleHitsEnvelope(prevX, prevY, pos.x, pos.y, 18, arenaFighterEnvelope(target));
              if (check.hit) {
                hitApplied = true;
                tw.stop();
                cleanupMissile();
                bs.createImpactEffect(check.impactX, check.impactY, 0xffaa00);
                bs.takeRangedDamage(!isPlayer, dmg);
                spawnBurst(check.impactX, check.impactY);
                return;
              }
            }
            prevX = pos.x;
            prevY = pos.y;
          },
          onComplete: () => {
            if (!bs.scene.isActive()) return;
            cleanupMissile();
            if (!hitApplied) spawnBurst(targetX, targetY);
          },
        });
      });
    };

    for (let i = 0; i < count; i++) fireOne(i * 100);

    bs.time.delayedCall(count * 100 + 800, () => {
      if (bs.scene.isActive()) bs.onSpecialComplete(isPlayer);
    });

    return null as any;
  }

  performSuper(params: AttackParams): AttackResult {
    const { scene, attacker, defender: target, isPlayer, transformLevel } = params;
    const bs = scene as any;
    const damage = Math.floor(125 * bs.getDamageMultiplier(transformLevel));
    bs.effects.playDrawnBeam({
      isPlayer, isSuper:true, fighter:"optimus", color:0x00eaff, damage,
      halfHeight:44, extend:150, fade:500, reach:120,
    });

    return null as any;
  }
}
