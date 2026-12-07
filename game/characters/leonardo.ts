import Phaser from "phaser";
import { Fighter } from "./base/Fighter";
import { AttackParams, AttackResult } from "./base/FighterTypes";

export class LeonardoFighter extends Fighter {
  readonly key = "leonardo";
  readonly specialName = "NINJA SLASH";
  readonly superName = "NINJA BARRAGE";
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
    const startX = attacker.x;
    const startY = attacker.y;
    const transLevel = transformLevel;

    if (attackType === "melee") {
      bs.playPlantedMelee(isPlayer, transformLevel, params.comboCount);
    } else {
      bs.playFighterAnimation(attacker, transLevel, "punch");
      bs.time.delayedCall(100, () => {
        if (!bs.scene.isActive()) return;
        if (bs.soundManager) bs.soundManager.playBeamFire();

        const hand = bs.getHandPosition(isPlayer);
        const shuriken = bs.add
          .star(hand.x, hand.y, 4, 4, 8, 0x00ff00)
          .setDepth(5);
        bs.tweens.add({
          targets: shuriken,
          rotation: isPlayer ? Math.PI * 4 : -Math.PI * 4,
          duration: 200,
        });

        bs.tweens.add({
          targets: shuriken,
          x: target.x,
          duration: 150,
          onComplete: () => {
            shuriken.destroy();
            if (!bs.scene.isActive()) return;
            bs.createImpactEffect(target.x, target.y + 120, 0x00ff00);
            bs.takeRangedDamage(
              !isPlayer,
              Math.floor(
                (isComboFinisher ? 15 : 8) * bs.getDamageMultiplier(transLevel),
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

    if (bs.soundManager) bs.soundManager.playPunchImpact(true);

    const dmg = Math.floor(40 * bs.getDamageMultiplier(transformLevel));

    bs.playFighterAnimation(attacker, transformLevel, "punch");

    // Quick dash past enemy
    bs.tweens.add({
      targets: attacker,
      x: target.x + (isPlayer ? 100 : -100),
      duration: 300,
      ease: "Power2",
      onComplete: () => {
        // Minecraft Double Sword Sweep Slash Effect
        if (bs.createSwordSweepSlash) {
          bs.createSwordSweepSlash(target.x, target.y + 60, isPlayer, 0x2ecc71, 1.5, true);
        } else if (bs.effects?.createSwordSweepSlash) {
          bs.effects.createSwordSweepSlash(target.x, target.y + 60, isPlayer, 0x2ecc71, 1.5, true);
        }

        if (bs.soundManager) bs.soundManager.playSwordSlash(true);
        bs.createImpactEffect(target.x, target.y + 50, 0x00ff00, "super");
        bs.takeDamage(!isPlayer, dmg);

        bs.time.delayedCall(400, () => {
          if (!bs.scene.isActive()) return;
          attacker.x = isPlayer
            ? Math.min(target.x - 150, target.x)
            : Math.max(target.x + 150, target.x);
          bs.playFighterAnimation(attacker, transformLevel, "idle");
          bs.onSpecialComplete(isPlayer);
        });
      },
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

    bs.events.emit("super_activated", isPlayer);

    const dmg = Math.floor(80 * bs.getDamageMultiplier(transformLevel));

    bs.playFighterAnimation(attacker, transformLevel, "punch");

    let hits = 0;
    const slashInterval = bs.time.addEvent({
      delay: 100,
      repeat: 9,
      callback: () => {
        if (!bs.scene.isActive()) return;
        hits++;
        attacker.x = target.x + (Math.random() - 0.5) * 200;
        attacker.y = target.y - 50 + (Math.random() - 0.5) * 100;

        if (hits % 2 === 0) {
          if (bs.createSwordSweepSlash) {
            bs.createSwordSweepSlash(target.x + (Math.random() - 0.5) * 60, target.y + 40 + (Math.random() - 0.5) * 40, isPlayer, 0x2ecc71, 1.1);
          } else if (bs.effects?.createSwordSweepSlash) {
            bs.effects.createSwordSweepSlash(target.x + (Math.random() - 0.5) * 60, target.y + 40 + (Math.random() - 0.5) * 40, isPlayer, 0x2ecc71, 1.1);
          }

        }
        if (bs.soundManager) bs.soundManager.playSwordSlash(false);
      },
    });

    bs.time.delayedCall(1200, () => {
      if (!bs.scene.isActive()) return;

      if (bs.soundManager) bs.soundManager.playExplosion(true);
      bs.takeDamage(!isPlayer, dmg);

      bs.time.delayedCall(500, () => {
        if (!bs.scene.isActive()) return;
        const startPos = isPlayer ? bs.p1StartPos : bs.p2StartPos;
        attacker.x = startPos.x;
        attacker.y = startPos.y;
        bs.playFighterAnimation(attacker, transformLevel, "idle");
        bs.onSpecialComplete(isPlayer);
      });
    });

    return null as any;
  }

  performTransform(
    scene: Phaser.Scene,
    isPlayer: boolean,
    level: number,
  ): void {}
}
