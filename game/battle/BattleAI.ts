import { strikeProperties, usesPlantedCombat } from "../sprites/PlantedCombat";
import { maxTransformLevel, specialKiCost } from "../utils/FighterRules";
import { supportsAerialSpecial } from "../utils/AerialSpecialCatalog";
export class BattleAI {
  scene: any;
  aiMovementTimer?: Phaser.Time.TimerEvent;

  private guardTimer?: Phaser.Time.TimerEvent;

  constructor(scene: any) {
    this.scene = scene;
  }

  startAILoop() {
    const s = this.scene;

    // Do not start AI loops if in training mode
    if (s.gameState.gameMode === "training") return;

    const diff = s.gameState.difficulty; // 0: Easy, 1: Normal, 2: Hard
    let delay = 1500;
    if (diff === 0) delay = 2000;
    else if (diff === 1) delay = 1200;
    else if (diff === 2) delay = 700; // Much faster on Hard

    s.turnTimer = s.time.addEvent({
      delay: delay,
      loop: true,
      callback: () => this.enemyDecide(),
    });

    // AI Movement Loop
    this.aiMovementTimer = s.time.addEvent({
      delay: 300,
      loop: true,
      callback: () => {
        if (s.isBattleOver || !s.scene.isActive()) return;
        if (s.isDioActionLocked(false) || s.time.now < s.p2StunnedUntil) {
          s.aiMoveDir = 0;
          return;
        }
        if (s.p2ActionActive || s.enemyDefending) {
          s.aiMoveDir = 0;
          return;
        }

        const dist = Math.abs(s.enemy.x - s.player.x);
        const isLeftOfPlayer = s.enemy.x < s.player.x;

        let targetDir = 0; // -1 for Left, 1 for Right, 0 for stop

        // Dynamic behavior based on state
        if (s.enemyKi < 30) {
          // Needs Ki. If too close, retreat! If far enough, stay and charge.
          if (dist < 400) {
            targetDir = isLeftOfPlayer ? -1 : 1; // back away
          } else {
            targetDir = 0; // stop and charge
          }
        } else {
          // Has Ki, ready to attack. If far, approach!
          if (dist > 300) {
            targetDir = isLeftOfPlayer ? 1 : -1; // approach
          } else if (this.meleeInRange(dist, 150)) {
            // very close, jitter a bit
            targetDir = Math.random() < 0.3 ? (isLeftOfPlayer ? -1 : 1) : 0;
          } else {
            // sweet spot for attack, stay still or approach
            targetDir = Math.random() < 0.6 ? (isLeftOfPlayer ? 1 : -1) : 0;
          }
        }

        // Prevent corner trapping
        if (s.enemy.x <= 150) targetDir = 1;
        if (s.enemy.x >= 1850) targetDir = -1;

        s.aiMoveDir = targetDir;
      },
    });
  }

  enemyDecide() {
    const s = this.scene;
    if (s.isBattleOver || s.p2ActionActive || !s.scene.isActive()) return;
    if (s.isDioActionLocked(false) || s.time.now < s.p2StunnedUntil) return; // AI is stunned from Guard Break!
    if (s.canAiUseDioFollowup?.()) {
      this.specialOrBasic(false, Math.abs(s.enemy.x - s.player.x));
      return;
    }

    const r = Math.random();
    const playerHpPct = s.playerHp / s.playerData.maxHp;
    const enemyHpPct = s.enemyHp / s.enemyData.maxHp;
    const dist = Math.abs(s.player.x - s.enemy.x);

    // TACTICAL PUNISH: If Player's Guard is broken, capitalize immediately with a Charged/Special attack!
    if (s.time.now < s.p1StunnedUntil) {
      if (s.enemyKi >= 80) {
        this.specialOrBasic(true, dist); // Devastating Super Punish!
        return;
      } else if (s.enemyKi >= 40) {
        this.specialOrBasic(false, dist); // Special Attack Punish!
        return;
      } else {
        s.performAttack(false, this.meleeInRange(dist, 200) ? "melee" : "ki");
        return;
      }
    }

    // SMARTER AI: Check player state
    const playerIsAttacking = s.p1ActionActive;

    // 1. Reactive Guard: If player is attacking and close, chance to block
    if (playerIsAttacking && dist < 300 && r < 0.7) {
      this.guard(800, 0.4, 1.1);
      return;
    }

    // 2. Transform if available and have enough Ki
    if (
      s.enemyKi >= 100 &&
      s.enemyTransformLevel < maxTransformLevel(s.enemyData) &&
      s.enemyData.transformAvailable
    ) {
      s.performTransform(false);
      return;
    }

    // 2. If player is low on HP, prioritize finishing them off
    if (playerHpPct <= 0.3) {
      if (s.enemyKi >= 80 && r < 0.8) {
        this.specialOrBasic(true, dist);
      } else if (s.enemyKi >= 40 && r < 0.7) {
        this.specialOrBasic(false, dist);
      } else if (r < 0.6) {
        s.performAttack(false, Math.random() > 0.5 && this.meleeInRange(dist, Infinity) ? "melee" : "ki");
      } else {
        s.performCharge(false);
      }
      return;
    }

    // 3. If enemy is low on HP, play aggressively with specials or charge to get them
    if (enemyHpPct <= 0.4) {
      if (s.enemyKi >= 80) {
        this.specialOrBasic(true, dist);
      } else if (s.enemyKi >= 40 && r < 0.6) {
        this.specialOrBasic(false, dist);
      } else if (s.enemyKi < 40 && r < 0.8) {
        s.performCharge(false);
      } else {
        s.performAttack(false, Math.random() > 0.5 && this.meleeInRange(dist, Infinity) ? "melee" : "ki");
      }
      return;
    }

    // 4. If player has high Ki, try to interrupt them or defend
    if (s.playerKi >= 80) {
      if (r < 0.4) {
        // Defend for 1.2 seconds against potential super
        this.guard(1200, 0.6, 1.2);
        return;
      } else if (s.enemyKi >= 40 && r < 0.6) {
        this.specialOrBasic(false, dist);
        return;
      } else if (r < 0.8) {
        s.performAttack(false, this.meleeInRange(dist, 200) ? "melee" : "ki");
        return;
      } else {
        s.performCharge(false);
        return;
      }
    }

    // 5. Standard tactical decisions based on Ki and Distance
    if (s.enemyKi >= 80) {
      // High Ki: Favor Super or Strategic Attack
      if (r < 0.5) {
        if (dist < 400 || r < 0.3) this.specialOrBasic(true, dist);
        else s.performCharge(false);
      } else if (r < 0.8) this.specialOrBasic(false, dist);
      else s.performAttack(false, this.meleeInRange(dist) ? "melee" : "ki");
    } else if (s.enemyKi >= 40) {
      // Medium Ki: Mix of Special, Attack, and Charge
      if (r < 0.4) this.specialOrBasic(false, dist);
      else if (r < 0.7) s.performAttack(false, this.meleeInRange(dist) ? "melee" : "ki");
      else s.performCharge(false);
    } else {
      // Low Ki: Favor Charging or distancing
      if (r < 0.7) s.performCharge(false);
      else s.performAttack(false, this.meleeInRange(dist) ? "melee" : "ki");
    }
  }

  // The KI bands above choose the tactic. A near-full meter can still be
  // short of the actual cost; spend this decision on one legal basic attack.
  private specialOrBasic(isSuper: boolean, distance: number) {
    const s = this.scene;
    const aerialBlocked = !!s.isP2Jumping && !supportsAerialSpecial(s.enemyData?.key, isSuper, s.enemyTransformLevel ?? 0);
    if (!aerialBlocked && s.enemyKi >= specialKiCost(isSuper)) s.performSpecial(false, isSuper);
    else s.performAttack(false, this.meleeInRange(distance) ? "melee" : "ki");
  }

  private meleeInRange(distance: number, normalReach = 150) {
    const { enemyData, enemy, player } = this.scene;
    const key = enemyData?.key;
    if (!key || !usesPlantedCombat(key)) return distance < normalReach;
    const form = key + (this.scene.enemyTransformLevel === 1 ? "_ssj" : this.scene.enemyTransformLevel === 2 ? "_ui" : "");
    const minimum = Math.min(...([0,1,2] as const).map(i => strikeProperties(form, i, enemy?.scaleX).reach));
    return distance <= minimum && Math.abs((enemy?.y ?? 0) - (player?.y ?? 0)) <= 68;
  }

  private guard(duration: number, alpha: number, scale: number) {
    const s = this.scene;
    this.guardTimer?.remove();
    s.enemyDefending = true;
    s.p2Aura.setVisible(true).setAlpha(alpha).setScale(scale);
    if (s.raiseGuard) {
      s.raiseGuard(false);
    } else {
      const anim = s.getAnimKey(s.enemyData.key, s.enemyTransformLevel, "defend");
      if (s.enemy.anims.currentAnim?.key !== anim) s.enemy.play(anim);
    }
    this.guardTimer = s.time.delayedCall(duration, () => {
      this.guardTimer = undefined;
      if (s.scene.isActive()) {
        s.releaseGuard?.(false);
        s.enemyDefending = false;
        s.p2Aura.setVisible(false);
      }
    });
  }

  public destroy() {
    this.guardTimer?.remove();
    this.guardTimer = undefined;
    if (this.aiMovementTimer) {
      this.aiMovementTimer.remove();
      this.aiMovementTimer = undefined;
    }
    if (this.scene && this.scene.turnTimer) {
      this.scene.turnTimer.remove();
      this.scene.turnTimer = undefined;
    }
  }
}
