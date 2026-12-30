import Phaser from "phaser";
import { getAttackDirection } from "../sprites/CombatPoses";
import { spriteAngleForDirection } from "../utils/AerialProjectile";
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
      transformLevel,
    } = params;
    const bs = scene as any;
    const transLevel = transformLevel;

    if (attackType === "melee") {
      bs.playPlantedMelee(isPlayer, transformLevel, params.comboCount);
    } else {
      // Jotaro Ki: Star Finger poke (locked trajectory, rotated along travel)
      bs.playMeleeAnimation(attacker, transLevel, 1, false, "punch", true);
      if (bs.cache.audio.exists("sfx_ki"))
        bs.sound.play("sfx_ki", { volume: 0.8 });

      const projectileColor = transLevel === 1 ? 0x8a2be2 : 0xcccccc;
      const hand = bs.getHandPosition(isPlayer);
      const dir = getAttackDirection(attacker);
      const dmg = Math.floor(12 * bs.getDamageMultiplier(transLevel));
      const projectile = bs.add
        .rectangle(hand.x, hand.y, 30, 6, projectileColor)
        .setDepth(5);

      const traj = bs.effects?.launchFreeProjectile({
        isPlayer,
        attacker,
        target,
        origin: hand,
        direction: dir,
        maxDistance: 960,
        radius: 16,
        damage: dmg,
        duration: 280,
        damageMode: "direct",
        moveTag: "jotaro_star_finger_ki",
        impactColor: projectileColor,
        createVisual: (t) => {
          projectile.setRotation(spriteAngleForDirection(t.dx, t.dy, dir < 0));
          return projectile;
        },
        onHit: () => {
          if (bs.cache.audio.exists("sfx_hit"))
            if (bs.soundManager) bs.soundManager.playPunchImpact(false);
        },
        onComplete: () => {
          bs.time.delayedCall(120, () => {
            if (bs.scene.isActive()) bs.finishKiRecovery(isPlayer, transLevel);
          });
        },
      });
      if (!traj) {
        projectile.destroy();
        bs.finishKiRecovery(isPlayer, transLevel);
      }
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

    // specialStarFinger (Stand ray with locked aerial/horizontal trajectory)
    const dmg = Math.floor(45 * bs.getDamageMultiplier(transLevel));
    const release = attacker.anims.currentAnim?.key.endsWith("_castrelease");
    if (!release) bs.playFighterAnimation(attacker, transLevel, "punch");
    if (bs.soundManager) bs.soundManager.playBeamFire();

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
      onComplete: () => aura.destroy(),
    });

    const hand = bs.getHandPosition(isPlayer);
    const dir = getAttackDirection(attacker);

    bs.effects?.fireInstantAerialRay({
      isPlayer,
      attacker,
      target,
      origin: hand,
      direction: dir,
      halfHeight: 16,
      damage: dmg,
      moveTag: "jotaro_star_finger_50",
      impactColor: 0x8a2be2,
      tiltHoldMs: 320,
      applyDamage: false,
      skipImpactEffect: true,
      renderRay: (traj: any, hitCheck: any) => {
        const finger = bs.add.graphics().setName("jotaro-star-finger").setDepth(16);
        const endLen = hitCheck.hit
          ? Math.max(24, Math.hypot(hitCheck.impactX - traj.originX, hitCheck.impactY - traj.originY))
          : traj.length;
        const tip = { length: 0 };
        const drawFinger = () => {
          const x = traj.originX + traj.dx * tip.length;
          const y = traj.originY + traj.dy * tip.length;
          finger.clear();
          finger.lineStyle(14, 0x8a2be2, 0.55).lineBetween(traj.originX, traj.originY, x, y);
          finger.lineStyle(6, 0xa978ff, 0.94).lineBetween(traj.originX, traj.originY, x, y);
          finger.lineStyle(2, 0xffffff, 1).lineBetween(traj.originX, traj.originY, x, y);
        };
        bs.tweens.add({
          targets: tip,
          length: endLen,
          duration: 150,
          ease: "Power2",
          onUpdate: drawFinger,
          onComplete: () => {
            if (!bs.scene.isActive()) {
              finger.destroy();
              return;
            }
            if (hitCheck.hit) {
              bs.createImpactEffect(hitCheck.impactX, hitCheck.impactY, 0x8a2be2, "beam");
              const pierce = bs.add
                .circle(hitCheck.impactX, hitCheck.impactY, 30, 0xffffff)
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
            }
            bs.tweens.add({
              targets: finger,
              alpha: 0,
              duration: 150,
              onComplete: () => {
                finger.destroy();
                if (bs.scene.isActive()) bs.onSpecialComplete(isPlayer);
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
      onUpdate: () => aura.setPosition(attacker.x, attacker.y + 120),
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
            if (attacker.active && transLevel > 0 && attacker.texture.has("jotaro-ora-0")) {
              attacker.anims.stop();
              attacker.setFrame("jotaro-ora-" + (punches % 2));
            } else if (attacker.active && punches % 5 === 0) {
              bs.playMeleeAnimation(attacker, transLevel, 1, false, "punch", true);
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
