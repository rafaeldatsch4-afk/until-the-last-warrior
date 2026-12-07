import { getAttackDirection } from "../sprites/CombatPoses";
import Phaser from "phaser";
import { Fighter } from "./base/Fighter";
import { AttackParams, AttackResult } from "./base/FighterTypes";

export class FrierenFighter extends Fighter {
  readonly key = "frieren";
  readonly specialName = "ZOLTRAAK";
  readonly superName = "BLACK HOLE";
  readonly specialColor = 0xffffff;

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
    const startY = attacker ? attacker.y : isPlayer ? bs.player.y : bs.enemy.y;
    const transLevel = transformLevel;

    if (attackType === "melee") {
      bs.playPlantedMelee(isPlayer, transformLevel, params.comboCount);
    } else {
      bs.playFighterAnimation(attacker, transLevel, "punch");
      bs.time.delayedCall(100, () => {
        if (!bs.scene.isActive()) return;
        if (bs.soundManager) bs.soundManager.playBeamFire();

        const hand = bs.getHandPosition(isPlayer);
        const beam = bs.add
          .rectangle(
            hand.x,
            hand.y,
            Math.abs(target.x - attacker.x),
            4,
            0xffffff,
          )
          .setOrigin(getAttackDirection(attacker) > 0 ? 0 : 1, 0.5)
          .setDepth(5);
        bs.tweens.add({
          targets: beam,
          alpha: 0,
          duration: 150,
          onComplete: () => beam.destroy(),
        });

        bs.createImpactEffect(target.x, target.y + 120, 0xffffff);
        bs.takeRangedDamage(
          !isPlayer,
          Math.floor(
            (isComboFinisher ? 20 : 12) * bs.getDamageMultiplier(transLevel),
          ),
        );

        bs.time.delayedCall(250, () => {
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
    const damage = Math.floor(50 * bs.getDamageMultiplier(transformLevel));
    bs.effects.playDrawnBeam({
      isPlayer, fighter:"frieren", color:0xd2f6ff, damage,
      halfHeight:34, extend:225, hold:90, fade:360, reach:100,
    });

    return null as any;
  }

  performSuper(params: AttackParams): AttackResult {
    const {
      scene,
      attacker,
      defender: target,
      isPlayer,
      transformLevel,
    } = params;
    const bs = scene as any;
    const transLevel = transformLevel;

    // specialBlackHole
    const dmg = Math.floor(115 * bs.getDamageMultiplier(transLevel));

    if (bs.soundManager) bs.soundManager.playBeamFire();

    // Create black hole on target
    const hole = bs.add
      .circle(target.x, target.y + 120, 5, 0x000000)
      .setDepth(15);
    const ring = bs.add
      .circle(target.x, target.y + 120, 10, 0x9b59b6)
      .setDepth(14)
      .setStrokeStyle(6, 0x9b59b6)
      .setBlendMode(Phaser.BlendModes.ADD);
    const aura = bs.add
      .circle(target.x, target.y + 120, 15, 0x9b59b6)
      .setDepth(13)
      .setAlpha(0.5)
      .setBlendMode(Phaser.BlendModes.ADD);

    // Suck particles
    let suckParticles: any;
    try {
      suckParticles = bs.add
        .particles(0, 0, "particle", {
          x: target.x,
          y: target.y + 120,
          speed: { min: -300, max: -100 }, // Negative speed pulls them in
          scale: { start: 1.5, end: 0 },
          blendMode: "ADD",
          lifespan: 600,
          tint: [0x9b59b6, 0xffffff],
          gravityY: 0,
        })
        .setDepth(16);
    } catch (e) {}

    // Swirl effect
    const swirlTween = bs.tweens.add({
      targets: ring,
      rotation: Math.PI * 10,
      duration: 1500,
    });

    bs.tweens.add({
      targets: [hole, ring, aura],
      scale: 15,
      duration: 800,
      ease: "Sine.easeOut",
      onComplete: () => {
        if (!bs.scene.isActive()) return;

        // Suck effect on target
        bs.tweens.add({
          targets: target,
          scaleX: 0.2,
          scaleY: 0.2,
          alpha: 0.2,
          rotation: Math.PI * 4,
          duration: 600,
          yoyo: true,
          ease: "Cubic.easeInOut",
          onComplete: () => {
            if (!bs.scene.isActive()) return;

            if (suckParticles) {
              try {
                if (suckParticles.stop) suckParticles.stop();
              } catch (e) {}
            }
            if (swirlTween) {
              try {
                if (swirlTween.stop) swirlTween.stop();
              } catch (e) {}
            }

            // Massive explosion

            const explosion = bs.add
              .circle(target.x, target.y + 120, 10, 0x9b59b6)
              .setDepth(20)
              .setBlendMode(Phaser.BlendModes.ADD);
            const explosionCore = bs.add
              .circle(target.x, target.y + 120, 5, 0xffffff)
              .setDepth(21)
              .setBlendMode(Phaser.BlendModes.ADD);

            bs.tweens.add({
              targets: [explosion, explosionCore],
              scale: 45,
              alpha: 0,
              duration: 800,
              onComplete: () => {
                explosion.destroy();
                explosionCore.destroy();
              },
            });

            bs.createImpactEffect(target.x, target.y + 120, 0x9b59b6, "beam");
            bs.takeRangedDamage(!isPlayer, dmg);

            bs.tweens.add({
              targets: [hole, ring, aura],
              scale: 0,
              alpha: 0,
              duration: 300,
              onComplete: () => {
                hole.destroy();
                ring.destroy();
                aura.destroy();
                bs.time.delayedCall(600, () => {
                  if (suckParticles) suckParticles.destroy();
                });
                bs.onSpecialComplete(isPlayer);
              },
            });
          },
        });
      },
    });

    return null as any;
  }
}
