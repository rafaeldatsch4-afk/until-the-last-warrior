import Phaser from "phaser";
import { playSpiritBomb } from "../battle/vfx/SpiritBomb";
import type BattleScene from "../scenes/BattleScene";
import { Fighter } from "./base/Fighter";
import { AttackParams, AttackResult } from "./base/FighterTypes";

export class GokuFighter extends Fighter {
  readonly key = "goku";
  readonly specialName = "KAMEHAMEHA";
  readonly superName = "GENKIDAMA";
  readonly specialColor = 0x00ffff;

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
      // Goku Ki: Rapid small blasts
      bs.playFighterAnimation(attacker, transformLevel, "punch");
      const blastCount = isComboFinisher ? 5 : 3;
      const dir = attacker.flipX ? -1 : 1;
      const dmg = Math.floor(5 * bs.getDamageMultiplier(transformLevel));
      for (let i = 0; i < blastCount; i++) {
        bs.time.delayedCall(i * 80, () => {
          if (!bs.scene.isActive() || !attacker.active || !target.active) return;
          if (bs.soundManager) bs.soundManager.playBeamFire();
          const hand = bs.getHandPosition(isPlayer);
          const blast = bs.add.circle(hand.x, hand.y, 8, 0x00ffff).setDepth(5);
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
            pitchOffsetRad: blastCount > 1 ? (i - (blastCount - 1) * 0.5) * 0.025 : 0,
            moveTag: "goku_ki",
            impactColor: 0x00ffff,
            createVisual: () => blast,
          });
          if (!traj) blast.destroy();
        });
      }
      bs.time.delayedCall(blastCount * 80 + 200, () => {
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
    const dmg = Math.floor(40 * bs.getDamageMultiplier(transformLevel));

    bs.effects.playDrawnBeam({
      isPlayer, fighter: "goku", color:0x32cfff, damage:dmg,
      halfHeight:30, extend:300, hold:300, fade:200, reach:135,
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
    const dmg = Math.floor(120 * bs.getDamageMultiplier(transformLevel));
    const data = isPlayer ? bs.playerData : bs.enemyData;
    if (data.key === "goku" && bs.textures.exists("goku-spirit-bomb")) {
      playSpiritBomb(scene as BattleScene, attacker, target, isPlayer, transformLevel, dmg);
      return null as any;
    }

    // Spirit Bomb gathers energy overhead; Ki recovery keeps both fists down.
    bs.playFighterAnimation(attacker, transformLevel, "genki");
    const release = bs.getSpriteAnimKey(attacker, transformLevel, "genki").replace(/_genki$/, "_genkirelease");

    // Create giant spirit bomb
    const bomb = bs.add
      .circle(attacker.x, attacker.y - 150, 10, 0x00ffff)
      .setDepth(15)
      .setAlpha(0.9);
    const bombGlow = bs.add
      .circle(attacker.x, attacker.y - 150, 15, 0xffffff)
      .setDepth(14)
      .setAlpha(0.5)
      .setBlendMode(Phaser.BlendModes.ADD);

    // Energy gathering particles
    const gatherEvent = bs.time.addEvent({
      delay: 30,
      callback: () => {
        if (!bs.scene.isActive()) return;
        for (let i = 0; i < 2; i++) {
          const angle = Math.random() * Math.PI * 2;
          const dist = 300 + Math.random() * 150;
          const px = bomb.x + Math.cos(angle) * dist;
          const py = bomb.y + Math.sin(angle) * dist;
          const p = bs.add
            .circle(px, py, 6, 0x00ffff)
            .setDepth(16)
            .setBlendMode(Phaser.BlendModes.ADD);
          bs.tweens.add({
            targets: p,
            x: bomb.x,
            y: bomb.y,
            duration: 400,
            ease: "Cubic.easeIn",
            onComplete: () => p.destroy(),
          });
        }
      },
      repeat: 40,
    });

    // Grow
    bs.tweens.add({
      targets: [bomb, bombGlow],
      scale: 35,
      duration: 1500,
      ease: "Sine.easeInOut",
      onComplete: () => {
        if (!bs.scene.isActive()) return;
        if (bs.anims.exists(release)) attacker.play(release);
        else bs.playFighterAnimation(attacker, transformLevel, "punch");

        // Throw
        bs.tweens.add({
          targets: [bomb, bombGlow],
          x: target.x,
          y: target.y + 120,
          duration: 700,
          ease: "Cubic.easeIn",
          onComplete: () => {
            if (!bs.scene.isActive()) return;

            bs.createImpactEffect(target.x, target.y + 120, 0x00ffff);
            bs.takeRangedDamage(!isPlayer, dmg);

            bs.tweens.add({
              targets: [bomb, bombGlow],
              alpha: 0,
              duration: 300,
              onComplete: () => {
                bomb.destroy();
                bombGlow.destroy();
                if (bs.scene.isActive()) {
                  bs.playFighterAnimation(attacker, transformLevel, "idle");
                  bs.onSpecialComplete(isPlayer);
                }
              },
            });
          },
        });
      },
    });

    return null as any;
  }

  performTransform(
    scene: Phaser.Scene,
    isPlayer: boolean,
    level: number,
  ): void {
    // transform handling logic specifically for Goku would go here if needed.
  }
}
