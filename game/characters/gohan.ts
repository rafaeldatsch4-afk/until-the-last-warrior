import { getAttackDirection } from "../sprites/CombatPoses";
import Phaser from "phaser";
import { Fighter } from "./base/Fighter";
import { AttackParams, AttackResult } from "./base/FighterTypes";

export class GohanFighter extends Fighter {
  readonly key = "gohan";
  readonly specialName = "MASENKO";
  readonly superName = "FATHER-SON KAMEHAMEHA";
  readonly specialColor = 0xffff00;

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
      // Gohan Ki: Quick Masenko blast
      bs.playFighterAnimation(attacker, transformLevel, "punch");
      const dir = getAttackDirection(attacker);
      const dmg = Math.floor((isComboFinisher ? 18 : 10) * bs.getDamageMultiplier(transformLevel));
      bs.time.delayedCall(100, () => {
        if (!bs.scene.isActive() || !attacker.active || !target.active) return;
        if (bs.soundManager) bs.soundManager.playBeamFire();

        const hand = bs.getHandPosition(isPlayer);
        const blast = bs.add.circle(hand.x, hand.y, 12, 0xffff00).setDepth(5);
        const core = bs.add.circle(blast.x, blast.y, 6, 0xffffff).setDepth(6);

        const traj = bs.effects?.launchFreeProjectile({
          isPlayer,
          attacker,
          target,
          origin: hand,
          direction: dir,
          maxDistance: 980,
          radius: 16,
          damage: dmg,
          duration: 185,
          moveTag: "gohan_ki",
          impactColor: 0xffff00,
          createVisual: () => [blast, core],
          onStep: (x, y) => {
            blast.setPosition(x, y);
            core.setPosition(x, y);
          },
        });
        if (!traj) {
          blast.destroy();
          core.destroy();
        }

        bs.time.delayedCall(250, () => {
          if (!bs.scene.isActive()) return;
          bs.finishKiRecovery(isPlayer, transformLevel);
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

    bs.specialBeam(isPlayer, false, 0xffff00, true, false, "masenko");

    return null as any;
  }

  performSuper(params: AttackParams): AttackResult {
    const { scene, attacker, defender: target, isPlayer, transformLevel } = params;
    const bs = scene as any;
    const damage = Math.floor(115 * bs.getDamageMultiplier(transformLevel));
    const direction = getAttackDirection(attacker);
    const ghost = bs.add.sprite(attacker.x - 40 * direction,
      attacker.y - 55, "goku_ssj", "0")
      .setOrigin(.5).setAlpha(.12).setScale(3.35).setDepth(.9).setFlipX(direction < 0);
    if (bs.anims.exists("goku_ssj_castrelease")) {
      const frames = bs.anims.get("goku_ssj_castrelease").frames;
      ghost.play({key:"goku_ssj_castrelease", startFrame:frames.length - 1});
    }
    const syncGhost = () => {
      if (!ghost.active || !attacker.active) return;
      ghost.setPosition(attacker.x - 40 * direction, attacker.y - 55);
      ghost.setRotation(attacker.rotation);
    };
    bs.events.on(Phaser.Scenes.Events.POST_UPDATE, syncGhost);
    bs.tweens.add({targets:ghost, alpha:.58, duration:160});
    bs.effects.playDrawnBeam({
      isPlayer, isSuper:true, fighter:"gohan", color:0x78d9ff, damage,
      halfHeight:51, extend:200, hold:330, fade:300, reach:120,
      onCleanup: () => {
        bs.events.off(Phaser.Scenes.Events.POST_UPDATE, syncGhost);
        if (!ghost.active || !bs.scene.isActive()) return;
        bs.tweens.add({targets:ghost, alpha:0, duration:100, onComplete:()=> ghost.destroy()});
      },
    });

    return null as any;
  }

  performTransform(
    scene: Phaser.Scene,
    isPlayer: boolean,
    level: number,
  ): void {
    // not yet extracted correctly
  }
}
