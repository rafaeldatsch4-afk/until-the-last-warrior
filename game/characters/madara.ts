import Phaser from "phaser";
import { Fighter } from "./base/Fighter";
import { AttackParams, AttackResult } from "./base/FighterTypes";

export class MadaraFighter extends Fighter {
  readonly key = "madara";
  readonly specialName = "MAJESTIC DESTROYER FLAME";
  readonly superName = "TENGAI SHINSEI";
  readonly specialColor = 0xff4500;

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
    const startX = attacker.x;
    const startY = attacker.y;

    if (attackType === "melee") {
      bs.playPlantedMelee(isPlayer, transformLevel, params.comboCount);
    } else {
      bs.playFighterAnimation(attacker, transformLevel, "punch");
      bs.time.delayedCall(100, () => {
        if (!bs.scene.isActive()) return;
        if (bs.soundManager) bs.soundManager.playBeamFire();

        const kiColor = transformLevel > 0 ? 0x3b82f6 : 0xff4500;
        const hand = bs.getHandPosition(isPlayer);
        const blast = bs.add.circle(hand.x, hand.y, 15, kiColor).setDepth(5);
        const core = bs.add.circle(blast.x, blast.y, 8, 0xffffff).setDepth(6);

        bs.tweens.add({
          targets: [blast, core],
          x: target.x,
          duration: 200,
          onComplete: () => {
            blast.destroy();
            core.destroy();
            if (!bs.scene.isActive()) return;
            bs.createImpactEffect(target.x, target.y + 120, kiColor);
            bs.takeRangedDamage(
              !isPlayer,
              Math.floor(12 * bs.getDamageMultiplier(transformLevel)),
            );
            bs.playFighterAnimation(attacker, transformLevel, "idle");
            bs.setActionState(isPlayer, false);
          },
        });
      });
    }

    return null as any;
  }

  performSpecial(params: AttackParams): AttackResult {
    const { scene, isPlayer, transformLevel } = params;
    const bs = scene as any;
    const damage = Math.floor(45 * bs.getDamageMultiplier(transformLevel));
    bs.effects.playDrawnBeam({
      isPlayer, fighter:"madara", color:0xff5423, damage,
      halfHeight:56, extend:800, fade:300, reach:90,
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

    const dmg = Math.floor(90 * bs.getDamageMultiplier(transformLevel));

    bs.events.emit("super_activated", isPlayer);

    if (bs.soundManager) bs.soundManager.playBeamCharge();

    // Giant Meteor!
    const meteorColor = 0x8b4513; // Brown
    const meteor = bs.add
      .circle(target.x + (isPlayer ? 100 : -100), -300, 150, meteorColor)
      .setDepth(20);
    const meteorGlow = bs.add
      .circle(meteor.x, meteor.y, 180, 0xff4500, 0.8)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(19);

    bs.tweens.add({
      targets: [meteor, meteorGlow],
      y: target.y + 120,
      x: target.x,
      duration: 1500,
      ease: "Cubic.easeIn",

      onComplete: () => {
        meteor.destroy();
        meteorGlow.destroy();

        if (!bs.scene.isActive()) return;

        bs.takeRangedDamage(!isPlayer, dmg);

        if (bs.soundManager) bs.soundManager.playExplosion(true);

        for (let i = 0; i < 40; i++) {
          const spark = bs.add
            .circle(target.x, target.y + 120, Math.random() * 20 + 10, 0xff4500)
            .setDepth(25);
          bs.tweens.add({
            targets: spark,
            x: target.x + (Math.random() - 0.5) * 500,
            y: target.y + 120 + (Math.random() - 0.5) * 300,
            alpha: 0,
            scale: 0,
            duration: 600 + Math.random() * 600,
            onComplete: () => spark.destroy(),
          });
        }

        bs.time.delayedCall(1500, () => bs.onSpecialComplete(isPlayer));
      },
    });

    return null as any;
  }

  performTransform(
    scene: Phaser.Scene,
    isPlayer: boolean,
    level: number,
  ): void {}
}
