import Phaser from "phaser";
import { getAttackSocket } from "../sprites/CombatPoses";
import type { MotionSocketMap } from "../sprites/FighterMotionClips";
import { Fighter } from "./base/Fighter";
import { AttackParams, AttackResult } from "./base/FighterTypes";

export class JotaroFighter extends Fighter {
  readonly key = "jotaro";
  readonly specialName = "STAR FINGER";
  readonly superName = "ORA ORA ORA";
  readonly specialColor = 0x8a2be2;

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
      // Jotaro Ki: Star Finger (or throwing something)
      bs.playFighterAnimation(attacker, transLevel, "punch");
      if (bs.cache.audio.exists("sfx_ki"))
        bs.sound.play("sfx_ki", { volume: 0.8 });

      const projectileColor = transLevel === 1 ? 0x8a2be2 : 0xcccccc;

      // Star Finger visual (elongated beam/finger)
      const hand = bs.getHandPosition(isPlayer);
      const projectile = bs.add
        .rectangle(hand.x, hand.y, 30, 6, projectileColor)
        .setDepth(5);

      bs.tweens.add({
        targets: projectile,
        x: target.x,
        duration: 300,
        ease: "Linear",
        onComplete: () => {
          if (!bs.scene.isActive()) return;
          projectile.destroy();
          bs.createImpactEffect(target.x, target.y + 120, projectileColor);
          if (bs.cache.audio.exists("sfx_hit"))
            if (bs.soundManager) bs.soundManager.playPunchImpact(false);
          bs.takeDamage(
            !isPlayer,
            Math.floor(12 * bs.getDamageMultiplier(transLevel)),
          );

          bs.time.delayedCall(200, () => {
            if (bs.scene.isActive()) {
              bs.playFighterAnimation(attacker, transLevel, "idle");
              bs.setActionState(isPlayer, false);
            }
          });
        },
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

    // specialStarFinger
    const dmg = Math.floor(45 * bs.getDamageMultiplier(transLevel));

    // Keep the actual release drawing in view. Capture the same established
    // default punch socket from the old entry without changing its coordinate.
    const release = attacker.anims.currentAnim?.key.endsWith("_castrelease");
    if (!release) bs.playFighterAnimation(attacker, transLevel, "punch");
    if (bs.soundManager) bs.soundManager.playBeamFire();

    // Stand aura
    const aura = bs.add
      .circle(attacker.x, attacker.y + 120, 60, 0x8a2be2)
      .setDepth(8)
      .setAlpha(0)
      .setBlendMode(Phaser.BlendModes.ADD);
    bs.tweens.add({
      targets: aura,
      alpha: 0.6,
      scale: 1.5,
      duration: 200,
      yoyo: true,
    });

    // Elongated purple beam
    const sockets = (attacker.texture as Phaser.Textures.Texture & { motionSockets?: MotionSocketMap }).motionSockets;
    const hand = release && sockets
      ? getAttackSocket(attacker, sockets.punch)
      : bs.getHandPosition(isPlayer);
    const fingerGlow = bs.add
      .rectangle(hand.x, hand.y, 20, 20, 0x8a2be2)
      .setDepth(14)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.6);
    const finger = bs.add
      .rectangle(hand.x, hand.y, 10, 10, 0x8a2be2)
      .setDepth(15);
    const fingerCore = bs.add
      .rectangle(hand.x, hand.y, 4, 4, 0xffffff)
      .setDepth(16);

    bs.tweens.add({
      targets: [finger, fingerCore, fingerGlow],
      x: target.x,
      scaleX: 40, // Stretch it out
      duration: 150,
      ease: "Power2",
      onComplete: () => {
        bs.createImpactEffect(target.x, target.y + 120, 0x8a2be2, "beam");

        // Piercing effect
        const pierce = bs.add
          .circle(target.x, target.y + 120, 30, 0xffffff)
          .setDepth(20)
          .setBlendMode(Phaser.BlendModes.ADD);
        bs.tweens.add({
          targets: pierce,
          scale: 4,
          alpha: 0,
          duration: 200,
          onComplete: () => pierce.destroy(),
        });

        bs.takeDamage(!isPlayer, dmg);

        if (bs.cache.audio.exists("sfx_hit"))
          if (bs.soundManager) bs.soundManager.playPunchImpact(false);

        bs.tweens.add({
          targets: [finger, fingerCore, fingerGlow],
          alpha: 0,
          duration: 150,
          onComplete: () => {
            finger.destroy();
            fingerCore.destroy();
            fingerGlow.destroy();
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
    const transLevel = transformLevel;

    // specialOraOraOra
    const dmg = Math.floor(110 * bs.getDamageMultiplier(transLevel));

    bs.playFighterAnimation(attacker, transLevel, "punch");
    if (bs.soundManager) bs.soundManager.playBeamFire();

    // Stand aura
    const aura = bs.add
      .circle(attacker.x, attacker.y + 120, 60, 0x8a2be2)
      .setDepth(8)
      .setAlpha(0)
      .setBlendMode(Phaser.BlendModes.ADD);
    bs.tweens.add({
      targets: aura,
      alpha: 0.6,
      scale: 1.8,
      duration: 150,
      yoyo: true,
      repeat: -1,
    });

    // Dash to target
    bs.tweens.add({
      targets: attacker,
      x: target.x + (attacker.x < target.x ? -50 : 50),
      duration: 150,
      ease: "Power2",
      onComplete: () => {
        // Flurry of punches
        let punches = 0;
        const maxPunches = 25;
        const punchInterval = bs.time.addEvent({
          delay: 30,
          callback: () => {
            if (!bs.scene.isActive()) return;

            const hitX = target.x + (Math.random() * 80 - 40);
            const hitY = target.y + 120 + (Math.random() * 80 - 40);

            // Draw the native Stand strike in phase with the existing barrage.
            // No extra attack timer, animation ID, hit, or socket is introduced.
            if (transLevel > 0 && attacker.active && attacker.texture.has("jotaro-ora-0")) {
              attacker.setFrame("jotaro-ora-" + (punches % 2));
            }

            // Fist graphic
            const hand = bs.getHandPosition(isPlayer);
            const fist = bs.add
              .circle(hand.x, hand.y, 20, 0x8a2be2)
              .setDepth(15)
              .setBlendMode(Phaser.BlendModes.ADD);

            bs.tweens.add({
              targets: fist,
              x: hitX,
              y: hitY,
              duration: 50,
              onComplete: () => {
                fist.destroy();

                const hitCircle = bs.add
                  .circle(hitX, hitY, 40, 0x8a2be2)
                  .setAlpha(0.8)
                  .setDepth(15)
                  .setBlendMode(Phaser.BlendModes.ADD);
                bs.tweens.add({
                  targets: hitCircle,
                  alpha: 0,
                  scale: 2.5,
                  duration: 150,
                  onComplete: () => hitCircle.destroy(),
                });

                // Impact lines (reduced to 1)
                const line = bs.add
                  .rectangle(hitX, hitY, 80, 4, 0xffffff)
                  .setDepth(17)
                  .setRotation(Math.random() * Math.PI * 2)
                  .setBlendMode(Phaser.BlendModes.ADD);
                bs.tweens.add({
                  targets: line,
                  scaleX: 2,
                  alpha: 0,
                  duration: 100,
                  onComplete: () => line.destroy(),
                });
              },
            });

            if (punches % 2 === 0 && bs.cache.audio.exists("sfx_attack")) {
              if (bs.soundManager) bs.soundManager.playPunchImpact(true);
            }

            // Target hit flash
            target.setTintFill(0xffffff);
            bs.time.delayedCall(20, () => target.clearTint());

            punches++;

            if (punches >= maxPunches) {
              punchInterval.remove();

              // Final heavy punch
              bs.time.delayedCall(100, () => {

                if (transLevel > 0 && attacker.active && attacker.texture.has("jotaro-ora-2")) {
                  attacker.setFrame("jotaro-ora-2");
                }

                bs.createImpactEffect(
                  target.x,
                  target.y + 120,
                  0xffd700,
                  "beam",
                );

                if (bs.soundManager) bs.soundManager.playExplosion(true);

                // Huge impact circle
                const finalHitGlow = bs.add
                  .circle(target.x, target.y + 120, 150, 0xffd700)
                  .setDepth(19)
                  .setAlpha(0.6)
                  .setBlendMode(Phaser.BlendModes.ADD);
                const finalHit = bs.add
                  .circle(target.x, target.y + 120, 100, 0xffd700)
                  .setDepth(20)
                  .setAlpha(0.8);
                bs.tweens.add({
                  targets: [finalHit, finalHitGlow],
                  scale: 6,
                  alpha: 0,
                  duration: 600,
                  onComplete: () => {
                    finalHit.destroy();
                    finalHitGlow.destroy();
                  },
                });

                bs.takeDamage(!isPlayer, dmg);

                // Knockback
                bs.tweens.add({
                  targets: target,
                  x: target.x + (attacker.x < target.x ? 200 : -200),
                  duration: 250,
                  yoyo: true,
                  ease: "Sine.easeOut",
                });

                // Dash back
                bs.tweens.add({
                  targets: attacker,
                  x: isPlayer ? bs.p1StartPos.x : bs.p2StartPos.x,
                  duration: 200,
                  ease: "Power2",
                  onComplete: () => {
                    aura.destroy();
                    bs.playFighterAnimation(attacker, transLevel, "idle");
                    bs.onSpecialComplete(isPlayer);
                  },
                });
              });
            }
          },
          repeat: maxPunches - 1,
        });
      },
    });

    return null as any;
  }
}
