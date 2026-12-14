import Phaser from "phaser";
import { Fighter } from "./base/Fighter";
import { AttackParams, AttackResult } from "./base/FighterTypes";

export class ChapolimFighter extends Fighter {
  readonly key = "chapolim";
  readonly specialName = "CHIPOTE CHILLÓN";
  readonly superName = "AEROLITOS";
  readonly specialColor = 0xff0000;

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
        const heart = bs.add
          .text(hand.x, hand.y, "CH", {
            color: "#ffff00",
            fontSize: "16px",
            fontStyle: "bold",
          })
          .setOrigin(0.5)
          .setDepth(5);

        bs.tweens.add({
          targets: heart,
          x: target.x,
          duration: 200,
          onComplete: () => {
            heart.destroy();
            if (!bs.scene.isActive()) return;
            bs.createImpactEffect(target.x, target.y + 120, 0xffff00);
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
    const transLevel = transformLevel;

    // specialChipote
    const dmg = Math.floor(40 * bs.getDamageMultiplier(transLevel));

    if (bs.soundManager) bs.soundManager.playPunchImpact(true);

    // The painted blow ends at the mallet. Start its enlarged echo there,
    // not in the blank space above the sprite's centre.
    const origin = bs.getHandPosition(isPlayer);
    const direction = attacker.flipX ? -1 : 1;
    const impactY = target.y + 120;
    const mallet = bs.add.graphics().setDepth(15).setName("chapolim-chipote");
    mallet.fillStyle(0xff0000, 1).fillRoundedRect(-22, -18, 44, 36, 5);
    mallet.fillStyle(0xffff00, 1).fillRect(-6, -18, 12, 36);
    mallet.fillStyle(0xffcc52, 1).fillRoundedRect(-4, 17, 8, 36, 3);
    mallet.setPosition(origin.x, origin.y).setScale(.32).setRotation(-direction * .35);

    // Charge up effect
    bs.tweens.add({
      targets: mallet,
      scale: .95,
      duration: 300,
      ease: "Back.easeOut",
      onComplete: () => {
        bs.tweens.add({
          targets: mallet,
          x: target.x,
          y: impactY,
          rotation: direction * Math.PI / 2,
          duration: 200,
          ease: "Cubic.easeIn",
          onComplete: () => {

            // Stars effect
            for (let i = 0; i < 5; i++) {
              const star = bs.add
                .circle(target.x, target.y + 120, 5, 0xffff00)
                .setDepth(16);
              bs.tweens.add({
                targets: star,
                x: target.x + Phaser.Math.Between(-100, 100),
                y: target.y + 120 + Phaser.Math.Between(-100, 100),
                alpha: 0,
                scale: 2,
                rotation: Math.PI * 4,
                duration: 500,
                ease: "Cubic.easeOut",
                onComplete: () => star.destroy(),
              });
            }

            bs.createImpactEffect(target.x, target.y + 120, 0xff0000, "beam");
            if (bs.cache.audio.exists("sfx_hit")) if (bs.soundManager) bs.soundManager.playPunchImpact(false);
            bs.takeDamage(!isPlayer, dmg);

            bs.tweens.add({
              targets: mallet,
              alpha: 0,
              duration: 200,
              onComplete: () => {
                mallet.destroy();
                bs.onSpecialComplete(isPlayer);
              },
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
    const transLevel = transformLevel;

    // specialAerolitos
    const dmg = Math.floor(110 * bs.getDamageMultiplier(transLevel));

    if (bs.soundManager) bs.soundManager.playBeamFire();

    // Drop multiple meteorites
    for (let i = 0; i < 20; i++) {
      bs.time.delayedCall(i * 60, () => {
        if (!bs.scene.isActive()) return;

        const size = Phaser.Math.Between(30, 60);
        const rock = bs.add.circle(0, 0, size, 0x7f8c8d).setDepth(15);

        // Fire trail
        let trail: any;
        try {
          trail = bs.add
            .particles(0, 0, "particle", {
              color: [0xffaa00, 0xff0000],
              colorEase: "quad.out",
              lifespan: 400,
              angle: { min: 250, max: 290 },
              scale: { start: size / 5, end: 0, ease: "sine.out" },
              speed: 150,
              advance: 2000,
              blendMode: "ADD",
            })
            .setDepth(14);
        } catch (e) {}

        const startX = target.x + Phaser.Math.Between(-300, 300);
        const startY = -150;
        const targetX = target.x + Phaser.Math.Between(-80, 80);
        const targetY = target.y + 120 + Phaser.Math.Between(-30, 60);

        rock.setPosition(startX, startY);
        if (trail) trail.startFollow(rock);

        bs.tweens.add({
          targets: rock,
          x: targetX,
          y: targetY,
          duration: 250,
          ease: "Linear",
          onComplete: () => {
            bs.createImpactEffect(targetX, targetY, 0xe74c3c, "melee");

            if (bs.cache.audio.exists("sfx_hit"))
              if (bs.soundManager) bs.soundManager.playPunchImpact(false);

            // Small explosion for each rock
            const exp = bs.add
              .circle(targetX, targetY, size, 0xffaa00)
              .setDepth(16)
              .setBlendMode(Phaser.BlendModes.ADD);
            bs.tweens.add({
              targets: exp,
              scale: 3,
              alpha: 0,
              duration: 200,
              onComplete: () => exp.destroy(),
            });

            rock.destroy();
            if (trail) {
              try {
                if (trail.stop) trail.stop();
              } catch (e) {}
              bs.time.delayedCall(300, () => {
                try { trail.destroy(); } catch (e) {}
              });
            }

            // Deal damage on the last hit
            if (i === 19) {

              if (bs.soundManager) bs.soundManager.playExplosion(true);

              // Massive final shockwave
              for (let j = 0; j < 5; j++) {
                const ring = bs.add
                  .circle(target.x, target.y + 120, 50, 0xffaa00)
                  .setStrokeStyle(10, 0xffaa00)
                  .setDepth(20)
                  .setAlpha(0)
                  .setBlendMode(Phaser.BlendModes.ADD);
                ring.isFilled = false;
                bs.tweens.add({
                  targets: ring,
                  scale: 12 + j * 5,
                  alpha: { start: 1, end: 0 },
                  duration: 400 + j * 120,
                  ease: "Cubic.easeOut",
                  onComplete: () => ring.destroy(),
                });
              }

              bs.takeRangedDamage(!isPlayer, dmg);
              bs.onSpecialComplete(isPlayer);
            }
          },
        });
      });
    }

    return null as any;
  }
}
