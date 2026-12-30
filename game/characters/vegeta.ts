import Phaser from "phaser";
import { Fighter } from "./base/Fighter";
import { AttackParams, AttackResult } from "./base/FighterTypes";

export class VegetaFighter extends Fighter {
  readonly key = "vegeta";
  readonly specialName = "BIG BANG ATTACK"; // or GALICK GUN, but let's use what data had: "BIG BANG ATTACK"
  readonly superName = "FINAL FLASH";
  readonly specialColor = 0x0000ff; // Need to verify if it's 0x0000ff. I can just use whatever was passed in performCastSequence.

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
      // Vegeta Ki: Continuous energy bullets (Lucora Gun)
      bs.playFighterAnimation(attacker, transformLevel, "punch");
      const blastCount = isComboFinisher ? 8 : 4;
      const dir = attacker.flipX ? -1 : 1;
      const dmg = Math.floor(4 * bs.getDamageMultiplier(transformLevel));
      for (let i = 0; i < blastCount; i++) {
        bs.time.delayedCall(i * 50, () => {
          if (!bs.scene.isActive() || !attacker.active || !target.active) return;
          if (bs.soundManager) bs.soundManager.playBeamFire();
          const hand = bs.getHandPosition(isPlayer);
          const py = hand.y + (Math.random() * 30 - 15);
          const blast = bs.add
            .circle(hand.x, py, 8, 0xffff00)
            .setDepth(5)
            .setBlendMode(Phaser.BlendModes.ADD);

          const blastGlow = bs.add
            .circle(hand.x, py, 14, 0xffa500)
            .setDepth(4)
            .setAlpha(0.6)
            .setBlendMode(Phaser.BlendModes.ADD);

          const traj = bs.effects?.launchFreeProjectile({
            isPlayer,
            attacker,
            target,
            origin: { x: hand.x, y: py },
            direction: dir,
            maxDistance: 980,
            radius: 14,
            damage: dmg,
            duration: 210,
            pitchOffsetRad: (Math.random() - 0.5) * 0.05,
            moveTag: "vegeta_ki",
            impactColor: 0xffff00,
            createVisual: () => [blast, blastGlow],
            onStep: (x, y) => {
              blast.setPosition(x, y);
              blastGlow.setPosition(x, y);
              if (Math.random() > 0.5) {
                const trail = bs.add
                  .circle(x, y, 4, 0xffff00)
                  .setBlendMode(Phaser.BlendModes.ADD)
                  .setDepth(4);
                bs.tweens.add({
                  targets: trail,
                  alpha: 0,
                  scale: 0.5,
                  duration: 100,
                  onComplete: () => trail.destroy(),
                });
              }
            },
          });
          if (!traj) {
            blast.destroy();
            blastGlow.destroy();
          }
        });
      }
      bs.time.delayedCall(blastCount * 50 + 200, () => {
        if (!bs.scene.isActive()) return;
        bs.finishKiRecovery(isPlayer, transformLevel);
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

    bs.specialBeam(isPlayer, false, 0x9b59b6, true, true, "galick");

    return null as any;
  }

  performSuper(params: AttackParams): AttackResult {
    const { scene, attacker, defender: target, isPlayer, transformLevel } = params;
    const bs = scene as any;
    const damage = Math.floor(110 * bs.getDamageMultiplier(transformLevel));
    bs.effects.playDrawnBeam({
      isPlayer, isSuper:true, fighter:"vegeta", color:0xffd537, damage,
      halfHeight:53, extend:150, fade:500, reach:120,
    });

    return null as any;
  }

  performTransform(
    scene: Phaser.Scene,
    isPlayer: boolean,
    level: number,
  ): void {
    // To be implemented if we pull UI/UE transformations
  }
}
