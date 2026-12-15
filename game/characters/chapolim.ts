import Phaser from "phaser";
import { getAttackSocket } from "../sprites/CombatPoses";
import { setFighterIllustrationPose } from "../sprites/FighterIllustration";
import { Fighter } from "./base/Fighter";
import { AttackParams, AttackResult } from "./base/FighterTypes";

export class ChapolimFighter extends Fighter {
  readonly key = "chapolim";
  readonly specialName = "CHIPOTE CHILLÓN";
  readonly superName = "MEGA MARRETA";
  readonly specialColor = 0xff0000;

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
    const startX = attacker ? attacker.x : isPlayer ? bs.player.x : bs.enemy.x;
    const startY = attacker ? attacker.y : isPlayer ? bs.player.y : bs.enemy.y;
    const transLevel = transformLevel;

    if (attackType === "melee") {
      bs.playPlantedMelee(isPlayer, transformLevel, params.comboCount);
    } else {
      bs.playFighterAnimation(attacker, transLevel, "punch");
      bs.time.delayedCall(100, () => {
        if (!bs.scene.isActive()) return;
        if (bs.soundManager) bs.soundManager.playBeamFire();

        const hand = bs.getHandPosition(isPlayer);
        const heart = bs.add
          .text(hand.x, hand.y, "CH", {
            color: "#ffff00",
            fontSize: "16px",
            fontStyle: "bold",
          })
          .setOrigin(0.5)
          .setDepth(5);

        bs.tweens.add({
          targets: heart,
          x: target.x,
          duration: 200,
          onComplete: () => {
            heart.destroy();
            if (!bs.scene.isActive()) return;
            bs.createImpactEffect(target.x, target.y + 120, 0xffff00);
            bs.takeRangedDamage(
              !isPlayer,
              Math.floor(
                (isComboFinisher ? 15 : 8) * bs.getDamageMultiplier(transLevel),
              ),
            );
          },
        });

        bs.time.delayedCall(300, () => {
          if (!bs.scene.isActive()) return;
          bs.playFighterAnimation(attacker, transLevel, "idle");
          bs.setActionState(isPlayer, false);
        });
      });
    }

    return null as any;
  }

  private makeMallet(scene: AttackParams["scene"], name: string, withHandle = true) {
    const g = scene.add.graphics().setDepth(15).setName(name);
    if (withHandle) {
      g.fillStyle(0x67251b).fillRoundedRect(-5, 5, 10, 48, 3);
      g.fillStyle(0xf5bc53).fillRoundedRect(-3, 8, 6, 42, 2);
    }
    g.fillStyle(0x671d28).fillRoundedRect(-26, -16, 52, 32, 7);
    g.fillStyle(0xdf343a).fillRoundedRect(-23, -13, 46, 26, 5);
    g.fillStyle(0xff6357).fillRoundedRect(-20, -10, 40, 7, 3);
    g.fillStyle(0xe6a52e).fillRect(-7, -15, 14, 30);
    g.fillStyle(0xffdf62).fillRect(-5, -13, 10, 18);
    g.fillStyle(0x9f2631).fillRoundedRect(-29, -12, 7, 24, 3)
      .fillRoundedRect(22, -12, 7, 24, 3);
    return g;
  }

  performSpecial(params: AttackParams): AttackResult {
    const { scene, attacker, defender: target, isPlayer, transformLevel } = params;
    const bs = scene as any;
    const mallet = this.makeMallet(scene, "chapolim-chipote").setScale(.73);
    const facing = attacker.flipX ? -1 : 1;
    const valid = () => scene.scene.isActive() && !bs.isBattleOver && attacker.active && target.active;
    const contact = () => {
      const p = target.getWorldTransformMatrix().transformPoint(
        target.width / 2 - target.displayOriginX,
        target.height * .59 - target.displayOriginY,
      );
      return { x: p.x - facing * 13, y: p.y };
    };
    const pose = (name: string) => setFighterIllustrationPose(attacker, "throw-" + name);
    const gripHead = (uv: readonly [number, number], angle: number) => {
      const hand = getAttackSocket(attacker, uv);
      const grip = 40 * mallet.scaleX;
      return { x: hand.x + grip * Math.sin(angle), y: hand.y - grip * Math.cos(angle) };
    };
    const hold = (name: string, uv: readonly [number, number], angle: number) => {
      pose(name);
      const pt = gripHead(uv, angle);
      mallet.setPosition(pt.x, pt.y).setRotation(angle);
      return pt;
    };
    const cleanup = () => {
      mallet.destroy();
      setFighterIllustrationPose(attacker);
      if (scene.scene.isActive() && !bs.isBattleOver) bs.onSpecialComplete(isPlayer);
    };
    const launch = (start: { x: number; y: number }) => {
      const flight = { p: 0 };
      scene.tweens.add({
        targets: flight, p: 1, duration: 460, ease: "Sine.easeInOut",
        onUpdate: () => {
          if (!valid()) return;
          const dst = contact();
          mallet.setPosition(Phaser.Math.Linear(start.x, dst.x, flight.p),
            Phaser.Math.Linear(start.y, dst.y, flight.p) - Math.sin(Math.PI * flight.p) * 22);
          mallet.setRotation(facing * (.42 + flight.p * (4 * Math.PI - .42)));
          if (flight.p > .12) pose("follow");
        },
        onComplete: () => {
          if (!valid()) { cleanup(); return; }
          const hit = contact();
          mallet.setPosition(hit.x, hit.y);
          bs.createImpactEffect(hit.x, hit.y, 0xffd655, "melee");
          bs.soundManager?.playPunchImpact(false);
          bs.takeDamage(!isPlayer, Math.floor(40 * bs.getDamageMultiplier(transformLevel)));

          const progress = { t: 0 };
          pose("reach");
          scene.tweens.add({
            targets: progress, t: 1, duration: 235, ease: "Linear",
            onUpdate: () => {
              if (!scene.scene.isActive() || !attacker.active) return;
              const t = progress.t, mix = Phaser.Math.Easing.Sine.InOut(t);
              const settle = Phaser.Math.Easing.Sine.InOut(Phaser.Math.Clamp((t - .72) / .28, 0, 1));
              const angle = -facing * (Math.PI * 2 * mix + .25 * settle);
              if (settle > .5) pose("catch");
              const socket = [Phaser.Math.Linear(109, 103, settle),
                Phaser.Math.Linear(94, 90, settle)] as const;
              const dst = gripHead(socket, -.25 * facing);
              mallet.setPosition(Phaser.Math.Linear(hit.x, dst.x, mix),
                Phaser.Math.Linear(hit.y, dst.y, mix) - Math.sin(Math.PI * mix) * 12);
              mallet.setRotation(angle);
            },
            onComplete: () => {
              if (!valid()) { cleanup(); return; }
              hold("catch", [103, 90], -.25 * facing);
              scene.time.delayedCall(60, () => {
                if (valid()) hold("gather", [102, 95], -.12 * facing);
              });
              scene.time.delayedCall(105, cleanup);
            },
          });
        },
      });
    };
    hold("load", [74, 82], -1.15 * facing);
    scene.time.delayedCall(100, () => {
      if (!valid()) { cleanup(); return; }
      hold("cock", [81, 75], -.85 * facing);
      scene.time.delayedCall(145, () => {
        if (!valid()) { cleanup(); return; }
        hold("lift", [94, 74], -.25 * facing);
        scene.time.delayedCall(62, () => {
          if (!valid()) { cleanup(); return; }
          launch(hold("release", [110, 83], .42 * facing));
        });
      });
    });
    return null as any;
  }

  performSuper(params: AttackParams): AttackResult {
    const { scene, attacker, defender: target, isPlayer, transformLevel } = params;
    const bs = scene as any;
    const giant = this.makeMallet(scene, "chapolim-mega-marreta", false);
    const shaft = scene.add.graphics().setDepth(attacker.depth - .01);
    const valid = () => scene.scene.isActive() && !bs.isBattleOver && attacker.active && target.active;
    const startX = attacker.x;
    const targetPoint = () => target.getWorldTransformMatrix().transformPoint(
      target.width / 2 - target.displayOriginX,
      target.height * .57 - target.displayOriginY,
    );
    let facing = attacker.flipX ? -1 : 1;
    const size = 3.8;
    const rad = (degrees: number) => degrees * Math.PI / 180;
    const pose = (i: number) => {
      const t = i / 15;
      setFighterIllustrationPose(attacker, "mega-" + i);
      return getAttackSocket(attacker, [88 + 19*t, 79 + 19*t]);
    };
    const draw = (i: number, angle: number, length: number, scale: number, alpha = 1) => {
      const grip = pose(i);
      const dx = facing * Math.cos(angle), dy = Math.sin(angle);
      const x = grip.x + dx*length, y = grip.y + dy*length;
      const tailX = grip.x - dx*(23+5*scale), tailY = grip.y - dy*(23+5*scale);
      const inHead = length - 8*scale;
      shaft.clear().lineStyle(7+3*scale, 0x63251f, alpha)
        .lineBetween(tailX, tailY, grip.x+dx*inHead, grip.y+dy*inHead)
        .lineStyle(4+1.4*scale, 0xe5aa56, alpha)
        .lineBetween(tailX, tailY, grip.x+dx*inHead, grip.y+dy*inHead);
      const world = Math.atan2(dy, dx);
      giant.setPosition(x,y).setRotation(world+Math.PI/2).setScale(scale).setAlpha(alpha);
    };
    const aim = () => {
      const hit = targetPoint();
      // First estimate the swing's endpoint, then use that cel's actual pivot.
      let i = 14;
      let grip = pose(i);
      let angle = 0;
      for (let n=0; n<2; n++) {
        angle = Math.atan2(hit.y-grip.y, Math.max(1, (hit.x-grip.x)*facing));
        i = Math.round(Phaser.Math.Clamp((angle-rad(-143))/rad(163),0,1)*15);
        grip = pose(i);
      }
      const length = Math.max(37, Math.hypot(hit.x-grip.x, hit.y-grip.y)-13*size);
      return { i, angle, length, hit };
    };
    const cleanup = () => {
      giant.destroy();
      shaft.destroy();
      setFighterIllustrationPose(attacker);
      if (scene.scene.isActive() && !bs.isBattleOver) bs.onSpecialComplete(isPlayer);
    };
    // Raise a real two-handed prop. Outside its natural reach he closes the
    // distance visibly before swinging, then returns to his original spot.
    const lift = { p: 0 };
    draw(0, rad(-143), 72, .38, 0);
    scene.tweens.add({
      targets: lift, p: 1, duration: 550, ease: "Sine.easeInOut",
      onUpdate: () => {
        if (!valid()) return;
        const gap = Math.abs(target.x - startX);
        if (gap > 300) attacker.x = Phaser.Math.Clamp(startX + facing*(gap-300)*lift.p, 66, 1934);
        const i = Math.round(lift.p * 3);
        draw(i, rad(-143+163*i/15), Phaser.Math.Linear(72, 137, lift.p),
          Phaser.Math.Linear(.38, size, lift.p), Math.min(1, lift.p*5));
      },
      onComplete: () => {
        if (!valid()) { cleanup(); return; }
        facing = attacker.x > target.x ? -1 : 1;
        attacker.setFlipX(facing < 0);
        const sweep = { p: 0 };
        scene.tweens.add({
          targets: sweep, p: 1, duration: 365, ease: "Cubic.easeIn",
          onUpdate: () => {
            if (!valid()) return;
            const end = aim();
            const i = Math.round(Phaser.Math.Linear(3, end.i, sweep.p));
            draw(i, Phaser.Math.Linear(rad(-143+163*3/15), end.angle, sweep.p),
              Phaser.Math.Linear(137,end.length,sweep.p),size);
          },
          onComplete: () => {
            if (!valid()) { cleanup(); return; }
            const end = aim();
            draw(end.i, end.angle, end.length, size);
            bs.createImpactEffect(end.hit.x, end.hit.y, 0xffbb48, "melee");
            bs.soundManager?.playPunchImpact(true);
            bs.takeRangedDamage(!isPlayer, Math.floor(110*bs.getDamageMultiplier(transformLevel)));
            const recovery = { p: 0 }, impactX = attacker.x;
            scene.tweens.add({
              targets: recovery, p: 1, duration: 470, ease: "Sine.easeInOut",
              onUpdate: () => {
                if (!scene.scene.isActive() || !attacker.active) return;
                const p = recovery.p;
                if (p > .3) attacker.x = Phaser.Math.Linear(impactX,startX,(p-.3)/.7);
                draw(end.i,end.angle, end.length, size, 1-Phaser.Math.Clamp((p-.2)/.48,0,1));
              },
              onComplete: cleanup,
            });
          },
        });
      },
    });
    return null as any;
  }
}
