import Phaser from "phaser";
import { getAttackDirection } from "../sprites/CombatPoses";
import { Fighter } from "./base/Fighter";
import { AttackParams, AttackResult } from "./base/FighterTypes";

export class GojoFighter extends Fighter {
  readonly key = "gojo";
  readonly specialName = "RED & BLUE";
  readonly superName = "HOLLOW PURPLE";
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
    const transLevel = transformLevel;

    if (attackType === "melee") {
      bs.playPlantedMelee(isPlayer, transformLevel, params.comboCount);
    } else {
      bs.playFighterAnimation(attacker, transLevel, "punch");
      const dir = getAttackDirection(attacker);
      const dmg = Math.floor((isComboFinisher ? 20 : 10) * bs.getDamageMultiplier(transLevel));
      bs.time.delayedCall(100, () => {
        if (!bs.scene.isActive() || !attacker.active || !target.active) return;
        if (bs.soundManager) bs.soundManager.playBeamFire();

        const orbColor = Math.random() > 0.5 ? 0xff0000 : 0x0000ff;
        const hand = bs.getHandPosition(isPlayer);
        const orb = bs.add.circle(hand.x, hand.y, 10, orbColor).setDepth(5);

        const traj = bs.effects?.launchFreeProjectile({
          isPlayer,
          attacker,
          target,
          origin: hand,
          direction: dir,
          maxDistance: 980,
          radius: 15,
          damage: dmg,
          duration: 210,
          moveTag: "gojo_ki",
          impactColor: orbColor,
          createVisual: () => orb,
        });
        if (!traj) orb.destroy();

        bs.time.delayedCall(300, () => {
          if (!bs.scene.isActive()) return;
          bs.finishKiRecovery(isPlayer, transLevel);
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

    // specialRedAndBlue
    const dmg = Math.floor(45 * bs.getDamageMultiplier(transLevel));
    const dir = getAttackDirection(attacker);

    if (bs.soundManager) bs.soundManager.playBeamFire();

    const hand = bs.getHandPosition(isPlayer);

    // Create Blue (Attract)
    const blueGlow = bs.add
      .circle(hand.x, hand.y - 30, 20, 0x0000ff)
      .setDepth(9)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.6);
    const blue = bs.add
      .circle(hand.x, hand.y - 30, 8, 0x0000ff, 1)
      .setDepth(10);
    const blueCore = bs.add
      .circle(hand.x, hand.y - 30, 3, 0xffffff, 1)
      .setDepth(11);

    // Create Red (Repel)
    const redGlow = bs.add
      .circle(hand.x, hand.y + 30, 20, 0xff0000)
      .setDepth(9)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.6);
    const red = bs.add.circle(hand.x, hand.y + 30, 8, 0xff0000, 1).setDepth(10);
    const redCore = bs.add
      .circle(hand.x, hand.y + 30, 3, 0xffffff, 1)
      .setDepth(11);

    // Particles
    let blueParticles: any;
    let redParticles: any;
    try {
      blueParticles = bs.add
        .particles(0, 0, "particle", {
          follow: blue,
          scale: { start: 0.5, end: 0 },
          lifespan: 200,
          tint: 0x0000ff,
          blendMode: "ADD",
        })
        .setDepth(8);

      redParticles = bs.add
        .particles(0, 0, "particle", {
          follow: red,
          scale: { start: 0.5, end: 0 },
          lifespan: 200,
          tint: 0xff0000,
          blendMode: "ADD",
        })
        .setDepth(8);
    } catch (e) {}

    const cleanupParticles = () => {
      try { blueParticles?.stop?.(); } catch {}
      try { redParticles?.stop?.(); } catch {}
      bs.time.delayedCall(200, () => {
        try { blueParticles?.destroy(); } catch {}
        try { redParticles?.destroy(); } catch {}
      });
    };

    bs.tweens.add({
      targets: [blue, red, blueGlow, redGlow, blueCore, redCore],
      scale: 3,
      duration: 400,
      yoyo: true,
      repeat: 1,
      onComplete: () => {
        if (!bs.scene.isActive() || !attacker.active || !target.active) {
          blue.destroy(); blueGlow.destroy(); blueCore.destroy();
          red.destroy(); redGlow.destroy(); redCore.destroy();
          cleanupParticles();
          if (bs.scene.isActive()) bs.onSpecialComplete(isPlayer);
          return;
        }
        const launchHand = bs.getHandPosition(isPlayer);
        let sharedHit = false;
        let finished = 0;
        const finishPair = () => {
          finished++;
          if (finished < 2) return;
          cleanupParticles();
          if (bs.scene.isActive()) bs.onSpecialComplete(isPlayer);
        };
        const spawnPurpleBurst = (ix: number, iy: number) => {
          const exp = bs.add
            .circle(ix, iy, 20, 0x8a2be2)
            .setDepth(16)
            .setBlendMode(Phaser.BlendModes.ADD);
          bs.tweens.add({
            targets: exp,
            scale: 8,
            alpha: 0,
            duration: 400,
            onComplete: () => exp.destroy(),
          });
          bs.createImpactEffect(ix, iy, 0x8a2be2, "beam");
        };

        const bTraj = bs.effects?.launchFreeProjectile({
          isPlayer,
          attacker,
          target,
          origin: { x: launchHand.x, y: launchHand.y - 24 },
          direction: dir,
          maxDistance: 1050,
          radius: 26,
          damage: dmg,
          duration: 300,
          pitchOffsetRad: 0.03,
          moveTag: "gojo_red_blue",
          impactColor: 0x8a2be2,
          impactType: "beam",
          applyDamage: false,
          skipImpactEffect: true,
          createVisual: () => [blue, blueGlow, blueCore],
          onStep: (x, y) => {
            blue.setPosition(x, y);
            blueGlow.setPosition(x, y);
            blueCore.setPosition(x, y);
          },
          onHit: (ix, iy) => {
            if (sharedHit) return;
            sharedHit = true;
            spawnPurpleBurst(ix, iy);
            bs.takeRangedDamage(!isPlayer, dmg);
          },
          onComplete: () => finishPair(),
        });

        const rTraj = bs.effects?.launchFreeProjectile({
          isPlayer,
          attacker,
          target,
          origin: { x: launchHand.x, y: launchHand.y + 24 },
          direction: dir,
          maxDistance: 1050,
          radius: 26,
          damage: dmg,
          duration: 300,
          pitchOffsetRad: -0.03,
          moveTag: "gojo_red_blue",
          impactColor: 0x8a2be2,
          impactType: "beam",
          applyDamage: false,
          skipImpactEffect: true,
          createVisual: () => [red, redGlow, redCore],
          onStep: (x, y) => {
            red.setPosition(x, y);
            redGlow.setPosition(x, y);
            redCore.setPosition(x, y);
          },
          onHit: (ix, iy) => {
            if (sharedHit) return;
            sharedHit = true;
            spawnPurpleBurst(ix, iy);
            bs.takeRangedDamage(!isPlayer, dmg);
          },
          onComplete: () => finishPair(),
        });

        if (!bTraj || !rTraj) {
          blue.destroy(); blueGlow.destroy(); blueCore.destroy();
          red.destroy(); redGlow.destroy(); redCore.destroy();
          cleanupParticles();
          if (bs.scene.isActive()) bs.onSpecialComplete(isPlayer);
        }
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

    // specialHollowPurple
    const dmg = Math.floor(150 * bs.getDamageMultiplier(transLevel));
    const dir = getAttackDirection(attacker);

    if (bs.soundManager) bs.soundManager.playBeamFire();

    const hand = bs.getHandPosition(isPlayer);

    // Combine Red and Blue
    const blueGlow = bs.add
      .circle(hand.x - dir * 40, hand.y, 40, 0x0000ff)
      .setDepth(9)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.6);
    const blue = bs.add
      .circle(hand.x - dir * 40, hand.y, 20, 0x0000ff, 1)
      .setDepth(10)
      .setBlendMode(Phaser.BlendModes.ADD);

    const redGlow = bs.add
      .circle(hand.x + dir * 40, hand.y, 40, 0xff0000)
      .setDepth(9)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.6);
    const red = bs.add
      .circle(hand.x + dir * 40, hand.y, 20, 0xff0000, 1)
      .setDepth(10)
      .setBlendMode(Phaser.BlendModes.ADD);

    // Swirling particles
    const swirlEvent = bs.time.addEvent({
      delay: 20,
      callback: () => {
        if (!bs.scene.isActive() || !blue.active || !red.active) return;
        const bPart = bs.add
          .circle(blue.x + (Math.random() * 40 - 20), blue.y + (Math.random() * 40 - 20), 8, 0x0000ff)
          .setDepth(11)
          .setBlendMode(Phaser.BlendModes.ADD);
        const rPart = bs.add
          .circle(red.x + (Math.random() * 40 - 20), red.y + (Math.random() * 40 - 20), 8, 0xff0000)
          .setDepth(11)
          .setBlendMode(Phaser.BlendModes.ADD);
        bs.tweens.add({
          targets: [bPart, rPart],
          alpha: 0,
          scale: 0.1,
          duration: 300,
          onComplete: () => {
            bPart.destroy();
            rPart.destroy();
          },
        });
      },
      repeat: 40,
    });

    bs.tweens.add({
      targets: [blue, red, blueGlow, redGlow],
      x: hand.x,
      duration: 800,
      ease: "Power2",
      onComplete: () => {
        swirlEvent.remove();
        blue.destroy();
        red.destroy();
        blueGlow.destroy();
        redGlow.destroy();
        if (!bs.scene.isActive() || !attacker.active || !target.active) {
          if (bs.scene.isActive()) bs.onSpecialComplete(isPlayer);
          return;
        }

        const fireOrigin = bs.getHandPosition(isPlayer);

        // Purple Core
        const purpleGlow = bs.add
          .circle(fireOrigin.x, fireOrigin.y, 100, 0x8a2be2)
          .setDepth(9)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0.8);
        const purple = bs.add
          .circle(fireOrigin.x, fireOrigin.y, 45, 0x8a2be2, 1)
          .setDepth(10);
        const purpleAura = bs.add
          .circle(fireOrigin.x, fireOrigin.y, 70, 0x8a2be2, 0.8)
          .setDepth(9)
          .setBlendMode(Phaser.BlendModes.ADD);
        const purpleCore = bs.add
          .circle(fireOrigin.x, fireOrigin.y, 20, 0xffffff, 1)
          .setDepth(11);

        // Lightning around purple
        const lightningEvent = bs.time.addEvent({
          delay: 40,
          callback: () => {
            if (!bs.scene.isActive() || !purple.active) return;
            const angle = Phaser.Math.Between(0, 360) * (Math.PI / 180);
            const length = Phaser.Math.Between(80, 150);
            const spark = bs.add
              .graphics()
              .setDepth(12)
              .setBlendMode(Phaser.BlendModes.ADD);
            spark.lineStyle(4, 0xffffff, 1);
            spark.beginPath();
            spark.moveTo(purple.x, purple.y);
            spark.lineTo(purple.x + Math.cos(angle) * length, purple.y + Math.sin(angle) * length);
            spark.strokePath();
            bs.tweens.add({
              targets: spark,
              alpha: 0,
              duration: 100,
              onComplete: () => spark.destroy(),
            });
          },
          repeat: 15,
        });

        bs.time.delayedCall(600, () => {
          if (!bs.scene.isActive() || !attacker.active || !target.active) {
            lightningEvent.remove();
            purple.destroy(); purpleAura.destroy(); purpleCore.destroy(); purpleGlow.destroy();
            if (bs.scene.isActive()) bs.onSpecialComplete(isPlayer);
            return;
          }
          if (bs.soundManager) bs.soundManager.playExplosion(true);

          const releaseOrigin = bs.getHandPosition(isPlayer);
          const launchDir = getAttackDirection(attacker);
          let impactPos: { x: number; y: number } | null = null;

          // Fire Hollow Purple along locked aerial/horizontal trajectory (piercing single hit)
          const traj = bs.effects?.launchFreeProjectile({
            isPlayer,
            attacker,
            target,
            origin: releaseOrigin,
            direction: launchDir,
            maxDistance: 1200,
            radius: 68,
            damage: dmg,
            duration: 460,
            pierce: true,
            moveTag: "gojo_hollow_purple",
            impactColor: 0x8a2be2,
            impactType: "beam",
            createVisual: () => [purple, purpleAura, purpleCore, purpleGlow],
            onStep: (x, y, progress) => {
              const s = 1 + progress * 2.2;
              purple.setPosition(x, y).setScale(s);
              purpleAura.setPosition(x, y).setScale(s);
              purpleCore.setPosition(x, y).setScale(s);
              purpleGlow.setPosition(x, y).setScale(s);
            },
            onHit: (ix, iy) => {
              impactPos = { x: ix, y: iy };
              for (let i = 0; i < 4; i++) {
                const ring = bs.add
                  .circle(ix, iy, 30, 0x8a2be2)
                  .setStrokeStyle(10, 0x8a2be2)
                  .setDepth(20)
                  .setAlpha(0.8)
                  .setBlendMode(Phaser.BlendModes.ADD);
                ring.isFilled = false;
                bs.tweens.add({
                  targets: ring,
                  scale: 12 + i * 4,
                  alpha: 0,
                  duration: 300 + i * 100,
                  ease: "Cubic.easeOut",
                  onComplete: () => ring.destroy(),
                });
              }
            },
            onComplete: (_hit, finishedTraj) => {
              lightningEvent.remove();
              if (!bs.scene.isActive()) return;
              if (bs.soundManager) bs.soundManager.playExplosion(true);

              const voidPt = impactPos ?? { x: finishedTraj.endX, y: finishedTraj.endY };
              const voidGlow = bs.add
                .circle(voidPt.x, voidPt.y, 180, 0x8a2be2)
                .setDepth(20)
                .setAlpha(0.6)
                .setBlendMode(Phaser.BlendModes.ADD);
              const purpleVoid = bs.add
                .circle(voidPt.x, voidPt.y, 120, 0x4b0082)
                .setDepth(21);
              const voidCore = bs.add
                .circle(voidPt.x, voidPt.y, 60, 0xffffff)
                .setDepth(22)
                .setBlendMode(Phaser.BlendModes.ADD);

              bs.tweens.add({
                targets: [purpleVoid, voidCore, voidGlow],
                scale: 3,
                alpha: 0,
                duration: 900,
                onComplete: () => {
                  purpleVoid.destroy();
                  voidCore.destroy();
                  voidGlow.destroy();
                },
              });

              bs.time.delayedCall(450, () => {
                if (bs.scene.isActive()) bs.onSpecialComplete(isPlayer);
              });
            },
          });
          if (!traj) {
            lightningEvent.remove();
            purple.destroy(); purpleAura.destroy(); purpleCore.destroy(); purpleGlow.destroy();
            bs.onSpecialComplete(isPlayer);
          }
        });
      },
    });

    return null as any;
  }
}
