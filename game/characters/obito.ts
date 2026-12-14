import { ROSTER_LANDMARKS } from "../sprites/RosterCombatPolish";
import { getAttackDirection, getAttackSocket } from "../sprites/CombatPoses";
import Phaser from "phaser";
import { Fighter } from "./base/Fighter";
import { AttackParams, AttackResult } from "./base/FighterTypes";

export class ObitoFighter extends Fighter {
  readonly key = "obito";
  readonly specialName = "KAMUI";
  readonly superName = "TEN-TAILS BEAST BOMB";
  readonly specialColor = 0x000000;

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
    const startX = attacker.x;
    const startY = attacker.y;

    if (attackType === "melee") {
      bs.playPlantedMelee(isPlayer, transformLevel, params.comboCount);
    } else {
      // Obito Ki: Fireball / Truth-Seeking Orb
      bs.playFighterAnimation(attacker, transformLevel, "punch");
      bs.time.delayedCall(150, () => {
        if (!bs.scene.isActive()) return;
        if (bs.soundManager) bs.soundManager.playBeamFire();

        const orbColor = transformLevel === 1 ? 0x111111 : 0xff4500;
        const hand = bs.getHandPosition(isPlayer);
        const orb = bs.add
          .circle(hand.x, hand.y, isComboFinisher ? 25 : 15, orbColor)
          .setDepth(5);
        if (transformLevel === 1) orb.setStrokeStyle(2, 0xffffff); // White outline for truth-seeking orb

        bs.tweens.add({
          targets: orb,
          x: target.x,
          duration: 200,
          onComplete: () => {
            orb.destroy();
            if (!bs.scene.isActive()) return;
            bs.createImpactEffect(target.x, target.y + 120, orbColor);
            bs.takeRangedDamage(
              !isPlayer,
              Math.floor(
                (isComboFinisher ? 25 : 15) *
                  bs.getDamageMultiplier(transformLevel),
              ),
            );
            bs.cameras.main.shake(isComboFinisher ? 150 : 50, 0.01);

            bs.playFighterAnimation(attacker, transformLevel, "idle");
            bs.setActionState(isPlayer, false);
          },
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

    // Obito specialKamui
    const dmg = Math.floor(60 * bs.getDamageMultiplier(transformLevel));
    const startX = attacker.x;
    const { scaleX, scaleY } = attacker;
    const facing = getAttackDirection(attacker);
    const mask = getAttackSocket(attacker, ROSTER_LANDMARKS[transformLevel ? "obito_ssj" : "obito"].kamui);

    if (bs.soundManager) bs.soundManager.playPunchImpact(true);

    // All layers share the visible mask/eye, not the transparent space above it.
    const swirlGlow = bs.add.circle(mask.x, mask.y, 60, 0x000000)
      .setDepth(14).setAlpha(0.6);
    const swirl = bs.add.graphics().setDepth(15).setPosition(mask.x, mask.y);
    swirl.lineStyle(10, 0x000000, 0.9);
    swirl.strokeCircle(0, 0, 40);
    const swirlCore = bs.add.circle(mask.x, mask.y, 15, 0x000000).setDepth(16);
    const spiral = bs.add.particles(mask.x, mask.y, "particle", {
      color: [0x000000, 0x444444], colorEase: "quad.out",
      lifespan: 500, angle: { min: 0, max: 360 }, scale: { start: 1.5, end: 0 },
      speed: { min: 100, max: 360 }, blendMode: "MULTIPLY",
    }).setDepth(14);

    bs.tweens.add({
      targets: [swirl, swirlCore, swirlGlow],
      scale: 0,
      duration: 300,
      ease: "Cubic.easeIn",
      onComplete: () => {
        if (!bs.scene.isActive()) return;
        if (spiral) {
          try {
            if (spiral.stop) spiral.stop();
          } catch (e) {}
        }

        // Warp attacker out
        bs.tweens.add({
          targets: attacker,
          scale: 0,
          alpha: 0,
          duration: 100,
          onComplete: () => {
            if (!bs.scene.isActive()) return;

            // Instantly warp to target
            attacker.x = Phaser.Math.Clamp(target.x + facing * 60, 66, 1934);
            attacker.setFlipX(attacker.x > target.x);

            // Warp attacker back in
            bs.tweens.add({
              targets: attacker,
              scaleX, scaleY,
              alpha: 1,
              duration: 100,
              onComplete: () => {
                // Strike
                bs.createImpactEffect(
                  target.x,
                  target.y + 120,
                  0x000000,
                  "melee",
                );
                bs.takeDamage(!isPlayer, dmg);

                bs.time.delayedCall(200, () => {
                  if (!bs.scene.isActive()) return;

                  // Warp out again
                  bs.tweens.add({
                    targets: attacker,
                    scale: 0,
                    alpha: 0,
                    duration: 100,
                    onComplete: () => {
                      // Warp back to start position
                      attacker.x = startX;
                      attacker.setFlipX(facing < 0);
                      bs.tweens.add({
                        targets: attacker,
                        scaleX, scaleY,
                        alpha: 1,
                        duration: 100,
                        onComplete: () => {
                          swirl.destroy();
                          swirlCore.destroy();
                          swirlGlow.destroy();
                          spiral.destroy();
                          bs.onSpecialComplete(isPlayer);
                        },
                      });
                    },
                  });
                });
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

    // specialTenTailsBeastBomb
    const dmg = Math.floor(130 * bs.getDamageMultiplier(transformLevel));

    if (bs.soundManager) bs.soundManager.playBeamFire();

    const hand = bs.getHandPosition(isPlayer);
    // Charge massive dark red/black sphere
    const bombGlow = bs.add
      .circle(hand.x, hand.y, 15, 0xcc0000)
      .setDepth(14)
      .setAlpha(0.6)
      .setBlendMode(Phaser.BlendModes.ADD);
    const bomb = bs.add
      .circle(hand.x, hand.y, 5, 0x111111)
      .setDepth(15);
    const aura = bs.add
      .circle(hand.x, hand.y, 8, 0xcc0000)
      .setDepth(14)
      .setAlpha(0.6)
      .setBlendMode(Phaser.BlendModes.ADD);

    // Gathering particles
    const gatherParticles = bs.add
      .particles(0, 0, "particle", {
        x: hand.x,
        y: hand.y,
        speed: { min: -350, max: 350 },
        scale: { start: 2, end: 0 },
        blendMode: "ADD",
        lifespan: 500,
        tint: 0xcc0000,
        gravityY: 0,
      })
      .setDepth(16);

    bs.tweens.add({
      targets: [bomb, aura, bombGlow],
      scale: 15,
      duration: 1000,
      onComplete: () => {
        if (!bs.scene.isActive()) return;
        gatherParticles.destroy();

        // Fire as a massive beam
        const beamOuter = bs.add
          .rectangle(hand.x, hand.y, 0, 250, 0xcc0000)
          .setOrigin(getAttackDirection(attacker) > 0 ? 0 : 1, 0.5)
          .setDepth(10)
          .setBlendMode(Phaser.BlendModes.ADD);

        const beamCore = bs.add
          .rectangle(hand.x, hand.y, 0, 180, 0x111111) // Black core
          .setOrigin(getAttackDirection(attacker) > 0 ? 0 : 1, 0.5)
          .setDepth(11);

        const dist = Math.abs(target.x - attacker.x) + 300;

        bs.tweens.add({
          targets: [beamOuter, beamCore],
          width: dist,
          duration: 150,
          ease: "Power2",
          onComplete: () => {
            if (!bs.scene.isActive()) return;

            bomb.destroy();
            aura.destroy();
            bombGlow.destroy();

            bs.createImpactEffect(target.x, target.y + 120, 0xcc0000, "beam");
            bs.takeRangedDamage(!isPlayer, dmg);

            bs.tweens.add({
              targets: [beamOuter, beamCore],
              alpha: 0,
              duration: 400,
              ease: "Cubic.easeOut",
              onComplete: () => {
                beamOuter.destroy();
                beamCore.destroy();
                bs.onSpecialComplete(isPlayer);
              },
            });
          },
        });
      },
    });

    return null as any;
  }
}
