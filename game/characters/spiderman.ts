import { webSegment } from "../utils/CombatView";
import Phaser from "phaser";
import { Fighter } from "./base/Fighter";
import { AttackParams, AttackResult } from "./base/FighterTypes";

export class SpidermanFighter extends Fighter {
  readonly key = "spiderman";
  readonly specialName = "WEB PULL PUNCH";
  readonly superName = "MAXIMUM SPIDER";
  readonly specialColor = 0xcc2222;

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
      // Ki Blast: Web Ball
      bs.playFighterAnimation(attacker, transLevel, "punch");
      bs.time.delayedCall(50, () => {
        if (!bs.scene.isActive()) return;
        if (bs.soundManager) bs.soundManager.playBeamFire();

        const hand = bs.getHandPosition(isPlayer);
        const isIron = transLevel > 0;
        const webColor = isIron ? 0xcc2222 : 0xdddddd;

        const webBall = bs.add.circle(hand.x, hand.y, 8, webColor).setDepth(5);

        bs.tweens.add({
          targets: webBall,
          x: target.x,
          duration: 200,
          onComplete: () => {
            webBall.destroy();
            if (!bs.scene.isActive()) return;
            bs.createImpactEffect(target.x, target.y + 120, webColor);
            bs.takeRangedDamage(
              !isPlayer,
              Math.floor(
                (isComboFinisher ? 15 : 10) *
                  bs.getDamageMultiplier(transLevel),
              ),
            );

            if (isComboFinisher) {
              bs.tweens.add({
                targets: target,
                x: target.x + (attacker.x < target.x ? -20 : 20),
                duration: 100,
                yoyo: true,
              });
            }
          },
        });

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
    const transLevel = transformLevel;
    const isIron = transLevel > 0;

    const webColor = isIron ? 0xcc2222 : 0xdddddd;

    // Select the firing pose before sampling its wrist socket.
    bs.playFighterAnimation(attacker, transLevel, "special");
    const webLine = scene.add.graphics().setDepth(4);
    const launch = { progress: 0 };
    const drawWeb = () => {
      const wrist = bs.getHandPosition(isPlayer);
      const chest = target.getWorldTransformMatrix().transformPoint(
        target.width / 2 - target.displayOriginX,
        target.height * 0.72 - target.displayOriginY,
      );
      const tip = webSegment(wrist, chest, launch.progress);
      webLine.clear().lineStyle(4, webColor).lineBetween(wrist.x, wrist.y, tip.x, tip.y);
    };
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, drawWeb);
    webLine.once(Phaser.GameObjects.Events.DESTROY, () => {
      scene.events.off(Phaser.Scenes.Events.POST_UPDATE, drawWeb);
    });

    bs.tweens.add({
      targets: launch,
      progress: 1,
      duration: 150,
      onComplete: () => {
        if (!bs.scene.isActive()) return;
        // Hit! the opponent is pulled towards spiderman
        bs.createImpactEffect(target.x, target.y + 120, webColor);

        bs.tweens.add({
          targets: target,
          x: attacker.x + (attacker.x < target.x ? 50 : -50),
          duration: 200,
          ease: "Back.easeIn",
          onComplete: () => {
            webLine.destroy();
            // BAM! Uppercut or heavy punch
            bs.playFighterAnimation(attacker, transLevel, "punch");

            if (bs.soundManager) bs.soundManager.playPunchImpact(true);

            bs.createImpactEffect(target.x, target.y + 120, 0xff0000);
            bs.takeDamage(
              !isPlayer,
              Math.floor(40 * bs.getDamageMultiplier(transLevel)),
            );

            // Knock them back away from the impact, not toward the training spawn.
            bs.tweens.add({
              targets: target,
              x: Phaser.Math.Clamp(target.x + (attacker.flipX ? -150 : 150), 66, 1934),
              duration: 200,
              ease: "Quad.easeOut",
            });
            bs.tweens.add({
              targets: target,
              y: target.y - 40,
              duration: 100,
              yoyo: true,
              ease: "Sine.easeOut",
            });

            bs.time.delayedCall(400, () => {
              if (!bs.scene.isActive()) return;
              bs.playFighterAnimation(attacker, transLevel, "idle");
              bs.onSpecialComplete(isPlayer);
            });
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
    const startX = attacker ? attacker.x : isPlayer ? bs.player.x : bs.enemy.x;
    const startY = attacker ? attacker.y : isPlayer ? bs.player.y : bs.enemy.y;
    const transLevel = transformLevel;
    const isIron = transLevel > 0;

    const beamColor = isIron ? 0xffd700 : 0xaa0000;

    // Each hit traverses the target from the last position instead of
    // picking a random aerial spawn; keep the original hit count and cadence.
    let strikes = 0;
    const facing = attacker.flipX ? -1 : 1;
    const maxStrikes = isIron ? 8 : 5;

    const performStrike = () => {
      if (!bs.scene.isActive()) return;
      if (strikes >= maxStrikes) {
        attacker.setFlipX(startX < attacker.x);
        bs.playFighterAnimation(attacker, transLevel, "dash");
        bs.tweens.add({
          targets: attacker, x: startX, y: startY, duration: 150, ease: "Sine.easeOut",
          onComplete: () => {
            attacker.setFlipX(attacker.x > target.x);
            bs.onSpecialComplete(isPlayer);
          },
        });
        return;
      }

      const dir = strikes % 2 === 0 ? facing : -facing;
      const fromX = attacker.x;
      const toX = Phaser.Math.Clamp(target.x + dir * 48, 66, 1934);
      attacker.setFlipX(dir < 0);
      if (strikes % 2 === 0) bs.playMeleeAnimation(attacker, transLevel, 1, false, "punch", true);

      const slash = bs.add.graphics().setDepth(4);
      slash.lineStyle(4, beamColor, 0.65);
      slash.lineBetween(fromX, attacker.y + 102, toX, target.y + 120);
      bs.tweens.add({ targets: slash, alpha: 0, duration: 100, onComplete: () => slash.destroy() });

      bs.tweens.add({
        targets: attacker, x: toX, y: target.y, duration: 80, ease: "Linear",
        onComplete: () => {
          if (!bs.scene.isActive()) return;
          bs.soundManager?.playPunchImpact(true);
          bs.createImpactEffect(target.x, target.y + 120, 0xffffff);
          bs.takeDamage(!isPlayer, Math.floor((isIron ? 15 : 20) * bs.getDamageMultiplier(transLevel)));
          strikes++;
          performStrike();
        },
      });
    };

    performStrike();

    return null as any;
  }
}
