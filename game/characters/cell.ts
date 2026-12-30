import { getAttackDirection } from "../sprites/CombatPoses";
import Phaser from "phaser";
import { Fighter } from "./base/Fighter";
import { AttackParams, AttackResult } from "./base/FighterTypes";

export class CellFighter extends Fighter {
  readonly key = "cell";
  readonly specialName = "KAMEHAMEHA";
  readonly superName = "SOLAR KAMEHAMEHA";
  readonly specialColor = 0x00ff00;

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

    if (attackType === "melee") {
      bs.playPlantedMelee(isPlayer, transformLevel, params.comboCount);
    } else {
      bs.playFighterAnimation(attacker, transformLevel, "punch");
      bs.time.delayedCall(100, () => {
        if (!bs.scene.isActive() || !attacker.active || !target.active) return;
        if (bs.soundManager) bs.soundManager.playBeamFire();

        const hand = bs.getHandPosition(isPlayer);
        const dir = getAttackDirection(attacker);
        const dmg = Math.floor((isComboFinisher ? 18 : 10) * bs.getDamageMultiplier(transformLevel));
        bs.effects?.fireInstantAerialRay({
          isPlayer,
          attacker,
          target,
          origin: hand,
          direction: dir,
          halfHeight: 10,
          damage: dmg,
          moveTag: "cell_ki",
          impactColor: 0xffff00,
          renderRay: (traj: any) => {
            const g = bs.add.graphics().setDepth(5);
            g.lineStyle(3, 0xffff00, 1);
            g.beginPath();
            g.moveTo(traj.originX, traj.originY);
            g.lineTo(traj.endX, traj.endY);
            g.strokePath();
            bs.tweens.add({
              targets: g,
              alpha: 0,
              duration: 150,
              onComplete: () => g.destroy(),
            });
          },
        });

        bs.time.delayedCall(250, () => {
          if (!bs.scene.isActive()) return;
          bs.finishKiRecovery(isPlayer, transformLevel);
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
    bs.specialBeam(isPlayer, false, 0x00ff00, true, false, "kamehameha");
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

    bs.specialBeam(isPlayer, true, 0xffff00, true, true, "SOLAR KAMEHAMEHA!");

    return null as any;
  }

  performTransform(
    scene: Phaser.Scene,
    isPlayer: boolean,
    level: number,
  ): void {}
}
