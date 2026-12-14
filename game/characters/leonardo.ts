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

    const startX = attacker.x;
    const facing = attacker.flipX ? -1 : 1;
    const past = Phaser.Math.Clamp(target.x + facing * 100, 66, 1934);
    // Keep the paired blades through the dash. The authored release is lost
    // if this is replaced immediately by an ordinary, empty-handed jab.
    bs.tweens.add({
      targets: attacker, x: past, duration: 300, ease: "Power2",
      onComplete: () => {
        if (!bs.scene.isActive()) return;
        bs.effects?.createSwordSweepSlash(target.x, target.y + 100, facing > 0, 0x2ecc71, 1.5, true);
        bs.soundManager?.playSwordSlash(true);
        bs.createImpactEffect(target.x, target.y + 100, 0x00ff00, "super");
        bs.takeDamage(!isPlayer, dmg);
        attacker.setFlipX(startX < attacker.x);
        bs.playFighterAnimation(attacker, transformLevel, "dash");
        bs.tweens.add({
          targets: attacker, x: startX, duration: 400, ease: "Sine.easeInOut",
          onComplete: () => {
            attacker.setFlipX(attacker.x > target.x);
            bs.onSpecialComplete(isPlayer);
          },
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

    const startX = attacker.x;
    const facing = attacker.flipX ? -1 : 1;
    let hits = 0;
    const sweep = () => {
      if (!bs.scene.isActive()) return;
      const dir = hits % 2 === 0 ? facing : -facing;
      attacker.setFlipX(dir < 0);
      if (hits % 2 === 0) bs.playFighterAnimation(attacker, transformLevel, "dash");
      bs.tweens.add({
        targets: attacker,
        x: Phaser.Math.Clamp(target.x + dir * 68, 66, 1934),
        duration: 100, ease: "Linear",
        onComplete: () => {
          if (!bs.scene.isActive()) return;
          hits++;
          if (hits % 2 === 0) bs.effects?.createSwordSweepSlash(target.x, target.y + 100, dir > 0, 0x2ecc71, 1.1);
          bs.soundManager?.playSwordSlash(false);
          if (hits < 10) sweep();
        },
      });
    };
    sweep();
    bs.time.delayedCall(1200, () => {
      if (!bs.scene.isActive()) return;
      bs.soundManager?.playExplosion(true);
      bs.takeDamage(!isPlayer, dmg);
      attacker.setFlipX(startX < attacker.x);
      bs.playFighterAnimation(attacker, transformLevel, "dash");
      bs.tweens.add({
        targets: attacker, x: startX, duration: 500, ease: "Sine.easeInOut",
        onComplete: () => {
          attacker.setFlipX(attacker.x > target.x);
          bs.onSpecialComplete(isPlayer);
        },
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
