import Phaser from "phaser";
import { getAttackDirection } from "../sprites/CombatPoses";
import { arenaFighterEnvelope } from "../battle/FighterFootprint";
import { envelopeCenter } from "../utils/AerialProjectile";
import { Fighter } from "./base/Fighter";
import { AttackParams, AttackResult } from "./base/FighterTypes";

export class StaticFighter extends Fighter {
  readonly key = "static";
  readonly specialName = "ELECTRIC DISC";
  readonly superName = "STATIC BURST";
  readonly specialColor = 0x00ffff;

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
      // Ki Blast: Electric Bolt (locked trajectory, no homing after release)
      bs.playFighterAnimation(attacker, transLevel, "punch");
      const dir = getAttackDirection(attacker);
      const dmg = Math.floor((isComboFinisher ? 18 : 8) * bs.getDamageMultiplier(transLevel));
      bs.time.delayedCall(50, () => {
        if (!bs.scene.isActive() || !attacker.active || !target.active) return;
        if (bs.soundManager) bs.soundManager.playBeamFire();

        const hand = bs.getHandPosition(isPlayer);
        bs.effects?.fireInstantAerialRay({
          isPlayer,
          attacker,
          target,
          origin: hand,
          direction: dir,
          halfHeight: 12,
          damage: dmg,
          moveTag: "static_bolt_ki",
          impactColor: 0x00ffff,
          renderRay: (traj: any) => {
            const bolt = bs.add.graphics().setDepth(5);
            bolt.lineStyle(3, 0x00ffff, 1);
            bolt.beginPath();
            bolt.moveTo(traj.originX, traj.originY);
            for (let i = 1; i <= 6; i++) {
              const frac = i / 6;
              const px = traj.originX + (traj.endX - traj.originX) * frac;
              const py = traj.originY + (traj.endY - traj.originY) * frac;
              const jitter = i === 6 ? 0 : 12;
              bolt.lineTo(px + (Math.random() - 0.5) * jitter, py + (Math.random() - 0.5) * jitter);
            }
            bolt.strokePath();
            bs.tweens.add({
              targets: bolt,
              alpha: 0,
              duration: 180,
              onComplete: () => bolt.destroy(),
            });
          },
        });

        bs.time.delayedCall(180, () => {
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

    // specialElectricDisc
    const dmg = Math.floor(40 * bs.getDamageMultiplier(transLevel));
    const dir = getAttackDirection(attacker);

    if (bs.soundManager) bs.soundManager.playBeamFire();

    const hand = bs.getHandPosition(isPlayer);
    const disc = bs.add.ellipse(hand.x, hand.y, 40, 10, 0x00ffff).setDepth(5);
    const discGlow = bs.add
      .ellipse(hand.x, hand.y, 50, 15, 0x00ffff, 0.5)
      .setDepth(4);

    const traj = bs.effects?.launchFreeProjectile({
      isPlayer,
      attacker,
      target,
      origin: hand,
      direction: dir,
      maxDistance: 1050,
      radius: 24,
      damage: dmg,
      duration: 380,
      moveTag: "static_electric_disc",
      impactColor: 0x00ffff,
      impactType: "beam",
      createVisual: () => [disc, discGlow],
      onStep: (x, y, progress) => {
        disc.setPosition(x, y).setAngle(progress * 720);
        discGlow.setPosition(x, y).setAngle(progress * 720);
      },
      onHit: (ix, iy) => {
        for (let i = 0; i < 8; i++) {
          const zap = bs.add.graphics().lineStyle(2, 0x00ffff, 1).setDepth(6);
          zap.beginPath();
          zap.moveTo(ix, iy);
          zap.lineTo(ix + Phaser.Math.Between(-80, 80), iy + Phaser.Math.Between(-80, 80));
          zap.strokePath();
          bs.time.delayedCall(100, () => zap.destroy());
        }
      },
      onComplete: () => {
        if (bs.scene.isActive()) bs.onSpecialComplete(isPlayer);
      },
    });
    if (!traj) {
      disc.destroy();
      discGlow.destroy();
      bs.onSpecialComplete(isPlayer);
    }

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

    // specialStaticBurst (preserved as sky-lightning area attack)
    const dmg = Math.floor(85 * bs.getDamageMultiplier(transLevel));

    if (bs.soundManager) bs.soundManager.playBeamFire();

    let aborted = false;
    // Zoom in
    bs.cameras.main.zoomTo(1.2, 500, "Cubic.easeInOut", true);

    // Charge effect
    const atkCenter = envelopeCenter(arenaFighterEnvelope(attacker));
    const charge = bs.add
      .circle(atkCenter.x, atkCenter.y, 10, 0x00ffff, 1)
      .setDepth(5);
    bs.tweens.add({
      targets: charge,
      scale: 6,
      alpha: 0.2,
      duration: 600,
      yoyo: true,
      repeat: 1,
    });

    const t1 = bs.time.delayedCall(1200, () => {
      if (aborted || !bs.scene.isActive()) return;
      charge.destroy();
      const center = envelopeCenter(arenaFighterEnvelope(target));

      // Huge electric beams from sky
      for (let i = 0; i < 5; i++) {
        const rx = center.x + (i - 2) * 40;
        const beam = bs.add
          .rectangle(rx, center.y - 420, 10, 600, 0x00ffff)
          .setOrigin(0.5, 0)
          .setDepth(10)
          .setAlpha(0.8);
        bs.tweens.add({
          targets: beam,
          width: 40,
          alpha: 0,
          duration: 300,
          onComplete: () => beam.destroy(),
        });
      }

      bs.createImpactEffect(center.x, center.y, 0xffffff, "beam");
      bs.takeRangedDamage(!isPlayer, dmg);

      const t2 = bs.time.delayedCall(500, () => {
        if (aborted || !bs.scene.isActive()) return;
        bs.registerSpecialAbort(isPlayer, null);
        bs.cameras.main.zoomTo(1, 500, "Cubic.easeInOut", true);
        bs.onSpecialComplete(isPlayer);
      });
      bs.registerSpecialAbort(isPlayer, () => {
        aborted = true;
        t2.remove(false);
        bs.cameras.main.zoomTo(1, 150, "Cubic.easeOut", true);
      });
    });

    bs.registerSpecialAbort(isPlayer, () => {
      aborted = true;
      t1.remove(false);
      if (charge.active) charge.destroy();
      bs.cameras.main.zoomTo(1, 150, "Cubic.easeOut", true);
    });

    return null as any;
  }
}
