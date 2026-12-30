import { getAttackDirection, getAttackSocket } from "../sprites/CombatPoses";
import { ROSTER_LANDMARKS } from "../sprites/RosterCombatPolish";
import { spriteAngleForDirection } from "../utils/AerialProjectile";
import Phaser from "phaser";
import { Fighter } from "./base/Fighter";
import { AttackParams, AttackResult } from "./base/FighterTypes";

export class SaitamaFighter extends Fighter {
  readonly key = "saitama";
  readonly specialName = "SERIOUS PUNCH";
  readonly superName = "SUPREME HEADBUTT";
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
      // Saitama Ki: Pure physical punch wind pressure (no fake KI aura)
      bs.playFighterAnimation(attacker, transLevel, "punch");
      const dir = getAttackDirection(attacker);
      const dmg = Math.floor((isComboFinisher ? 15 : 20) * bs.getDamageMultiplier(transLevel));

      bs.tweens.add({
        targets: attacker,
        x: attacker.x + dir * 20,
        duration: 50,
        yoyo: true,
      });

      bs.time.delayedCall(50, () => {
        if (!bs.scene.isActive() || !attacker.active || !target.active) return;
        if (bs.soundManager) bs.soundManager.playBeamFire();

        const hand = bs.getHandPosition(isPlayer);
        const blastsCount = isComboFinisher ? 5 : 1;

        bs.cameras.main.shake(150, 0.02);

        for (let i = 0; i < blastsCount; i++) {
          bs.time.delayedCall(i * 80, () => {
            if (!bs.scene.isActive() || !attacker.active || !target.active) return;
            if (i > 0 && bs.cache.audio.exists("sfx_attack")) {
              if (bs.soundManager) bs.soundManager.playPunchImpact(true);
            }

            const waveY = hand.y + Phaser.Math.Between(-20, 20);
            const blast = bs.add.ellipse(hand.x, waveY, 40, 60, 0xffffff, 0.7).setDepth(5);
            const core = bs.add.ellipse(hand.x, waveY, 20, 30, 0xffffff, 1).setDepth(6);
            const lineOffsets: number[] = [];
            const lines: Phaser.GameObjects.Rectangle[] = [];
            for (let j = 0; j < 3; j++) {
              const ly = Phaser.Math.Between(-30, 30);
              lineOffsets.push(ly);
              lines.push(
                bs.add.rectangle(hand.x, waveY + ly, Phaser.Math.Between(40, 80), Phaser.Math.Between(2, 6), 0xffffff, 0.5).setDepth(5),
              );
            }
            const maxScale = i === blastsCount - 1 ? 4.2 : 2.6;

            const traj = bs.effects?.launchFreeProjectile({
              isPlayer,
              attacker,
              target,
              origin: { x: hand.x, y: waveY },
              direction: dir,
              maxDistance: 1050,
              radius: 36,
              damage: dmg,
              duration: 240,
              ease: "Power2",
              pierce: true,
              moveTag: "saitama_wind_pressure_ki",
              impactColor: 0xffffff,
              createVisual: (t) => {
                const ang = spriteAngleForDirection(t.dx, t.dy, dir < 0);
                blast.setRotation(ang);
                core.setRotation(ang);
                lines.forEach((l) => l.setRotation(ang));
                return [blast, core, ...lines];
              },
              onStep: (x, y, progress, t) => {
                const s = 1 + (maxScale - 1) * progress;
                const a = 1 - progress;
                blast.setPosition(x, y).setScale(s).setAlpha(0.7 * a);
                core.setPosition(x, y).setScale(s).setAlpha(a);
                lines.forEach((l, idx) => {
                  const nx = -t.dy * lineOffsets[idx];
                  const ny = t.dx * lineOffsets[idx];
                  l.setPosition(x + nx, y + ny).setScale(s).setAlpha(0.5 * a);
                });
              },
              onHit: () => {
                bs.cameras.main.shake(100, 0.03);
              },
            });
            if (!traj) {
              blast.destroy();
              core.destroy();
              lines.forEach((l) => l.destroy());
            }
          });
        }

        bs.time.delayedCall(200 + blastsCount * 80, () => {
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
    const startX = attacker.x;

    // specialSeriousPunch
    const dmg = Math.floor(110 * bs.getDamageMultiplier(transLevel));
    const targetStartX = target.x;

    // Slow dramatic walk
    bs.playFighterAnimation(attacker, transLevel, "walk");

    // Manga-style speed lines in the background
    const speedLines = bs.add.graphics();
    const cx = 480;
    const cy = 270;
    speedLines.lineStyle(2, 0xffffff, 0.4);
    for (let i = 0; i < 60; i++) {
      const angle = (Phaser.Math.Between(0, 360) * Math.PI) / 180;
      const r1 = Phaser.Math.Between(150, 400);
      const r2 = 600;
      speedLines.beginPath();
      speedLines.moveTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
      speedLines.lineTo(cx + Math.cos(angle) * r2, cy + Math.sin(angle) * r2);
      speedLines.strokePath();
    }
    speedLines.setDepth(0);
    bs.tweens.add({
      targets: speedLines,
      angle: 10,
      duration: 1200,
      alpha: 0.8,
    });

    bs.tweens.add({
      targets: attacker,
      x: target.x + (attacker.x < target.x ? -120 : 120),
      duration: 1200,
      ease: "Power1.easeInOut",
      onComplete: () => {
        if (!bs.scene.isActive()) return;

        bs.playFighterAnimation(attacker, transLevel, "idle");

        // Everything goes quiet for a second...
        bs.time.delayedCall(300, () => {
          if (!bs.scene.isActive()) return;

          bs.playFighterAnimation(attacker, transLevel, "punch");

          bs.time.delayedCall(100, () => {
            if (!bs.scene.isActive()) return;

            if (bs.soundManager) bs.soundManager.playExplosion(true);

            // ATMOSPHERIC SPLIT (Iconic)
            const splitLine = bs.add
              .rectangle(480, target.y + 120, 960, 10, 0xffffff)
              .setDepth(30)
              .setAlpha(1);
            bs.tweens.add({
              targets: splitLine,
              scaleY: 200,
              alpha: 0,
              duration: 800,
              onComplete: () => {
                splitLine.destroy();
                speedLines.destroy();
              },
            });

            // Particles flying away from impact
            for (let i = 0; i < 40; i++) {
              const p = bs.add
                .rectangle(
                  target.x,
                  target.y + 120,
                  Phaser.Math.Between(4, 10),
                  Phaser.Math.Between(4, 10),
                  Math.random() > 0.5 ? 0xffffff : 0xffaa00,
                )
                .setDepth(20);
              bs.tweens.add({
                targets: p,
                x:
                  p.x +
                  (attacker.x < target.x ? 600 : -600) +
                  Phaser.Math.Between(-150, 150),
                y: p.y + Phaser.Math.Between(-400, 400),
                angle: Phaser.Math.Between(0, 360),
                alpha: 0,
                duration: 1200,
                onComplete: () => p.destroy(),
              });
            }

            bs.takeDamage(!isPlayer, dmg);
            bs.createImpactEffect(target.x, target.y + 120, 0xffffff, "beam");

            // Horizontal knockback that flies off screen briefly, then bounces back
            bs.tweens.add({
              targets: target,
              x: target.x + (attacker.x < target.x ? 600 : -600),
              angle: isPlayer ? 45 : -45,
              alpha: 0,
              duration: 300,
              ease: "Expo.easeOut",
              onComplete: () => {
                bs.time.delayedCall(200, () => {
                  if (!bs.scene.isActive() || !target.active) return;
                  target.setX(Phaser.Math.Clamp(targetStartX + (attacker.flipX ? -190 : 190), 66, 1934));
                  bs.tweens.add({
                    targets: target,
                    x: targetStartX,
                    angle: 0,
                    alpha: 1,
                    duration: 400,
                    ease: "Bounce.easeOut",
                  });
                });
              },
            });

            bs.time.delayedCall(800, () => {
              if (!bs.scene.isActive()) return;
              bs.tweens.add({
                targets: attacker,
                x: startX,
                duration: 300,
                onComplete: () => bs.onSpecialComplete(isPlayer),
              });
            });
          });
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
    const startX = attacker.x;
    const startY = attacker.y;
    const transLevel = transformLevel;
    const targetStartX = target.x;
    const targetStartY = target.y;
    const facing = attacker.flipX ? -1 : 1;
    const head = () => getAttackSocket(attacker, ROSTER_LANDMARKS.saitama.head);

    // specialSupremeHeadbutt
    const dmg = Math.floor(130 * bs.getDamageMultiplier(transLevel));

    const anchor = head();
    // Preparation: Wind gathering effect
    for (let i = 0; i < 15; i++) {
      const p = bs.add
        .circle(
          anchor.x + Phaser.Math.Between(-60, 60),
          anchor.y + Phaser.Math.Between(-60, 60),
          Phaser.Math.Between(2, 4),
          0xffffff,
          0.8,
        )
        .setDepth(15);
      bs.tweens.add({
        targets: p,
        x: anchor.x - facing * 60,
        y: anchor.y,
        alpha: 0,
        scale: 0.2,
        duration: 600,
        onComplete: () => p.destroy(),
      });
    }

    bs.tweens.add({
      targets: attacker,
      x: Phaser.Math.Clamp(startX - facing * 60, 66, 1934),
      duration: 500,
      ease: "Cubic.easeOut",
      onComplete: () => {
        if (!bs.scene.isActive()) return;

        // Head glint
        const point = head();
        const glow = bs.add.circle(point.x, point.y, 12, 0xffffff, 1).setDepth(20);
        bs.tweens.add({ targets: glow, scale: 6, alpha: 0, duration: 200 });

        if (bs.soundManager) bs.soundManager.playPunchImpact(true);

        // The lunge has a forward pose instead of sliding with both feet down.
        bs.playFighterAnimation(attacker, transLevel, "dash");
        bs.tweens.add({
          targets: attacker,
          x: Phaser.Math.Clamp(target.x - facing * 30, 66, 1934),
          onUpdate: () => { const spot = head(); glow.setPosition(spot.x, spot.y); },
          duration: 60,
          ease: "Linear",
          onComplete: () => {
            if (!bs.scene.isActive()) return;

            glow.destroy();

            bs.createImpactEffect(target.x, target.y + 120, 0xffffff, "beam");
            bs.takeDamage(!isPlayer, dmg);

            // PHYSICS-BASED KNOCKBACK (Intense)
            bs.tweens.add({
              targets: target,
              x: Phaser.Math.Clamp(target.x + facing * 400, 66, 1934),
              y: target.y - 100,
              angle: facing * 20,
              duration: 500,
              ease: "Expo.easeOut",
              onComplete: () => {
                if (!bs.scene.isActive() || !target.active) return;
                bs.tweens.add({
                  targets: target,
                  x: targetStartX,
                  y: targetStartY,
                  angle: 0,
                  duration: 400,
                  ease: "Bounce.easeOut",
                });
              },
            });

            // Afterimage return
            bs.time.delayedCall(500, () => {
              if (!bs.scene.isActive()) return;
              bs.tweens.add({
                targets: attacker,
                x: startX,
                y: startY,
                duration: 200,
                ease: "Power2",
                onComplete: () => bs.onSpecialComplete(isPlayer),
              });
            });
          },
        });
      },
    });

    return null as any;
  }
}
