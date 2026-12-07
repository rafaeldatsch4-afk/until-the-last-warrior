import { getAttackDirection } from "../sprites/CombatPoses";
import Phaser from "phaser";
import { Fighter } from "./base/Fighter";
import { AttackParams, AttackResult } from "./base/FighterTypes";

export class GohanFighter extends Fighter {
  readonly key = "gohan";
  readonly specialName = "MASENKO";
  readonly superName = "FATHER-SON KAMEHAMEHA";
  readonly specialColor = 0xffff00;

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
      // Gohan Ki: Quick Masenko blast
      bs.playFighterAnimation(attacker, transformLevel, "punch");
      bs.time.delayedCall(100, () => {
        if (!bs.scene.isActive()) return;
        if (bs.soundManager) bs.soundManager.playBeamFire();

        const hand = bs.getHandPosition(isPlayer);
        const blast = bs.add.circle(hand.x, hand.y, 12, 0xffff00).setDepth(5);
        const core = bs.add.circle(blast.x, blast.y, 6, 0xffffff).setDepth(6);

        bs.tweens.add({
          targets: [blast, core],
          x: target.x,
          duration: 120,
          onComplete: () => {
            blast.destroy();
            core.destroy();
            if (!bs.scene.isActive()) return;
            bs.createImpactEffect(target.x, target.y + 120, 0xffff00);
            bs.takeRangedDamage(
              !isPlayer,
              Math.floor(
                (isComboFinisher ? 18 : 10) *
                  bs.getDamageMultiplier(transformLevel),
              ),
            );
          },
        });

        bs.time.delayedCall(250, () => {
          if (!bs.scene.isActive()) return;
          bs.playFighterAnimation(attacker, transformLevel, "idle");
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

    bs.specialBeam(isPlayer, false, 0xffff00, true, false, "masenko");

    return null as any;
  }

  performSuper(params: AttackParams): AttackResult {
    const { scene, attacker, defender: target, isPlayer, transformLevel } = params;
    const bs = scene as any;
    const damage = Math.floor(115 * bs.getDamageMultiplier(transformLevel));
    const direction = getAttackDirection(attacker);
    const ghost = bs.add.sprite(attacker.x - 40 * direction,
      attacker.y - 55, "goku_ssj", "0")
      .setOrigin(.5).setAlpha(.12).setScale(3.35).setDepth(.9).setFlipX(direction < 0);
    if (bs.anims.exists("goku_ssj_castrelease")) {
      const frames = bs.anims.get("goku_ssj_castrelease").frames;
      ghost.play({key:"goku_ssj_castrelease", startFrame:frames.length - 1});
    }
    bs.tweens.add({targets:ghost, alpha:.58, duration:160});
    bs.effects.playDrawnBeam({
      isPlayer, isSuper:true, fighter:"gohan", color:0x78d9ff, damage,
      halfHeight:51, extend:200, hold:330, fade:300, reach:120,
      onCleanup: () => {
        if (!ghost.active || !bs.scene.isActive()) return;
        bs.tweens.add({targets:ghost, alpha:0, duration:100, onComplete:()=> ghost.destroy()});
      },
    });

    return null as any;
  }

  performTransform(
    scene: Phaser.Scene,
    isPlayer: boolean,
    level: number,
  ): void {
    // not yet extracted correctly
  }
}
