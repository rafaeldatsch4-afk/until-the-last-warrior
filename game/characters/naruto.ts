import Phaser from "phaser";
import { Fighter } from "./base/Fighter";
import { AttackParams, AttackResult } from "./base/FighterTypes";

export class NarutoFighter extends Fighter {
  readonly key = "naruto";
  readonly specialName = "RASENGAN";
  readonly superName = "RASENSHURIKEN";
  readonly specialColor = 0x3498db;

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
      // Naruto Ki: Rasengan thrust
      bs.playFighterAnimation(attacker, transLevel, "punch");

      const hand = bs.getHandPosition(isPlayer);
      const rasengan = bs.add.circle(hand.x, hand.y, 15, 0x00ffff).setDepth(6);
      rasengan.setBlendMode(Phaser.BlendModes.ADD);

      bs.tweens.add({
        targets: attacker,
        x: target.x + (attacker.x < target.x ? -40 : 40),
        duration: 200,
        ease: "Power2",
        onUpdate: () => {
          const hand = bs.getHandPosition(isPlayer);
          rasengan.x = hand.x;
          rasengan.y = hand.y;
        },
        onComplete: () => {
          if (!bs.scene.isActive()) return;
          if (bs.soundManager) bs.soundManager.playPunchImpact(true);
          bs.createImpactEffect(target.x, target.y + 120, 0x00ffff);
          rasengan.destroy();

          bs.takeDamage(
            !isPlayer,
            Math.floor(
              (isComboFinisher ? 25 : 15) * bs.getDamageMultiplier(transLevel),
            ),
          );
          bs.cameras.main.shake(150, 0.02);
          bs.tweens.add({
            targets: target,
            x: target.x + (attacker.x < target.x ? 80 : -80),
            duration: 150,
            yoyo: true,
          });

          bs.time.delayedCall(200, () => {
            if (!bs.scene.isActive()) return;
            bs.tweens.add({
              targets: attacker,
              x: startX,
              duration: 200,
              onComplete: () => {
                bs.finishKiRecovery(isPlayer, transLevel);
              },
            });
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
    const isS = false;
    const startX = attacker.x;
    const startY = attacker.y;

    const baseDmg = 35;
    const dmg = Math.floor(baseDmg * bs.getDamageMultiplier(transLevel));

    let color = 0x3498db; // Blue Rasengan
    let scaleTarget = 15;

    if (transLevel === 1) {
      scaleTarget = 25; // Oodama Rasengan (Bigger)
    } else if (transLevel === 2) {
      color = 0xffaa00; // Tailed Beast Rasengan (Orange)
      scaleTarget = 30;
    }

    if (bs.soundManager) bs.soundManager.playPunchImpact(true);

    // Create Rasengan in hand
    const hand = bs.getHandPosition(isPlayer);
    const rasengan = bs.add
      .circle(hand.x, hand.y, 2, color)
      .setDepth(15)
      .setAlpha(0.8)
      .setBlendMode(Phaser.BlendModes.ADD);
    const rasenganCore = bs.add
      .circle(hand.x, hand.y, 1, 0xffffff)
      .setDepth(16)
      .setBlendMode(Phaser.BlendModes.ADD);

    // Swirling particles during charge
    const particles = bs.add
      .particles(0, 0, "particle", {
        color: [color, 0xffffff],
        colorEase: "quad.out",
        lifespan: 400,
        angle: { min: 0, max: 360 },
        scale: { start: 0.8, end: 0 },
        speed: { min: 100, max: 250 },
        blendMode: "ADD",
      })
      .setDepth(14);
    particles.startFollow(rasengan);

    // 1. Charge effect (standing still)
    bs.tweens.add({
      targets: [rasengan, rasenganCore],
      scale: scaleTarget,
      duration: 600,
      ease: "Sine.easeOut",
      onUpdate: () => {
        const currentHand = bs.getHandPosition(isPlayer);
        rasengan.setPosition(currentHand.x, currentHand.y);
        rasenganCore.setPosition(currentHand.x, currentHand.y);
      },
      onComplete: () => {
        if (!bs.scene.isActive()) return;

        // Swirling effect
        const swirlTween = bs.tweens.add({
          targets: rasengan,
          scale: scaleTarget * 1.3,
          alpha: 0.6,
          duration: 100,
          yoyo: true,
          repeat: -1,
        });

        // 2. Dash towards enemy holding the Rasengan
        bs.tweens.add({
          targets: attacker,
          x: target.x + (attacker.x < target.x ? -40 : 40), // Get right up to the target
          duration: 200,
          ease: "Power2",
          onUpdate: () => {
            const currentHand = bs.getHandPosition(isPlayer);
            rasengan.setPosition(currentHand.x, currentHand.y);
            rasenganCore.setPosition(currentHand.x, currentHand.y);
          },
          onComplete: () => {
            if (!bs.scene.isActive()) return;

            if (swirlTween) {
              try {
                if (swirlTween.stop) swirlTween.stop();
              } catch (e) {}
            }
            if (particles) {
              try {
                if (particles.stop) particles.stop();
              } catch (e) {}
            }

            // 3. Impact!

            if (bs.soundManager) bs.soundManager.playExplosion(true);

            // Explosion effect
            const explosion = bs.add
              .circle(target.x, target.y + 120, 10, color)
              .setDepth(20)
              .setBlendMode(Phaser.BlendModes.ADD);
            const explosionCore = bs.add
              .circle(target.x, target.y + 120, 5, 0xffffff)
              .setDepth(21)
              .setBlendMode(Phaser.BlendModes.ADD);

            bs.tweens.add({
              targets: [explosion, explosionCore],
              scale: scaleTarget * 5,
              alpha: 0,
              duration: 800,
              onComplete: () => {
                explosion.destroy();
                explosionCore.destroy();
              },
            });

            bs.createImpactEffect(target.x, target.y + 120, color, "beam");
            bs.takeDamage(!isPlayer, dmg);

            rasengan.destroy();
            rasenganCore.destroy();
            bs.time.delayedCall(400, () => particles.destroy());

            // Target knockback
            bs.tweens.add({
              targets: target,
              x: target.x + (attacker.x < target.x ? 150 : -150),
              duration: 250,
              yoyo: true,
              ease: "Sine.easeOut",
            });

            // Jump back
            bs.tweens.add({
              targets: attacker,
              x: startX,
              y: startY,
              duration: 300,
              ease: "Power1",
              onComplete: () => {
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

    // specialRasenshuriken
    const dmg = Math.floor(120 * bs.getDamageMultiplier(transLevel));

    let color = 0x3498db; // Blue/White
    let scaleTarget = 1.5;

    if (transLevel === 1) {
      scaleTarget = 2.0;
    } else if (transLevel === 2) {
      color = 0xffaa00; // Orange/Yellow
      scaleTarget = 2.5;
    }

    if (bs.soundManager) bs.soundManager.playBeamFire();

    const hand = bs.getHandPosition(isPlayer);

    // Create Rasenshuriken
    const shuriken = bs.add
      .graphics()
      .setDepth(15)
      .setBlendMode(Phaser.BlendModes.ADD);

    // Draw shuriken shape
    shuriken.fillStyle(color, 0.8);
    shuriken.fillCircle(0, 0, 15); // Core
    shuriken.fillStyle(0xffffff, 0.9);
    shuriken.fillCircle(0, 0, 8); // Inner core

    // Blades
    shuriken.lineStyle(6, color, 0.9);
    for (let i = 0; i < 4; i++) {
      const angle = (Math.PI / 2) * i;
      shuriken.lineBetween(
        Math.cos(angle) * 15,
        Math.sin(angle) * 15,
        Math.cos(angle) * 50,
        Math.sin(angle) * 50,
      );
    }

    shuriken.setPosition(hand.x, hand.y);

    // Wind particles
    const wind = bs.add
      .particles(0, 0, "particle", {
        color: [0xffffff, color],
        colorEase: "quad.out",
        lifespan: 300,
        angle: { min: 0, max: 360 },
        scale: { start: 0.8, end: 0 },
        speed: { min: 150, max: 300 },
        blendMode: "ADD",
      })
      .setDepth(14);
    wind.startFollow(shuriken);

    // Spin and grow while following Naruto's live hand position
    let aborted = false;
    let spinTween: Phaser.Tweens.Tween | undefined;
    const cleanupPrep = () => {
      if (aborted) return;
      aborted = true;
      try { spinTween?.stop(); } catch {}
      try { shuriken.destroy(); } catch {}
      try { wind?.stop?.(); } catch {}
      try { wind?.destroy(); } catch {}
    };
    bs.registerSpecialAbort?.(isPlayer, cleanupPrep);

    spinTween = bs.tweens.add({
      targets: shuriken,
      rotation: Math.PI * 15,
      scale: scaleTarget,
      duration: 600,
      ease: "Sine.easeIn",
      onUpdate: () => {
        if (aborted || !bs.scene.isActive() || !attacker.active) return;
        const currentHand = bs.getHandPosition(isPlayer);
        shuriken.setPosition(currentHand.x, currentHand.y);
      },
      onComplete: () => {
        if (aborted || !bs.scene.isActive() || !attacker.active || !target.active || bs.isBattleOver) {
          bs.registerSpecialAbort?.(isPlayer, null);
          cleanupPrep();
          if (bs.scene.isActive() && !bs.isBattleOver) bs.onSpecialComplete(isPlayer);
          return;
        }
        bs.registerSpecialAbort?.(isPlayer, null);
        const launchOrigin = bs.getHandPosition(isPlayer);
        const dir = attacker.flipX ? -1 : 1;

        const spawnWindExplosion = (ex: number, ey: number) => {
          if (bs.soundManager) bs.soundManager.playExplosion(true);
          const explosion = bs.add
            .circle(ex, ey, 10, color)
            .setDepth(20)
            .setBlendMode(Phaser.BlendModes.ADD);
          const explosionCore = bs.add
            .circle(ex, ey, 5, 0xffffff)
            .setDepth(21)
            .setBlendMode(Phaser.BlendModes.ADD);
          for (let i = 0; i < 15; i++) {
            const slash = bs.add
              .rectangle(
                ex + Phaser.Math.Between(-100, 100),
                ey + Phaser.Math.Between(-100, 100),
                120,
                4,
                0xffffff,
              )
              .setDepth(22)
              .setRotation(Phaser.Math.Between(0, 360))
              .setBlendMode(Phaser.BlendModes.ADD);
            bs.tweens.add({
              targets: slash,
              scaleX: 4,
              alpha: 0,
              duration: 300,
              delay: i * 20,
              onComplete: () => slash.destroy(),
            });
          }
          bs.tweens.add({
            targets: [explosion, explosionCore],
            scale: scaleTarget * 20,
            alpha: 0,
            duration: 1000,
            onComplete: () => {
              explosion.destroy();
              explosionCore.destroy();
            },
          });
        };

        const traj = bs.effects?.launchFreeProjectile({
          isPlayer,
          attacker,
          target,
          origin: launchOrigin,
          direction: dir,
          maxDistance: 1080,
          radius: 44,
          damage: dmg,
          duration: 320,
          ease: "Power2",
          moveTag: "naruto_rasenshuriken",
          impactColor: color,
          impactType: "beam",
          createVisual: () => shuriken,
          onStep: (_x, _y, progress) => {
            shuriken.setRotation(Math.PI * 15 + progress * Math.PI * 15);
          },
          onHit: (ix, iy) => spawnWindExplosion(ix, iy),
          onMissOrEnd: (ex, ey) => spawnWindExplosion(ex, ey),
          onComplete: () => {
            try { wind?.stop?.(); } catch {}
            bs.time.delayedCall(400, () => {
              try { wind?.destroy(); } catch {}
            });
            if (bs.scene.isActive()) bs.onSpecialComplete(isPlayer);
          },
        });
        if (!traj) {
          shuriken.destroy();
          try { wind?.destroy(); } catch {}
          bs.onSpecialComplete(isPlayer);
        }
      },
    });

    return null as any;
  }
}
