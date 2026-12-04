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
      // Swift kick/punch combo
      bs.playMeleeAnimation(attacker, transLevel, params.comboCount, isComboFinisher, "punch");

      bs.tweens.add({
        targets: attacker,
        x: target.x + (attacker.x < target.x ? -40 : 40),
        duration: 100,
        onComplete: () => {
          if (!bs.scene.isActive()) return;
          if (bs.soundManager) bs.soundManager.playPunchImpact(true);

          const hits = isComboFinisher ? 3 : 1;
          for (let i = 0; i < hits; i++) {
            bs.time.delayedCall(i * 100, () => {
              bs.createImpactEffect(target.x, target.y + 120, 0xffffff);
              bs.takeDamage(
                !isPlayer,
                Math.floor(
                  (isComboFinisher ? 8 : 12) *
                    bs.getDamageMultiplier(transLevel),
                ),
              );
              target.x += attacker.x < target.x ? 5 : -5;
              bs.cameras.main.shake(100, 0.01);
            });
          }

          bs.time.delayedCall(hits * 100 + 100, () => {
            if (!bs.scene.isActive()) return;
            bs.tweens.add({
              targets: attacker,
              x: startX,
              duration: 150,
              onComplete: () => {
                bs.playFighterAnimation(attacker, transLevel, "idle");
                bs.setActionState(isPlayer, false);
              },
            });
          });
        },
      });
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
            bs.takeDamage(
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
            bs.cameras.main.shake(200, 0.03);
            if (bs.soundManager) bs.soundManager.playPunchImpact(true);

            bs.createImpactEffect(target.x, target.y + 120, 0xff0000);
            bs.takeDamage(
              !isPlayer,
              Math.floor(40 * bs.getDamageMultiplier(transLevel)),
            );

            // Send them flying back
            bs.tweens.add({
              targets: target,
              x: isPlayer ? bs.p2StartPos.x : bs.p1StartPos.x,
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
    bs.cameras.main.flash(500, 255, 255, 255);

    // Dash through screen multiple times! INSTANT KILL MODE
    bs.playFighterAnimation(attacker, transLevel, "punch");

    let strikes = 0;
    const maxStrikes = isIron ? 8 : 5;

    const performStrike = () => {
      if (!bs.scene.isActive()) return;
      if (strikes >= maxStrikes) {
        // Final return
        attacker.setAlpha(0);
        attacker.x = startX;
        attacker.y = startY;
        bs.time.delayedCall(150, () => {
          if (!bs.scene.isActive()) return;
          attacker.setAlpha(1);
          bs.playFighterAnimation(attacker, transLevel, "idle");
          bs.onSpecialComplete(isPlayer);
        });
        return;
      }

      strikes++;

      // Random attack vector
      const fromX = target.x + (Math.random() * 400 - 200);
      const fromY = target.y + 120 + (Math.random() * 300 - 200);

      attacker.x = fromX;
      attacker.y = fromY;
      attacker.setAlpha(0);

      // Show quick line
      const slash = bs.add.graphics();
      slash.lineStyle(6, beamColor, 0.8);
      slash.beginPath();
      slash.moveTo(fromX, fromY);
      slash.lineTo(target.x, target.y + 120);
      slash.strokePath();
      slash.setDepth(4);

      bs.tweens.add({
        targets: slash,
        alpha: 0,
        duration: 100,
        onComplete: () => slash.destroy(),
      });

      bs.tweens.add({
        targets: attacker,
        x: target.x,
        y: target.y,
        alpha: 1,
        duration: 80,
        onComplete: () => {
          if (!bs.scene.isActive()) return;
          if (bs.soundManager) bs.soundManager.playPunchImpact(true);
          bs.createImpactEffect(
            target.x + (Math.random() * 40 - 20),
            target.y + 120 + (Math.random() * 40 - 20),
            0xffffff,
          );
          bs.takeDamage(
            !isPlayer,
            Math.floor((isIron ? 15 : 20) * bs.getDamageMultiplier(transLevel)),
          );
          bs.cameras.main.shake(50, 0.02);
          performStrike();
        },
      });
    };

    performStrike();

    return null as any;
  }
}
