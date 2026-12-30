import { getAttackDirection } from "../sprites/CombatPoses";
import { arenaFighterEnvelope } from "../battle/FighterFootprint";
import { envelopeCenter } from "../utils/AerialProjectile";
import Phaser from "phaser";
import { Fighter } from "./base/Fighter";
import { AttackParams, AttackResult } from "./base/FighterTypes";

export class FrierenFighter extends Fighter {
  readonly key = "frieren";
  readonly specialName = "ZOLTRAAK";
  readonly superName = "BLACK HOLE";
  readonly specialColor = 0xffffff;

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
      bs.time.delayedCall(100, () => {
        if (!bs.scene.isActive() || !attacker.active || !target.active) return;
        if (bs.soundManager) bs.soundManager.playBeamFire();

        const hand = bs.getHandPosition(isPlayer);
        const dir = getAttackDirection(attacker);
        const dmg = Math.floor((isComboFinisher ? 20 : 12) * bs.getDamageMultiplier(transLevel));
        bs.effects?.fireInstantAerialRay({
          isPlayer,
          attacker,
          target,
          origin: hand,
          direction: dir,
          halfHeight: 12,
          damage: dmg,
          moveTag: "frieren_zoltraak_ki",
          impactColor: 0xffffff,
          renderRay: (traj: any) => {
            const g = bs.add.graphics().setDepth(5);
            g.lineStyle(4, 0xffffff, 1);
            g.beginPath();
            g.moveTo(traj.originX, traj.originY);
            g.lineTo(traj.endX, traj.endY);
            g.strokePath();
            bs.tweens.add({
              targets: g,
              alpha: 0,
              duration: 150,
              onComplete: () => g.destroy(),
            });
          },
        });

        bs.time.delayedCall(250, () => {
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
      isPlayer,
      transformLevel,
    } = params;
    const bs = scene as any;
    const damage = Math.floor(50 * bs.getDamageMultiplier(transformLevel));
    bs.effects.playDrawnBeam({
      isPlayer, fighter:"frieren", color:0xd2f6ff, damage,
      halfHeight:34, extend:225, hold:90, fade:360, reach:100,
    });

    return null as any;
  }

  performSuper(params: AttackParams): AttackResult {
    const {
      scene,
      defender: target,
      isPlayer,
      transformLevel,
    } = params;
    const bs = scene as any;
    const transLevel = transformLevel;

    // specialBlackHole (preserved as area singularity, not converted to projectile)
    const dmg = Math.floor(115 * bs.getDamageMultiplier(transLevel));
    const center = envelopeCenter(arenaFighterEnvelope(target));

    if (bs.soundManager) bs.soundManager.playBeamFire();

    // Create black hole on target
    const hole = bs.add
      .circle(center.x, center.y, 5, 0x000000)
      .setDepth(15);
    const ring = bs.add
      .circle(center.x, center.y, 10, 0x9b59b6)
      .setDepth(14)
      .setStrokeStyle(6, 0x9b59b6)
      .setBlendMode(Phaser.BlendModes.ADD);
    const aura = bs.add
      .circle(center.x, center.y, 15, 0x9b59b6)
      .setDepth(13)
      .setAlpha(0.5)
      .setBlendMode(Phaser.BlendModes.ADD);

    // Suck particles
    let suckParticles: any;
    try {
      suckParticles = bs.add
        .particles(0, 0, "particle", {
          x: center.x,
          y: center.y,
          speed: { min: -300, max: -100 }, // Negative speed pulls them in
          scale: { start: 1.5, end: 0 },
          blendMode: "ADD",
          lifespan: 600,
          tint: [0x9b59b6, 0xffffff],
          gravityY: 0,
        })
        .setDepth(16);
    } catch (e) {}

    // Swirl effect
    const swirlTween = bs.tweens.add({
      targets: ring,
      rotation: Math.PI * 10,
      duration: 1500,
    });

    bs.tweens.add({
      targets: [hole, ring, aura],
      scale: 15,
      duration: 800,
      ease: "Sine.easeOut",
      onComplete: () => {
        if (!bs.scene.isActive() || !target.active) {
          hole.destroy();
          ring.destroy();
          aura.destroy();
          try { suckParticles?.destroy(); } catch {}
          if (bs.scene.isActive()) bs.onSpecialComplete(isPlayer);
          return;
        }

        // Suck effect on target
        bs.tweens.add({
          targets: target,
          scaleX: 0.2,
          scaleY: 0.2,
          alpha: 0.2,
          rotation: Math.PI * 4,
          duration: 600,
          yoyo: true,
          ease: "Cubic.easeInOut",
          onComplete: () => {
            if (!bs.scene.isActive()) return;

            if (suckParticles) {
              try {
                if (suckParticles.stop) suckParticles.stop();
              } catch (e) {}
            }
            if (swirlTween) {
              try {
                if (swirlTween.stop) swirlTween.stop();
              } catch (e) {}
            }

            const hitPt = target.active ? envelopeCenter(arenaFighterEnvelope(target)) : center;

            // Massive explosion
            const explosion = bs.add
              .circle(hitPt.x, hitPt.y, 10, 0x9b59b6)
              .setDepth(20)
              .setBlendMode(Phaser.BlendModes.ADD);
            const explosionCore = bs.add
              .circle(hitPt.x, hitPt.y, 5, 0xffffff)
              .setDepth(21)
              .setBlendMode(Phaser.BlendModes.ADD);

            bs.tweens.add({
              targets: [explosion, explosionCore],
              scale: 45,
              alpha: 0,
              duration: 800,
              onComplete: () => {
                explosion.destroy();
                explosionCore.destroy();
              },
            });

            bs.createImpactEffect(hitPt.x, hitPt.y, 0x9b59b6, "beam");
            bs.takeRangedDamage(!isPlayer, dmg);

            bs.tweens.add({
              targets: [hole, ring, aura],
              scale: 0,
              alpha: 0,
              duration: 300,
              onComplete: () => {
                hole.destroy();
                ring.destroy();
                aura.destroy();
                bs.time.delayedCall(600, () => {
                  if (suckParticles) suckParticles.destroy();
                });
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
