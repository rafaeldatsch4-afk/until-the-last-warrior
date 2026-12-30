import Phaser from "phaser";
import { getAttackDirection } from "../sprites/CombatPoses";
import { Fighter } from "./base/Fighter";
import { AttackParams, AttackResult } from "./base/FighterTypes";

export class CyberNinjaFighter extends Fighter {
  readonly key = "cyberninja";
  readonly specialName = "PLASMA DASH";
  readonly superName = "CYBER OVERDRIVE";
  readonly specialColor = 0x00eaff;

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
      // CyberNinja Ki: Shuriken throw (both forms)
      bs.playFighterAnimation(attacker, transLevel, "punch");
      const dir = getAttackDirection(attacker);
      const dmg = Math.floor(8 * bs.getDamageMultiplier(transLevel));
      bs.time.delayedCall(100, () => {
        if (!bs.scene.isActive() || !attacker.active || !target.active) return;
        if (bs.soundManager) bs.soundManager.playBeamFire();

        const shurikenCount = isComboFinisher ? 3 : 1;
        for (let i = 0; i < shurikenCount; i++) {
          const hand = bs.getHandPosition(isPlayer);
          const shuriken = bs.add
            .star(hand.x, hand.y, 4, 4, 8, 0xaaaaaa)
            .setDepth(5);
          const traj = bs.effects?.launchFreeProjectile({
            isPlayer,
            attacker,
            target,
            origin: hand,
            direction: dir,
            maxDistance: 980,
            radius: 14,
            damage: dmg,
            duration: 210,
            pitchOffsetRad: shurikenCount > 1 ? (i - 1) * 0.045 : 0,
            moveTag: "cyberninja_shuriken_ki",
            impactColor: 0xaaaaaa,
            createVisual: () => shuriken,
            onStep: (_x, _y, progress) => {
              shuriken.setRotation(dir * progress * Math.PI * 6);
            },
          });
          if (!traj) shuriken.destroy();
        }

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
    const startX = attacker.x;
    const startY = attacker.y;
    const transLevel = transformLevel;

    // specialPlasmaDash
    const isS = false;
    const baseDmg = isS ? 60 : 35;
    const dmg = Math.floor(baseDmg * bs.getDamageMultiplier(transLevel));
    const dashColor = transLevel > 0 ? 0xff0055 : 0x00eaff;

    if (bs.soundManager) bs.soundManager.playPunchImpact(true);

    // Vanish
    attacker.setVisible(false);

    // Dash Line Visual
    const dashLineGlow = bs.add
      .rectangle(
        (startX + target.x) / 2,
        startY + 50,
        Math.abs(target.x - startX) + 200,
        30,
        dashColor,
      )
      .setDepth(14)
      .setAlpha(0.6)
      .setBlendMode(Phaser.BlendModes.ADD);

    const dashLine = bs.add
      .rectangle(
        (startX + target.x) / 2,
        startY + 50,
        Math.abs(target.x - startX) + 100,
        10,
        0xffffff,
      )
      .setDepth(15)
      .setAlpha(0.9)
      .setBlendMode(Phaser.BlendModes.ADD);

    bs.tweens.add({
      targets: [dashLine, dashLineGlow],
      scaleY: 0,
      alpha: 0,
      duration: 300,
    });

    // Emit initial ghost trail before dash
    if (bs.createGhostingAfterimage) {
      bs.createGhostingAfterimage(attacker, { color: dashColor, alpha: 0.85, duration: 320 });
    }

    // Teleport behind enemy
    const behindX = isPlayer ? target.x + 80 : target.x - 80;
    attacker.setPosition(behindX, startY);
    attacker.setVisible(true);
    attacker.setFlipX(isPlayer ? true : false); // Face back towards enemy

    if (bs.createGhostingAfterimage) {
      bs.createGhostingAfterimage(attacker, { color: 0xffffff, alpha: 0.65, duration: 250 });
    }

    // Impact Delay (The "Omae wa mou shindeiru" effect)
    bs.time.delayedCall(400, () => {
      if (!bs.scene.isActive()) return;

      if (bs.soundManager) bs.soundManager.playSwordSlash(true);

      // Minecraft Cyber Blade Sweep Slash
      if (bs.createSwordSweepSlash) {
        bs.createSwordSweepSlash(target.x, target.y + 60, !isPlayer, dashColor, 1.6, true);
      } else if (bs.effects?.createSwordSweepSlash) {
        bs.effects.createSwordSweepSlash(target.x, target.y + 60, !isPlayer, dashColor, 1.6, true);
      }

      bs.createImpactEffect(target.x, target.y + 120, dashColor, "beam");
      bs.takeDamage(!isPlayer, dmg);

      // Return to start
      bs.time.delayedCall(300, () => {
        if (!bs.scene.isActive()) return;
        attacker.setVisible(false); // Vanish

        // Teleport back start
        attacker.setPosition(startX, startY);
        attacker.setFlipX(isPlayer ? false : true); // Reset flip
        attacker.setVisible(true);

        bs.onSpecialComplete(isPlayer);
      });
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
    const startX = attacker.x;
    const startY = attacker.y;
    const transLevel = transformLevel;

    // specialCyberOverdrive
    const dmg = Math.floor(120 * bs.getDamageMultiplier(transLevel));
    const dashColor = 0xff0055; // Always red for overdrive

    if (bs.soundManager) bs.soundManager.playPunchImpact(true);

    attacker.setVisible(false);

    // Multiple high speed dashes
    for (let i = 0; i < 15; i++) {
      bs.time.delayedCall(i * 50, () => {
        if (!bs.scene.isActive()) return;
        const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
        const len = 500;

        const dashLineGlow = bs.add
          .rectangle(
            target.x + Math.cos(angle) * 50,
            target.y - 30 + Math.sin(angle) * 50,
            len,
            40,
            dashColor,
          )
          .setDepth(14)
          .setAlpha(0.6)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setRotation(angle);

        const dashLine = bs.add
          .rectangle(
            target.x + Math.cos(angle) * 50,
            target.y - 30 + Math.sin(angle) * 50,
            len,
            20,
            dashColor,
          )
          .setDepth(15)
          .setAlpha(0.9)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setRotation(angle);

        const dashCore = bs.add
          .rectangle(dashLine.x, dashLine.y, len, 5, 0xffffff)
          .setDepth(16)
          .setRotation(angle);

        bs.tweens.add({
          targets: [dashLineGlow, dashLine, dashCore],
          scaleY: 0,
          alpha: 0,
          duration: 150,
          onComplete: () => {
            dashLineGlow.destroy();
            dashLine.destroy();
            dashCore.destroy();
          },
        });
        bs.createImpactEffect(
          target.x + Phaser.Math.Between(-60, 60),
          target.y + 120 + Phaser.Math.Between(-60, 60),
          dashColor,
        );

        if (i % 2 === 0) {
          if (bs.createSwordSweepSlash) {
            bs.createSwordSweepSlash(target.x + Phaser.Math.Between(-30, 30), target.y + 60 + Phaser.Math.Between(-30, 30), isPlayer, dashColor, 1.2);
          } else if (bs.effects?.createSwordSweepSlash) {
            bs.effects.createSwordSweepSlash(target.x + Phaser.Math.Between(-30, 30), target.y + 60 + Phaser.Math.Between(-30, 30), isPlayer, dashColor, 1.2);
          }
        }
        if (bs.soundManager) bs.soundManager.playSwordSlash(false);
      });
    }

    bs.time.delayedCall(850, () => {
      if (!bs.scene.isActive()) return;

      if (bs.soundManager) bs.soundManager.playSwordSlash(true);
      if (bs.soundManager) bs.soundManager.playExplosion(true);

      // Massive Final Minecraft Sword Sweep Arc
      if (bs.createSwordSweepSlash) {
        bs.createSwordSweepSlash(target.x, target.y + 60, isPlayer, dashColor, 2.0, true);
      } else if (bs.effects?.createSwordSweepSlash) {
        bs.effects.createSwordSweepSlash(target.x, target.y + 60, isPlayer, dashColor, 2.0, true);
      }

      // Final massive slash
      const slashGlow = bs.add
        .rectangle(target.x, target.y + 120, 700, 80, dashColor)
        .setDepth(14)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.8)
        .setRotation(Math.PI / 4);
      const slash = bs.add
        .rectangle(target.x, target.y + 120, 700, 30, dashColor)
        .setDepth(15)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setRotation(Math.PI / 4);
      const slashCore = bs.add
        .rectangle(target.x, target.y + 120, 700, 15, 0xffffff)
        .setDepth(16)
        .setRotation(Math.PI / 4);

      bs.tweens.add({
        targets: [slashGlow, slash, slashCore],
        alpha: 0,
        duration: 500,
        onComplete: () => {
          slashGlow.destroy();
          slash.destroy();
          slashCore.destroy();
        },
      });

      bs.createImpactEffect(target.x, target.y + 120, dashColor, "beam");
      bs.takeDamage(!isPlayer, dmg);

      attacker.setPosition(startX, startY);
      attacker.setVisible(true);
      bs.onSpecialComplete(isPlayer);
    });

    return null as any;
  }
}
