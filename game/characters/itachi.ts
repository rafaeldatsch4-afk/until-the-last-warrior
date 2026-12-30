import Phaser from "phaser";
import { getAttackDirection } from "../sprites/CombatPoses";
import { Fighter } from "./base/Fighter";
import { AttackParams, AttackResult } from "./base/FighterTypes";

export class ItachiFighter extends Fighter {
  readonly key = "itachi";
  readonly specialName = "AMATERASU";
  readonly superName = "TSUKUYOMI";
  readonly specialColor = 0xff0000;

  performTransform(scene: any, isPlayer: boolean): void {
    // Basic transform is handled by the overall BattleScene sequence
  }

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
      // Itachi Ki: Fireball (Katon)
      bs.playFighterAnimation(attacker, transformLevel, "punch");
      const dir = getAttackDirection(attacker);
      const dmg = Math.floor((isComboFinisher ? 20 : 10) * bs.getDamageMultiplier(transformLevel));

      bs.time.delayedCall(100, () => {
        if (!bs.scene.isActive() || !attacker.active || !target.active) return;
        if (bs.soundManager) bs.soundManager.playBeamFire();

        const fireballColor = transformLevel === 1 ? 0xff4500 : 0xff8c00; // Susanoo fire or normal fire
        const hand = bs.getHandPosition(isPlayer);
        const fireball = bs.add
          .circle(hand.x, hand.y, 15, fireballColor)
          .setDepth(5);
        const glow = bs.add
          .circle(fireball.x, fireball.y, 25, 0xff0000, 0.5)
          .setDepth(4);

        const traj = bs.effects?.launchFreeProjectile({
          isPlayer,
          attacker,
          target,
          origin: hand,
          direction: dir,
          maxDistance: 980,
          radius: 20,
          damage: dmg,
          duration: 300,
          ease: "Power1",
          moveTag: "itachi_katon_ki",
          impactColor: fireballColor,
          createVisual: () => [fireball, glow],
          onStep: (x, y) => {
            fireball.setPosition(x, y);
            glow.setPosition(x, y);
          },
          onHit: (ix, iy) => {
            if (bs.soundManager) bs.soundManager.playExplosion(true);
            const explosion = bs.add.circle(ix, iy, 10, 0xff0000).setDepth(6);
            bs.tweens.add({
              targets: explosion,
              scale: 4,
              alpha: 0,
              duration: 200,
              onComplete: () => explosion.destroy(),
            });
          },
        });
        if (!traj) {
          fireball.destroy();
          glow.destroy();
        }

        bs.time.delayedCall(400, () => {
          if (!bs.scene.isActive()) return;
          bs.finishKiRecovery(isPlayer, transformLevel);
        });
      });
    }

    return null as any;
  }

  performSpecial(params: AttackParams): AttackResult {
    const { scene, attacker, defender: target, isPlayer, transformLevel } = params;
    const bs = scene as any;
    const dmg = Math.floor(40 * bs.getDamageMultiplier(transformLevel));

    bs.playFighterAnimation(attacker, transformLevel, "special");
    if (bs.soundManager) bs.soundManager.playBeamFire();
    bs.effects.specials.play("amaterasu", target, 0x8b2454, attacker.flipX ? -1 : 1);
    // Amaterasu is cast with the eyes; hold the existing hand seal,
    // not a generic kick halfway through the flame effect.
    bs.time.delayedCall(1000, () => {
      if (!bs.scene.isActive()) return;
      if (bs.soundManager) bs.soundManager.playExplosion(true);
      bs.takeRangedDamage(!isPlayer, dmg);

      bs.time.delayedCall(300, () => {
        if (bs.scene.isActive()) bs.onSpecialComplete(isPlayer);
      });
    });
    return null as any;
  }

  performSuper(params: AttackParams): AttackResult {
    const { scene, attacker, defender: target, isPlayer, transformLevel } = params;
    const bs = scene as any;
    const dmg = Math.floor(100 * bs.getDamageMultiplier(transformLevel));

    bs.playFighterAnimation(attacker, transformLevel, "special");
    if (bs.soundManager) bs.soundManager.playBeamFire();
    bs.effects.specials.play("tsukuyomi", target, 0xc32448, attacker.flipX ? -1 : 1);
    // The previous nested tween chain hit at 250 + 400 + 900 + 650 = 2200ms.
    // Keep combat on the scene clock, independent of visual quality and tweens.
    bs.time.delayedCall(1550, () => {
      if (!bs.scene.isActive()) return;
      if (bs.soundManager) bs.soundManager.playExplosion(true);
    });
    bs.time.delayedCall(2200, () => {
      if (!bs.scene.isActive()) return;
      bs.takeDamage(!isPlayer, dmg);

      bs.onSpecialComplete(isPlayer);
    });
    return null as any;
  }
}
