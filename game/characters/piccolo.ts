import { getAttackDirection, getAttackSocket } from "../sprites/CombatPoses";
import { arenaFighterEnvelope } from "../battle/FighterFootprint";
import { envelopeCenter } from "../utils/AerialProjectile";
import Phaser from "phaser";
import { Fighter } from "./base/Fighter";
import { AttackParams, AttackResult } from "./base/FighterTypes";

export class PiccoloFighter extends Fighter {
  readonly key = "piccolo";
  readonly specialName = "MAKANKOSAPPO";
  readonly superName = "HELLZONE GRENADE";
  readonly specialColor = 0xffaa00;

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

    if (attackType === "melee") {
      bs.playPlantedMelee(isPlayer, transformLevel, params.comboCount);
    } else {
      // Piccolo Ki: Twin Eye Laser from eye socket
      bs.playFighterAnimation(attacker, transformLevel, "punch");
      bs.time.delayedCall(50, () => {
        if (!bs.scene.isActive() || !attacker.active || !target.active) return;
        if (bs.soundManager) bs.soundManager.playBeamFire();

        const dir = getAttackDirection(attacker);
        const eye = getAttackSocket(attacker, [102, 68]);
        const dmg = Math.floor((isComboFinisher ? 15 : 8) * bs.getDamageMultiplier(transformLevel));
        bs.effects?.fireInstantAerialRay({
          isPlayer,
          attacker,
          target,
          origin: eye,
          direction: dir,
          halfHeight: 10,
          damage: dmg,
          moveTag: "piccolo_eye_laser",
          impactColor: 0xff0000,
          renderRay: (traj: any) => {
            const g = bs.add.graphics().setDepth(5);
            for (const oy of [-3, 3]) {
              g.lineStyle(2.5, 0xff0000, 1);
              g.beginPath();
              g.moveTo(traj.originX, traj.originY + oy);
              g.lineTo(traj.endX, traj.endY + oy);
              g.strokePath();
            }
            bs.tweens.add({
              targets: g,
              alpha: 0,
              duration: 150,
              onComplete: () => g.destroy(),
            });
          },
        });

        bs.time.delayedCall(100, () => {
          if (!bs.scene.isActive()) return;
          bs.finishKiRecovery(isPlayer, transformLevel);
        });
      });
    }

    return null as any;
  }

  performSpecial(params: AttackParams): AttackResult {
    const { scene, attacker, defender: target, isPlayer, transformLevel } = params;
    const bs = scene as any;
    const damage = Math.floor(45 * bs.getDamageMultiplier(transformLevel));
    bs.effects.playDrawnBeam({
      isPlayer, fighter:"piccolo", color:0xffc633, damage,
      halfHeight:19, extend:250, fade:250, reach:50,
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

    // specialHellzoneGrenade (preserves orbiting/homing identity)
    const dmg = Math.floor(105 * bs.getDamageMultiplier(transformLevel));
    const initCenter = envelopeCenter(arenaFighterEnvelope(target));

    if (bs.soundManager) bs.soundManager.playBeamFire();

    const orbs: any[] = [];
    const orbCount = 16;
    for (let i = 0; i < orbCount; i++) {
      const angle = (i / orbCount) * Math.PI * 2;
      const dist = 200;
      const ox = initCenter.x + Math.cos(angle) * dist;
      const oy = initCenter.y + Math.sin(angle) * dist;

      const orbGlow = bs.add
        .circle(ox, oy, 25, 0xffff00)
        .setDepth(14)
        .setAlpha(0)
        .setBlendMode(Phaser.BlendModes.ADD);
      const orb = bs.add.circle(ox, oy, 12, 0xffffff).setDepth(15).setAlpha(0);

      orbs.push({ orb, orbGlow });

      bs.tweens.add({
        targets: [orb, orbGlow],
        alpha: 1,
        duration: 400,
        delay: i * 40,
      });

      // Orbiting effect
      bs.tweens.add({
        targets: [orb, orbGlow],
        x: initCenter.x + Math.cos(angle + Math.PI) * dist,
        y: initCenter.y + Math.sin(angle + Math.PI) * dist,
        duration: 1000,
        ease: "Sine.easeInOut",
        yoyo: true,
        repeat: -1,
      });
    }

    bs.time.delayedCall(1200, () => {
      if (!bs.scene.isActive() || !target.active) {
        orbs.forEach((o) => {
          try { o.orb.destroy(); o.orbGlow.destroy(); } catch {}
        });
        if (bs.scene.isActive()) bs.onSpecialComplete(isPlayer);
        return;
      }

      orbs.forEach((o, i) => {
        bs.tweens.killTweensOf([o.orb, o.orbGlow]); // Stop orbiting
        const dest = envelopeCenter(arenaFighterEnvelope(target));

        // Trail
        const trail = bs.add
          .particles(0, 0, "particle", {
            follow: o.orb,
            scale: { start: 1.0, end: 0 },
            lifespan: 250,
            tint: 0xffff00,
            blendMode: "ADD",
          })
          .setDepth(13);

        bs.tweens.add({
          targets: [o.orb, o.orbGlow],
          x: dest.x + Phaser.Math.Between(-30, 30),
          y: dest.y + Phaser.Math.Between(-30, 30),
          duration: 350,
          delay: i * 30,
          ease: "Back.easeIn",
          onComplete: () => {
            if (!bs.scene.isActive()) return;

            // Small explosion for each orb
            const exp = bs.add
              .circle(o.orb.x, o.orb.y, 20, 0xffff00)
              .setDepth(16)
              .setBlendMode(Phaser.BlendModes.ADD);
            bs.tweens.add({
              targets: exp,
              scale: 4,
              alpha: 0,
              duration: 250,
              onComplete: () => exp.destroy(),
            });

            bs.createImpactEffect(o.orb.x, o.orb.y, 0xffff00, "melee");

            if (i === orbs.length - 1) {
              const hitPt = envelopeCenter(arenaFighterEnvelope(target));
              bs.createImpactEffect(hitPt.x, hitPt.y, 0xffff00, "beam");
              bs.takeRangedDamage(!isPlayer, dmg);
              bs.onSpecialComplete(isPlayer);
            }

            if (trail) {
              try {
                if (trail.stop) trail.stop();
              } catch (e) {}
              bs.time.delayedCall(250, () => {
                try { trail.destroy(); } catch (e) {}
              });
            }
            if (o.orb) {
              try { o.orb.destroy(); } catch (e) {}
            }
            if (o.orbGlow) {
              try { o.orbGlow.destroy(); } catch (e) {}
            }
          },
        });
      });
    });

    return null as any;
  }

  performTransform(
    scene: Phaser.Scene,
    isPlayer: boolean,
    level: number,
  ): void {}
}
