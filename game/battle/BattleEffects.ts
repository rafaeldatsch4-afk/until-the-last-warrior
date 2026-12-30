import { drawFighterIllustration } from "../sprites/FighterIllustration";
import { drawPowerBeam } from "./vfx/PowerArt";
import { getAttackDirection, getPowerOrigin } from "../sprites/CombatPoses";
import { SpecialEffects } from "./vfx/SpecialEffects";
import Phaser from "phaser";
import { triggerVibration } from "../utils/haptics";
import { arenaFighterEnvelope } from "./FighterFootprint";
import {
  beamSegmentIntersectsEnvelope,
  computeAerialBeamPitch,
  computeBeamTrajectory,
  type BeamTrajectory,
} from "../utils/AerialHitbox";
import {
  computeProjectileTrajectory,
  isFighterAirborneForAim,
  sweptCircleHitsEnvelope,
  type ProjectileTrajectory,
} from "../utils/AerialProjectile";
import { isAirborneState } from "../systems/AerialCombat";
import type BattleScene from "../scenes/BattleScene";

export interface DamageTextOptions {
  color?: string;
  stroke?: string;
  strokeThickness?: number;
  fontSize?: string;
  duration?: number;
  yOffset?: number;
  scaleStart?: number;
}

export interface ActiveBeamDebugInfo extends BeamTrajectory {
  hitApplied: boolean;
  impactX?: number;
  impactY?: number;
  moveTag?: string;
}

export interface ActiveProjectileDebugInfo extends ProjectileTrajectory {
  hitApplied: boolean;
  impactX?: number;
  impactY?: number;
  moveTag?: string;
}

export interface LaunchFreeProjectileOptions {
  isPlayer: boolean;
  attacker: Phaser.GameObjects.Sprite;
  target: Phaser.GameObjects.Sprite;
  origin: { x: number; y: number };
  direction: 1 | -1;
  maxDistance: number;
  radius: number;
  damage: number;
  speed?: number;
  duration?: number;
  ease?: string;
  pierce?: boolean;
  forcedHorizontal?: boolean;
  forcedPitchRad?: number;
  pitchOffsetRad?: number;
  bodyTilt?: boolean;
  moveTag?: string;
  impactColor?: number;
  impactType?: "melee" | "beam" | "block" | "super" | "clash";
  createVisual: (traj: ProjectileTrajectory) => Phaser.GameObjects.GameObject | Phaser.GameObjects.GameObject[];
  onStep?: (x: number, y: number, progress: number, traj: ProjectileTrajectory) => void;
  onHit?: (impactX: number, impactY: number, traj: ProjectileTrajectory, intercepted: boolean) => void;
  onMissOrEnd?: (endX: number, endY: number, traj: ProjectileTrajectory) => void;
  onDestroy?: () => void;
  onComplete?: (hit: boolean, traj: ProjectileTrajectory) => void;
  applyDamage?: boolean;
  damageMode?: "ranged" | "direct";
  skipImpactEffect?: boolean;
}

export interface FireInstantAerialRayOptions {
  isPlayer: boolean;
  attacker: Phaser.GameObjects.Sprite;
  target: Phaser.GameObjects.Sprite;
  origin: { x: number; y: number };
  direction: 1 | -1;
  halfHeight: number;
  damage: number;
  reach?: number;
  moveTag?: string;
  impactColor?: number;
  tiltHoldMs?: number;
  forcedPitchRad?: number;
  renderRay: (
    traj: BeamTrajectory,
    hit: { hit: boolean; impactX: number; impactY: number },
  ) => void;
  onHit?: (impactX: number, impactY: number, traj: BeamTrajectory, intercepted: boolean) => void;
  onMiss?: (endX: number, endY: number, traj: BeamTrajectory) => void;
  skipImpactEffect?: boolean;
  applyDamage?: boolean;
}

export class BattleEffects {
  public scene: BattleScene;
  public readonly specials: SpecialEffects;

  // Object Pools
  private circlePool!: Phaser.GameObjects.Group;
  private rectPool!: Phaser.GameObjects.Group;
  private textPool!: Phaser.GameObjects.Group;
  private graphicsPool!: Phaser.GameObjects.Group;

  // Active particle emitters registry for clean teardown
  private activeEmitters: Set<Phaser.GameObjects.Particles.ParticleEmitter> = new Set();
  private activeTweens: Set<Phaser.Tweens.Tween> = new Set();
  private activeBeams = new Set<() => void>();
  private activeBeamsBySide: [Set<() => void>, Set<() => void>] = [new Set(), new Set()];
  private activeProjectiles = new Set<() => void>();
  private activeProjectilesBySide: [Set<() => void>, Set<() => void>] = [new Set(), new Set()];
  public lastBeamBySide: [ActiveBeamDebugInfo | null, ActiveBeamDebugInfo | null] = [null, null];
  public lastProjectileBySide: [ActiveProjectileDebugInfo | null, ActiveProjectileDebugInfo | null] = [null, null];

  constructor(scene: BattleScene) {
    this.scene = scene;
    this.initPools();
    this.specials = new SpecialEffects(scene);
  }

  /**
   * Inicializa as pools de GameObjects do Phaser
   */
  private initPools() {
    this.circlePool = this.scene.add.group({
      classType: Phaser.GameObjects.Arc,
      maxSize: 64,
      runChildUpdate: false,
    });

    this.rectPool = this.scene.add.group({
      classType: Phaser.GameObjects.Rectangle,
      maxSize: 128,
      runChildUpdate: false,
    });

    this.textPool = this.scene.add.group({
      classType: Phaser.GameObjects.Text,
      maxSize: 32,
      runChildUpdate: false,
    });

    this.graphicsPool = this.scene.add.group({
      classType: Phaser.GameObjects.Graphics,
      maxSize: 16,
      runChildUpdate: false,
    });
  }

  // ==========================================
  // POOL BORROW & RECYCLE HELPERS
  // ==========================================

  public borrowCircle(x: number, y: number, radius: number, fillColor?: number, fillAlpha?: number): Phaser.GameObjects.Arc {
    let circle = this.circlePool.getFirstDead(false) as Phaser.GameObjects.Arc | null;
    if (!circle) {
      circle = this.scene.add.circle(x, y, radius, fillColor, fillAlpha);
      this.circlePool.add(circle);
    }
    this.scene.tweens.killTweensOf(circle);
    circle.setPosition(x, y)
      .setRadius(radius)
      .setScale(1)
      .setRotation(0)
      .setAlpha(fillAlpha !== undefined ? fillAlpha : 1)
      .setBlendMode(Phaser.BlendModes.NORMAL)
      .setStrokeStyle(0, 0, 0)
      .setActive(true)
      .setVisible(true);
    
    if (fillColor !== undefined) {
      circle.setFillStyle(fillColor, fillAlpha !== undefined ? fillAlpha : 1);
    }
    return circle;
  }

  public borrowRect(x: number, y: number, width: number, height: number, fillColor?: number, fillAlpha?: number): Phaser.GameObjects.Rectangle {
    let rect = this.rectPool.getFirstDead(false) as Phaser.GameObjects.Rectangle | null;
    if (!rect) {
      rect = this.scene.add.rectangle(x, y, width, height, fillColor, fillAlpha);
      this.rectPool.add(rect);
    }
    this.scene.tweens.killTweensOf(rect);
    rect.setPosition(x, y)
      .setSize(width, height)
      .setScale(1)
      .setRotation(0)
      .setOrigin(0.5, 0.5)
      .setAlpha(fillAlpha !== undefined ? fillAlpha : 1)
      .setBlendMode(Phaser.BlendModes.NORMAL)
      .setActive(true)
      .setVisible(true);

    if (fillColor !== undefined) {
      rect.setFillStyle(fillColor, fillAlpha !== undefined ? fillAlpha : 1);
    }
    return rect;
  }

  public borrowText(x: number, y: number, text: string, style?: Phaser.Types.GameObjects.Text.TextStyle): Phaser.GameObjects.Text {
    let textObj = this.textPool.getFirstDead(false) as Phaser.GameObjects.Text | null;
    if (!textObj) {
      textObj = this.scene.add.text(x, y, text, style);
      this.textPool.add(textObj);
    } else {
      textObj.setText(text);
      if (style) {
        textObj.setStyle(style);
      }
    }
    this.scene.tweens.killTweensOf(textObj);
    textObj.setPosition(x, y)
      .setScale(1)
      .setRotation(0)
      .setAlpha(1)
      .setOrigin(0.5, 0.5)
      .setActive(true)
      .setVisible(true);
    return textObj;
  }

  public borrowGraphics(x: number, y: number): Phaser.GameObjects.Graphics {
    let g = this.graphicsPool.getFirstDead(false) as Phaser.GameObjects.Graphics | null;
    if (!g) {
      g = this.scene.add.graphics({ x, y });
      this.graphicsPool.add(g);
    }
    this.scene.tweens.killTweensOf(g);
    g.setPosition(x, y)
      .clear()
      .setAlpha(1)
      .setScale(1)
      .setRotation(0)
      .setActive(true)
      .setVisible(true);
    return g;
  }

  public recycle(obj: Phaser.GameObjects.GameObject | null | undefined) {
    if (!obj) return;
    this.scene.tweens.killTweensOf(obj);
    if ('setActive' in obj && typeof (obj as any).setActive === 'function') {
      (obj as any).setActive(false).setVisible(false);
    }
  }

  private runManagedTween(config: Phaser.Types.Tweens.TweenBuilderConfig): Phaser.Tweens.Tween {
    const origComplete = config.onComplete;
    config.onComplete = (tween, targets, ...args) => {
      this.activeTweens.delete(tweenInstance);
      if (origComplete) {
        origComplete(tween, targets, ...args);
      }
    };
    const tweenInstance = this.scene.tweens.add(config);
    this.activeTweens.add(tweenInstance);
    return tweenInstance;
  }

  // ==========================================
  // SCREEN FLASH EFFECT
  // ==========================================

  // ==========================================
  // FLOATING DAMAGE & HIT TEXTS
  // ==========================================

  public showDamageText(
    x: number,
    y: number,
    content: string | number,
    isCritical: boolean = false,
    isBlock: boolean = false,
    options?: DamageTextOptions
  ) {
    if (!this.scene.scene.isActive()) return;

    const textStr = typeof content === "number"
      ? (content === 0 && isBlock ? "BLOQUEIO" : `-${content}`)
      : content;

    const color = options?.color || (isBlock ? "#3498db" : isCritical ? "#e74c3c" : "#ffffff");
    const stroke = options?.stroke || "#000000";
    const strokeThickness = options?.strokeThickness !== undefined ? options.strokeThickness : (isCritical ? 6 : 4);
    const fontSize = options?.fontSize || (isCritical ? "36px" : "28px");

    const jitterX = Phaser.Math.Between(-20, 20);
    const jitterY = Phaser.Math.Between(-10, 10);
    const posX = x + jitterX;
    const posY = y + jitterY;

    const textObj = this.borrowText(posX, posY, textStr, {
      fontFamily: "system-ui, -apple-system, 'Roboto', 'Arial Black', sans-serif",
      fontSize: fontSize,
      color: color,
      stroke: stroke,
      strokeThickness: strokeThickness,
      shadow: { color: "#000", blur: 4, offsetX: 2, offsetY: 2, fill: true },
      resolution: 2,
    });

    textObj.setDepth(100);

    const duration = options?.duration || (isCritical ? 1000 : 800);
    const yOffset = options?.yOffset !== undefined ? options.yOffset : (isCritical ? -100 : -60);
    const scaleStart = options?.scaleStart !== undefined ? options.scaleStart : (isCritical ? 1.5 : 1);

    textObj.setScale(scaleStart);

    this.runManagedTween({
      targets: textObj,
      y: posY + yOffset,
      alpha: { start: 1, end: 0 },
      scale: 1,
      duration: duration,
      ease: "Cubic.easeOut",
      onComplete: () => {
        this.textPool.killAndHide(textObj);
      },
    });
  }

  public createFloatingDamage(
    x: number,
    y: number,
    amount: number,
    isCritical: boolean = false,
    isBlock: boolean = false
  ) {
    this.showDamageText(x, y, amount, isCritical, isBlock, {
      fontSize: isCritical ? "22px" : "17px",
      strokeThickness: 3,
      duration: isCritical ? 480 : 350,
      yOffset: isCritical ? -36 : -25,
      scaleStart: 1,
    });
  }

  // ==========================================
  // IMPACT & HIT EFFECTS
  // ==========================================

  public createImpactEffect(
    x: number,
    y: number,
    color: number,
    type: "melee" | "beam" | "block" | "super" | "clash" = "melee",
    damage: number = 0
  ) {
    if (!this.scene.scene.isActive()) return;

    // Being transformed/powered up must not turn a normal hit and its
    // follow-up into repeated full-screen super impacts.
    const isSuperMode = type === "super";
    const isBeam = type === "beam";
    const isBlock = type === "block";
    const isClash = type === "clash";
    const isMelee = type === "melee";

    if (!isBlock && !isBeam && !isSuperMode && typeof window !== "undefined") {
      let intensity = "medium";
      if (isClash) intensity = "heavy";
      else {
        if (damage >= 25) intensity = "heavy";
        else if (damage >= 10) intensity = "medium";
        else intensity = "light";
      }
      if (this.scene.gameState?.settings?.lowPerformanceMode && intensity === "heavy") {
        intensity = "medium";
      }
      window.dispatchEvent(new CustomEvent("shake-screen", { detail: { intensity } }));
      if (this.scene.soundManager) {
        this.scene.soundManager.playShakeScreenAudio(intensity);
      }
    }

    // 1. Main Boom Circle from Pool
    const boomRadius = isClash ? 28 : isSuperMode ? 30 : isBeam ? 24 : isBlock ? 12 : 10;
    const boomScale = isClash ? 4 : isSuperMode ? 5 : isBeam ? 4 : isBlock ? 2.5 : 2.4;
    const boomDuration = isClash ? 260 : isSuperMode ? 300 : isBeam ? 260 : isMelee ? 125 : 170;

    const boom = this.borrowCircle(x, y, boomRadius, isClash ? 0xffffff : color);
    boom.setDepth(20).setAlpha(isMelee ? .46 : .66);
    this.runManagedTween({
      targets: boom,
      scale: boomScale,
      alpha: 0,
      duration: boomDuration,
      ease: "Cubic.easeOut",
      onComplete: () => this.circlePool.killAndHide(boom),
    });

    // 2. Inner White Core from Pool
    const coreRadius = isClash ? 16 : isSuperMode ? 18 : isBeam ? 14 : isMelee ? 5 : 8;
    const coreScale = isClash ? 3.5 : isSuperMode ? 4 : isBeam ? 3 : isMelee ? 1.8 : 2.5;
    const coreDuration = isClash ? 175 : isSuperMode ? 200 : isBeam ? 170 : 115;

    const core = this.borrowCircle(x, y, coreRadius, 0xffffff);
    core.setDepth(21).setAlpha(isMelee ? .55 : .8);
    this.runManagedTween({
      targets: core,
      scale: coreScale,
      alpha: 0,
      duration: coreDuration,
      ease: "Cubic.easeOut",
      onComplete: () => this.circlePool.killAndHide(core),
    });

    // 3. Sparks & Particles using Particle System
    const isPotato = this.scene.gameState?.settings?.lowPerformanceMode;
    const sparkCount = isMelee ? (isPotato ? 4 : 7) : isPotato
      ? (isClash ? 16 : isSuperMode ? 14 : isBlock ? 6 : 9)
      : (isClash ? 35 : isBlock ? 10 : isSuperMode ? 30 : 15);
    const streakCount = isMelee ? (isPotato ? 1 : 3) : isPotato
      ? (isClash ? 6 : isSuperMode ? 4 : 3)
      : (isClash ? 15 : isSuperMode ? 10 : 6);
    const sparkColor = isBlock ? 0x3498db : (isClash ? 0xfffc00 : color);

    try {
      const particles = this.scene.add.particles(x, y, "hit_spark", {
        speed: { min: isBlock ? 100 : isMelee ? 130 : 250, max: isClash ? 1000 : (isBlock || isMelee ? 400 : 700) },
        angle: { min: 0, max: 360 },
        scale: { start: isClash ? 1.5 : isMelee ? .52 : 1, end: 0 },
        alpha: { start: isMelee ? .74 : 1, end: 0 },
        tint: sparkColor,
        blendMode: Phaser.BlendModes.ADD,
        lifespan: { min: isMelee ? 125 : isPotato ? 160 : 300, max: isMelee ? 225 : isPotato ? 320 : isClash ? 700 : 500 },
        gravityY: isBlock ? 100 : 400,
        quantity: sparkCount,
        emitting: false,
      });
      particles.setDepth(23);
      particles.explode(sparkCount);
      this.activeEmitters.add(particles);

      const streaks = this.scene.add.particles(x, y, "hit_spark_streak", {
        speed: { min: isBlock ? 150 : 300, max: isClash ? 1200 : (isBlock ? 500 : 900) },
        angle: { min: 0, max: 360 },
        scaleX: { start: isClash ? 2 : 1.5, end: 0 },
        scaleY: { start: 0.5, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: 0xffffff,
        blendMode: Phaser.BlendModes.ADD,
        lifespan: { min: isPotato ? 80 : 100, max: isPotato ? 200 : (isClash ? 400 : 300) },
        gravityY: 0,
        quantity: streakCount,
        emitting: false,
        rotate: (particle: any) => {
          return Phaser.Math.RadToDeg(Math.atan2(particle.velocityY, particle.velocityX));
        },
      });
      streaks.setDepth(24);
      streaks.explode(streakCount);
      this.activeEmitters.add(streaks);

      this.scene.time.delayedCall(isPotato ? 600 : 1200, () => {
        if (particles) {
          this.activeEmitters.delete(particles);
          try { particles.destroy(); } catch (e) {}
        }
        if (streaks) {
          this.activeEmitters.delete(streaks);
          try { streaks.destroy(); } catch (e) {}
        }
      });
    } catch (err) {
      // Fallback if textures aren't loaded
    }

    // 4. Energy Slash lines using Pooled Rectangles
    if (type === "melee" || isSuperMode || isClash) {
      const slashCount = isClash || isSuperMode ? 2 : 1;
      for (let i = 0; i < slashCount; i++) {
        const slashLength = isClash || isSuperMode ? 110 : 60;
        const slashThick = isClash || isSuperMode ? 8 : 4;

        const slash = this.borrowRect(x, y, slashLength, slashThick, 0xffffff);
        slash.setRotation(Phaser.Math.FloatBetween(0, Math.PI)).setDepth(22);

        this.runManagedTween({
          targets: slash,
          alpha: 0,
          scaleX: isClash ? 2 : 1.5,
          scaleY: 0,
          duration: isClash ? 300 : 200,
          ease: "Expo.easeOut",
          onComplete: () => this.rectPool.killAndHide(slash),
        });
      }
    }

    // 5. Lightning Arcs for Clash using Pooled Graphics
    if (isClash) {
      for (let i = 0; i < 4; i++) {
        const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
        const lightningData: Phaser.Types.Math.Vector2Like[] = [{ x: 0, y: 0 }];
        let cx = 0;
        let cy = 0;
        for (let j = 0; j < 4; j++) {
          cx += Math.cos(angle + Phaser.Math.FloatBetween(-0.5, 0.5)) * 40;
          cy += Math.sin(angle + Phaser.Math.FloatBetween(-0.5, 0.5)) * 40;
          lightningData.push({ x: cx, y: cy });
        }
        const lightning = this.borrowGraphics(x, y);
        lightning.setDepth(23);
        lightning.lineStyle(4, 0xfffc00, 1);
        lightning.beginPath();
        lightning.moveTo(0, 0);
        for (let j = 1; j < lightningData.length; j++) {
          lightning.lineTo(lightningData[j].x!, lightningData[j].y!);
        }
        lightning.strokePath();

        this.runManagedTween({
          targets: lightning,
          alpha: 0,
          duration: 150,
          onComplete: () => this.graphicsPool.killAndHide(lightning),
        });
      }
    }

    // 6. Debris & Spark Particles using Pooled Rectangles
    const debrisCount = isMelee ? (isPotato ? 2 : 4) : isPotato
      ? (isClash ? 16 : isSuperMode ? 10 : isBeam ? 8 : isBlock ? 4 : 6)
      : (isClash ? 40 : isSuperMode ? 25 : isBeam ? 16 : isBlock ? 8 : 12);

    for (let i = 0; i < debrisCount; i++) {
      const sparkColor = isClash
        ? Phaser.Utils.Array.GetRandom([0xffffff, 0xfffc00, 0xff0000])
        : isBlock
          ? 0x3498db
          : Math.random() > 0.5
            ? 0xffffff
            : color;

      const p = this.borrowRect(
        x,
        y,
        isClash ? 18 : isSuperMode ? 14 : isBeam ? 10 : 6,
        isClash ? 4 : isSuperMode ? 3 : isBeam ? 2 : 6,
        sparkColor
      );
      p.setDepth(20);

      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const dist = isClash
        ? Phaser.Math.Between(300, 700)
        : isSuperMode
          ? Phaser.Math.Between(250, 550)
          : isBeam
            ? Phaser.Math.Between(150, 350)
            : Phaser.Math.Between(80, 200);

      this.runManagedTween({
        targets: p,
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist,
        alpha: 0,
        scaleY: 0.1,
        scaleX: isClash ? 4 : isSuperMode ? 3 : isBeam ? 2 : 0.1,
        rotation: angle,
        duration: Phaser.Math.Between(
          isClash ? (isPotato ? 400 : 700) : isSuperMode ? (isPotato ? 350 : 600) : (isPotato ? 250 : 400),
          isClash ? (isPotato ? 700 : 1500) : isSuperMode ? (isPotato ? 600 : 1200) : (isPotato ? 400 : 800)
        ),
        ease: "Expo.easeOut",
        onComplete: () => this.rectPool.killAndHide(p),
      });
    }

    // Actual beams and supers may leave a small ring at their contact point.
    // Ordinary combo hits and clashes never paint arena-wide rings or flashes.
    if (isSuperMode || isBeam) {
      const ring = this.borrowCircle(x, y, 24);
      ring.isFilled = false;
      ring.setStrokeStyle(3, color).setDepth(19).setAlpha(.7);
      this.runManagedTween({
        targets: ring,
        scale: isSuperMode ? 4 : 3,
        alpha: 0,
        duration: 250,
        ease: "Cubic.easeOut",
        onComplete: () => this.circlePool.killAndHide(ring),
      });
    }
    if (this.scene.battleCamera && (isClash || isBlock)) {
      this.scene.battleCamera.shake(isClash ? 150 : 95, isClash ? .015 : .009);
    }
  }

  public showHitEffect(
    x: number,
    y: number,
    color: number,
    type: "melee" | "beam" | "block" | "super" | "clash" = "melee",
    damage: number = 0
  ) {
    this.createImpactEffect(x, y, color, type, damage);
  }

  // ==========================================
  // SPECIAL BEAM ATTACK
  // ==========================================

  public playDrawnBeam(options: {
    isPlayer: boolean; isSuper?: boolean; fighter: string; color: number;
    damage: number; halfHeight: number; extend: number;
    hold?: number; fade?: number; reach?: number; vibrate?: boolean; onCleanup?: () => void;
  }) {
    const {isPlayer, fighter, color, damage, halfHeight, extend, vibrate} = options;
    const side = isPlayer ? 0 : 1;
    const attacker = isPlayer ? this.scene.player : this.scene.enemy;
    const target = isPlayer ? this.scene.enemy : this.scene.player;
    if (!this.scene.scene.isActive() || !attacker?.active || !target?.active) {
      if (this.scene.scene.isActive()) this.scene.onSpecialComplete(isPlayer);
      return;
    }

    const attackerAerial = isPlayer ? this.scene.p1Aerial : this.scene.p2Aerial;
    const floorY = isPlayer ? this.scene.p1StartPos.y : this.scene.p2StartPos.y;
    const isAirborne = isAirborneState(attackerAerial) && attacker.y < floorY - 24;
    const dir = getAttackDirection(attacker);
    const targetEnvInitial = arenaFighterEnvelope(target);

    // 1. Mira travada uma única vez no disparo (sem perseguição após lançar).
    const hand0 = getPowerOrigin(attacker, fighter, !!options.isSuper);
    const aim = computeAerialBeamPitch(hand0.x, hand0.y, dir, targetEnvInitial, isAirborne);
    let appliedTilt = false;
    if (aim.isDiagonal) {
      // Phaser gira em radianos no sentido horário; com dir=+1 inclina para baixo à direita (+tilt),
      // e com dir=-1 inclina para baixo à esquerda (-tilt).
      attacker.setRotation(dir * aim.bodyTiltRad);
      appliedTilt = true;
    }

    // 2. Recalcula a palma já com a rotação real aplicada ao tronco/braços.
    const hand = getPowerOrigin(attacker, fighter, !!options.isSuper);
    const trajectory = computeBeamTrajectory(hand.x, hand.y, dir, targetEnvInitial, {
      isAirborne,
      halfHeight,
      reach: options.reach ?? 50,
      groundY: this.scene.arenaGroundY(),
      targetCenterX: target.x,
      forcedPitchRad: aim.isDiagonal ? aim.pitchRad : 0,
    });
    const distance = trajectory.length;
    const debugInfo: ActiveBeamDebugInfo = { ...trajectory, hitApplied: false };
    this.lastBeamBySide[side] = debugInfo;

    const low = !!this.scene.gameState?.settings?.lowPerformanceMode;
    const started = this.scene.time.now;
    const ink = this.scene.add.graphics().setName("power-beam:" + fighter).setDepth(12);
    const progress = {length:0, opacity:1};
    const followGokuPalms = fighter === "goku" &&
      (/^(?:fighter-motion:)?goku(?:_ssj|_ui)?$/.test(attacker.texture.key) ||
       attacker.texture.key.includes("aerial-kamehameha"));
    let beamOrigin = hand;
    let prevLength = 0;
    let hitApplied = false;
    let intercepted = false;
    let cancelled = false;
    let activeTween: Phaser.Tweens.Tween | undefined;

    const draw = () => {
      if (cancelled || !ink.active || !this.scene.scene.isActive()) return;
      const curKey = attacker.anims.currentAnim?.key ?? "";
      if (followGokuPalms && (curKey.endsWith("_castrelease") || curKey.endsWith("_aircastrelease"))) {
        beamOrigin = getPowerOrigin(attacker, fighter, false);
        debugInfo.originX = beamOrigin.x;
        debugInfo.originY = beamOrigin.y;
      }
      // Mantém a extremidade frontal na mesma reta travada quando o quadro troca durante o release.
      const shiftAlong = followGokuPalms
        ? (beamOrigin.x - hand.x) * trajectory.dx + (beamOrigin.y - hand.y) * trajectory.dy
        : 0;
      const length = Math.max(0, progress.length - shiftAlong);
      drawPowerBeam(ink, {...beamOrigin, length, halfHeight,
        direction:dir, pitch:trajectory.pitchRad, age:this.scene.time.now-started, opacity:progress.opacity,
        color, low, fighter, super:!!options.isSuper});
    };

    const cleanup = () => {
      this.scene.events.off(Phaser.Scenes.Events.POST_UPDATE, draw);
      this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      this.activeBeams.delete(cancel);
      this.activeBeamsBySide[side].delete(cancel);
      if (appliedTilt && attacker.active) {
        attacker.setRotation(0);
      }
      if (ink.active) ink.destroy();
      options.onCleanup?.();
    };

    const cancel = () => {
      if (cancelled) return;
      cancelled = true;
      try { if (activeTween?.isPlaying()) activeTween.stop(); } catch {}
      activeTween = undefined;
      cleanup();
    };

    const tryApplyBeamHit = (currentLen: number) => {
      if (hitApplied || cancelled || !this.scene.scene.isActive() || this.scene.isBattleOver || !target.active) return;
      const shiftAlong = followGokuPalms
        ? (beamOrigin.x - hand.x) * trajectory.dx + (beamOrigin.y - hand.y) * trajectory.dy
        : 0;
      const visibleLen = Math.max(0, currentLen - shiftAlong);
      const targetEnv = arenaFighterEnvelope(target);
      const check = beamSegmentIntersectsEnvelope(
        beamOrigin.x,
        beamOrigin.y,
        trajectory.dx,
        trajectory.dy,
        halfHeight,
        prevLength,
        visibleLen,
        targetEnv,
      );
      if (!check.hit) {
        prevLength = visibleLen;
        return;
      }
      hitApplied = true;
      debugInfo.hitApplied = true;
      debugInfo.impactX = check.impactX;
      debugInfo.impactY = check.impactY;
      prevLength = visibleLen;
      intercepted = this.scene.takeRangedDamage(!isPlayer, damage);
      if (!intercepted) this.createImpactEffect(check.impactX, check.impactY, color, "beam", damage);
    };

    this.scene.soundManager?.playBeamFire();
    if (vibrate) triggerVibration("beam_fire");
    // Draw on postupdate so the current animation frame and the beam advance together.
    this.scene.events.on(Phaser.Scenes.Events.POST_UPDATE, draw);
    this.activeBeams.add(cancel);
    this.activeBeamsBySide[side].add(cancel);
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);

    activeTween = this.runManagedTween({
      targets:progress, length:distance, duration:extend, ease:"Cubic.easeOut",
      onUpdate: () => {
        if (cancelled) return;
        tryApplyBeamHit(progress.length);
      },
      onComplete: () => {
        if (cancelled) return;
        if (!this.scene.scene.isActive() || this.scene.isBattleOver || !target.active) {
          cleanup();
          return;
        }
        tryApplyBeamHit(progress.length);
        activeTween = this.runManagedTween({
          targets:progress, opacity:0, duration:intercepted ? 75 : options.fade ?? 280,
          delay:intercepted ? 0 : options.hold ?? 0, ease:"Quad.easeIn",
          onUpdate: () => {
            if (cancelled) return;
            // Mantém janela de colisão caso o alvo pule dentro do feixe ativo enquanto ele ainda brilha.
            if (!hitApplied && progress.opacity > 0.35) {
              tryApplyBeamHit(progress.length);
            }
          },
          onComplete: () => {
            if (cancelled) return;
            cleanup();
            if (this.scene.scene.isActive()) this.scene.onSpecialComplete(isPlayer);
          },
        });
      },
    });
  }

  public specialBeam(
    isPlayer:boolean, isSuper:boolean, color:number, _hasInner:boolean,
    vibrate:boolean, type:string,
  ) {
    const level = isPlayer ? this.scene.playerTransformLevel : this.scene.enemyTransformLevel;
    const data = isPlayer ? this.scene.playerData : this.scene.enemyData;
    const fighter = data.key === "custom_999"
      ? (isSuper ? data.customData?.sp2_id : data.customData?.sp1_id) || data.baseKey || data.key
      : data.key;
    const damage = Math.floor((isSuper ? 60 : 35) * this.scene.getDamageMultiplier(level));
    this.playDrawnBeam({
      isPlayer, isSuper, fighter, color, vibrate, damage, halfHeight:isSuper ? 37 : 24,
      extend:type === "masenko" ? 100 : 200, fade:300,
    });
  }

  // ==========================================
  // MINECRAFT JAVA STYLE SWORD SWEEP SLASH
  // ==========================================

  public createSwordSweepSlash(
    x: number,
    y: number,
    isPlayer: boolean,
    color: number = 0xffffff,
    scale: number = 1.0,
    isSpecial: boolean = false
  ) {
    if (!this.scene.scene.isActive()) return;

    const dir = isPlayer ? 1 : -1;
    const isPotato = this.scene.gameState?.settings?.lowPerformanceMode;
    const sweepScale = (isSpecial ? 1.4 : 1.0) * scale;
    const sweepDuration = isSpecial ? 220 : 175;

    // 1. Minecraft Java Sweep Arc Graphics (Multi-layered crescent swoosh)
    const sweepGraphics = this.borrowGraphics(x - dir * 20 * sweepScale, y);
    sweepGraphics.setDepth(28);

    // Orientation & Angles: Sweep curved blade wake
    const startAngle = dir > 0 ? -0.85 : Math.PI - 0.85;
    const endAngle = dir > 0 ? 0.85 : Math.PI + 0.85;
    const radius = 55 * sweepScale;

    // Outer glow / energy halo
    sweepGraphics.lineStyle(12 * sweepScale, color, 0.4);
    sweepGraphics.beginPath();
    sweepGraphics.arc(0, 0, radius, startAngle, endAngle, dir < 0);
    sweepGraphics.strokePath();

    // Mid sweep body (colored crescent trail)
    sweepGraphics.lineStyle(7 * sweepScale, color, 0.8);
    sweepGraphics.beginPath();
    sweepGraphics.arc(0, 0, radius - 2 * sweepScale, startAngle + 0.05, endAngle - 0.05, dir < 0);
    sweepGraphics.strokePath();

    // Core white cutting razor edge (signature bright blade trail)
    sweepGraphics.lineStyle(3.5 * sweepScale, 0xffffff, 1.0);
    sweepGraphics.beginPath();
    sweepGraphics.arc(0, 0, radius - 4 * sweepScale, startAngle + 0.1, endAngle - 0.1, dir < 0);
    sweepGraphics.strokePath();

    // Trailing echo swoosh (Minecraft sweep motion blur)
    sweepGraphics.lineStyle(4 * sweepScale, color, 0.35);
    sweepGraphics.beginPath();
    sweepGraphics.arc(-10 * dir * sweepScale, 0, radius * 0.8, startAngle + 0.15, endAngle - 0.15, dir < 0);
    sweepGraphics.strokePath();

    // Sharp crescent tips
    sweepGraphics.fillStyle(0xffffff, 0.9);
    const tipTopX = Math.cos(startAngle) * (radius - 4 * sweepScale);
    const tipTopY = Math.sin(startAngle) * (radius - 4 * sweepScale);
    const tipBotX = Math.cos(endAngle) * (radius - 4 * sweepScale);
    const tipBotY = Math.sin(endAngle) * (radius - 4 * sweepScale);
    sweepGraphics.fillCircle(tipTopX, tipTopY, 2.5 * sweepScale);
    sweepGraphics.fillCircle(tipBotX, tipBotY, 2.5 * sweepScale);

    // Initial scale and rapid forward sweep expansion
    sweepGraphics.setScale(0.4 * sweepScale, 0.7 * sweepScale);
    sweepGraphics.setAlpha(1);

    this.runManagedTween({
      targets: sweepGraphics,
      x: x + dir * 42 * sweepScale,
      scaleX: 1.55 * sweepScale,
      scaleY: 1.25 * sweepScale,
      alpha: 0,
      duration: sweepDuration,
      ease: "Cubic.easeOut",
      onComplete: () => this.graphicsPool.killAndHide(sweepGraphics),
    });

    // 2. Razor Cut Slice Line through Opponent
    const sliceLength = (isSpecial ? 120 : 80) * sweepScale;
    const sliceThick = (isSpecial ? 5 : 3.5) * sweepScale;
    const sliceLine = this.borrowRect(x, y, sliceLength, sliceThick, 0xffffff);
    sliceLine.setRotation(dir * 0.25).setDepth(29);

    this.runManagedTween({
      targets: sliceLine,
      scaleX: 1.6,
      scaleY: 0,
      alpha: 0,
      duration: sweepDuration - 20,
      ease: "Expo.easeOut",
      onComplete: () => this.rectPool.killAndHide(sliceLine),
    });

    // 3. Minecraft Sweep Pixel Particle Sparks
    const particleCount = isPotato ? (isSpecial ? 5 : 3) : (isSpecial ? 10 : 7);
    for (let i = 0; i < particleCount; i++) {
      const angleOffset = (i / (particleCount - 1) - 0.5) * 1.5;
      const baseAngle = dir > 0 ? angleOffset : Math.PI - angleOffset;
      const spawnDist = radius * 0.85;
      const px = x + Math.cos(baseAngle) * spawnDist;
      const py = y + Math.sin(baseAngle) * spawnDist;

      const pSize = Phaser.Math.Between(3, 5) * sweepScale;
      const pColor = i % 2 === 0 ? 0xffffff : color;
      const p = this.borrowRect(px, py, pSize, pSize, pColor);
      p.setDepth(30);

      const flyDist = Phaser.Math.Between(30, 75) * sweepScale;
      this.runManagedTween({
        targets: p,
        x: px + Math.cos(baseAngle) * flyDist,
        y: py + Math.sin(baseAngle) * flyDist + Phaser.Math.Between(-10, 10),
        scaleX: 0.2,
        scaleY: 0.2,
        alpha: 0,
        duration: Phaser.Math.Between(130, 210),
        ease: "Quad.easeOut",
        onComplete: () => this.rectPool.killAndHide(p),
      });
    }

    // 4. Secondary Cross-Slash for Special Sword Moves
    if (isSpecial) {
      const crossSweep = this.borrowGraphics(x - dir * 15 * sweepScale, y);
      crossSweep.setDepth(28);
      crossSweep.lineStyle(6 * sweepScale, 0xffffff, 0.9);
      crossSweep.beginPath();
      crossSweep.arc(0, 0, radius * 0.9, endAngle, startAngle, dir > 0);
      crossSweep.strokePath();
      crossSweep.setScale(0.4 * sweepScale, 0.6 * sweepScale);

      this.runManagedTween({
        targets: crossSweep,
        x: x + dir * 35 * sweepScale,
        scaleX: 1.4 * sweepScale,
        scaleY: 1.1 * sweepScale,
        alpha: 0,
        duration: sweepDuration,
        ease: "Cubic.easeOut",
        onComplete: () => this.graphicsPool.killAndHide(crossSweep),
      });
    }
  }

  public playMeleeHitEffect(
    target: Phaser.GameObjects.Sprite,
    isPlayer: boolean,
    slashColor: number | null,
    isComboFinisher: boolean,
    onComplete?: () => void
  ) {
    if (slashColor !== null) {
      this.createSwordSweepSlash(target.x, target.y + 60, isPlayer, slashColor, isComboFinisher ? 1.4 : 1.15);
    }
    // takeDamage() already renders the primary impact at this target.

    // Target hit flash
    this.scene.tweens.add({
      targets: target,
      alpha: 0.5,
      yoyo: true,
      duration: 50,
      repeat: 1,
    });

    // Knockback Target
    const knockbackDist = isComboFinisher
      ? isPlayer
        ? 80
        : -80
      : isPlayer
        ? 30
        : -30;
    this.scene.tweens.add({
      targets: target,
      x: target.x + knockbackDist,
      duration: 100,
      yoyo: true,
      ease: "Sine.easeOut",
      onComplete: () => {
        if (onComplete) onComplete();
      }
    });
  }

  // ==========================================
  // CLEANUP & LIFECYCLE MANAGEMENT
  // ==========================================

  /**
   * Reseta todos os efeitos ativos e retorna todos os GameObjects para suas pools
   */
  // ==========================================
  // GHOSTING & AFTERIMAGE EFFECTS
  // ==========================================

  /**
   * Cria um único rastro fantasma (afterimage / ghost) para o sprite do personagem
   */
  public createGhostingAfterimage(
    sprite: Phaser.GameObjects.Sprite,
    options: {
      color?: number;
      alpha?: number;
      duration?: number;
      scaleXMult?: number;
      scaleYMult?: number;
      offsetX?: number;
      offsetY?: number;
      blendMode?: Phaser.BlendModes | number;
      useTintFill?: boolean;
    } = {}
  ): Phaser.GameObjects.Sprite | null {
    if (!this.scene.scene.isActive() || !sprite || !sprite.active || !sprite.texture) return null;

    const isPotato = this.scene.gameState?.settings?.lowPerformanceMode;
    const color = options.color ?? 0x00ffff;
    const initialAlpha = options.alpha ?? (isPotato ? 0.45 : 0.65);
    const duration = options.duration ?? 280;
    const scaleXMult = options.scaleXMult ?? 1.05;
    const scaleYMult = options.scaleYMult ?? 0.98;
    const offsetX = options.offsetX ?? 0;
    const offsetY = options.offsetY ?? 0;
    const useTintFill = options.useTintFill !== undefined ? options.useTintFill : true;

    try {
      const ghost = this.scene.add
        .sprite(sprite.x + offsetX, sprite.y + offsetY, sprite.texture.key, sprite.frame.name)
        .setOrigin(sprite.originX, sprite.originY)
        .setScale(sprite.scaleX * scaleXMult, sprite.scaleY * scaleYMult)
        .setFlipX(sprite.flipX)
        .setRotation(sprite.rotation)
        .setAlpha(initialAlpha)
        .setDepth(Math.max(1, sprite.depth - 1));

      drawFighterIllustration(ghost);

      if (options.blendMode !== undefined) {
        ghost.setBlendMode(options.blendMode);
      } else if (!isPotato) {
        ghost.setBlendMode(Phaser.BlendModes.ADD);
      }

      if (useTintFill) {
        ghost.setTintFill(color);
      } else {
        ghost.setTint(color);
      }

      const tween = this.scene.tweens.add({
        targets: ghost,
        alpha: 0,
        scaleX: ghost.scaleX * 1.15,
        scaleY: ghost.scaleY * 0.92,
        duration: duration,
        ease: "Cubic.easeOut",
        onComplete: () => {
          this.activeTweens.delete(tween);
          ghost.destroy();
        },
      });

      this.activeTweens.add(tween);
      return ghost;
    } catch (e) {
      return null;
    }
  }

  /**
   * Cria um rastro contínuo de fantasmas (dash ghost trail) durante movimento rápido
   */
  public createSpeedDashTrail(
    sprite: Phaser.GameObjects.Sprite,
    color: number,
    direction: number,
    count: number = 7,
    intervalMs: number = 28
  ) {
    if (!this.scene.scene.isActive() || !sprite || !sprite.active) return;
    const isPotato = this.scene.gameState?.settings?.lowPerformanceMode;
    const actualCount = isPotato ? Math.min(count, 3) : count;
    const actualInterval = isPotato ? Math.max(intervalMs, 45) : intervalMs;

    let emitted = 0;
    const timer = this.scene.time.addEvent({
      delay: actualInterval,
      repeat: actualCount - 1,
      callback: () => {
        if (!this.scene.scene.isActive() || !sprite.active) {
          timer.remove();
          return;
        }
        emitted++;

        // Alterna entre tom primário e brilho esbranquiçado/neon
        const ghostColor = emitted % 2 === 0 ? color : 0xffffff;
        const offsetSpeed = (emitted * 4) * -direction;

        this.createGhostingAfterimage(sprite, {
          color: ghostColor,
          alpha: 0.65 - emitted * 0.05,
          duration: 260 + emitted * 25,
          scaleXMult: 1.12,
          scaleYMult: 0.95,
          offsetX: offsetSpeed,
          useTintFill: emitted % 3 !== 0,
        });

        // Partículas de poeira e faíscas de velocidade
        if (!isPotato && emitted % 2 === 0) {
          const spark = this.borrowCircle(
            sprite.x + Phaser.Math.Between(-15, 15) - direction * 20,
            sprite.y + Phaser.Math.Between(-20, 60),
            Phaser.Math.Between(2, 4),
            color,
            0.8
          );
          spark.setDepth(sprite.depth - 2);
          this.scene.tweens.add({
            targets: spark,
            x: spark.x - direction * Phaser.Math.Between(20, 50),
            alpha: 0,
            scale: 0.2,
            duration: 220,
            onComplete: () => this.recycle(spark),
          });
        }
      },
    });
  }

  /**
   * Efeito cinematográfico de rastro de esquiva perfeita (Perfect Dodge Ghosting)
   */
  public createPerfectDodgeGhosting(
    target: Phaser.GameObjects.Sprite,
    characterSpecialColor: number = 0x00ff88
  ) {
    if (!this.scene.scene.isActive() || !target || !target.active) return;
    const isPotato = this.scene.gameState?.settings?.lowPerformanceMode;
    const dodgeDirection = target.flipX ? 1 : -1;

    // Paleta em degradê de esquiva ágil (Emerald / Cyan / Aura Color / White)
    const trailColors = isPotato
      ? [0x00ff88, characterSpecialColor, 0xffffff]
      : [0x00ff88, characterSpecialColor, 0x00f5d4, 0x55efc4, 0xffffff];

    // 1. Múltiplas camadas de fantasmas desfasados espacialmente
    trailColors.forEach((ghostColor, index) => {
      const offsetDist = (index + 1) * (isPotato ? 24 : 20) * dodgeDirection;
      const ghost = this.createGhostingAfterimage(target, {
        color: ghostColor,
        alpha: 0.85 - index * 0.12,
        duration: 240 + index * 60,
        scaleXMult: 1.25 + index * 0.05,
        scaleYMult: 0.92,
        offsetX: offsetDist,
        useTintFill: index !== 0,
      });

      if (ghost) {
        this.scene.tweens.add({
          targets: ghost,
          x: ghost.x + (index + 1) * 14 * dodgeDirection,
          alpha: 0,
          scaleX: ghost.scaleX * 1.3,
          scaleY: ghost.scaleY * 0.88,
          duration: 260 + index * 50,
          ease: "Cubic.easeOut",
        });
      }
    });

    // 2. Phasing Flicker no sprite principal (brilho de fase instantâneo)
    target.setAlpha(0.35);
    target.setTintFill(0x00ff88);
    this.scene.time.delayedCall(45, () => {
      if (target && target.active) {
        target.setAlpha(0.75);
        target.setTint(characterSpecialColor);
        this.scene.time.delayedCall(70, () => {
          if (target && target.active) {
            target.setAlpha(1.0);
            target.clearTint();
          }
        });
      }
    });

    // 3. Linhas de vácuo / Speed Streaks
    if (!isPotato) {
      for (let s = 0; s < 4; s++) {
        const streakY = target.y + Phaser.Math.Between(-30, 50);
        const streakGraphics = this.borrowGraphics(0, 0).setDepth(target.depth + 1);
        streakGraphics.lineStyle(3, 0x00ff88, 0.9);
        streakGraphics.beginPath();
        const startX = target.x - dodgeDirection * 45;
        const endX = target.x + dodgeDirection * 85;
        streakGraphics.moveTo(startX, streakY);
        streakGraphics.lineTo(endX, streakY);
        streakGraphics.strokePath();

        this.scene.tweens.add({
          targets: streakGraphics,
          alpha: 0,
          duration: 220 + s * 40,
          onComplete: () => this.recycle(streakGraphics),
        });
      }

      // Anel de choque de esquiva instantânea
      const shockRing = this.borrowCircle(target.x, target.y + 30, 15);
      shockRing.setStrokeStyle(3, 0x00ff88, 0.9).setFillStyle(0x00ff88, 0.2).setDepth(target.depth - 2);
      this.scene.tweens.add({
        targets: shockRing,
        radius: 65,
        alpha: 0,
        duration: 320,
        ease: "Cubic.easeOut",
        onComplete: () => this.recycle(shockRing),
      });
    }
  }

  public launchFreeProjectile(options: LaunchFreeProjectileOptions): ProjectileTrajectory | null {
    const { isPlayer, attacker, target, origin, direction } = options;
    if (!this.scene.scene.isActive() || !attacker?.active || !target?.active) {
      return null;
    }
    const side = isPlayer ? 0 : 1;
    const aerial = isPlayer ? this.scene.p1Aerial : this.scene.p2Aerial;
    const startPosY = isPlayer ? this.scene.p1StartPos.y : this.scene.p2StartPos.y;
    const isAirborne = isFighterAirborneForAim(aerial, attacker.y, startPosY);
    const groundY = this.scene.arenaGroundY();
    const targetEnvInit = arenaFighterEnvelope(target);
    const trajectory = computeProjectileTrajectory(origin.x, origin.y, direction, targetEnvInit, {
      isAirborne,
      maxDistance: options.maxDistance,
      groundY,
      stopAtWall: true,
      forcedHorizontal: options.forcedHorizontal,
      forcedPitchRad: options.forcedPitchRad,
      pitchOffsetRad: options.pitchOffsetRad,
    });

    const debugInfo: ActiveProjectileDebugInfo = {
      ...trajectory,
      hitApplied: false,
      moveTag: options.moveTag,
    };
    this.lastProjectileBySide[side] = debugInfo;

    const shouldTilt = options.bodyTilt !== false && trajectory.isDiagonal && Math.abs(trajectory.bodyTiltRad) > 0.01;
    if (shouldTilt && attacker.active) {
      attacker.setRotation(direction * Math.abs(trajectory.bodyTiltRad));
    }

    const created = options.createVisual(trajectory);
    const visuals = Array.isArray(created) ? created : [created];
    const duration = Math.max(
      90,
      options.duration ?? (trajectory.distance / Math.max(120, options.speed ?? 1200)) * 1000,
    );

    const state = { t: 0 };
    let prevX = trajectory.originX;
    let prevY = trajectory.originY;
    let hitApplied = false;
    let cleaned = false;
    let tween: Phaser.Tweens.Tween | undefined;
    let tiltTimer: Phaser.Time.TimerEvent | undefined;

    const restoreTilt = () => {
      if (tiltTimer) {
        tiltTimer.remove(false);
        tiltTimer = undefined;
      }
      if (shouldTilt && attacker.active) {
        attacker.setRotation(0);
      }
    };

    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, cancel);
      this.activeProjectiles.delete(cancel);
      this.activeProjectilesBySide[side].delete(cancel);
      restoreTilt();
      if (options.onDestroy) {
        options.onDestroy();
      } else {
        for (const obj of visuals) {
          try {
            if (obj && (obj as Phaser.GameObjects.GameObject).active) obj.destroy();
          } catch {}
        }
      }
    };

    const cancel = () => {
      if (cleaned) return;
      try { if (tween?.isPlaying()) tween.stop(); } catch {}
      tween = undefined;
      cleanup();
    };

    if (shouldTilt) {
      tiltTimer = this.scene.time.delayedCall(Math.min(260, duration), restoreTilt);
    }

    this.activeProjectiles.add(cancel);
    this.activeProjectilesBySide[side].add(cancel);
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cancel);

    tween = this.runManagedTween({
      targets: state,
      t: 1,
      duration,
      ease: options.ease ?? "Linear",
      onUpdate: () => {
        if (cleaned || !this.scene.scene.isActive() || this.scene.isBattleOver) {
          cancel();
          return;
        }
        const currX = trajectory.originX + trajectory.dx * trajectory.distance * state.t;
        const currY = trajectory.originY + trajectory.dy * trajectory.distance * state.t;

        if (visuals.length === 1 && "setPosition" in visuals[0]) {
          (visuals[0] as Phaser.GameObjects.Components.Transform & Phaser.GameObjects.GameObject).setPosition(currX, currY);
        }
        options.onStep?.(currX, currY, state.t, trajectory);

        if (!hitApplied && target.active) {
          const check = sweptCircleHitsEnvelope(prevX, prevY, currX, currY, options.radius, arenaFighterEnvelope(target));
          if (check.hit) {
            hitApplied = true;
            debugInfo.hitApplied = true;
            debugInfo.impactX = check.impactX;
            debugInfo.impactY = check.impactY;
            let intercepted = false;
            if (options.applyDamage !== false) {
              intercepted =
                options.damageMode === "direct"
                  ? this.scene.takeDamage(!isPlayer, options.damage, false, true) === true
                  : this.scene.takeRangedDamage(!isPlayer, options.damage);
            }
            if (!intercepted && !options.skipImpactEffect) {
              this.createImpactEffect(
                check.impactX,
                check.impactY,
                options.impactColor ?? 0xffffff,
                options.impactType ?? "melee",
                options.damage,
              );
            }
            options.onHit?.(check.impactX, check.impactY, trajectory, intercepted);
            if (!options.pierce) {
              const hitFlag = hitApplied;
              cancel();
              options.onComplete?.(hitFlag, trajectory);
              return;
            }
          }
        }
        prevX = currX;
        prevY = currY;
      },
      onComplete: () => {
        if (cleaned) return;
        const hitFlag = hitApplied;
        if (!hitFlag) {
          options.onMissOrEnd?.(trajectory.endX, trajectory.endY, trajectory);
        }
        cleanup();
        options.onComplete?.(hitFlag, trajectory);
      },
    });

    return trajectory;
  }

  public fireInstantAerialRay(options: FireInstantAerialRayOptions): BeamTrajectory | null {
    const { isPlayer, attacker, target, origin, direction, halfHeight, damage } = options;
    if (!this.scene.scene.isActive() || !attacker?.active || !target?.active) {
      return null;
    }
    const side = isPlayer ? 0 : 1;
    const aerial = isPlayer ? this.scene.p1Aerial : this.scene.p2Aerial;
    const startPosY = isPlayer ? this.scene.p1StartPos.y : this.scene.p2StartPos.y;
    const isAirborne = isFighterAirborneForAim(aerial, attacker.y, startPosY);
    const targetEnv = arenaFighterEnvelope(target);
    const traj = computeBeamTrajectory(origin.x, origin.y, direction, targetEnv, {
      isAirborne,
      halfHeight,
      reach: options.reach ?? 50,
      groundY: this.scene.arenaGroundY(),
      targetCenterX: target.x,
      forcedPitchRad: options.forcedPitchRad,
    });
    const hitCheck = beamSegmentIntersectsEnvelope(
      traj.originX,
      traj.originY,
      traj.dx,
      traj.dy,
      halfHeight,
      0,
      traj.length,
      targetEnv,
    );
    const debugInfo: ActiveBeamDebugInfo = {
      ...traj,
      hitApplied: hitCheck.hit,
      impactX: hitCheck.hit ? hitCheck.impactX : undefined,
      impactY: hitCheck.hit ? hitCheck.impactY : undefined,
      moveTag: options.moveTag,
    };
    this.lastBeamBySide[side] = debugInfo;

    const shouldTilt = traj.isDiagonal && Math.abs(traj.bodyTiltRad) > 0.01;
    if (shouldTilt && attacker.active) {
      attacker.setRotation(direction * Math.min(0.28, Math.abs(traj.bodyTiltRad)));
      this.scene.time.delayedCall(options.tiltHoldMs ?? 190, () => {
        if (attacker.active) attacker.setRotation(0);
      });
    }

    options.renderRay(traj, hitCheck);

    if (hitCheck.hit) {
      let intercepted = false;
      if (options.applyDamage !== false) {
        intercepted = this.scene.takeRangedDamage(!isPlayer, damage);
      }
      if (!intercepted && !options.skipImpactEffect) {
        this.createImpactEffect(hitCheck.impactX, hitCheck.impactY, options.impactColor ?? 0xffffff, "beam", damage);
      }
      options.onHit?.(hitCheck.impactX, hitCheck.impactY, traj, intercepted);
    } else {
      options.onMiss?.(traj.endX, traj.endY, traj);
    }
    return traj;
  }

  public cancelBeamsFor(isPlayer: boolean) {
    const side = isPlayer ? 0 : 1;
    for (const cancel of [...this.activeBeamsBySide[side]]) {
      cancel();
    }
  }

  public cancelProjectilesFor(isPlayer: boolean) {
    const side = isPlayer ? 0 : 1;
    for (const cancel of [...this.activeProjectilesBySide[side]]) {
      cancel();
    }
  }

  public clearAll() {
    this.specials.clear();

    // Kill active managed tweens
    this.activeTweens.forEach((tw) => {
      try {
        if (tw && tw.stop) tw.stop();
      } catch (e) {}
    });
    this.activeTweens.clear();
    for (const cleanup of [...this.activeBeams]) cleanup();
    for (const cleanup of [...this.activeProjectiles]) cleanup();

    // Destroy/clear active particle emitters
    this.activeEmitters.forEach((em) => {
      try {
        em.destroy();
      } catch (e) {}
    });
    this.activeEmitters.clear();

    // Hide & deactivate all pooled items
    const pools = [this.circlePool, this.rectPool, this.textPool, this.graphicsPool];
    pools.forEach((pool) => {
      if (pool) {
        pool.getChildren().forEach((child) => {
          this.scene.tweens.killTweensOf(child);
          if ('setActive' in child && typeof (child as any).setActive === 'function') {
            (child as any).setActive(false).setVisible(false);
          }
        });
      }
    });
  }

  /**
   * Destrói completamente as pools ao descarregar a cena
   */
  public destroy() {
    this.clearAll();
    this.specials.destroy();

    if (this.circlePool) {
      try { this.circlePool.destroy(true); } catch (e) {}
    }
    if (this.rectPool) {
      try { this.rectPool.destroy(true); } catch (e) {}
    }
    if (this.textPool) {
      try { this.textPool.destroy(true); } catch (e) {}
    }
    if (this.graphicsPool) {
      try { this.graphicsPool.destroy(true); } catch (e) {}
    }
  }
}
