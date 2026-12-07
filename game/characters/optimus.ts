import Phaser from "phaser";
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
    const startX = attacker ? attacker.x : isPlayer ? bs.player.x : bs.enemy.x;
    const transLevel = transformLevel;

    if (attackType === "melee") {
      bs.playPlantedMelee(isPlayer, transformLevel, params.comboCount);
    } else {
      // Optimus Ki: Ion Blaster
      bs.playFighterAnimation(attacker, transLevel, "punch");
      bs.time.delayedCall(100, () => {
        if (!bs.scene.isActive()) return;
        if (bs.soundManager) bs.soundManager.playBeamFire();

        const hand = bs.getHandPosition(isPlayer);
        const blast = bs.add
          .rectangle(hand.x, hand.y, 30, 8, 0x00ffff)
          .setDepth(5);

        bs.tweens.add({
          targets: blast,
          x: target.x,
          duration: 150,
          onComplete: () => {
            blast.destroy();
            if (!bs.scene.isActive()) return;
            bs.createImpactEffect(target.x, target.y + 120, 0x00ffff);
            bs.takeRangedDamage(
              !isPlayer,
              Math.floor(
                (isComboFinisher ? 20 : 12) *
                  bs.getDamageMultiplier(transLevel),
              ),
            );
          },
        });

        bs.time.delayedCall(300, () => {
          if (!bs.scene.isActive()) return;
          bs.playFighterAnimation(attacker, transLevel, "idle");
          bs.setActionState(isPlayer, false);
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

    // specialMissiles

    const isS = false;
    const count = isS ? 12 : 6; // More missiles
    const baseDmg = isS ? 8 : 12;
    const dmg = Math.floor(baseDmg * bs.getDamageMultiplier(transLevel));

    const fireOne = (delay: number) => {
      bs.time.delayedCall(delay, () => {
        if (!bs.scene.isActive()) return;

        const hand = bs.getHandPosition(isPlayer);
        // Missile Graphic
        const m = bs.add
          .rectangle(hand.x, hand.y, 20, 8, 0xffffff)
          .setDepth(5);
        const mGlow = bs.add
          .rectangle(hand.x, hand.y, 30, 12, 0xffaa00)
          .setDepth(4)
          .setAlpha(0.6)
          .setBlendMode(Phaser.BlendModes.ADD);

        // Smoke Particle Emitter
        let smoke: any;
        try {
          smoke = bs.add.particles(0, 0, "particle", {
            follow: m,
            scale: { start: 1.2, end: 0 },
            lifespan: 600,
            tint: [0xffaa00, 0x555555, 0x222222], // Fire to smoke
            frequency: 15,
            blendMode: "ADD",
          });
        } catch (e) {}

        const targetX = target.x;
        const targetY = target.y + Phaser.Math.Between(-50, 100); // Hit various body parts

        // High Arc
        const midX = (hand.x + targetX) / 2 + Phaser.Math.Between(-100, 100);
        const midY = hand.y - Phaser.Math.Between(200, 400);

        const curve = new Phaser.Curves.QuadraticBezier(
          new Phaser.Math.Vector2(hand.x, hand.y),
          new Phaser.Math.Vector2(midX, midY),
          new Phaser.Math.Vector2(targetX, targetY),
        );

        let t = { val: 0 };
        bs.tweens.add({
          targets: t,
          val: 1,
          duration: Phaser.Math.Between(500, 800),
          ease: "Sine.easeIn",
          onUpdate: () => {
            const pos = curve.getPoint(t.val);
            m.setPosition(pos.x, pos.y);
            mGlow.setPosition(pos.x, pos.y);
            const angle = curve.getTangent(t.val).angle();
            m.rotation = angle;
            mGlow.rotation = angle;
          },
          onComplete: () => {
            if (!bs.scene.isActive()) return;
            m.destroy();
            mGlow.destroy();
            if (smoke) {
              try {
                if (smoke.stop) smoke.stop();
              } catch (e) {}
              bs.time.delayedCall(600, () => {
                try { smoke.destroy(); } catch (e) {}
              });
            }

            bs.createImpactEffect(targetX, targetY, 0xffaa00);
            bs.takeRangedDamage(!isPlayer, dmg);

            // Shockwave ring
            const ring = bs.add
              .circle(targetX, targetY, 10, 0xffaa00)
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

            // Small explosion
            const explosion = bs.add
              .circle(targetX, targetY, 5, 0xffaa00)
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
          },
        });
      });
    };

    for (let i = 0; i < count; i++) fireOne(i * 100); // Rapid fire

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
