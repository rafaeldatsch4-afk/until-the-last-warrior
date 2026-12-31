import { drawGokuUltraInstinctHD, playGokuUltraInstinctEntry } from "../sprites/GokuUltraInstinctHD";
import { drawFighterIllustration, loadActiveFighterIllustrations } from "../sprites/FighterIllustration";
import { loadActiveFighterMotionAtlases } from "../sprites/FighterMotionAtlases";
import { easePlantedRelease, reflectPlantedPhase } from "../sprites/GroundedStride";
import { enforceAvailableModes } from "../utils/AvailableModes";
import { luffySignature, signatureCastKey } from "../utils/LuffySignature";
import { LUFFY_GEAR2_ANIMATION, LUFFY_GEAR2_CONTACT_FRAME, LUFFY_GEAR2_POSES, LUFFY_GEAR2_RECOVERY_MS, luffyGear2StartsGrounded } from "../utils/LuffyGear2Transform";
import { installLuffyGear5Ribbon } from "../battle/LuffyGear5Ribbon";
import { sampleAlternatingGait, type AlternatingGait } from "../sprites/AlternatingGait";
import { dioAlarmHits, DioTimeStop } from "../utils/DioTimeStop";
import { KiChargeEffects, isKiChargeAnimation } from "../battle/KiChargeEffects";
import { kiChargeRecoveryIndex } from "../sprites/KiChargeProfiles";
import { drawPowerAccent } from "../battle/vfx/PowerArt";
import { isLocalUltraInstinctGuard, ultraInstinctGuardDamage, ultraInstinctParry } from "../battle/UltraInstinctGuard";
import type { UltraInstinctContact } from "../battle/vfx/UltraInstinctDodgeFrames";
import { playUltraInstinctDodge } from "../battle/vfx/UltraInstinctDodge";
import { CLOSE_GUARD_RANGE, guardReaction, guardStyle, splitAbsorption, type GuardReaction } from "../battle/SignatureGuard";
import { DoomShieldController } from "../battle/DoomShieldController";
import { DOOM_POWER_FRAMES, DOOM_POWERS_VFX, DOOM_GOD_POWERS_VFX } from "../utils/DoomTechniques";
import { comboContactIndex, comboSlot, guardReleaseFrame, inPlantedReach, strikeProperties, usesPlantedCombat } from "../sprites/PlantedCombat";
import { maxTransformLevel, specialKiCost } from "../utils/FighterRules";
import { luffyWalkMultiplier } from "../utils/LuffyElastic";
import { ARENA_WIDTH, ARENA_WALL_LEFT, ARENA_WALL_RIGHT, arenaLandingWeight, placeArenaStep } from "../battle/ArenaPlacement";
import { standingOriginY } from "../battle/FighterFootprint";
import { attackSide, hasRosterCombatPolish } from "../sprites/RosterCombatPolish";
import { getAttackSocket, getAttackDirection, getPowerOrigin } from "../sprites/CombatPoses";
import { isFighterMotionTexture } from "../sprites/FighterMotionClips";
import { resolveFormAnimKey, resolvePlantedMeleeAnimKey } from "../utils/FighterFormAnim";
import { advanceWalkCycle, settleWalkProgress, shouldSettleWalk, WALK_GROUND_Y, type WalkCycle } from "../sprites/WalkCycle";
import { transitionTo } from "../utils/sceneTransition";
import { BattleCamera } from "../battle/BattleCamera";
import { BattleReward } from "../battle/BattleReward";
import { BattleEffects } from "../battle/BattleEffects";
import { CombatMath } from "../utils/CombatMath";
import { StoryStatsMath } from "../systems/StoryStatsMath";
import { ensureCustomAppearance } from '../sprites/CustomAppearance';
import { Responsive } from "../utils/Responsive";
import { ResponsiveUtils } from "../utils/ResponsiveUtils";
import { BattleInput } from "../battle/BattleInput";
import { BattleUI } from "../battle/BattleUI";
import { BattleAI } from "../battle/BattleAI";
import { BattleEnvironment } from "../battle/BattleEnvironment";
import { BattleSoundManager } from "../battle/BattleSoundManager";
import { triggerVibration } from "../utils/haptics";
import Phaser from "phaser";
import { CharacterData, GameState, isOnlineMode } from "../types";
import { getFighter } from "../characters/FighterRegistry";
import type { DioFighter } from "../characters/dio";
import { DailyChallenges } from "../systems/DailyChallenges";
import { auth } from "../../firebase/init";
import { MultiplayerManager } from "../systems/MultiplayerManager";
import { stateChangeKey } from "../systems/NetProtocol";
import { animKeyToId, animIdToSuffix } from "../systems/AnimKeyMap";
import { AuraManager } from "../systems/AuraManager";
import { KASHIMO_AMBER_VFX, KASHIMO_LIGHTNING_VFX, KASHIMO_VFX_FRAMES } from "../utils/KashimoTechniques";
import { SPIDERMAN_IRON_VFX, SPIDERMAN_VFX_FRAMES, SPIDERMAN_WEB_VFX } from "../utils/SpidermanTechniques";
import { BATMAN_GADGET_VFX, BATMAN_KNIGHT_VFX, BATMAN_VFX_FRAMES } from "../utils/BatmanTechniques";
import { GHOSTRIDER_BLUEFIRE_VFX, GHOSTRIDER_HELLFIRE_VFX, GHOSTRIDER_VFX_FRAMES } from "../utils/GhostRiderTechniques";
import { BattleIntroRunner, shouldPlayBattleIntro } from "../systems/BattleIntroManager";
import { isLocalSpiderSenseGuard } from "../battle/SpiderSenseGuard";
import { drawSpiderSenseTingle, playSpiderSenseDodge } from "../battle/vfx/SpiderSenseDodge";
import {
  createMobileStepState,
  detectFootfallTransfer,
  sampleDistanceRushFrame,
  updateLocomotionIntent,
  type MobileStepState,
} from "../utils/MobileStepLocomotion";
import {
  AERIAL_MIN_Y,
  beginAerialSpecial,
  canStartAerialSpecial,
  canStartJump,
  createAerialState,
  enterAerialExecute,
  finishAerialSpecial,
  interruptAerialOnDamage,
  isAirborneState,
  isAerialSuspended,
  resetAerialToGround,
  startJump,
  stepAerialPhysics,
  type AerialFighterState,
} from "../systems/AerialCombat";
import { getAerialSpecialProfile } from "../utils/AerialSpecialCatalog";
import { gokuAerialCastKey, gokuFormForLevel } from "../utils/GokuAerialArt";

export default class BattleScene extends Phaser.Scene {
  enemyMaxHp!: number;
  playerMaxHp!: number;
  storyStats?: { attack: number; defense: number; ki: number; speed: number; health: number };
  public trnBtnGroup?: Phaser.GameObjects.Container;
  public p1Aerial: AerialFighterState = createAerialState(280);
  public p2Aerial: AerialFighterState = createAerialState(280);
  private aerialTokenSeq = 0;
  private activeCastAbort: [(() => void) | null, (() => void) | null] = [null, null];
  private activeSpecialAbort: [(() => void) | null, (() => void) | null] = [null, null];
  private aerialHoverInk: [Phaser.GameObjects.Graphics | undefined, Phaser.GameObjects.Graphics | undefined] = [undefined, undefined];

  public battleUI!: BattleUI;
  public effects!: BattleEffects;
  public battleEnvironment!: BattleEnvironment;
  public soundManager!: BattleSoundManager;

  public battleAI!: BattleAI;
  public battleReward!: BattleReward;
  public battleCamera!: BattleCamera;
  public battleInput!: BattleInput;
  public get keys() {
    return this.battleInput?.keys;
  }

  public isIncomingNetworkAction: boolean = false;
  public localPlayerIndex: 1 | 2 = 1;
  private netSyncTimer: number = 0;
  private pingUpdateTimer: number = 0;
  private isMatchPaused: boolean = false;
  private lastSentState: string = "";
  private lastSentTime: number = 0;
  private kiChargeEffects!: KiChargeEffects;
  private chargeBurst: [boolean, boolean] = [false, false];
  private shockGauntletInk: [Phaser.GameObjects.Graphics | undefined, Phaser.GameObjects.Graphics | undefined] = [undefined, undefined];
  private stepStates = new WeakMap<Phaser.GameObjects.Sprite, MobileStepState>();
  private walkPlayback = new WeakMap<Phaser.GameObjects.Sprite, {
    animation: Phaser.Animations.Animation;
    flipX: boolean;
    position: number;
    shadowX: number;
    originOffsetX: number;
    originOffsetY: number;
    stopAt?: number;
    stopPosition?: number;
  }>();
  private walkExit = new WeakMap<Phaser.GameObjects.Sprite, {
    x: number; y: number; started: number;
  }>();
  private remoteTargetX: number = 0;
  private remoteTargetY: number = 0;
  private hasInitialRemotePosition: boolean = false;

  public get mobileJoystickVector() {
    return this.battleInput?.mobileJoystickVector || { x: 0, y: 0 };
  }
  public get mobileP1Attack() {
    return this.battleInput?.mobileP1Attack;
  }
  public get mobileP1KiBlast() {
    return this.battleInput?.mobileP1KiBlast;
  }
  public get mobileP1Defend() {
    return this.battleInput?.mobileP1Defend;
  }
  public get mobileP1Charge() {
    return this.battleInput?.mobileP1Charge;
  }
  public get mobileP1Special() {
    return this.battleInput?.mobileP1Special;
  }
  public get mobileP1Transform() {
    return this.battleInput?.mobileP1Transform;
  }
  public get mobileP1SpecialJustUp() {
    return this.battleInput?.mobileP1SpecialJustUp;
  }
  public set mobileP1Attack(v) {
    if (this.battleInput) this.battleInput.mobileP1Attack = v;
  }
  public set mobileP1KiBlast(v) {
    if (this.battleInput) this.battleInput.mobileP1KiBlast = v;
  }
  public set mobileP1Defend(v) {
    if (this.battleInput) this.battleInput.mobileP1Defend = v;
  }
  public set mobileP1Charge(v) {
    if (this.battleInput) this.battleInput.mobileP1Charge = v;
  }
  public set mobileP1Special(v) {
    if (this.battleInput) this.battleInput.mobileP1Special = v;
  }
  public set mobileP1Transform(v) {
    if (this.battleInput) this.battleInput.mobileP1Transform = v;
  }
  public set mobileP1SpecialJustUp(v) {
    if (this.battleInput) this.battleInput.mobileP1SpecialJustUp = v;
  }

  declare sound:
    | Phaser.Sound.NoAudioSoundManager
    | Phaser.Sound.HTML5AudioSoundManager
    | Phaser.Sound.WebAudioSoundManager;
  declare add: Phaser.GameObjects.GameObjectFactory;
  declare registry: Phaser.Data.DataManager;
  declare time: Phaser.Time.Clock;
  declare input: Phaser.Input.InputPlugin;

  // Mobile Controls Flags
  declare tweens: Phaser.Tweens.TweenManager;
  declare cameras: Phaser.Cameras.Scene2D.CameraManager;
  declare children: Phaser.GameObjects.DisplayList;
  declare scene: Phaser.Scenes.ScenePlugin;
  declare anims: Phaser.Animations.AnimationManager;
  declare cache: Phaser.Cache.CacheManager;
  declare textures: Phaser.Textures.TextureManager;
  declare make: Phaser.GameObjects.GameObjectCreator;
  declare events: Phaser.Events.EventEmitter;

  public player!: Phaser.GameObjects.Sprite;
  public enemy!: Phaser.GameObjects.Sprite;

  public playerData!: CharacterData;
  public enemyData!: CharacterData;

  public playerHp: number = 0;
  public enemyHp: number = 0;
  public lastPlayerHp: number = 0;
  public lastEnemyHp: number = 0;
  public playerKi: number = 0;
  public enemyKi: number = 0;

  public playerTransformLevel: number = 0;
  public enemyTransformLevel: number = 0;
  public playerDefending: boolean = false;
  public enemyDefending: boolean = false;
  public p1DefendStartTime: number = 0;
  public p2DefendStartTime: number = 0;
  private p1WasDefending = false;
  private p2WasDefending = false;
  public p1InvulnerableUntil: number = 0;
  public p2InvulnerableUntil: number = 0;
  public p1DashingUntil: number = 0;
  public p2DashingUntil: number = 0;

  // Parry and Counter-Attack System
  public storyParryCount: number = 0;
  public maxStoryCombo: number = 0;
  public p1CounterBonusUntil: number = 0;
  public p1CounterBonus: number = 1.0;
  public p2CounterBonusUntil: number = 0;
  public p2CounterBonus: number = 1.0;

  // Quebra de Guarda (Guard Break) & Stun Posture System
  public p1GuardGauge: number = 0; // 0 to 100
  public p2GuardGauge: number = 0; // 0 to 100
  public p1ConsecutiveBlocks: number = 0;
  public p2ConsecutiveBlocks: number = 0;
  public p1LastBlockTime: number = 0;
  public p2LastBlockTime: number = 0;
  public p1StunnedUntil: number = 0;
  public p2StunnedUntil: number = 0;

  // Action Flags to prevent spamming
  public p1ActionActive: boolean = false;
  public p1SuperActive: boolean = false;
  public lastP1LeftTime: number = 0;
  public lastP1RightTime: number = 0;
  public p1DashCooldown: boolean = false;
  public isP1Jumping: boolean = false;
  public p2ActionActive: boolean = false;
  public p2SuperActive: boolean = false;
  public lastP2LeftTime: number = 0;
  public lastP2RightTime: number = 0;
  public p2DashCooldown: boolean = false;
  public isP2Jumping: boolean = false;
  public p2BufferedAttack: boolean = false;
  public p2BufferedKiBlast: boolean = false;
  public p2BufferedTransform: boolean = false;

  public p1AttackBuffer: number = 0;
  public p1KiBlastBuffer: number = 0;
  public p1TransformBuffer: number = 0;
  public p2AttackBuffer: number = 0;
  public p2KiBlastBuffer: number = 0;
  public p2TransformBuffer: number = 0;
  public readonly BUFFER_MS = 250;

  public p1Shadow!: Phaser.GameObjects.Ellipse;
  public p2Shadow!: Phaser.GameObjects.Ellipse;
  public p1DebugCircle!: Phaser.GameObjects.Shape;
  public p2DebugCircle!: Phaser.GameObjects.Shape;
  public debugCirclesDestroyed: boolean = false;
  public p1Aura!: Phaser.GameObjects.Shape;
  public p2Aura!: Phaser.GameObjects.Shape;
  private signatureInk: (Phaser.GameObjects.Graphics | undefined)[] = [];
  private signatureGuardPress = [-Infinity, -Infinity];
  private signatureGuardUse = [-Infinity, -Infinity];
  private signaturePose = [0, 0];
  private gokuGuardImpactUntil = [0, 0];
  public p1Shield!: Phaser.GameObjects.Arc;
  public p2Shield!: Phaser.GameObjects.Arc;
  public doomShield?: DoomShieldController;
  private doomShieldPostUpdate?: (_time: number, delta: number) => void;

  public p1SpecialHoldTime: number = 0;
  public p2SpecialHoldTime: number = 0;
  public readonly SUPER_THRESHOLD_MS = 600; // 0.6 second hold for super
  public p1ChargeIndicator!: Phaser.GameObjects.Arc;
  public p2ChargeIndicator!: Phaser.GameObjects.Arc;

  public p1ComboCount: number = 0;
  public p1HitCombo: number = 0;
  public p1HitComboDamage: number = 0;
  public p1LastHitTime: number = 0;
  public p1LastAttackTime: number = 0;
  public p2ComboCount: number = 0;
  public p2HitCombo: number = 0;
  public p2HitComboDamage: number = 0;
  public p2LastHitTime: number = 0;
  public p2LastAttackTime: number = 0;

  private readonly dioTimeStop = new DioTimeStop();
  private thawDioTarget?: () => void;
  private readonly dioKnockdowns = new Set<boolean>();

  public isDioActionLocked(side: boolean) {
    return this.dioKnockdowns.has(side) || this.isDioTimeFrozen(side);
  }

  private playDioRollerKnockdown(side: boolean, target: Phaser.GameObjects.Sprite, attacker: Phaser.GameObjects.Sprite) {
    if (this.dioKnockdowns.has(side) || !target.active) return;
    const toRight = target.x >= attacker.x ? 1 : -1;
    const level = side ? this.playerTransformLevel : this.enemyTransformLevel;
    const floor = (side ? this.p1StartPos : this.p2StartPos).y;
    const frame = this.anims.get(this.getSpriteAnimKey(target, level, "hit"))?.frames[1]?.frame ?? target.frame;
    const land = this.anims.get(this.getSpriteAnimKey(target, level, "land"))?.frames[0]?.frame;
    this.dioKnockdowns.add(side);
    this.stopContinuousCharge(side);
    this.clearChargeIndicator(side);
    this.tweens.killTweensOf(target);
    this.clearWalk(target);
    if (side) {
      this.playerDefending = false;
      this.p1SpecialHoldTime = this.p1AttackBuffer = this.p1KiBlastBuffer = this.p1TransformBuffer = 0;
    } else {
      this.enemyDefending = false;
      this.p2SpecialHoldTime = this.p2AttackBuffer = this.p2KiBlastBuffer = this.p2TransformBuffer = 0;
    }
    this.setActionState(side, true);
    const anchorY = .9;
    const body = this.add.image(target.x, target.y + (anchorY - target.originY) * target.displayHeight, frame.texture.key, frame.name)
      .setOrigin(.5, anchorY).setScale(target.scaleX, target.scaleY).setFlipX(target.flipX).setDepth(3).setName("dio-roller-knockdown");
    const goal = Phaser.Math.Clamp(target.x + toRight * 54, 58, 1942);
    const landedY = floor + (anchorY - .5) * target.displayHeight + 16;
    const hide = () => { if (target.active) target.setVisible(false); };
    hide();
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, hide);
    const clean = () => {
      this.events.off(Phaser.Scenes.Events.POST_UPDATE, hide);
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, clean);
      this.dioKnockdowns.delete(side);
      if (body.active) body.destroy();
      if (target.active) target.setVisible(true).setAlpha(1);
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, clean);
    this.tweens.add({
      targets: body, x: goal, y: landedY, angle: toRight * 85, duration: 165, ease: "Quad.easeIn",
      onComplete: () => {
        this.createImpactEffect(goal, landedY + 10, 0xe0bb86, "block");
        this.time.delayedCall(115, () => {
          if (!body.active || this.isBattleOver) { clean(); return; }
          const uprightY = floor + (anchorY - .5) * target.displayHeight;
          this.tweens.add({
            targets: body, angle: 0, y: uprightY, duration: 245, ease: "Cubic.easeOut",
            onUpdate: tween => {
              if (land && tween.progress > .59 && body.frame !== land) body.setTexture(land.texture.key, land.name);
            },
            onComplete: () => {
              clean();
              if (!target.active || !this.scene.isActive() || this.isBattleOver) return;
              target.setPosition(goal, floor).setRotation(0).setScale(3);
              this.playFighterAnimation(target, level, "idle");
              this.setActionState(side, false);
            },
          });
        });
      },
    });
  }

  public isDioTimeFrozen(side: boolean) { return this.dioTimeStop.isFrozen(side); }

  private clearDioTimeStop() {
    this.dioTimeStop.reset();
    this.thawDioTarget?.();
    this.thawDioTarget = undefined;
  }

  public startDioTimeStop(owner: boolean) {
    const target = owner ? this.enemy : this.player;
    if (!target?.active || this.isBattleOver || !this.dioTimeStop.begin(owner)) return false;
    const victim = !owner;
    const resumeAnimation = target.anims.isPlaying && !target.anims.isPaused;
    const pausedTweens = this.tweens.getTweensOf(target).filter(tween => !tween.isPaused());
    pausedTweens.forEach(tween => tween.pause());
    const holdX = target.x, holdY = target.y, holdRotation = target.rotation;
    this.stopContinuousCharge(victim);
    if (victim) {
      this.playerDefending = false;
      this.p1SpecialHoldTime = this.p1AttackBuffer = this.p1KiBlastBuffer = this.p1TransformBuffer = 0;
    } else {
      this.enemyDefending = false;
      this.p2SpecialHoldTime = this.p2AttackBuffer = this.p2KiBlastBuffer = this.p2TransformBuffer = 0;
    }
    this.clearChargeIndicator(victim);
    const hold = () => {
      if (!target.active) return;
      target.anims.pause();
      target.setPosition(holdX, holdY).setRotation(holdRotation);
    };
    target.setTint(0xd1becf);
    hold();
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, hold);
    this.thawDioTarget = () => {
      this.events.off(Phaser.Scenes.Events.POST_UPDATE, hold);
      if (!target.active) return;
      target.clearTint();
      if (resumeAnimation) target.anims.resume();
      for (const tween of pausedTweens) if (!tween.isDestroyed()) tween.resume();
    };
    return true;
  }

  public isBattleOver: boolean = false;
  public isIntroActive: boolean = false;
  private battleIntro?: BattleIntroRunner;
  private p1WasLeft: boolean = true;
  public turnTimer?: Phaser.Time.TimerEvent;
  public regenTimer?: Phaser.Time.TimerEvent;
  public aiMoveDir: number = 0;
  public gameState!: GameState;

  // Position tuned for 64px tall sprites (scaled 3x)
  // Center Y at 280 ensures feet land around Y=460 (Ground Level)
  public readonly p1StartPos = { x: 200, y: 280 };
  public readonly p2StartPos = { x: 760, y: 280 };

  constructor() {
    super("BattleScene");
  }

  create() {
    this.clearDioTimeStop();
    this.dioKnockdowns.clear();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.clearDioTimeStop, this);
    installLuffyGear5Ribbon(this);
    this.cameras.main.fadeIn(300, 0, 0, 0);
    this.soundManager = new BattleSoundManager(this);
    this.battleAI = new BattleAI(this);
    this.gameState = this.registry.get("gameState") as GameState;
    this.isBattleOver = false;
    this.isIntroActive = false;
    this.battleIntro?.destroy();
    this.battleIntro = undefined;
    this.input.addPointer(3); // Support up to 4 touches (1 default + 3 added)
    this.p1ActionActive = false;
    this.p2ActionActive = false;
    this.p2BufferedAttack = false;
    this.p2BufferedKiBlast = false;
    this.p2BufferedTransform = false;
    this.p1AttackBuffer = 0;
    this.p1KiBlastBuffer = 0;
    this.p1TransformBuffer = 0;
    this.p2AttackBuffer = 0;
    this.p2KiBlastBuffer = 0;
    this.p2TransformBuffer = 0;
    this.p1SpecialHoldTime = 0;
    this.p2SpecialHoldTime = 0;

    // Reset transform levels to fix auto-transformation bug on rematch
    this.playerTransformLevel = 0;
    this.enemyTransformLevel = 0;
    this.playerKi = 0;
    this.enemyKi = 0;
    this.p1ComboCount = 0;
    this.p2ComboCount = 0;
    this.p1HitCombo = 0;
    this.p2HitCombo = 0;
    this.p1HitComboDamage = 0;
    this.p2HitComboDamage = 0;

    // Reset Parry & Counter System
    this.storyParryCount = 0;
    this.maxStoryCombo = 0;
    this.p1CounterBonusUntil = 0;
    this.p1CounterBonus = 1.0;
    this.p2CounterBonusUntil = 0;
    this.p2CounterBonus = 1.0;

    // Reset Guard Break Posture System
    this.p1GuardGauge = 0;
    this.p2GuardGauge = 0;
    this.p1ConsecutiveBlocks = 0;
    this.p2ConsecutiveBlocks = 0;
    this.p1LastBlockTime = 0;
    this.p2LastBlockTime = 0;
    this.p1StunnedUntil = 0;
    this.p2StunnedUntil = 0;
    this.signatureInk = [];
    this.signatureGuardPress = [-Infinity, -Infinity];
    this.signatureGuardUse = [-Infinity, -Infinity];
    this.signaturePose = [0, 0];
    this.gokuGuardImpactUntil = [0, 0];
    this.p1DefendStartTime = 0;
    this.p2DefendStartTime = 0;
    this.p1WasDefending = false;
    this.p2WasDefending = false;
    if (this.doomShieldPostUpdate) {
      this.events.off(Phaser.Scenes.Events.POST_UPDATE, this.doomShieldPostUpdate);
      this.doomShieldPostUpdate = undefined;
    }
    this.doomShield?.destroy();
    this.doomShield = new DoomShieldController(this);
    this.doomShieldPostUpdate = (_time: number, delta: number) => {
      if (!this.doomShield || !this.scene.isActive()) return;
      if (this.playerData?.key === "doom") {
        const allow = !this.isIntroActive && !this.isBattleOver && this.playerDefending && this.time.now >= this.p1StunnedUntil;
        this.doomShield.sync(true, this.player, allow, this.playerTransformLevel, delta);
      }
      if (this.enemyData?.key === "doom") {
        const allow = !this.isIntroActive && !this.isBattleOver && this.enemyDefending && this.time.now >= this.p2StunnedUntil;
        this.doomShield.sync(false, this.enemy, allow, this.enemyTransformLevel, delta);
      }
    };
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, this.doomShieldPostUpdate);

    enforceAvailableModes(this.gameState);
    const chars = this.gameState.characters;
    this.playerData =
      chars.find((c) => c.id === this.gameState.p1CharacterId) || chars[0];

    if (
      this.gameState.gameMode === "local_pvp" ||
      this.gameState.gameMode === "tournament" ||
      isOnlineMode(this.gameState.gameMode) || this.gameState.gameMode === "story"
    ) {
      this.enemyData =
        chars.find((c) => c.id === this.gameState.p2CharacterId) || chars[1];
    } else {
      const available = chars.filter((c) => c.id !== this.playerData.id);
      this.enemyData =
        available[Phaser.Math.Between(0, available.length - 1)] || chars[1];
    }

    loadActiveFighterIllustrations(this, [this.playerData.key, this.enemyData.key]);
    const activeMotionKeys = [
      this.playerData.key,
      this.enemyData.key,
      this.playerData.baseKey,
      this.enemyData.baseKey,
    ].filter((k): k is string => Boolean(k) && k !== "custom_999");
    loadActiveFighterMotionAtlases(this, activeMotionKeys, () => {
      if (this.playerData.key === "custom_999") ensureCustomAppearance(this, this.playerData);
      if (this.enemyData.key === "custom_999" && this.enemyData.key !== this.playerData.key) {
        ensureCustomAppearance(this, this.enemyData);
      }
      for (const sprite of [this.player, this.enemy]) {
        if (!sprite?.active) continue;
        const cur = sprite.anims.currentAnim?.key;
        if (cur && /_(idle|walk|genki)$/.test(cur) && this.anims.exists(cur)) {
          sprite.play(cur, false);
          this.syncStanceGround(sprite);
        }
      }
    });

    // Rebuild local/cloud custom saves before creating either fighter sprite.
    ensureCustomAppearance(this,this.playerData);
    if(this.enemyData.key!==this.playerData.key)ensureCustomAppearance(this,this.enemyData);

    // Set arena to back depth
    const arenas = [
      "arena",
      "arena_namek",
      "arena_city",
      "arena_tournament",
      "arena_ice",
      "arena_lava",
      "arena_desert",
      "arena_dark",
    ];
    let selectedArena = this.gameState.selectedArena;
    if (this.gameState.gameMode === "tournament") {
      selectedArena = "arena_tournament";
    } else if (!selectedArena || selectedArena === "random") {
      selectedArena = Phaser.Utils.Array.GetRandom(arenas);
    }
    const mapWidth = ARENA_WIDTH;
    // Render the high-definition battle stage in true 16:9 aspect ratio with smooth parallax depth
    const bgImage = this.add
      .image(480, 270, selectedArena)
      .setDisplaySize(2200, 1238)
      .setScrollFactor(0.22, 0.22)
      .setDepth(-10);

    if (bgImage.texture) {
      bgImage.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    }

    // Intelligently balance background tone so fighting characters stand out with rich contrast
    if (bgImage.postFX && !this.gameState.settings?.lowPerformanceMode) {
      const bgMatrix = bgImage.postFX.addColorMatrix();
      // Gentle contrast and saturation tuning
      bgMatrix.contrast(0.03);
      bgMatrix.brightness(0.97);
      // Keep the illustrated architecture and ink edges crisp.
    }

    this.battleEnvironment = new BattleEnvironment(this, bgImage, selectedArena);

    this.battleCamera = new BattleCamera(this);
    this.battleCamera.setupCamera(mapWidth);

    // Create energy particle texture if it doesn't exist
    if (!this.textures.exists("energy_particle")) {
      const gfx = this.make.graphics({ x: 0, y: 0 }, false);
      gfx.fillStyle(0xffffff, 1);
      gfx.fillCircle(8, 8, 8);
      gfx.generateTexture("energy_particle", 16, 16);
    }

    if (this.cache.audio.exists("bgm_menu")) this.sound.stopByKey("bgm_menu");
    if (this.cache.audio.exists("bgm_battle")) {
      this.sound.stopByKey("bgm_battle");
      const bgmEnabled = this.registry.get("bgmEnabled") !== false;
      const bgmVol = this.registry.get("bgmVolume") ?? 0.4;
      this.sound.play("bgm_battle", { loop: true, volume: bgmEnabled ? bgmVol : 0 });
    }

    this.createFighterSprites();
    this.battleCamera.followFighters(this.player,this.enemy,this.arenaGroundY(),0);
    this.kiChargeEffects = new KiChargeEffects(this);
    this.chargeBurst = [false, false];
    const isStoryMode = this.gameState.gameMode === "story";
    const storyStats = isStoryMode ? this.gameState.storyState?.stats : null;
    const healthBonus = storyStats ? StoryStatsMath.getHealthBonus(storyStats.health) : 0;
    this.playerMaxHp = this.playerData.maxHp + healthBonus;
    this.playerHp = this.playerMaxHp;
    
    let p2HpBonus = 0;
    if (isStoryMode) {
      if (this.gameState.storyEnemyState) {
        p2HpBonus = this.gameState.storyEnemyState.hpBonus;
      } else if (this.gameState.storyState) {
        const stage = this.gameState.storyState.stage || 1;
        const playerLvl = this.gameState.storyState.level || 1;
        const isBoss = stage % 5 === 0;
        const enemyLvl = StoryStatsMath.getEnemyLevel(stage, playerLvl);
        const scaling = StoryStatsMath.getEnemyScaling(playerLvl, enemyLvl, isBoss);
        p2HpBonus = scaling.hpBonus;
      }
    }
    this.enemyMaxHp = this.enemyData.maxHp + p2HpBonus;
    this.enemyHp = this.enemyMaxHp;

    this.lastPlayerHp = this.playerHp;
    this.lastEnemyHp = this.enemyHp;
    this.playerKi = 0;
    this.enemyKi = 0;

    this.effects = new BattleEffects(this);
    this.battleUI = new BattleUI(this);
    this.battleReward = new BattleReward(this);
    this.battleUI.createUI(
      this.playerData,
      this.enemyData,
      this.gameState.gameMode,
      this.gameState.arcadeRound,
    );

    if (this.gameState.gameMode === "training") {
      const bounds = ResponsiveUtils.getSafeBounds(this);
      this.add.text(bounds.centerX, Math.max(54, bounds.top + 52), "MODO TREINO", {
        fontSize: "20px",
        fontStyle: "bold",
        color: "#2ecc71",
        stroke: "#000",
        strokeThickness: 4,
        fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif"
      }).setOrigin(0.5).setScrollFactor(0).setDepth(15);
    }
    this.battleInput = new BattleInput(this);
    this.battleInput.createInputs();
    this.battleInput.createMobileControls();
    this.p1Aerial = createAerialState(this.p1StartPos.y);
    this.p2Aerial = createAerialState(this.p2StartPos.y);
    this.activeCastAbort = [null, null];
    this.activeSpecialAbort = [null, null];
    this.aerialHoverInk = [undefined, undefined];
    this.aerialTokenSeq = 0;

    this.localPlayerIndex = this.registry.get("localPlayerIndex") || 1;
    this.isIncomingNetworkAction = false;
    this.netSyncTimer = 0;
    this.hasInitialRemotePosition = false;

    if (isOnlineMode(this.gameState.gameMode)) {
      const mm_ext = MultiplayerManager.getInstance();
      mm_ext.onMatchPausedCallback = () => {
        this.isMatchPaused = true;
        if (this.battleUI) this.battleUI.setPaused(true);
        // Pause players visually?
      };
      mm_ext.onMatchResumedCallback = () => {
        this.isMatchPaused = false;
        if (this.battleUI) this.battleUI.setPaused(false);
      };

      const mm = MultiplayerManager.getInstance();

      this.time.delayedCall(100, () => {
        if (!this.scene.isActive() || !this.battleUI) return;
        const p2Name = this.registry.get("p2Name") || "Inimigo";
        if (this.localPlayerIndex === 2) {
          if (this.battleUI.p1NameText)
            this.battleUI.p1NameText.setText(p2Name.toUpperCase());
          if (this.battleUI.p2NameText)
            this.battleUI.p2NameText.setText(
              this.getPlayerName().toUpperCase(),
            );
        } else {
          if (this.battleUI.p2NameText)
            this.battleUI.p2NameText.setText(p2Name.toUpperCase());
        }
      });

      mm.onRemoteStateCallback = (state: any) => {
        const target = this.localPlayerIndex === 1 ? this.enemy : this.player;
        if (target && target.active) {
          const frozenRemote = this.isDioTimeFrozen(this.localPlayerIndex === 2);
          // Decompress state
          const s_x = state.x;
          const s_y = state.y;
          const s_flipX = state.f === 1;
          const s_rotation = state.r;
          const s_anim_id = state.a;
          const s_hp = state.h;
          const s_ki = state.k;
          const s_actionActive = !!(state.flags & 1);
          const s_transformLevel = state.tl;
          const s_defending = !!(state.flags & 2);
          const s_isJumping = !!(state.flags & 4);
          const s_superActive = !!(state.flags & 8);

          if (!this.hasInitialRemotePosition) {
            target.x = s_x;
            target.y = s_y;
            this.hasInitialRemotePosition = true;
          }
          this.remoteTargetX = s_x;
          this.remoteTargetY = s_y;

          if (!frozenRemote) {
            target.setFlipX(s_flipX);
            target.setRotation(s_rotation);
          }

          const opponentData = this.localPlayerIndex === 1 ? this.enemyData : this.playerData;
          const animSuffix = animIdToSuffix(s_anim_id);
          // The network level increments when the move starts. Its anticipation
          // cels still belong to the old form until the sender switches to idle.
          const animationLevel = animSuffix === "transform" ? Math.max(0, s_transformLevel - 1) : s_transformLevel;
          const airCastPhase = animSuffix === "aircastwindup" ? "windup"
            : animSuffix === "aircastrelease" ? "release"
            : animSuffix === "aircastrecovery" ? "recovery" : undefined;
          const castPhase = animSuffix === "castwindup" ? "windup"
            : animSuffix === "castrelease" ? "release"
            : animSuffix === "castrecovery" ? "recovery" : undefined;
          const airKey = airCastPhase && opponentData.key === "goku"
            ? gokuAerialCastKey(gokuFormForLevel(s_transformLevel), airCastPhase)
            : undefined;
          const anyCastPhase = castPhase ?? airCastPhase;
          const fullAnimKey = airKey && this.anims.exists(airKey)
            ? airKey
            : anyCastPhase
              ? this.getSpriteCastAnimKey(target, s_transformLevel, anyCastPhase, s_superActive) ?? this.getAnimKey(opponentData.key, s_transformLevel, "special")
              : this.getAnimKey(opponentData.key, animationLevel, animSuffix);

          if (
            !frozenRemote && target.anims &&
            this.anims.exists(fullAnimKey) &&
            target.anims.currentAnim?.key !== fullAnimKey
          ) {
            const releaseIndex = animSuffix === "chargerecovery"
              ? kiChargeRecoveryIndex(String(target.frame.name)) : undefined;
            if (releaseIndex !== undefined) {
              target.play({ key: fullAnimKey, startFrame: releaseIndex });
            } else if (animSuffix === "guardrecovery") {
              target.play({ key: fullAnimKey, startFrame: guardReleaseFrame(String(target.frame.name)) });
            } else {
              target.play(fullAnimKey, true);
            }
          }

          if (this.localPlayerIndex === 1) {
            this.enemyHp = s_hp;
            this.enemyKi = s_ki;
            this.p2ActionActive = s_actionActive;
            this.enemyTransformLevel = s_transformLevel;
            this.enemyDefending = !frozenRemote && s_defending;
            this.isP2Jumping = s_isJumping;
            this.p2SuperActive = s_superActive;
          } else {
            this.playerHp = s_hp;
            this.playerKi = s_ki;
            this.p1ActionActive = s_actionActive;
            this.playerTransformLevel = s_transformLevel;
            this.playerDefending = !frozenRemote && s_defending;
            this.isP1Jumping = s_isJumping;
            this.p1SuperActive = s_superActive;
          }
        }
      };

      mm.onRemoteActionCallback = (action: any) => {
        this.isIncomingNetworkAction = true;
        try {
          switch (action.type) {
            case "dash":
              this.performDash(action.isPlayer, action.dir);
              break;
            case "jump":
              this.performJump(action.isPlayer);
              break;
            case "attack":
              this.performAttack(action.isPlayer, action.attackType);
              break;
            case "special":
              this.performSpecial(action.isPlayer, action.isSuper, Boolean(action.aerial));
              break;
            case "dio-alarm":
              if (typeof action.isPlayer === "boolean" && action.isPlayer !== (this.localPlayerIndex === 1)) {
                this.playDioFollowup(action.isPlayer, true);
              }
              break;
            case "transform":
              this.performTransform(action.isPlayer);
              break;
            case "hit":
              this.takeDamage(action.isPlayer, action.damage, true, false,
                action.reaction === "dio-roller" ? "dio-roller" : undefined);
              break;
            case "intro-skip":
            case "intro-end":
              if (this.isIntroActive && this.battleIntro) {
                this.battleIntro.finish(action.type === "intro-skip");
              }
              break;
          }
        } catch (e) {
          console.error("Error executing remote action", e);
        } finally {
          this.isIncomingNetworkAction = false;
        }
      };

      mm.onConnectionStatusCallback = (status) => {
        if (this.isBattleOver || status !== "disconnected") return;
        if (this.battleUI) this.battleUI.showLog("CONEXÃO PERDIDA!");
        this.isBattleOver = true;
        this.time.delayedCall(3000, () => {
          mm.disconnect();
          transitionTo(this, "MenuScene");
        });
      };

      mm.onOpponentLeftCallback = () => {
        if (this.isBattleOver) return;
        if (this.battleUI) this.battleUI.showLog("OPONENTE SAIU! VITORIA!");
        this.isBattleOver = true;

        this.time.delayedCall(3000, () => {
          mm.disconnect();
          transitionTo(this, "MenuScene");
        });
      };
    }

    const startMatch = () => {
      if (!this.scene.isActive()) return;
      if (this.battleUI) this.battleUI.showLog("FIGHT START!");
      if (
        this.gameState.gameMode !== "local_pvp" &&
        this.gameState.gameMode !== "training" &&
        !isOnlineMode(this.gameState.gameMode)
      ) {
        if (this.battleAI) this.battleAI.startAILoop();
      }
    };
    const p1IntroKey = this.playerData.key === "custom_999" ? this.playerData.baseKey : this.playerData.key;
    const p2IntroKey = this.enemyData.key === "custom_999" ? this.enemyData.baseKey : this.enemyData.key;
    if (shouldPlayBattleIntro(p1IntroKey, p2IntroKey)) {
      this.isIntroActive = true;
      this.battleIntro = new BattleIntroRunner(this);
      const beginIntro = () => {
        if (!this.isIntroActive || !this.battleIntro) return;
        this.battleIntro.start(
          p1IntroKey || "",
          p2IntroKey || "",
          () => {
            const wasNatural = this.battleIntro?.phase === "finished";
            this.isIntroActive = false;
            this.battleIntro = undefined;
            if (wasNatural && isOnlineMode(this.gameState.gameMode) && this.localPlayerIndex === 1) {
              this.emitNetworkAction({ type: "intro-end" });
            }
            startMatch();
          },
          () => {
            if (isOnlineMode(this.gameState.gameMode)) {
              this.emitNetworkAction({ type: "intro-skip" });
            }
          },
        );
      };
      beginIntro();
    } else {
      this.time.delayedCall(1000, startMatch);
    }

    // Passive Ki regeneration
    this.regenTimer = this.time.addEvent({
      delay: 500,
      loop: true,
      callback: () => {
        if (this.isBattleOver || this.isIntroActive || !this.scene.isActive()) return;
        this.modifyKi(true, 1);
        this.modifyKi(false, 1);
      },
    });

    // Clean up when scene shuts down / destroys
    this.events.on(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
    this.events.on(Phaser.Scenes.Events.DESTROY, this.handleDestroy, this);
  }

  update(time: number, delta: number) {
    if (this.dioTimeStop.step(delta)) this.clearDioTimeStop();

    if (isOnlineMode(this.gameState.gameMode) && this.battleUI) {
      this.pingUpdateTimer += delta;
      if (this.pingUpdateTimer > 1000) {
        this.pingUpdateTimer = 0;
        this.battleUI.updatePing(MultiplayerManager.getInstance().currentPing);
      }
    }
    
    if (this.isMatchPaused) return; // Freeze logic if paused

    if (this.battleEnvironment) this.battleEnvironment.update(time, delta);
    if (this.battleInput) this.battleInput.update();

    // Impact freeze: controls keep tracking above, the fight resumes in a few ms
    if (this.isHitStopped) {
      if (this.gameState.gameMode === "local_pvp" && this.p2ActionActive) {
        this.battleInput?.checkActionJustUp("special", false);
      }
      return;
    }

    if (this.isIntroActive) {
      this.battleIntro?.update(delta);
      this.battleCamera?.followFighters(this.player, this.enemy, this.arenaGroundY(), delta);
      return;
    }
    if (this.isBattleOver || !this.keys || !this.scene.isActive()) return;

    const playerIsLeft = this.player.x <= this.enemy.x;
    if (playerIsLeft !== this.p1WasLeft) {
      this.p1WasLeft = playerIsLeft;
      this.playTurnTransitionEffect();
    }

    if (!this.debugCirclesDestroyed) {
      if (this.p1DebugCircle) this.p1DebugCircle.destroy();
      if (this.p2DebugCircle) this.p2DebugCircle.destroy();
      this.debugCirclesDestroyed = true;
    }

    if (this.playerHp > this.lastPlayerHp) {
      this.createHealEffect(this.player.x, this.player.y, this.playerHp - this.lastPlayerHp);
    }
    if (this.enemyHp > this.lastEnemyHp) {
      this.createHealEffect(this.enemy.x, this.enemy.y, this.enemyHp - this.lastEnemyHp);
    }
    this.lastPlayerHp = this.playerHp;
    this.lastEnemyHp = this.enemyHp;

    // Movement is tuned for 60 fps; scale it by the real frame time so fighters move at
    // the same speed on slow machines and high-refresh screens (capped to avoid jumps).
    const frameScale = Math.min(delta, 1000 / 15) / (1000 / 60);

    // Record when each fighter starts defending, whatever set the flag (keyboard, CPU,
    // network). Without this P2's start time stayed 0 and any block was an instant guard break.
    if (this.playerDefending && !this.p1WasDefending) this.p1DefendStartTime = this.time.now;
    if (this.enemyDefending && !this.p2WasDefending) this.p2DefendStartTime = this.time.now;
    this.p1WasDefending = this.playerDefending;
    this.p2WasDefending = this.enemyDefending;

    // --- POSTURE & GUARD RECOVERY / EXTENDED DEFENSE SYSTEM ---
    // Player 1 Posture Tracking
    if (this.playerDefending) {
      const p1DefDuration = this.time.now - this.p1DefendStartTime;
      // Holding defense continuously without parrying accumulates posture pressure
      if (p1DefDuration > 1400) {
        this.p1GuardGauge = Math.min(100, this.p1GuardGauge + delta * 0.04);
        if (this.p1GuardGauge >= 100 || p1DefDuration >= 3800) {
          this.triggerGuardBreak(true);
        }
      }
    } else if (this.time.now - this.p1LastBlockTime > 1100) {
      // Natural stance recovery when not defending
      if (this.p1GuardGauge > 0) {
        this.p1GuardGauge = Math.max(0, this.p1GuardGauge - delta * 0.035);
        if (this.p1GuardGauge === 0) this.p1ConsecutiveBlocks = 0;
      }
    }

    // Player 2 Posture Tracking
    if (this.enemyDefending) {
      const p2DefDuration = this.time.now - this.p2DefendStartTime;
      if (p2DefDuration > 1400) {
        this.p2GuardGauge = Math.min(100, this.p2GuardGauge + delta * 0.04);
        if (this.p2GuardGauge >= 100 || p2DefDuration >= 3800) {
          this.triggerGuardBreak(false);
        }
      }
    } else if (this.time.now - this.p2LastBlockTime > 1100) {
      if (this.p2GuardGauge > 0) {
        this.p2GuardGauge = Math.max(0, this.p2GuardGauge - delta * 0.035);
        if (this.p2GuardGauge === 0) this.p2ConsecutiveBlocks = 0;
      }
    }

    if (this.battleUI)
      this.battleUI.updateBars(
        this.playerHp / (this.playerMaxHp || this.playerData.maxHp),
        this.enemyHp / (this.enemyMaxHp || this.enemyData.maxHp),
        this.playerKi / 100,
        this.enemyKi / 100,
        this.p1GuardGauge / 100,
        this.p2GuardGauge / 100,
      );

    if (this.playerHp <= 0 || this.enemyHp <= 0) {
      this.isBattleOver = true;
      this.cancelActiveSpecial(true);
      this.cancelActiveSpecial(false);
      this.p1Aerial = resetAerialToGround(this.p1Aerial, this.p1StartPos.y);
      this.p2Aerial = resetAerialToGround(this.p2Aerial, this.p2StartPos.y);
      this.isP1Jumping = false;
      this.isP2Jumping = false;
      this.aerialHoverInk[0]?.clear();
      this.aerialHoverInk[1]?.clear();
      this.time.timeScale = 0.15;
      if (this.battleCamera) this.battleCamera.shake(600, 0.003);
      else this.cameras.main.shake(600, 0.003);

      this.time.delayedCall(105, () => {
        this.time.timeScale = 1;
        // Online guests control P2, so their result is P2's
        const localIsP2 = isOnlineMode(this.gameState.gameMode) && this.localPlayerIndex === 2;
        this.cleanupAndShowVictory(localIsP2 ? this.enemyHp > 0 : this.playerHp > 0);
      });
      return;
    }

    const prevPlayerX = this.player.x;
    const prevEnemyX = this.enemy.x;

    // Network state stream sync
    if (isOnlineMode(this.gameState.gameMode)) {
      // Interpolate remote player with Snapshot Linear Interpolation (Lerp)
      const target = this.localPlayerIndex === 1 ? this.enemy : this.player;
      const net=MultiplayerManager.getInstance();
      if (target?.active && this.hasInitialRemotePosition && net.hasRemotePosition()) {
        const interp = net.updateInterpolation(delta);
        target.x = Phaser.Math.Clamp(interp.x,ARENA_WALL_LEFT,ARENA_WALL_RIGHT);
        target.y = interp.y;
        if (!target.getData("isAttacking")) {
          target.setRotation(interp.rotation);
        }
      }

      this.netSyncTimer += delta;
      if (this.netSyncTimer >= 33) {
        // Throttle to ~30 Hz for smoother internet play without flooding
        this.netSyncTimer = 0;
        const localIdx = this.localPlayerIndex;
        const activeObj = localIdx === 1 ? this.player : this.enemy;
        if (activeObj && activeObj.active) {
          const localAerial = localIdx === 1 ? this.p1Aerial : this.p2Aerial;
          const stateData = {
            x: Math.round(activeObj.x),
            y: Math.round(activeObj.y),
            f: activeObj.flipX ? 1 : 0,
            r: Math.round(activeObj.rotation * 10) / 10,
            a: animKeyToId(activeObj.anims.currentAnim?.key || ""),
            h: Math.round(localIdx === 1 ? this.playerHp : this.enemyHp),
            k: Math.round(localIdx === 1 ? this.playerKi : this.enemyKi),
            tl:
              localIdx === 1
                ? this.playerTransformLevel
                : this.enemyTransformLevel,
            flags:
              ((localIdx === 1 ? this.p1ActionActive : this.p2ActionActive) ? 1 : 0) |
              ((localIdx === 1 ? this.playerDefending : this.enemyDefending) ? 2 : 0) |
              ((localIdx === 1 ? this.isP1Jumping : this.isP2Jumping) ? 4 : 0) |
              ((localIdx === 1 ? this.p1SuperActive : this.p2SuperActive) ? 8 : 0) |
              (isAerialSuspended(localAerial) ? 16 : 0),
          };
          // Turning around, HP, Ki and transforms must go out on the next tick too,
          // not wait for the heartbeat
          const stateKey = stateChangeKey(stateData);
          const now = Date.now();
          const forceHeartbeat = now - this.lastSentTime > 500;

          if (stateKey !== this.lastSentState || forceHeartbeat) {
            this.lastSentState = stateKey;
            this.lastSentTime = now;
            MultiplayerManager.getInstance().emitState(stateData);
          }
        }
      }
    }

    // Auto-heal character positions (prevent getting stuck outside bounds)
    const bounds = { minX: 50, maxX: 1950, minY: AERIAL_MIN_Y, maxY: 440 };
    if (this.player && this.player.active && this.enemy && this.enemy.active) {
      this.updateAerialCombat(delta);
    }

    if (this.player && this.player.active && this.enemy && this.enemy.active) {
      let playerWalk: string | undefined;
      let enemyWalk: string | undefined;
      // --- PLAYER 1 (LEFT FIGHTER) MOVEMENT CONTROL ---
      const isP1Local =
        !isOnlineMode(this.gameState.gameMode) || this.localPlayerIndex === 1;

      if (
        isP1Local && !this.isDioActionLocked(true) &&
        !this.p1ActionActive &&
        !this.tweens.isTweening(this.player) &&
        !this.isP1Jumping
      ) {
        if (this.battleInput && this.battleInput.mobileP1Dash !== 0) {
            this.performDash(true, this.battleInput.mobileP1Dash);
            this.battleInput.mobileP1Dash = 0;
        } else if (this.battleInput && this.battleInput.checkActionJustDown("left", true)) {
          if (time - this.lastP1LeftTime < 300) {
            this.performDash(true, -1);
          }
          this.lastP1LeftTime = time;
        } else if (this.battleInput && this.battleInput.checkActionJustDown("right", true)) {
          if (time - this.lastP1RightTime < 300) {
            this.performDash(true, 1);
          }
          this.lastP1RightTime = time;
        }

        let moveSpeed = 6 * frameScale * luffyWalkMultiplier(this.playerData.key, this.playerTransformLevel);
        if (this.gameState.gameMode === "story") {
          const speedStat = this.gameState.storyState?.stats.speed || 0;
          const speedBonus = StoryStatsMath.getSpeedBonus(speedStat);
          moveSpeed += speedBonus * frameScale;
        }
        const p1BusyMove = this.playerDefending || !!(this.battleInput && this.battleInput.checkActionDown("charge", true));
        let isMoving = false;
        let p1Dir: -1 | 0 | 1 = 0;

        if (!p1BusyMove && this.battleInput) {
          if (this.battleInput.checkActionDown("left", true)) p1Dir = -1;
          else if (this.battleInput.checkActionDown("right", true)) p1Dir = 1;
        }
        const p1Joy = this.battleInput?.mobileJoystickVector;
        const p1StickMag = p1Joy && Math.abs(p1Joy.x) > 0.22 ? Math.min(1, Math.hypot(p1Joy.x, p1Joy.y)) : 0;
        const p1PrevStep = this.stepStates.get(this.player) ?? createMobileStepState();
        const p1Step = updateLocomotionIntent({
          prev: p1PrevStep,
          dir: p1Dir,
          stickMagnitude: p1StickMag,
          deltaMs: delta,
          nowMs: this.time.now,
          canAccelerate: !isOnlineMode(this.gameState.gameMode),
          wheeled: this.playerData.key === "optimus" && this.playerTransformLevel > 0,
        });
        this.stepStates.set(this.player, p1Step);

        if (p1BusyMove) {
          // Cannot move while defending/charging
          this.player.setFlipX(this.player.x > this.enemy.x);
        } else if (p1Dir !== 0) {
          this.player.x += p1Dir * moveSpeed * p1Step.speedMultiplier;
          this.player.setFlipX(p1Dir < 0);
          isMoving = true;
          if (p1Step.justStartedOrPivoted) {
            this.battleEnvironment?.groundContact(this.player.x, this.arenaGroundY(), p1Dir, false, 0.6);
          }
        } else if (p1Step.phase === "brake" && p1Step.brakeDir !== 0 && p1Step.speedMultiplier > 0) {
          this.player.x += p1Step.brakeDir * moveSpeed * p1Step.speedMultiplier;
          this.player.setFlipX(p1Step.brakeDir < 0);
        } else {
          this.player.setFlipX(this.player.x > this.enemy.x);
        }

        if (isMoving && !p1BusyMove) {
          const walkAnim = this.getAnimKey(
            this.playerData.key,
            this.playerTransformLevel,
            "walk",
          );
          playerWalk = walkAnim;
        } else if (!this.p1ActionActive && !p1BusyMove) {
          const idleAnim = this.getAnimKey(
            this.playerData.key,
            this.playerTransformLevel,
            "idle",
          );
          if (this.player.anims.currentAnim?.key !== idleAnim && !this.isLocomotionAnim(this.player.anims.currentAnim?.key) && !this.preserveIdleTransition(this.player)) {
            this.player.play(idleAnim, true);
          }
          this.player.setRotation(0);
          if (!isAirborneState(this.p1Aerial)) {
            this.player.y = Phaser.Math.Linear(
              this.player.y,
              this.p1StartPos.y,
              0.2,
            );
          }
        }

        if (
          !this.playerDefending &&
          this.battleInput && this.battleInput.checkActionDown("up", true) &&
          !this.isP1Jumping
        ) {
          this.performJump(true);
        }

        this.player.x = placeArenaStep(prevPlayerX,this.player.x,this.enemy.x,this.player.y-this.enemy.y);
        this.player.y = Phaser.Math.Clamp(
          this.player.y,
          bounds.minY,
          bounds.maxY,
        );
      }

      // --- PLAYER 2 (RIGHT FIGHTER) MOVEMENT CONTROL ---
      const isP2Local =
        this.gameState.gameMode === "local_pvp" ||
        this.gameState.gameMode === "training" ||
        (isOnlineMode(this.gameState.gameMode) &&
          this.localPlayerIndex === 2);
      const isAIScene =
        this.gameState.gameMode !== "local_pvp" &&
        this.gameState.gameMode !== "training" &&
        !isOnlineMode(this.gameState.gameMode);

      if (
        isP2Local && !this.isDioActionLocked(false) &&
        !this.p2ActionActive &&
        !this.tweens.isTweening(this.enemy) &&
        !this.isP2Jumping
      ) {
        // Check double-tap dash
        const useP1Controls = isOnlineMode(this.gameState.gameMode) && this.localPlayerIndex === 2;
        if (this.battleInput && this.battleInput.mobileP1Dash !== 0 && useP1Controls) {
            this.performDash(false, this.battleInput.mobileP1Dash);
            this.battleInput.mobileP1Dash = 0;
        } else if (this.battleInput && this.battleInput.checkActionJustDown("left", useP1Controls ? true : false)) {
          if (time - this.lastP2LeftTime < 300) {
            this.performDash(false, -1);
          }
          this.lastP2LeftTime = time;
        } else if (this.battleInput && this.battleInput.checkActionJustDown("right", useP1Controls ? true : false)) {
          if (time - this.lastP2RightTime < 300) {
            this.performDash(false, 1);
          }
          this.lastP2RightTime = time;
        }

        const moveSpeed = 6 * frameScale * luffyWalkMultiplier(this.enemyData.key, this.enemyTransformLevel);
        const useP1CtrlMove = isOnlineMode(this.gameState.gameMode) && this.localPlayerIndex === 2;
        const p2BusyMove = this.enemyDefending || !!(this.battleInput && this.battleInput.checkActionDown("charge", useP1CtrlMove));
        let isMoving = false;
        let p2Dir: -1 | 0 | 1 = 0;

        if (!p2BusyMove && this.battleInput) {
          if (this.battleInput.checkActionDown("left", useP1CtrlMove)) p2Dir = -1;
          else if (this.battleInput.checkActionDown("right", useP1CtrlMove)) p2Dir = 1;
        }
        const p2Joy = useP1CtrlMove ? this.battleInput?.mobileJoystickVector : undefined;
        const p2StickMag = p2Joy && Math.abs(p2Joy.x) > 0.22 ? Math.min(1, Math.hypot(p2Joy.x, p2Joy.y)) : 0;
        const p2PrevStep = this.stepStates.get(this.enemy) ?? createMobileStepState();
        const p2Step = updateLocomotionIntent({
          prev: p2PrevStep,
          dir: p2Dir,
          stickMagnitude: p2StickMag,
          deltaMs: delta,
          nowMs: this.time.now,
          canAccelerate: !isOnlineMode(this.gameState.gameMode),
          wheeled: this.enemyData.key === "optimus" && this.enemyTransformLevel > 0,
        });
        this.stepStates.set(this.enemy, p2Step);

        if (p2BusyMove) {
          this.enemy.setFlipX(this.enemy.x > this.player.x);
        } else if (p2Dir !== 0) {
          this.enemy.x += p2Dir * moveSpeed * p2Step.speedMultiplier;
          this.enemy.setFlipX(p2Dir < 0);
          isMoving = true;
          if (p2Step.justStartedOrPivoted) {
            this.battleEnvironment?.groundContact(this.enemy.x, this.arenaGroundY(), p2Dir, false, 0.6);
          }
        } else if (p2Step.phase === "brake" && p2Step.brakeDir !== 0 && p2Step.speedMultiplier > 0) {
          this.enemy.x += p2Step.brakeDir * moveSpeed * p2Step.speedMultiplier;
          this.enemy.setFlipX(p2Step.brakeDir < 0);
        } else {
          this.enemy.setFlipX(this.enemy.x > this.player.x);
        }

        if (isMoving && !p2BusyMove) {
          const walkAnim = this.getAnimKey(
            this.enemyData.key,
            this.enemyTransformLevel,
            "walk",
          );
          enemyWalk = walkAnim;
        } else if (!this.p2ActionActive && !p2BusyMove) {
          const idleAnim = this.getAnimKey(
            this.enemyData.key,
            this.enemyTransformLevel,
            "idle",
          );
          if (this.enemy.anims.currentAnim?.key !== idleAnim && !this.isLocomotionAnim(this.enemy.anims.currentAnim?.key) && !this.preserveIdleTransition(this.enemy)) {
            this.enemy.play(idleAnim, true);
          }
          this.enemy.setRotation(0);
          if (!isAirborneState(this.p2Aerial)) {
            this.enemy.y = Phaser.Math.Linear(
              this.enemy.y,
              this.p2StartPos.y,
              0.2,
            );
          }
        }

        let isJumpPressed = false;
        if (this.battleInput) {
            isJumpPressed = this.battleInput.checkActionDown("up", useP1CtrlMove);
        }

        if (!this.enemyDefending && isJumpPressed && !this.isP2Jumping) {
          this.performJump(false);
        }

        this.enemy.x = placeArenaStep(prevEnemyX,this.enemy.x,this.player.x,this.enemy.y-this.player.y);
        this.enemy.y = Phaser.Math.Clamp(
          this.enemy.y,
          bounds.minY,
          bounds.maxY,
        );
      } else if (
        isAIScene && !this.isDioActionLocked(false) &&
        !this.p2ActionActive &&
        !this.tweens.isTweening(this.enemy) &&
        !this.isP2Jumping
      ) {
        // CPU movement follows AI state only; P2 keyboard input belongs to the local player.
        let moveL = this.aiMoveDir === -1;
        let moveR = this.aiMoveDir === 1;

        const distToPlayer = Math.abs(this.enemy.x - this.player.x);
        if (moveL && this.enemy.x < this.player.x && distToPlayer > 600)
          moveL = false;
        if (moveR && this.enemy.x > this.player.x && distToPlayer > 600)
          moveR = false;

        const moveSpeed = 6 * frameScale * luffyWalkMultiplier(this.enemyData.key, this.enemyTransformLevel);
        let isMoving = false;
        const aiDir: -1 | 0 | 1 = this.enemyDefending ? 0 : moveL ? -1 : moveR ? 1 : 0;
        const aiPrevStep = this.stepStates.get(this.enemy) ?? createMobileStepState();
        const aiStep = updateLocomotionIntent({
          prev: aiPrevStep,
          dir: aiDir,
          stickMagnitude: 0,
          deltaMs: delta,
          nowMs: this.time.now,
          canAccelerate: true,
          wheeled: this.enemyData.key === "optimus" && this.enemyTransformLevel > 0,
        });
        this.stepStates.set(this.enemy, aiStep);

        if (this.enemyDefending) {
          this.enemy.setFlipX(this.enemy.x > this.player.x);
        } else if (aiDir !== 0) {
          this.enemy.x += aiDir * moveSpeed * aiStep.speedMultiplier;
          this.enemy.setFlipX(aiDir < 0);
          isMoving = true;
          if (aiStep.justStartedOrPivoted) {
            this.battleEnvironment?.groundContact(this.enemy.x, this.arenaGroundY(), aiDir, false, 0.55);
          }
        } else if (aiStep.phase === "brake" && aiStep.brakeDir !== 0 && aiStep.speedMultiplier > 0) {
          this.enemy.x += aiStep.brakeDir * moveSpeed * aiStep.speedMultiplier;
          this.enemy.setFlipX(aiStep.brakeDir < 0);
        } else {
          this.enemy.setFlipX(this.enemy.x > this.player.x);
        }

        if (isMoving && !this.enemyDefending) {
          const walkAnim = this.getAnimKey(
            this.enemyData.key,
            this.enemyTransformLevel,
            "walk",
          );
          enemyWalk = walkAnim;
        } else if (!this.p2ActionActive && !this.enemyDefending) {
          const idleAnim = this.getAnimKey(
            this.enemyData.key,
            this.enemyTransformLevel,
            "idle",
          );
          if (this.enemy.anims.currentAnim?.key !== idleAnim && !this.isLocomotionAnim(this.enemy.anims.currentAnim?.key) && !this.preserveIdleTransition(this.enemy)) {
            this.enemy.play(idleAnim, true);
          }
          this.enemy.setRotation(0);
          if (!isAirborneState(this.p2Aerial)) {
            this.enemy.y = Phaser.Math.Linear(
              this.enemy.y,
              this.p2StartPos.y,
              0.2,
            );
          }
        }

        this.enemy.x = placeArenaStep(prevEnemyX,this.enemy.x,this.player.x,this.enemy.y-this.player.y);
        this.enemy.y = Phaser.Math.Clamp(
          this.enemy.y,
          bounds.minY,
          bounds.maxY,
        );
      }

      this.renderWalk(this.player, this.player.x - prevPlayerX, this.p1StartPos.y,
        isP1Local && !this.isDioActionLocked(true), playerWalk, this.p1ActionActive || this.isP1Jumping || isAirborneState(this.p1Aerial) || this.playerDefending, this.playerTransformLevel);
      this.renderWalk(this.enemy, this.enemy.x - prevEnemyX, this.p2StartPos.y,
        (isP2Local || isAIScene) && !this.isDioActionLocked(false), enemyWalk, this.p2ActionActive || this.isP2Jumping || isAirborneState(this.p2Aerial) || this.enemyDefending, this.enemyTransformLevel);

      this.battleCamera.followFighters(this.player,this.enemy,this.arenaGroundY(),delta);
    }

    // Buffer keyboard inputs with a timer
    if (Phaser.Input.Keyboard.JustDown(this.keys.p1_attack)) {
      this.mobileP1Attack = true;
      this.p1AttackBuffer = this.BUFFER_MS;
    }
    if (Phaser.Input.Keyboard.JustDown(this.keys.p1_kiblast)) {
      this.mobileP1KiBlast = true;
      this.p1KiBlastBuffer = this.BUFFER_MS;
    }
    if (Phaser.Input.Keyboard.JustDown(this.keys.p1_transform)) {
      this.mobileP1Transform = true;
      this.p1TransformBuffer = this.BUFFER_MS;
    }

    if (this.gameState.gameMode !== "local_pvp" && Phaser.Input.Keyboard.JustDown(this.keys.p2_attack)) {
      this.p2BufferedAttack = true;
      this.p2AttackBuffer = this.BUFFER_MS;
    }
    if (this.gameState.gameMode !== "local_pvp" && Phaser.Input.Keyboard.JustDown(this.keys.p2_kiblast)) {
      this.p2BufferedKiBlast = true;
      this.p2KiBlastBuffer = this.BUFFER_MS;
    }
    if (this.gameState.gameMode !== "local_pvp" && Phaser.Input.Keyboard.JustDown(this.keys.p2_transform)) {
      this.p2BufferedTransform = true;
      this.p2TransformBuffer = this.BUFFER_MS;
    }

    // Decay the buffers
    if (this.p1AttackBuffer > 0) {
      this.p1AttackBuffer -= delta;
      if (this.p1AttackBuffer <= 0) this.mobileP1Attack = false;
    }
    if (this.p1KiBlastBuffer > 0) {
      this.p1KiBlastBuffer -= delta;
      if (this.p1KiBlastBuffer <= 0) this.mobileP1KiBlast = false;
    }
    if (this.p1TransformBuffer > 0) {
      this.p1TransformBuffer -= delta;
      if (this.p1TransformBuffer <= 0) this.mobileP1Transform = false;
    }

    if (this.p2AttackBuffer > 0) {
      this.p2AttackBuffer -= delta;
      if (this.p2AttackBuffer <= 0) this.p2BufferedAttack = false;
    }
    if (this.p2KiBlastBuffer > 0) {
      this.p2KiBlastBuffer -= delta;
      if (this.p2KiBlastBuffer <= 0) this.p2BufferedKiBlast = false;
    }
    if (this.p2TransformBuffer > 0) {
      this.p2TransformBuffer -= delta;
      if (this.p2TransformBuffer <= 0) this.p2BufferedTransform = false;
    }

    if (this.p1Shadow && this.player) {
      // Ensure player alpha and depth are restored after i-frames, actions or animations
      if (this.player.active) {
        if (this.time.now < this.p1InvulnerableUntil) {
          this.player.setAlpha(Math.floor(time / 100) % 2 === 0 ? 0.35 : 1.0);
        } else if (!this.p1ActionActive) {
          if (this.player.alpha !== 1) this.player.setAlpha(1);
          if (!this.player.visible) this.player.setVisible(true);
        }
        if (this.player.depth !== 1) this.player.setDepth(1);
      }

      this.p1Shadow.setX(this.walkPlayback.get(this.player)?.shadowX ?? this.player.x);
      // Optional: fade slightly if they go high above the start pos
      const yDist = Math.max(0, this.p1StartPos.y - this.player.y);
      this.p1Shadow.setAlpha(Math.max(0.1, 0.5 - yDist / 200));
      this.p1Shadow.setScale(Math.max(0.2, 1 - yDist / 200));

      if (this.p1Aura) {
        const offsetY = this.player.displayHeight * 0.2;
        this.p1Aura.setX(this.player.x);
        this.p1Aura.setY(this.player.y + offsetY);
        if (this.playerTransformLevel > 0) {
          this.p1Aura.setVisible(true);
          const colors = this.getCharacterAuraColor(true);
          (this.p1Aura as Phaser.GameObjects.Shape).setFillStyle(
            colors.auraColor,
            0.3,
          );
          if (!this.playerDefending) {
            this.p1Aura.setScale(0.95 + Math.sin(time * 0.012) * 0.12);
            this.p1Aura.setAlpha(0.25 + Math.sin(time * 0.035) * 0.08);
          }
        } else if (!this.playerDefending) {
          this.p1Aura.setVisible(false);
        }
      }
      if (this.p1Shield) {
        const offsetY = this.player.displayHeight * 0.2;
        this.p1Shield.setX(this.player.x);
        this.p1Shield.setY(this.player.y + offsetY);
        if (this.playerDefending && this.playerData?.key !== "doom") {
          this.p1Shield.setVisible(true);
          const colors = this.getCharacterAuraColor(true);
          (this.p1Shield as Phaser.GameObjects.Arc).setStrokeStyle(4, colors.ringColor, 0.8);
          this.p1Shield.setScale(1.1 + Math.sin(time * 0.08) * 0.15);
        } else {
          this.p1Shield.setVisible(false);
        }
      }
      this.updateBatmanShockGauntlets(true, time);
    }
    if (this.p2Shadow && this.enemy) {
      // Ensure enemy alpha and depth are restored after i-frames, actions or animations
      if (this.enemy.active) {
        if (this.time.now < this.p2InvulnerableUntil) {
          this.enemy.setAlpha(Math.floor(time / 100) % 2 === 0 ? 0.35 : 1.0);
        } else if (!this.p2ActionActive) {
          if (this.enemy.alpha !== 1) this.enemy.setAlpha(1);
          if (!this.enemy.visible) this.enemy.setVisible(true);
        }
        if (this.enemy.depth !== 1) this.enemy.setDepth(1);
      }

      this.p2Shadow.setX(this.walkPlayback.get(this.enemy)?.shadowX ?? this.enemy.x);
      const yDist = Math.max(0, this.p2StartPos.y - this.enemy.y);
      this.p2Shadow.setAlpha(Math.max(0.1, 0.5 - yDist / 200));
      this.p2Shadow.setScale(Math.max(0.2, 1 - yDist / 200));

      if (this.p2Aura) {
        const offsetY = this.enemy.displayHeight * 0.2;
        this.p2Aura.setX(this.enemy.x);
        this.p2Aura.setY(this.enemy.y + offsetY);
        if (this.enemyTransformLevel > 0) {
          this.p2Aura.setVisible(true);
          const colors = this.getCharacterAuraColor(false);
          (this.p2Aura as Phaser.GameObjects.Shape).setFillStyle(
            colors.auraColor,
            0.3,
          );
          if (!this.enemyDefending) {
            this.p2Aura.setScale(0.95 + Math.sin(time * 0.012) * 0.12);
            this.p2Aura.setAlpha(0.25 + Math.sin(time * 0.035) * 0.08);
          }
        } else if (!this.enemyDefending) {
          this.p2Aura.setVisible(false);
        }
      }
      if (this.p2Shield) {
        const offsetY = this.enemy.displayHeight * 0.2;
        this.p2Shield.setX(this.enemy.x);
        this.p2Shield.setY(this.enemy.y + offsetY);
        if (this.enemyDefending && this.enemyData?.key !== "doom") {
          this.p2Shield.setVisible(true);
          const colors = this.getCharacterAuraColor(false);
          (this.p2Shield as Phaser.GameObjects.Arc).setStrokeStyle(4, colors.ringColor, 0.8);
          this.p2Shield.setScale(1.1 + Math.sin(time * 0.08) * 0.15);
        } else {
          this.p2Shield.setVisible(false);
        }
      }
      this.updateBatmanShockGauntlets(false, time);
    }

    // Keep training mode infinite HP but let them charge Ki normally
    // --- PLAYER 1 CONTROLS ---
    const isP1Local =
      !isOnlineMode(this.gameState.gameMode) || this.localPlayerIndex === 1;
    if (isP1Local) {
      if (this.p1ActionActive || this.isDioActionLocked(true)) {
        this.stopContinuousCharge(true);
        this.playerDefending = false;
        this.p1SpecialHoldTime = 0;
        this.clearChargeIndicator(true);
      } else {
        
        // Charge
        let isCharging = false;
        if (this.battleInput && !isAirborneState(this.p1Aerial) && this.battleInput.checkActionDown("charge", true)) {
          isCharging = true;
          this.performContinuousCharge(true, delta);
          this.p1SpecialHoldTime = 0;
          this.clearChargeIndicator(true);
        } else {
          this.stopContinuousCharge(true);
        }

        // Defend
        if (this.battleInput && this.battleInput.checkActionDown("defend", true)) {
          if (!this.playerDefending) this.p1DefendStartTime = this.time.now;
          this.playerDefending = true;
          // Play defend animation if not charging
          if (!isCharging) {
            this.raiseGuard(true);
          }
          this.p1SpecialHoldTime = 0;
          this.clearChargeIndicator(true);
          // Anti-Ghosting: If they hold DEF, clear any buffered attacks so they don't fire when DEF is released
          this.mobileP1Attack = false;
          this.mobileP1KiBlast = false;
          this.p1AttackBuffer = 0;
          this.p1KiBlastBuffer = 0;
        } else {
          if (this.playerDefending && !isCharging) this.releaseGuard(true);
          this.playerDefending = false;
        }


        if (!this.playerDefending && !(this.battleInput && this.battleInput.checkActionDown("charge", true))) {
          // Attack
          if (this.battleInput && this.battleInput.checkActionJustDown("attack", true)) {
            this.performAttack(true, "melee");
            this.p1AttackBuffer = 0;
          }
          // Ki Blast
          else if (this.battleInput && this.battleInput.checkActionJustDown("kiblast", true)) {
            this.performAttack(true, "ki");
            this.p1KiBlastBuffer = 0;
          }
          // Transform
          else if (this.battleInput && this.battleInput.checkActionJustDown("transform", true)) {
            this.performTransform(true);
            this.p1TransformBuffer = 0;
          }

          // Special
          if (!this.p1ActionActive) {
            if (this.battleInput && this.battleInput.checkActionDown("special", true)) {
              this.p1SpecialHoldTime += delta;
              this.updateChargeIndicator(true, this.p1SpecialHoldTime);
            } else if (
              this.battleInput && this.battleInput.checkActionJustUp("special", true)
            ) {
              // Fire the special
              this.performSpecial(
                true,
                this.p1SpecialHoldTime >= this.SUPER_THRESHOLD_MS,
              );
              this.p1SpecialHoldTime = 0;
              this.clearChargeIndicator(true);
              this.mobileP1SpecialJustUp = false; // Reset flag
            } else if (
              this.mobileP1SpecialJustUp ||
              this.p1SpecialHoldTime > 0
            ) {
              // Just clear the flag if hold time was 0 and nothing triggered
              if (this.p1SpecialHoldTime > 0) {
                this.performSpecial(
                  true,
                  this.p1SpecialHoldTime >= this.SUPER_THRESHOLD_MS,
                );
              }
              this.p1SpecialHoldTime = 0;
              this.clearChargeIndicator(true);
              this.mobileP1SpecialJustUp = false;
            }
          }
        }
      }
    }

    // Reset mobile special flag
    this.mobileP1SpecialJustUp = false;

    // --- PLAYER 2 CONTROLS (Local PvP or Online Guest) ---
    const isP2Local =
      this.gameState.gameMode === "local_pvp" ||
      (isOnlineMode(this.gameState.gameMode) && this.localPlayerIndex === 2);
    if (isP2Local) {
      // Consume the local release on this frame, even when busy or guarding.
      // Otherwise Phaser leaves it queued until recovery, firing a stale move.
      const localKeyboard = this.gameState.gameMode === "local_pvp";
      const localSpecialReleased = localKeyboard &&
        this.battleInput?.checkActionJustUp("special", false);
      if (this.p2ActionActive || this.isDioActionLocked(false)) {
        this.stopContinuousCharge(false);
        this.enemyDefending = false;
        this.p2SpecialHoldTime = 0;
        this.clearChargeIndicator(false);
      } else {
        
        const useP1Controls = isOnlineMode(this.gameState.gameMode) && this.localPlayerIndex === 2;

        let isCharging = false;
        let isDefending = false;
        if (this.battleInput) {
            isDefending = this.battleInput.checkActionDown("defend", useP1Controls);
            isCharging = !isAirborneState(this.p2Aerial) && this.battleInput.checkActionDown("charge", isOnlineMode(this.gameState.gameMode) && this.localPlayerIndex === 2);
        }

        if (this.gameState.gameMode === "training") {
          isDefending = this.enemyDefending;
        }

        if (isCharging) {
          this.performContinuousCharge(false, delta);
          this.p2SpecialHoldTime = 0;
          this.clearChargeIndicator(false);
        } else {
          this.stopContinuousCharge(false);
        }

        if (isDefending) {
          if (!this.enemyDefending) this.p2DefendStartTime = this.time.now;
          this.enemyDefending = true;
          if (!isCharging) {
            this.raiseGuard(false);
          }
          this.p2SpecialHoldTime = 0;
          this.clearChargeIndicator(false);
          
          // Anti-ghosting: attacks pressed while blocking must not fire when the block is released
          if (useP1Controls) {
            this.mobileP1Attack = false;
            this.mobileP1KiBlast = false;
            this.p1AttackBuffer = 0;
            this.p1KiBlastBuffer = 0;
          } else {
            this.p2BufferedAttack = false;
            this.p2BufferedKiBlast = false;
            this.p2AttackBuffer = 0;
            this.p2KiBlastBuffer = 0;
          }
        } else {
          if (this.enemyDefending && !isCharging) this.releaseGuard(false);
          this.enemyDefending = false;


          let isAttack = false;
          let isKiBlast = false;
          let isTransform = false;

          if (this.battleInput) {
             isAttack = this.battleInput.checkActionJustDown("attack", useP1Controls);
             isKiBlast = this.battleInput.checkActionJustDown("kiblast", useP1Controls);
             isTransform = this.battleInput.checkActionJustDown("transform", useP1Controls);
          }

          if (isAttack) {
            this.performAttack(false, "melee");
            if (useP1Controls) this.p1AttackBuffer = 0;
            else this.p2AttackBuffer = 0;
          } else if (isKiBlast) {
            this.performAttack(false, "ki");
            if (useP1Controls) this.p1KiBlastBuffer = 0;
            else this.p2KiBlastBuffer = 0;
          } else if (isTransform) {
            this.performTransform(false);
            if (useP1Controls) this.p1TransformBuffer = 0;
            else this.p2TransformBuffer = 0;
          }

          if (!this.p2ActionActive) {
            let isSpecialDown = false;
            let isSpecialJustUp = false;
            if (this.battleInput) {
                isSpecialDown = this.battleInput.checkActionDown("special", useP1Controls);
                isSpecialJustUp = localKeyboard
                  ? !!localSpecialReleased && !isCharging
                  : this.battleInput.checkActionJustUp("special", useP1Controls);
            }

            if (isSpecialDown) {
              this.p2SpecialHoldTime += delta;
              this.updateChargeIndicator(false, this.p2SpecialHoldTime);
            } else if (
              isSpecialJustUp
            ) {
              this.performSpecial(
                false,
                this.p2SpecialHoldTime >= this.SUPER_THRESHOLD_MS,
              );
              this.p2SpecialHoldTime = 0;
              this.clearChargeIndicator(false);
            } else if (this.p2SpecialHoldTime > 0) {
              this.performSpecial(
                false,
                this.p2SpecialHoldTime >= this.SUPER_THRESHOLD_MS,
              );
              this.p2SpecialHoldTime = 0;
              this.clearChargeIndicator(false);
            }
          }
        }
      }

    }

    if (!isOnlineMode(this.gameState.gameMode)) {
      this.drawSignatureGuard(true);
      this.drawSignatureGuard(false);
    }

    // The remote animation is still synchronized by the existing pose IDs;
    // drawing both slots here makes CPU and remote effects use the same renderer.
    for (const [i, sprite] of [[0, this.player], [1, this.enemy]] as const) {
      if (this.chargeBurst[i]) this.playChargePose(i === 0);
      const anim = sprite.anims.currentAnim?.key ?? "";
      const charging = isKiChargeAnimation(anim);
      const data = i === 0 ? this.playerData : this.enemyData;
      const level = i === 0 ? this.playerTransformLevel : this.enemyTransformLevel;
      const form = data.key + (level === 2 ? "_ui" : level === 1 ? "_ssj" : "");
      if (charging || anim.endsWith("_chargerecovery")) (i === 0 ? this.p1Aura : this.p2Aura)?.setVisible(false);
      const custom = data.key === "custom_999" ? this.getCharacterAuraColor(i === 0).auraColor : undefined;
      this.kiChargeEffects.update(i, sprite, form, this.time.now, charging,
        !!this.gameState.settings?.lowPerformanceMode, custom);
    }
  }

  // Safety timers for action unstuck
  public p1ActionTimeout: Phaser.Time.TimerEvent | null = null;
  public p2ActionTimeout: Phaser.Time.TimerEvent | null = null;

  performDash(isPlayer: boolean, direction: number) {
    if (this.isDioActionLocked(isPlayer)) return;
    if (isPlayer && this.p1DashCooldown) return;
    if (!isPlayer && this.p2DashCooldown) return;

    const isLocal = isPlayer === (this.localPlayerIndex === 1);
    if (isLocal) {
      this.emitNetworkAction({ type: "dash", isPlayer, dir: direction });
    }

    const sprite = isPlayer ? this.player : this.enemy;
    const bounds = { minX: 50, maxX: 1950, minY: 100, maxY: 440 };

    this.setActionState(isPlayer, true);

    if (isPlayer) {
      this.p1DashCooldown = true;
      this.p1DashingUntil = this.time.now + 300;
    } else {
      this.p2DashCooldown = true;
      this.p2DashingUntil = this.time.now + 300;
    }

    this.battleEnvironment?.groundContact(sprite.x,this.arenaGroundY(),direction,false);
    if (this.soundManager) this.soundManager.playStep();

    const dashDistance = 300 * direction;
    let targetX = sprite.x + dashDistance;

    // Bounds check
    if (isPlayer) {
      if (targetX <= this.enemy.x)
        targetX = Math.min(targetX, this.enemy.x - 40);
      else targetX = Math.max(targetX, this.enemy.x + 40);
    } else {
      if (targetX <= this.player.x)
        targetX = Math.min(targetX, this.player.x - 40);
      else targetX = Math.max(targetX, this.player.x + 40);
    }
    targetX = Phaser.Math.Clamp(targetX, bounds.minX, bounds.maxX);

    sprite.play(
      this.getAnimKey(
        isPlayer ? this.playerData.key : this.enemyData.key,
        isPlayer ? this.playerTransformLevel : this.enemyTransformLevel,
        "dash",
      ),
      true,
    );
    sprite.setFlipX(direction === -1);

    const targetData = isPlayer ? this.playerData : this.enemyData;
    const fighterData = getFighter(targetData.key, targetData.baseKey);
    const color = fighterData.specialColor;

    // Create high-velocity ghost trail / afterimage effect
    if (this.effects) {
      this.effects.createSpeedDashTrail(sprite, color, direction, 8, 22);
    }

    this.tweens.add({
      targets: sprite,
      x: targetX,
      duration: 200,
      ease: "Power2",
      onComplete: () => {
        this.setActionState(isPlayer, false);
        sprite.play(
          this.getAnimKey(
            isPlayer ? this.playerData.key : this.enemyData.key,
            isPlayer ? this.playerTransformLevel : this.enemyTransformLevel,
            "idle",
          ),
          true,
        );

        // Manage Cooldown and UI Ring
        const ring = this.add.graphics();
        ring.setDepth(sprite.depth + 1);
        const cooldownDuration = 500;
        let progress = { val: 0 };

        this.tweens.add({
          targets: progress,
          val: 1,
          duration: cooldownDuration,
          onUpdate: () => {
            if (!this.scene.isActive() || !sprite.active) return;
            ring.clear();
            ring.lineStyle(4, color, 0.7);
            ring.beginPath();
            ring.arc(
              sprite.x,
              sprite.y,
              40,
              -Math.PI / 2,
              -Math.PI / 2 + Math.PI * 2 * progress.val,
              false,
            );
            ring.strokePath();
          },
          onComplete: () => {
            ring.destroy();
            if (isPlayer) this.p1DashCooldown = false;
            else this.p2DashCooldown = false;
          },
        });
      },
    });
  }

  setActionState(isPlayer: boolean, isActive: boolean) {
    if (isPlayer) {
      this.p1ActionActive = isActive;
      if (isActive) {
        if (this.p1ActionTimeout) this.p1ActionTimeout.remove();
        this.p1ActionTimeout = this.time.delayedCall(6000, () => {
          if (this.p1ActionActive && !this.isBattleOver) {
            console.warn("Failsafe triggered for Player 1 action state.");
            this.p1ActionActive = false;
            this.player.play(
              this.getAnimKey(
                this.playerData.key,
                this.playerTransformLevel,
                "idle",
              ),
            );
          }
        });
      } else {
        if (this.p1ActionTimeout) {
          this.p1ActionTimeout.remove();
          this.p1ActionTimeout = null;
        }

        // Zero-latency instant continuation of buffered actions
        const isP1Local =
          !isOnlineMode(this.gameState.gameMode) ||
          this.localPlayerIndex === 1;
        if (
          isP1Local &&
          !this.playerDefending &&
          !this.isBattleOver &&
          !this.isP1Jumping
        ) {
          if (this.p1TransformBuffer > 0 || this.mobileP1Transform) {
            this.p1TransformBuffer = 0;
            this.mobileP1Transform = false;
            this.performTransform(true);
          } else if (this.p1AttackBuffer > 0 || this.mobileP1Attack) {
            this.p1AttackBuffer = 0;
            this.mobileP1Attack = false;
            this.performAttack(true, "melee");
          } else if (this.p1KiBlastBuffer > 0 || this.mobileP1KiBlast) {
            this.p1KiBlastBuffer = 0;
            this.mobileP1KiBlast = false;
            this.performAttack(true, "ki");
          }
        }
      }
    } else {
      this.p2ActionActive = isActive;
      if (isActive) {
        if (this.p2ActionTimeout) this.p2ActionTimeout.remove();
        this.p2ActionTimeout = this.time.delayedCall(6000, () => {
          if (this.p2ActionActive && !this.isBattleOver) {
            console.warn("Failsafe triggered for Player 2 action state.");
            this.p2ActionActive = false;
            this.enemy.play(
              this.getAnimKey(
                this.enemyData.key,
                this.enemyTransformLevel,
                "idle",
              ),
            );
          }
        });
      } else {
        if (this.p2ActionTimeout) {
          this.p2ActionTimeout.remove();
          this.p2ActionTimeout = null;
        }

        // Zero-latency instant continuation of buffered actions for P2 / Opponent
        const isP2Local =
          this.gameState.gameMode === "local_pvp" ||
          (isOnlineMode(this.gameState.gameMode) &&
            this.localPlayerIndex === 2);
        if (
          isP2Local &&
          !this.enemyDefending &&
          !this.isBattleOver &&
          !this.isP2Jumping
        ) {
          const isP1Attack =
            isOnlineMode(this.gameState.gameMode) &&
            this.localPlayerIndex === 2
              ? this.p1AttackBuffer > 0 || this.mobileP1Attack
              : this.p2AttackBuffer > 0 || this.p2BufferedAttack;
          const isP1KiBlast =
            isOnlineMode(this.gameState.gameMode) &&
            this.localPlayerIndex === 2
              ? this.p1KiBlastBuffer > 0 || this.mobileP1KiBlast
              : this.p2KiBlastBuffer > 0 || this.p2BufferedKiBlast;
          const isP1Transform =
            isOnlineMode(this.gameState.gameMode) &&
            this.localPlayerIndex === 2
              ? this.p1TransformBuffer > 0 || this.mobileP1Transform
              : this.p2TransformBuffer > 0 || this.p2BufferedTransform;

          if (isP1Transform) {
            if (
              isOnlineMode(this.gameState.gameMode) &&
              this.localPlayerIndex === 2
            ) {
              this.p1TransformBuffer = 0;
              this.mobileP1Transform = false;
            } else {
              this.p2TransformBuffer = 0;
              this.p2BufferedTransform = false;
            }
            this.performTransform(false);
          } else if (isP1Attack) {
            if (
              isOnlineMode(this.gameState.gameMode) &&
              this.localPlayerIndex === 2
            ) {
              this.p1AttackBuffer = 0;
              this.mobileP1Attack = false;
            } else {
              this.p2AttackBuffer = 0;
              this.p2BufferedAttack = false;
            }
            this.performAttack(false, "melee");
          } else if (isP1KiBlast) {
            if (
              isOnlineMode(this.gameState.gameMode) &&
              this.localPlayerIndex === 2
            ) {
              this.p1KiBlastBuffer = 0;
              this.mobileP1KiBlast = false;
            } else {
              this.p2KiBlastBuffer = 0;
              this.p2BufferedKiBlast = false;
            }
            this.performAttack(false, "ki");
          }
        }
      }
    }
  }

  getCharacterAuraColor(isPlayer: boolean): {
    auraColor: number;
    ringColor: number;
  } {
    const data = isPlayer ? this.playerData : this.enemyData;
    const level = isPlayer
      ? this.playerTransformLevel
      : this.enemyTransformLevel;

    return AuraManager.getBattleAura(
      data.key,
      isPlayer,
      level,
      data.specialColor,
    );
  }

  performContinuousCharge(isPlayer: boolean, delta: number) {
    if (this.isDioActionLocked(isPlayer)) return;
    if (this.isBattleOver) return;
    if (isAirborneState(isPlayer ? this.p1Aerial : this.p2Aerial)) return;
    let chargeRate = 0.04 * delta;
    if (this.gameState.gameMode === "story") {
       if (isPlayer) {
           const kiStat = this.gameState.storyState?.stats.ki || 0;
           const kiBonus = StoryStatsMath.getKiChargeBonus(kiStat, delta);
           chargeRate += kiBonus;
       } else {
           const enemyKiBonus = this.gameState.storyEnemyState
             ? this.gameState.storyEnemyState.kiChargeBonus * delta
             : (Math.min(0.04, ((this.gameState.storyState?.stage || 1) * 0.0008)) * delta);
           chargeRate += enemyKiBonus;
       }
    } // Slightly faster charge
    this.modifyKi(isPlayer, chargeRate);
    this.playChargePose(isPlayer);
  }



  private playChargePose(isPlayer: boolean) {
    const sprite = isPlayer ? this.player : this.enemy;
    const data = isPlayer ? this.playerData : this.enemyData;
    const level = isPlayer ? this.playerTransformLevel : this.enemyTransformLevel;
    const charge = this.getAnimKey(data.key, level, "charge");
    const entry = charge.replace(/_charge$/, "_chargestart");
    const current = sprite.anims.currentAnim?.key;
    if (current === charge) return;
    if (current === entry) {
      if (!sprite.anims.isPlaying) sprite.play(charge);
      return;
    }
    sprite.play(this.anims.exists(entry) ? entry : charge);
  }

  stopContinuousCharge(isPlayer: boolean) {
    if (this.chargeBurst[isPlayer ? 0 : 1]) return;
    const aura = isPlayer ? this.p1Aura : this.p2Aura;
    const shield = isPlayer ? this.p1Shield : this.p2Shield;
    const level = isPlayer ? this.playerTransformLevel : this.enemyTransformLevel;
    const isDefending = isPlayer ? this.playerDefending : this.enemyDefending;
    if (aura?.active && level === 0 && !isDefending) aura.setVisible(false);
    if (shield?.active && !isDefending) shield.setVisible(false);

    const sprite = isPlayer ? this.player : this.enemy;
    const data = isPlayer ? this.playerData : this.enemyData;
    const charge = this.getAnimKey(data.key, level, "charge");
    const idle = this.getAnimKey(data.key, level, "idle");
    const entry = charge.replace(/_charge$/, "_chargestart");
    const recovery = charge.replace(/_charge$/, "_chargerecovery");
    const current = sprite.anims.currentAnim?.key;
    if (current === charge || current === entry) {
      const index = kiChargeRecoveryIndex(String(sprite.frame.name));
      if (index !== undefined && this.anims.exists(recovery)) {
        sprite.play({ key: recovery, startFrame: index });
      } else {
        sprite.play(idle);
      }
    } else if (current === recovery && !sprite.anims.isPlaying) {
      sprite.play(idle);
    }
  }

  updateChargeIndicator(isPlayer: boolean, timer: number) {
    const sprite = isPlayer ? this.player : this.enemy;
    const indicator = isPlayer
      ? this.p1ChargeIndicator
      : this.p2ChargeIndicator;

    // Safety check if sprite is destroyed
    if (!sprite || !sprite.active) return;

    if (!indicator || !indicator.scene) {
      const obj = this.add.arc(
        sprite.x,
        sprite.y - 60,
        15,
        0,
        360,
        false,
        0x00ffff,
        0.5,
      );
      if (isPlayer) this.p1ChargeIndicator = obj;
      else this.p2ChargeIndicator = obj;
    }

    const ind = isPlayer ? this.p1ChargeIndicator : this.p2ChargeIndicator;
    ind.setPosition(sprite.x, sprite.y - 60).setVisible(true);
    const progress = Math.min(timer / this.SUPER_THRESHOLD_MS, 1);

    // Visual indicator logic
    ind.setStartAngle(Phaser.Math.DegToRad(-90));
    ind.setEndAngle(Phaser.Math.DegToRad(-90 + 360 * progress));

    if (progress >= 1) {
      ind.setFillStyle(0xff0000, 0.8);
      ind.setScale(1 + Math.sin(this.time.now * 0.02) * 0.2);
    } else {
      ind.setFillStyle(0x00ffff, 0.5);
      ind.setScale(1);
    }
  }

  clearChargeIndicator(isPlayer: boolean) {
    const ind = isPlayer ? this.p1ChargeIndicator : this.p2ChargeIndicator;
    if (ind && ind.scene) ind.setVisible(false);
  }

  public arenaGroundY():number {
    return this.p1StartPos.y + (WALK_GROUND_Y-64)*3;
  }

  createFighterSprites() {
    // Player 1
    this.player = this.add
      .sprite(this.p1StartPos.x, this.p1StartPos.y, this.playerData.key, "0")
      .setOrigin(0.5, 0.5)
      .setScale(3) // Scaled down from 4 to fit screen better (Texture height 128 * 3 = 384px)
      .setDepth(1);

    drawFighterIllustration(this.player, () => this.p1SuperActive);
    if (this.playerData.key === "goku") drawGokuUltraInstinctHD(this.player);

    if (this.playerData.key === "custom_999") {
      const originalPlay = this.player.play.bind(this.player);
      this.player.play = (
        key: string | Phaser.Types.Animations.PlayAnimationConfig,
        ignoreIfPlaying?: boolean,
      ) => {
        if (typeof key === "string") {
          if (!key.startsWith("custom_999")) {
            key = key.replace(/^[a-zA-Z]+(_)/, "custom_999$1");
          }
        }
        return originalPlay(key, ignoreIfPlaying);
      };
    }

    this.player.on(Phaser.Animations.Events.ANIMATION_START, (animation: Phaser.Animations.Animation) => {
      if (!animation.key.endsWith("_walk")) {
        this.clearWalk(this.player, /_(idle|defend)$/.test(animation.key));
      }
    });
    this.player.play(`${this.playerData.key}_idle`, true);
    this.syncStanceGround(this.player);

    // Add cool graphical effects to the sprite
    if (this.player.postFX) {
      // Shadow FX removed due to pipeline flickering on animation frames
    }

    // Contact shadows share the same ground line as the normalized walking soles.
    this.p1Shadow = this.add
      .ellipse(
        this.p1StartPos.x,
        this.p1StartPos.y + (WALK_GROUND_Y - 64) * 3,
        104,
        22,
        0x000000,
        0.5,
      )
      .setDepth(0);

    // FIX: Moved Aura down to +80 to center on body/chest (was +0, top of head)
    const p1OffsetY = this.player.displayHeight * 0.2;
    this.p1DebugCircle = this.add
      .circle(this.p1StartPos.x, this.p1StartPos.y + p1OffsetY, 50, 0x3498db, 0.5)
      .setVisible(false);
    this.p1Aura = this.add
      .circle(this.p1StartPos.x, this.p1StartPos.y + p1OffsetY, 51, 0x3498db, 0.5)
      .setVisible(false)
      .setDepth(0);
    this.p1Shield = this.add
      .arc(
        this.p1StartPos.x,
        this.p1StartPos.y + p1OffsetY,
        60,
        0,
        360,
        false,
        0x3498db,
        0.3,
      )
      .setVisible(false)
      .setDepth(2);
    this.p1Shield.setStrokeStyle(4, 0x3498db, 0.8);

    // Player 2
    this.enemy = this.add
      .sprite(this.p2StartPos.x, this.p2StartPos.y, this.enemyData.key, "0")
      .setOrigin(0.5, 0.5)
      .setScale(3)
      .setFlipX(true)
      .setDepth(1);

    drawFighterIllustration(this.enemy, () => this.p2SuperActive);
    if (this.enemyData.key === "goku") drawGokuUltraInstinctHD(this.enemy);

    if (this.enemyData.key === "custom_999") {
      const originalPlay = this.enemy.play.bind(this.enemy);
      this.enemy.play = (
        key: string | Phaser.Types.Animations.PlayAnimationConfig,
        ignoreIfPlaying?: boolean,
      ) => {
        if (typeof key === "string") {
          if (!key.startsWith("custom_999")) {
            key = key.replace(/^[a-zA-Z]+(_)/, "custom_999$1");
          }
        }
        return originalPlay(key, ignoreIfPlaying);
      };
    }

    this.enemy.on(Phaser.Animations.Events.ANIMATION_START, (animation: Phaser.Animations.Animation) => {
      if (!animation.key.endsWith("_walk")) {
        this.clearWalk(this.enemy, /_(idle|defend)$/.test(animation.key));
      }
    });
    this.enemy.play(`${this.enemyData.key}_idle`, true);
    this.syncStanceGround(this.enemy);

    // Add cool graphical effects to the sprite
    if (this.enemy.postFX) {
      // Shadow FX removed due to pipeline flickering on animation frames
    }

    this.p2Shadow = this.add
      .ellipse(
        this.p2StartPos.x,
        this.p2StartPos.y + (WALK_GROUND_Y - 64) * 3,
        104,
        22,
        0x000000,
        0.5,
      )
      .setDepth(0);
    const p2OffsetY = this.enemy.displayHeight * 0.2;
    this.p2DebugCircle = this.add
      .circle(this.p2StartPos.x, this.p2StartPos.y + p2OffsetY, 50, 0xe74c3c, 0.5)
      .setVisible(false);
    this.p2Aura = this.add
      .circle(this.p2StartPos.x, this.p2StartPos.y + p2OffsetY, 51, 0xe74c3c, 0.5)
      .setVisible(false)
      .setDepth(0);
    this.p2Shield = this.add
      .arc(
        this.p2StartPos.x,
        this.p2StartPos.y + p2OffsetY,
        60,
        0,
        360,
        false,
        0xe74c3c,
        0.3,
      )
      .setVisible(false)
      .setDepth(2);
    this.p2Shield.setStrokeStyle(4, 0xe74c3c, 0.8);
  }

  public registerSpecialAbort(isPlayer: boolean, abort: (() => void) | null) {
    const slot = isPlayer ? 0 : 1;
    this.activeSpecialAbort[slot] = abort;
  }

  public cancelActiveSpecial(isPlayer: boolean, keepAerialState = false) {
    const slot = isPlayer ? 0 : 1;
    const castAbort = this.activeCastAbort[slot];
    this.activeCastAbort[slot] = null;
    try { castAbort?.(); } catch {}
    const specAbort = this.activeSpecialAbort[slot];
    this.activeSpecialAbort[slot] = null;
    try { specAbort?.(); } catch {}
    try { this.effects?.cancelBeamsFor(isPlayer); } catch {}
    this.aerialHoverInk[slot]?.clear();
    const sprite = isPlayer ? this.player : this.enemy;
    if (sprite?.active && sprite.rotation !== 0) sprite.setRotation(0);
    if (!keepAerialState) {
      try { this.effects?.cancelProjectilesFor(isPlayer); } catch {}
      if (isPlayer) this.p1SuperActive = false;
      else this.p2SuperActive = false;
    }
  }

  public finishKiRecovery(isPlayer: boolean, level: number) {
    const sprite = isPlayer ? this.player : this.enemy;
    const aerial = isPlayer ? this.p1Aerial : this.p2Aerial;
    if (sprite?.active) {
      if (sprite.rotation !== 0) sprite.setRotation(0);
      if (isAirborneState(aerial)) {
        const fallAnim = this.getSpriteAnimKey(sprite, level, "fall");
        if (this.anims.exists(fallAnim)) {
          sprite.play(fallAnim, true);
        }
      } else {
        this.playFighterAnimation(sprite, level, "idle");
      }
    }
    this.setActionState(isPlayer, false);
  }

  private drawAerialHoverRing(
    isPlayer: boolean,
    sprite: Phaser.GameObjects.Sprite,
    aerial: AerialFighterState,
  ) {
    const slot = isPlayer ? 0 : 1;
    if (
      !isAerialSuspended(aerial) ||
      aerial.activeMode !== "suspend" ||
      sprite.y >= aerial.groundY - 12 ||
      this.isBattleOver
    ) {
      this.aerialHoverInk[slot]?.clear();
      return;
    }
    let ink = this.aerialHoverInk[slot];
    if (!ink || !ink.active) {
      ink = this.add
        .graphics()
        .setName(isPlayer ? "aerial-hover-p1" : "aerial-hover-p2")
        .setDepth(0.5);
      this.aerialHoverInk[slot] = ink;
    }
    const data = isPlayer ? this.playerData : this.enemyData;
    const level = isPlayer ? this.playerTransformLevel : this.enemyTransformLevel;
    const color = data.key === "goku"
      ? (level >= 2 ? 0xdbeeff : level === 1 ? 0xffe46b : 0x5cd6ff)
      : (data.specialColor || 0x5cd6ff);
    const pulse = 0.5 + 0.5 * Math.sin(this.time.now * 0.014);
    const footY = sprite.y + (WALK_GROUND_Y - 64) * 3 - 4;
    ink.clear();
    ink.fillStyle(color, 0.08 + pulse * 0.05);
    ink.fillEllipse(sprite.x, footY, 74 + pulse * 10, 16 + pulse * 3);
    ink.lineStyle(2, color, 0.34 + pulse * 0.16);
    ink.strokeEllipse(sprite.x, footY, 82 + pulse * 12, 18 + pulse * 3);
  }

  private getAerialInputDir(isPlayer: boolean): -1 | 0 | 1 {
    if (this.isBattleOver || this.isDioActionLocked(isPlayer)) return 0;
    const isP1Local = !isOnlineMode(this.gameState.gameMode) || this.localPlayerIndex === 1;
    const isP2Local =
      this.gameState.gameMode === "local_pvp" ||
      this.gameState.gameMode === "training" ||
      (isOnlineMode(this.gameState.gameMode) && this.localPlayerIndex === 2);
    const isAIScene =
      this.gameState.gameMode !== "local_pvp" &&
      this.gameState.gameMode !== "training" &&
      !isOnlineMode(this.gameState.gameMode);

    if (isPlayer) {
      if (!isP1Local || !this.battleInput || this.playerDefending || this.p1ActionActive) return 0;
      if (this.battleInput.checkActionDown("left", true)) return -1;
      if (this.battleInput.checkActionDown("right", true)) return 1;
      return 0;
    }
    if (isP2Local) {
      if (!this.battleInput || this.enemyDefending || this.p2ActionActive) return 0;
      const useP1CtrlMove = isOnlineMode(this.gameState.gameMode) && this.localPlayerIndex === 2;
      if (this.battleInput.checkActionDown("left", useP1CtrlMove)) return -1;
      if (this.battleInput.checkActionDown("right", useP1CtrlMove)) return 1;
      return 0;
    }
    if (isAIScene) {
      if (this.enemyDefending || this.p2ActionActive) return 0;
      return this.aiMoveDir === -1 ? -1 : this.aiMoveDir === 1 ? 1 : 0;
    }
    return 0;
  }

  private updateAerialCombat(deltaMs: number) {
    const stepOne = (isPlayer: boolean) => {
      const isOnlineGuestSide =
        isOnlineMode(this.gameState.gameMode) &&
        isPlayer !== (this.localPlayerIndex === 1);
      if (isOnlineGuestSide) return;

      const sprite = isPlayer ? this.player : this.enemy;
      const opp = isPlayer ? this.enemy : this.player;
      const floorY = isPlayer ? this.p1StartPos.y : this.p2StartPos.y;
      const data = isPlayer ? this.playerData : this.enemyData;
      const level = isPlayer ? this.playerTransformLevel : this.enemyTransformLevel;
      const prev = isPlayer ? this.p1Aerial : this.p2Aerial;
      const isActing = isPlayer ? this.p1ActionActive : this.p2ActionActive;
      if (!sprite || !sprite.active) return;

      // Não interfere em pequenos saltos internos de especiais terrestres (ex.: Roda d'Água).
      if (prev.state === "grounded" && !isAirborneState(prev)) {
        if (isActing || sprite.y >= floorY - 4) {
          this.aerialHoverInk[isPlayer ? 0 : 1]?.clear();
          return;
        }
      }

      const synced = prev.groundY === floorY && prev.state !== "grounded"
        ? prev
        : { ...prev, groundY: floorY, ...(prev.state === "grounded" ? { y: sprite.y } : {}) };

      if (!isAirborneState(synced) && synced.state === "grounded") {
        if (isPlayer) {
          this.p1Aerial = synced;
          this.isP1Jumping = false;
        } else {
          this.p2Aerial = synced;
          this.isP2Jumping = false;
        }
        this.aerialHoverInk[isPlayer ? 0 : 1]?.clear();
        return;
      }

      let moveSpeedPxPerSec = 360 * luffyWalkMultiplier(data.key, level);
      if (isPlayer && this.gameState.gameMode === "story") {
        moveSpeedPxPerSec += StoryStatsMath.getSpeedBonus(this.gameState.storyState?.stats.speed || 0) * 60;
      }
      const prevX = sprite.x;
      const inputDir = this.getAerialInputDir(isPlayer);
      const { next, events, dx } = stepAerialPhysics(synced, deltaMs, inputDir, moveSpeedPxPerSec);

      if (events.includes("suspend_timeout")) {
        this.cancelActiveSpecial(isPlayer, true);
        if (isPlayer) this.p1SuperActive = false;
        else this.p2SuperActive = false;
        const rec = this.getSpriteCastAnimKey(sprite, level, "recovery", false);
        const fallAnim = this.getSpriteAnimKey(sprite, level, "fall");
        if (next.state === "landing") {
          this.setActionState(isPlayer, false);
        } else if (rec && this.anims.exists(rec)) {
          sprite.play(rec, true);
        } else if (this.anims.exists(fallAnim)) {
          sprite.play(fallAnim, true);
        }
      }

      if (isPlayer) {
        this.p1Aerial = next;
        this.isP1Jumping = isAirborneState(next);
      } else {
        this.p2Aerial = next;
        this.isP2Jumping = isAirborneState(next);
      }

      const nowActing = isPlayer ? this.p1ActionActive : this.p2ActionActive;
      const baseScale = Math.abs(sprite.scaleY || 3) || 3;
      const signX = Math.sign(sprite.scaleX || 1) || 1;
      sprite.y = Phaser.Math.Clamp(next.y, AERIAL_MIN_Y, floorY);
      if (Math.abs(dx) > 0.001 && !nowActing) {
        sprite.x = placeArenaStep(prevX, sprite.x + dx, opp.x, sprite.y - opp.y);
      } else {
        sprite.x = Phaser.Math.Clamp(sprite.x, ARENA_WALL_LEFT, ARENA_WALL_RIGHT);
      }
      // Preserva escala/ângulo consistentes durante o combate aéreo.
      if (!nowActing && next.state !== "aerial_hit" && (Math.abs(baseScale - 3) > 0.01 || sprite.angle !== 0)) {
        sprite.setScale(3 * signX, 3);
        sprite.setAngle(0);
      }
      if (!nowActing && opp && opp.active && next.state !== "aerial_hit") {
        sprite.setFlipX(sprite.x > opp.x);
      }

      const playPhase = (phase: string) => {
        const key = this.getSpriteAnimKey(sprite, level, phase);
        if (this.anims.exists(key)) sprite.play(key, true);
      };

      if (events.includes("entered_fall")) {
        if (prev.state === "aerial_recovery") {
          this.setActionState(isPlayer, false);
        }
        if (!(isPlayer ? this.p1ActionActive : this.p2ActionActive)) {
          playPhase("fall");
        }
      }
      if (events.includes("hit_recovered")) {
        if (!(isPlayer ? this.p1ActionActive : this.p2ActionActive)) {
          playPhase("fall");
        }
      }
      if (events.includes("landed")) {
        sprite.y = floorY;
        sprite.setScale(3 * signX, 3);
        sprite.setAngle(0);
        if (prev.state === "aerial_recovery") {
          this.setActionState(isPlayer, false);
        }
        if (!(isPlayer ? this.p1ActionActive : this.p2ActionActive)) {
          playPhase("land");
        }
        this.battleEnvironment?.groundContact(
          sprite.x,
          this.arenaGroundY(),
          0,
          true,
          arenaLandingWeight(data.key, level),
        );
        this.soundManager?.playStep();
      }
      this.drawAerialHoverRing(isPlayer, sprite, next);
    };

    stepOne(true);
    stepOne(false);
  }

  performJump(isP: boolean) {
    if (this.isDioActionLocked(isP) || this.isBattleOver) return;
    const sprite = isP ? this.player : this.enemy;
    if (!sprite || !sprite.active) return;

    const stunnedUntil = isP ? this.p1StunnedUntil : this.p2StunnedUntil;
    if (this.time.now < stunnedUntil) return;
    const isActing = isP ? this.p1ActionActive : this.p2ActionActive;
    const isDefending = isP ? this.playerDefending : this.enemyDefending;
    const floorY = isP ? this.p1StartPos.y : this.p2StartPos.y;
    const current = isP ? this.p1Aerial : this.p2Aerial;
    const synced = current.groundY === floorY ? current : { ...current, groundY: floorY };
    if (!this.isIncomingNetworkAction && (isActing || isDefending || !canStartJump(synced))) return;

    const isLocal = isP === (this.localPlayerIndex === 1);
    if (isLocal) {
      this.emitNetworkAction({ type: "jump", isPlayer: isP });
    }

    const jumped = startJump({ ...synced, y: Math.min(sprite.y, floorY), groundY: floorY });
    if (isP) {
      this.p1Aerial = jumped;
      this.isP1Jumping = true;
    } else {
      this.p2Aerial = jumped;
      this.isP2Jumping = true;
    }

    const signX = Math.sign(sprite.scaleX || 1) || 1;
    sprite.setScale(3 * signX, 3);
    sprite.setAngle(0);
    const level = isP ? this.playerTransformLevel : this.enemyTransformLevel;
    const jumpKey = this.getSpriteAnimKey(sprite, level, "jump");
    if (this.anims.exists(jumpKey)) sprite.play(jumpKey, true);
  }

  getAnimKey(baseKey: string, transLevel: number, animType: string): string {
    return resolveFormAnimKey(baseKey, transLevel, animType, (k) => this.anims.exists(k));
  }

  private preserveIdleTransition(sprite: Phaser.GameObjects.Sprite): boolean {
    const key = sprite.anims.currentAnim?.key ?? "";
    // Let stopContinuousCharge choose the exit drawing before idle replaces it.
    if (key.endsWith("_charge") || key.endsWith("_chargestart")) return true;
    return sprite.anims.isPlaying && /_(aircastrecovery|castrecovery|chargerecovery|guardrecovery|land|hit)$/.test(key);
  }

  private readonly groundStances=new WeakSet<Phaser.GameObjects.Sprite>();

  private syncStanceGround(sprite:Phaser.GameObjects.Sprite) {
    if(this.walkExit.has(sprite)||!(/_(idle|defend|land|guardrecovery)$/.test(sprite.anims.currentAnim?.key??"")))return;
    sprite.setDisplayOrigin(sprite.width/2,standingOriginY(sprite));
    this.groundStances.add(sprite);
  }

  private clearWalk(sprite: Phaser.GameObjects.Sprite, settle = false) {
    const previous = this.walkPlayback.get(sprite);
    this.walkPlayback.delete(sprite);
    if (!settle) {
      // Attacks can capture a hand/socket immediately after playback starts.
      // Never carry a moving visual origin into a strike, cast, or jump.
      const exiting = this.walkExit.delete(sprite);
      const planted = this.groundStances.delete(sprite);
      if (previous || exiting || planted) sprite.setOrigin(.5, .5);
      return;
    }
    if (!previous) return;
    // Retain the visual offset for a standing stance, then settle over a
    // few render frames. World coordinates never change.
    this.walkExit.set(sprite, {
      x: previous.originOffsetX, y: previous.originOffsetY, started: this.time.now,
    });
    this.settleWalkOrigin(sprite);
  }

  private settleWalkOrigin(sprite: Phaser.GameObjects.Sprite) {
    const exit = this.walkExit.get(sprite);
    if (!exit) return;
    const t = Phaser.Math.Clamp((this.time.now - exit.started) / 85, 0, 1);
    const remaining = 1 - t * t * (3 - 2 * t);
    sprite.setDisplayOrigin(sprite.width / 2 + exit.x * remaining,
      sprite.height / 2 + exit.y * remaining);
    if (t >= 1) this.walkExit.delete(sprite);
  }

  private isLocomotionAnim(key?: string): boolean {
    return !!key && /_(walk|rush|stepin|brake|turn)$/.test(key);
  }

  private renderWalk(
    sprite: Phaser.GameObjects.Sprite, displacement: number, floor: number,
    local: boolean, desiredWalk: string | undefined, busy: boolean, level: number,
  ) {
    if (busy) {
      this.clearWalk(sprite);
      this.settleWalkOrigin(sprite);
      this.syncStanceGround(sprite);
      return;
    }

    const playback = sprite.anims;
    const direction = sprite.flipX ? -1 : 1;
    const moved = Math.max(0, displacement * direction);
    const stepState = this.stepStates.get(sprite);
    const basePrefix = (desiredWalk ?? this.getSpriteAnimKey(sprite, level, "walk")).replace(/_walk$/, "");
    const rushKey = `${basePrefix}_rush`;
    const stepinKey = `${basePrefix}_stepin`;
    const turnKey = `${basePrefix}_turn`;
    const brakeKey = `${basePrefix}_brake`;

    // Handle active brake pose when releasing direction after moving
    if (local && !desiredWalk && stepState?.phase === "brake" && this.anims.exists(brakeKey)) {
      this.clearWalk(sprite);
      this.settleWalkOrigin(sprite);
      this.groundStances.delete(sprite);
      sprite.setRotation(0);
      sprite.y = floor;
      if (playback.currentAnim?.key !== brakeKey) {
        sprite.play(brakeKey, true);
      }
      return;
    }

    // Handle distance-driven combat sprint / glide (_rush) with zero moonwalking
    if (local && desiredWalk && moved >= .001 && stepState?.phase === "rush" && this.anims.exists(rushKey)) {
      this.clearWalk(sprite);
      this.settleWalkOrigin(sprite);
      this.groundStances.delete(sprite);
      sprite.setRotation(0);
      sprite.y = floor;
      const rushAnim = this.anims.get(rushKey);
      if (rushAnim && rushAnim.frames.length > 0) {
        if (playback.currentAnim?.key !== rushKey) {
          sprite.play(rushKey, true);
        }
        const sampled = sampleDistanceRushFrame(
          stepState.rushArtPos,
          moved / Math.abs(sprite.scaleX || 1),
          rushAnim.frames.length,
        );
        stepState.rushArtPos = sampled.artPos;
        const rushFrame = rushAnim.frames[sampled.frameIndex];
        if (playback.isPlaying || playback.currentFrame !== rushFrame) playback.pause(rushFrame);
        const foot = detectFootfallTransfer(
          stepState.lastFootSide,
          sampled.frameIndex,
          Math.max(1, Math.floor(rushAnim.frames.length / 2)),
          this.time.now,
          stepState.lastDustAt,
        );
        stepState.lastFootSide = foot.side;
        stepState.lastDustAt = foot.nextDustAt;
        if (foot.emitDust) {
          this.battleEnvironment?.groundContact(sprite.x, this.arenaGroundY(), direction, false, 0.52);
        }
        return;
      }
    }

    // Handle brief push-off / pivot pose during the impulse window (0..55ms)
    if (local && desiredWalk && moved >= .001 && stepState?.impulseWindow) {
      const prevWalk = this.walkPlayback.get(sprite);
      const reversed = (stepState.justStartedOrPivoted && !!prevWalk && prevWalk.flipX !== sprite.flipX)
        || playback.currentAnim?.key === turnKey;
      const impulseKey = reversed && this.anims.exists(turnKey)
        ? turnKey
        : this.anims.exists(stepinKey)
          ? stepinKey
          : undefined;
      if (impulseKey) {
        this.clearWalk(sprite);
        this.settleWalkOrigin(sprite);
        this.groundStances.delete(sprite);
        sprite.setRotation(0);
        sprite.y = floor;
        if (playback.currentAnim?.key !== impulseKey) {
          sprite.play(impulseKey, true);
        }
        return;
      }
    }

    // Exit non-walk locomotion clips cleanly back to idle once movement ends
    if (local && !desiredWalk && playback.currentAnim?.key && /_(rush|stepin|brake|turn)$/.test(playback.currentAnim.key)) {
      this.clearWalk(sprite);
      sprite.play(this.getSpriteAnimKey(sprite, level, "idle"), true);
      return;
    }

    if (local && desiredWalk && moved >= .001 && playback.currentAnim?.key !== desiredWalk) {
      sprite.play(desiredWalk, true);
    }
    const animation = playback.currentAnim;
    if (!animation?.key.endsWith("_walk")) {
      this.settleWalkOrigin(sprite);
      this.syncStanceGround(sprite);
      return;
    }
    this.groundStances.delete(sprite);
    sprite.setRotation(0);
    sprite.y = floor;
    const texture = animation.frames[0].frame.texture as Phaser.Textures.Texture & { walkCycle?: WalkCycle; contactGait?: AlternatingGait };
    const cycle = texture.walkCycle;
    const gait = texture.contactGait;
    const sampleStride=(position:number, distance:number) => gait
      ? sampleAlternatingGait(gait, position, distance) : advanceWalkCycle(cycle!, position, distance);
    const previous = this.walkPlayback.get(sprite);
    const data = sprite === this.player ? this.playerData : this.enemyData;
    const preservesPlant = data.key === "goku" || hasRosterCombatPolish(data.key);
    const planted = local && preservesPlant && gait && !gait.wheeled ? gait : undefined;
    if (local && shouldSettleWalk(!!desiredWalk, moved)) {
      // Release, stage wall, and body collision all settle the walk. Without
      // this, a held stick can leave a foot hanging in mid-stride indefinitely.
      if (!previous || !(gait || cycle) || previous.animation !== animation) {
        sprite.play(this.getSpriteAnimKey(sprite, level, "idle"), true);
        return;
      }
      if (planted && previous.flipX !== sprite.flipX) {
        previous.position = reflectPlantedPhase(previous.position, planted.step);
        previous.stopPosition = previous.position;
        previous.flipX = sprite.flipX;
      }
      previous.stopAt ??= this.time.now;
      previous.stopPosition ??= previous.position;
      const settle = settleWalkProgress(this.time.now - previous.stopAt);
      if (settle >= 1) {
        sprite.play(this.getSpriteAnimKey(sprite, level, "idle"), true);
        return;
      }
      const distance = planted ? easePlantedRelease(previous.stopPosition, planted.step, settle)
        : (1 - (1 - settle) ** 2) * 1.4;
      const step = sampleStride(previous.stopPosition, distance);
      const frame = animation.frames[step.frameIndex];
      if (playback.isPlaying || playback.currentFrame !== frame) playback.pause(frame);
      if (planted) {
        previous.position = step.position;
        previous.originOffsetX = -direction * (step.correction + distance);
        previous.originOffsetY = step.ground - WALK_GROUND_Y;
        sprite.setDisplayOrigin(sprite.width / 2 + previous.originOffsetX, sprite.height / 2 + previous.originOffsetY);
      }
      return;
    }
    if ((gait || cycle)?.contacts.length !== animation.frames.length) return;
    // Preserve the gait phase when turning; only a new clip (such as a form
    // change) resets it. Continuous support tracking removes whole-body snaps.
    let position = previous?.animation === animation ? previous.position : gait && !gait.wheeled && !planted ? gait.step * .38 : 0;
    if (planted && previous?.animation === animation && previous.flipX !== sprite.flipX) {
      position = reflectPlantedPhase(position, planted.step);
    }
    const sample = sampleStride(position, moved / Math.abs(sprite.scaleX || 1));
    const frame = animation.frames[sample.frameIndex];
    if (playback.isPlaying || playback.currentFrame !== frame) playback.pause(frame);

    if (stepState && gait && !gait.wheeled) {
      const foot = detectFootfallTransfer(
        stepState.lastFootSide,
        sample.frameIndex,
        Math.max(1, Math.floor(animation.frames.length / 2)),
        this.time.now,
        stepState.lastDustAt,
      );
      stepState.lastFootSide = foot.side;
      stepState.lastDustAt = foot.nextDustAt;
      if (foot.emitDust) {
        this.battleEnvironment?.groundContact(sprite.x, this.arenaGroundY(), direction, false, 0.38);
      }
    }

    this.walkExit.delete(sprite);
    const originOffsetX = -direction * sample.correction;
    const originOffsetY = sample.ground - WALK_GROUND_Y;
    sprite.setDisplayOrigin(sprite.width / 2 + originOffsetX, sprite.height / 2 + originOffsetY);
    const shadowX = sprite.x + direction * (sample.shadow - sprite.width / 2) * sprite.scaleX;
    this.walkPlayback.set(sprite, { animation, flipX: sprite.flipX, position: sample.position,
      shadowX, originOffsetX, originOffsetY });
  }

  getSpriteAnimKey(attacker: Phaser.GameObjects.Sprite, level: number, action: string): string {
    const data = attacker === this.player ? this.playerData : this.enemyData;
    return this.getAnimKey(data.key, level, action);
  }

  getSpriteCastAnimKey(attacker: Phaser.GameObjects.Sprite, level: number, phase: "windup" | "release" | "recovery", isSuper?:boolean) {
    const isPlayer = attacker === this.player;
    const data = isPlayer ? this.playerData : this.enemyData;
    if (data.key === "luffy") {
      const current = attacker.anims.currentAnim?.key ?? "";
      // Recovery snapshots clear the super flag. Keep the pose from the
      // cast we actually saw, rather than inferring a different move.
      const wasSpecialized = current.startsWith("luffy_bazooka_cast") ? "bazooka"
        : current.startsWith("luffy_cymbal_cast") ? "cymbal" : undefined;
      const variant = phase === "recovery" && current.endsWith("_castrelease")
        ? wasSpecialized : luffySignature(level, isSuper ?? (isPlayer ? this.p1SuperActive : this.p2SuperActive));
      if (variant) {
        const key = signatureCastKey(variant, phase);
        if (this.anims.exists(key)) return key;
      }
    }
    if (data.key === "goku") {
      const current = attacker.anims.currentAnim?.key ?? "";
      const aerial = isPlayer ? this.p1Aerial : this.p2Aerial;
      const superFlag = isSuper ?? (isPlayer ? this.p1SuperActive : this.p2SuperActive);
      if (!superFlag && (isAirborneState(aerial) || current.includes("_aircast"))) {
        const airKey = gokuAerialCastKey(gokuFormForLevel(level), phase);
        if (this.anims.exists(airKey)) return airKey;
      }
    }
    const special = this.getSpriteAnimKey(attacker, level, "special");
    const key = special.replace(/_special$/, "_cast" + phase);
    return this.anims.exists(key) ? key : undefined;
  }

  playFighterAnimation(attacker: Phaser.GameObjects.Sprite, level: number, action: string) {
    const key = this.getSpriteAnimKey(attacker, level, action);
    const current = attacker.anims.currentAnim?.key;
    if ((action === "special" && current?.endsWith("_castrelease")) ||
        ((action === "special" || action === "genki") && current === key)) return;
    attacker.play(key);
  }

  playMeleeAnimation(
    attacker: Phaser.GameObjects.Sprite, level: number, combo: number,
    finisher: boolean, original: "punch" | "attack", alreadyAtImpact = false,
  ) {
    const kick = this.getSpriteAnimKey(attacker, level, "kick");
    const texture = this.anims.get(kick)?.frames[0]?.textureKey;
    const newArt = texture && isFighterMotionTexture(texture);
    const action = (finisher || combo % 2 === 0) ? "kick" : original;
    const key = this.getSpriteAnimKey(attacker, level, action);
    const startFrame = alreadyAtImpact ? (newArt ? 3 : 2) : 0;
    attacker.play({ key, startFrame });
  }

  playPlantedMelee(isPlayer: boolean, level: number, combo: number, onHit?: (ki: number) => void) {
    const attacker = isPlayer ? this.player : this.enemy;
    const target = isPlayer ? this.enemy : this.player;
    const data = isPlayer ? this.playerData : this.enemyData;
    const slot = comboSlot(combo);
    const resolved = resolvePlantedMeleeAnimKey(data.key, level, slot, (k) => this.anims.exists(k));
    const fallbackAction = slot === 1 ? "kick" : "punch";
    const key = resolved.key;
    const isAuthoredCombo = resolved.isAuthoredCombo;
    const clip = this.anims.get(key);
    if (!clip) {
      this.setActionState(isPlayer, false);
      return;
    }
    const impact = clip.frames[isAuthoredCombo || isFighterMotionTexture(clip.frames[0].textureKey) ? comboContactIndex : 2];
    const accessory = data.customData?.part_accessory;
    const stats = strikeProperties(key.replace(/_(combo[1-3]|punch|kick)$/, ""), slot, attacker.scaleX,
      data.key === "custom_999" && accessory === "sword");
    const facing = target.x < attacker.x ? -1 : 1;
    attacker.setFlipX(facing < 0);
    let resolvedHit = false;
    const acting = () => isPlayer ? this.p1ActionActive : this.p2ActionActive;
    const eventTicket = isPlayer ? this.p1ActionTimeout : this.p2ActionTimeout;
    const events = Phaser.Animations.Events;
    const cleanup = () => {
      attacker.off(events.ANIMATION_UPDATE, onFrame);
      attacker.off(events.ANIMATION_COMPLETE, onComplete);
      attacker.off(events.ANIMATION_STOP, onStop);
    };
    let batmanShoved = false;
    const batmanFinisher = data.key === "batman" && slot === 2 && isAuthoredCombo;
    const onFrame = (animation: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
      if (animation !== clip || !this.scene.isActive() || this.isBattleOver || !acting()) return;
      if (batmanFinisher && frame === clip.frames[5]) {
        this.launchComboBatarang(isPlayer, facing, stats.damage, level, batmanShoved);
      }
      if (frame !== impact || resolvedHit) return;
      resolvedHit = true;
      if (!inPlantedReach(target.x - attacker.x, target.y - attacker.y, facing,
        stats.reach)) {
        this.soundManager?.playMeleeWhiff();
        return;
      }
      if (batmanFinisher) {
        batmanShoved = true;
        const defended = isPlayer ? this.enemyDefending : this.playerDefending;
        const dodgingUntil = isPlayer ? this.p2DashingUntil : this.p1DashingUntil;
        if (!defended && this.time.now >= dodgingUntil && !this.tweens.isTweening(target)) {
          this.tweens.add({ targets: target, x: Phaser.Math.Clamp(target.x + facing * 30, 50, 1950),
            duration: 80, ease: "Sine.easeOut" });
          this.createImpactEffect(target.x, target.y + 78, 0xbdc8d9, "block");
        }
        return;
      }
      if (isOnlineMode(this.gameState.gameMode) && isPlayer !== (this.localPlayerIndex === 1)) return;
      if (stats.implement === "blade") this.soundManager?.playSwordSlash(slot === 2);
      this.takeDamage(!isPlayer, Math.floor(stats.damage * this.getDamageMultiplier(level)),
        false, false, undefined, isAuthoredCombo ? stats.style : fallbackAction,
        onHit && (() => onHit(stats.ki)));
      if (!onHit && stats.ki) this.modifyKi(isPlayer, stats.ki);
    };
    const onComplete = (animation: Phaser.Animations.Animation) => {
      if (animation !== clip) return;
      cleanup();
      // Finish in ready stance. A buffered attack starts immediately from
      // the same cel, without flashing a separate idle animation in between.
      if (this.scene.isActive() && !this.isBattleOver && acting()) this.setActionState(isPlayer, false);
    };
    const onStop = (animation: Phaser.Animations.Animation) => {
      if (animation !== clip) return;
      cleanup();
      this.time.delayedCall(0, () => {
        const currentTicket = isPlayer ? this.p1ActionTimeout : this.p2ActionTimeout;
        if (!this.scene.isActive() || this.isBattleOver || !acting() || currentTicket !== eventTicket) return;
        if (isOnlineMode(this.gameState.gameMode) && isPlayer !== (this.localPlayerIndex === 1)) return;
        this.setActionState(isPlayer, false);
      });
    };
    attacker.play({ key, repeat: 0, yoyo: false, skipMissedFrames: false });
    attacker.on(events.ANIMATION_UPDATE, onFrame);
    attacker.on(events.ANIMATION_COMPLETE, onComplete);
    attacker.on(events.ANIMATION_STOP, onStop);
  }

  private launchComboBatarang(isPlayer: boolean, direction: -1 | 1, damage: number, level: number, canHit: boolean) {
    const target = isPlayer ? this.enemy : this.player;
    const start = this.getHandPosition(isPlayer);
    const batarang = this.add.polygon(start.x, start.y,
      [0,0, 8,4, 11,1, 13,6, 17,6, 19,1, 22,4, 30,0, 26,12, 20,10, 15,15, 10,10, 4,12],
      0x152334).setStrokeStyle(2, 0xe9bf56).setScale(1.35).setDepth(6);
    const goal = start.x + direction * 145;
    const authoritative = !isOnlineMode(this.gameState.gameMode) || isPlayer === (this.localPlayerIndex === 1);
    let hit = false;
    this.tweens.add({
      targets: batarang, x: goal, angle: 420 * direction, duration: 165,
      onUpdate: () => {
        if (hit || !canHit || !target.active || !this.scene.isActive() || this.isBattleOver) return;
        if (Math.abs(target.x - batarang.x) > 29 || Math.abs(target.y + 74 - batarang.y) > 70) return;
        hit = true;
        if (authoritative) this.takeDamage(!isPlayer, Math.floor(damage * this.getDamageMultiplier(level)));
      },
      onComplete: () => batarang.destroy(),
    });
  }

  raiseGuard(isPlayer: boolean) {
    const sprite = isPlayer ? this.player : this.enemy;
    const level = isPlayer ? this.playerTransformLevel : this.enemyTransformLevel;
    const key = this.getSpriteAnimKey(sprite, level, "defend");
    const current = sprite.anims.currentAnim?.key;
    if (current === key) {
      if (!sprite.anims.isPlaying) this.applyGokuGuardPose(isPlayer);
      return;
    }
    if (current?.endsWith("_guardrecovery")) {
      sprite.play({ key, startFrame: 3 - guardReleaseFrame(String(sprite.frame.name)) });
    } else {
      sprite.play(key);
    }
  }

  releaseGuard(isPlayer: boolean) {
    const sprite = isPlayer ? this.player : this.enemy;
    if (!sprite.anims.currentAnim?.key.endsWith("_defend")) return;
    const level = isPlayer ? this.playerTransformLevel : this.enemyTransformLevel;
    const recovery = this.getSpriteAnimKey(sprite, level, "guardrecovery");
    if (!this.anims.exists(recovery)) return;
    const frame = String(sprite.frame.name);
    this.gokuGuardImpactUntil[isPlayer ? 0 : 1] = 0;
    sprite.play({ key: recovery, startFrame: frame === "defend-ranged" ? 1 : guardReleaseFrame(frame) });
  }

  private applyGokuGuardPose(isPlayer: boolean, contact?: "melee" | "energy") {
    const sprite = isPlayer ? this.player : this.enemy;
    if (!sprite.texture.has("defend-ranged") || isOnlineMode(this.gameState.gameMode) ||
        !sprite.anims.currentAnim?.key.endsWith("_defend")) return;
    const slot = isPlayer ? 0 : 1;
    const rival = isPlayer ? this.enemy : this.player;
    if (contact) this.gokuGuardImpactUntil[slot] = contact === "energy" ? this.time.now + 180 : 0;
    const ranged = contact === "energy" || (contact === undefined &&
      (this.gokuGuardImpactUntil[slot] > this.time.now || Math.abs(sprite.x - rival.x) > CLOSE_GUARD_RANGE));
    const frame = ranged ? "defend-ranged" : "defend-2";
    if (sprite.frame.name !== frame) sprite.setFrame(frame);
  }

  performWhiffMelee(isPlayer: boolean) {
    const attacker = isPlayer ? this.player : this.enemy;
    const attackerData = isPlayer ? this.playerData : this.enemyData;
    const transLevel = isPlayer
      ? this.playerTransformLevel
      : this.enemyTransformLevel;

    this.setActionState(isPlayer, true);
    attacker.play(this.getAnimKey(attackerData.key, transLevel, "punch"));
    if (this.soundManager) {
      this.soundManager.playMeleeWhiff();
    }

    this.tweens.add({
      targets: attacker,
      x: attacker.x + (attacker.flipX ? -30 : 30),
      duration: 150,
      yoyo: true,
      ease: "Quad.easeOut",
      onComplete: () => {
        if (!this.scene.isActive()) return;
        attacker.play(this.getAnimKey(attackerData.key, transLevel, "idle"));
        this.setActionState(isPlayer, false);
      },
    });
  }

  performAttack(isPlayer: boolean, attackType: "melee" | "ki") {
    if (this.isDioActionLocked(isPlayer)) return;
    if (this.isBattleOver) return;

    const isLocal = isPlayer === (this.localPlayerIndex === 1);
    if (isLocal) {
      this.emitNetworkAction({ type: "attack", isPlayer, attackType });
    }

    const attacker = isPlayer ? this.player : this.enemy;
    const target = isPlayer ? this.enemy : this.player;
    const startX = attacker
      ? attacker.x
      : isPlayer
        ? this.player.x
        : this.enemy.x;
    const startY = attacker
      ? attacker.y
      : isPlayer
        ? this.player.y
        : this.enemy.y;
    const transLevel = isPlayer
      ? this.playerTransformLevel
      : this.enemyTransformLevel;
    const attackerData = isPlayer ? this.playerData : this.enemyData;
    // The last movement frame can face away just as KI is pressed. Lock
    // the reviewed ranged poses toward the opponent before sampling a socket.
    if (attackType === "ki" && hasRosterCombatPolish(attackerData.key)) {
      attacker.setFlipX(attackSide(attacker.x, target.x, getAttackDirection(attacker)) < 0);
    }


    const dist = Math.abs(attacker.x - target.x);
    const yDist = Math.abs((attacker.y || 0) - (target.y || 0));
    const plantedFighter = attackerData.key;
    if (attackType === "melee" && !usesPlantedCombat(plantedFighter ?? "") && (dist > 250 || yDist > 100)) {
      this.performWhiffMelee(isPlayer);
      return;
    }

    this.setActionState(isPlayer, true);

    // Combo Logic
    const currentTime = this.time.now;
    let comboCount = 0;

    if (isPlayer) {
      if (currentTime - this.p1LastAttackTime < 1000) {
        this.p1ComboCount++;
      } else {
        this.p1ComboCount = 1;
      }
      this.p1LastAttackTime = currentTime;
      comboCount = this.p1ComboCount;
    } else {
      if (currentTime - this.p2LastAttackTime < 1000) {
        this.p2ComboCount++;
      } else {
        this.p2ComboCount = 1;
      }
      this.p2LastAttackTime = currentTime;
      comboCount = this.p2ComboCount;
    }

    // Dynamic Attack Sound Launch
    if (this.soundManager) {
      this.soundManager.playAttackLaunch(attackType, comboCount);
    }

    const attackerBaseKey =
      attackerData.key === "custom_999"
        ? attackerData.baseKey
        : attackerData.key;
    const isComboFinisher = comboCount % 3 === 0;
    if (attackType === "melee" && attackerBaseKey !== "spiderman" && attackerBaseKey !== "kashimo" && attackerBaseKey !== "batman" && attackerBaseKey !== "chapolim" && attackerBaseKey !== "ghostrider" && attackerBaseKey !== "doom" && attackerBaseKey !== "tanjiro" && usesPlantedCombat(plantedFighter)) {
      this.playPlantedMelee(isPlayer, transLevel, comboCount);
      return true;
    }

    switch (attackerBaseKey) {
      case "goku": {
        const fighter = getFighter("goku");
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      case "vegeta": {
        const fighter = getFighter("vegeta");
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      case "madara": {
        const fighter = getFighter("madara");
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      case "obito": {
        const fighter = getFighter("obito");
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      case "itachi": {
        const fighter = getFighter("itachi");
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      case "luffy":
      case "dio":
      case "jotaro": {
        const fighter = getFighter(attackerBaseKey);
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      case "spiderman": {
        const fighter = getFighter("spiderman");
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      case "naruto": {
        const fighter = getFighter("naruto");
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      case "thukuna": {
        const fighter = getFighter("thukuna");
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      case "batman": {
        const fighter = getFighter("batman");
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      case "cyberninja": {
        const fighter = getFighter("cyberninja");
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      case "minipekka": {
        const fighter = getFighter("minipekka");
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      case "optimus": {
        const fighter = getFighter("optimus");
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      case "cell": {
        const fighter = getFighter("cell");
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      case "piccolo": {
        const fighter = getFighter("piccolo");
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      case "gohan": {
        const fighter = getFighter("gohan");
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      case "leonardo": {
        const fighter = getFighter("leonardo");
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      case "saitama": {
        const fighter = getFighter("saitama");
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      case "static": {
        const fighter = getFighter("static");
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      case "frieren": {
        const fighter = getFighter("frieren");
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      case "chapolim": {
        const fighter = getFighter("chapolim");
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      case "gojo": {
        const fighter = getFighter("gojo");
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      case "tanjiro": {
        const fighter = getFighter("tanjiro");
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      case "kashimo": {
        const fighter = getFighter("kashimo");
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      case "ghostrider": {
        const fighter = getFighter("ghostrider");
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      case "doom": {
        const fighter = getFighter("doom");
        fighter.performAttack({
          scene: this,
          attacker: isPlayer ? this.player : this.enemy,
          defender: isPlayer ? this.enemy : this.player,
          isPlayer,
          attackType,
          comboCount,
          isComboFinisher,
          transformLevel: isPlayer
            ? this.playerTransformLevel
            : this.enemyTransformLevel,
        });
        return true;
      }
      default:
        return false; // Fallback to generic
    }
  }

  performGenericAttack(
    isPlayer: boolean,
    attackType: "melee" | "ki",
    comboCount: number,
    isComboFinisher: boolean,
  ) {
    const attacker = isPlayer ? this.player : this.enemy;
    const target = isPlayer ? this.enemy : this.player;
    const startX = attacker
      ? attacker.x
      : isPlayer
        ? this.player.x
        : this.enemy.x;
    const startY = attacker
      ? attacker.y
      : isPlayer
        ? this.player.y
        : this.enemy.y;
    const transLevel = isPlayer
      ? this.playerTransformLevel
      : this.enemyTransformLevel;
    const attackerData = isPlayer ? this.playerData : this.enemyData;

    // 1. Windup (Hop Back & Rotate)
    const windupDist = isPlayer ? -60 : 60;
    const rotDir = isPlayer ? -0.3 : 0.3;

    this.tweens.add({
      targets: attacker,
      x: startX + windupDist,
      y: startY - 20,
      rotation: rotDir,
      scaleX: 2.8,
      scaleY: 3.2,
      duration: 150, // Slightly longer windup for impact
      ease: "Back.easeOut",
      onComplete: () => {
        if (!this.scene.isActive()) return;

        if (attackType === "melee") {
          // MELEE: Quick Lunge with Follow-Through
          const trailTimer = this.time.addEvent({
            delay: 15,
            callback: () => {
              if (!this.scene.isActive() || !attacker.active) return;
              const ghost = this.add
                .sprite(
                  attacker.x,
                  attacker.y,
                  attacker.texture.key,
                  attacker.frame.name,
                )
                .setOrigin(0.5, 0.5)
                .setScale(attacker.scaleX, attacker.scaleY)
                .setRotation(attacker.rotation)
                .setFlipX(attacker.flipX)
                .setTint(0x00ffff)
                .setAlpha(0.6)
                .setDepth(0);
              this.tweens.add({
                targets: ghost,
                alpha: 0,
                scaleX: 1.2,
                scaleY: 1.2,
                duration: 150,
                onComplete: () => ghost.destroy(),
              });
            },
            repeat: 10,
          });

          // Lunge Forward
          const animType = isComboFinisher ? "attack" : (comboCount % 2 === 0 ? "kick" : "punch");
          attacker.play(
            this.getAnimKey(attackerData.key, transLevel, animType),
          );

          const lungeDist = isComboFinisher
            ? isPlayer
              ? -50
              : 50
            : isPlayer
              ? -30
              : 30;

          this.tweens.add({
            targets: attacker,
            x: target.x + lungeDist, // Deeper lunge
            y: startY,
            rotation: -rotDir * 2.5, // More rotation for follow-through
            scaleX: 3.4,
            scaleY: 2.6,
            duration: isComboFinisher ? 80 : 100, // Faster lunge
            ease: "Expo.easeIn",
            onComplete: () => {
              trailTimer.remove();
              if (!this.scene.isActive()) return;

              // Impact
              const isSword = this.isSwordCharacter(attackerData);
              if (this.soundManager) {
                if (isSword) {
                  this.soundManager.playSwordSlash(isComboFinisher);
                } else {
                  this.soundManager.playPunchImpact(isComboFinisher);
                }
              }

              const baseDamage = isComboFinisher ? 20 : 10;
              const damage = Math.floor(
                baseDamage * this.getDamageMultiplier(transLevel, isPlayer),
              );

              this.takeDamage(!isPlayer, damage);
              this.modifyKi(isPlayer, 5);

              // Visual Impact
              if (this.battleCamera) {
                this.battleCamera.shake(
                  isComboFinisher ? 200 : 100,
                  isComboFinisher ? 0.02 : 0.01,
                );
              }

              let slashColor: number | null = null;
              if (isSword) {
                slashColor = attackerData.key === "custom_999"
                  ? (attackerData.customData?.sp1_id === "cyberninja" ? 0x00eaff : 0x38bdf8)
                  : (attackerData.key === "cyberninja" ? 0x00eaff : (attackerData.key === "leonardo" ? 0x2ecc71 : 0xecf0f1));
              }

              this.effects.playMeleeHitEffect(target, isPlayer, slashColor, isComboFinisher);

              // 3. Recover (Return to start)
              this.time.delayedCall(150, () => {
                if (!this.scene.isActive()) return;
                attacker.play(
                  this.getAnimKey(attackerData.key, transLevel, "idle"),
                );
                this.tweens.add({
                  targets: attacker,
                  x: startX,
                  y: startY,
                  rotation: 0,
                  scaleX: 3,
                  scaleY: 3,
                  duration: 200,
                  ease: "Sine.easeInOut",
                  onComplete: () => {
                    this.setActionState(isPlayer, false);
                  },
                });
              });
            },
          });
        } else {
          // BEAM: Gather energy then shoot
          const blastColor = attackerData.specialColor || 0x00ffff;

          // Gathering energy spark
          const hand = this.getHandPosition(isPlayer);
          const gatherSpark = this.add
            .circle(hand.x, hand.y, 2, blastColor)
            .setDepth(6);
          this.tweens.add({
            targets: gatherSpark,
            scale: 8,
            alpha: 0.8,
            duration: 150,
            yoyo: true,
            onComplete: () => gatherSpark.destroy(),
          });

          attacker.play(
            this.getAnimKey(attackerData.key, transLevel, "attack"),
          );
          this.tweens.add({
            targets: attacker,
            x: startX + (attacker.x < target.x ? 30 : -30), // Forward lunge to throw
            y: startY,
            rotation: -rotDir * 0.8,
            scaleX: 3.2,
            scaleY: 2.8,
            duration: 150,
            ease: "Power2",
            onComplete: () => {
              if (!this.scene.isActive()) return;

              // Shoot Blast
              if (this.soundManager) this.soundManager.playKiBlastFire();

              // Attacker flash
              this.tweens.add({
                targets: attacker,
                alpha: 0.7,
                yoyo: true,
                duration: 50,
              });

              const hand = this.getHandPosition(isPlayer);
              const originX = hand.x;
              const originY = hand.y;

              // Muzzle flash at origin
              const muzzle = this.add
                .circle(originX, originY, 25, blastColor)
                .setDepth(4);
              muzzle.setBlendMode(Phaser.BlendModes.ADD);
              this.tweens.add({
                targets: muzzle,
                scale: 0,
                alpha: 0,
                duration: 200,
                onComplete: () => muzzle.destroy(),
              });

              const blastCount = isComboFinisher ? 3 : 1;

              for (let i = 0; i < blastCount; i++) {
                this.time.delayedCall(i * 100, () => {
                  if (!this.scene.isActive()) return;

                  const blast = this.add
                    .circle(originX, originY, 18, blastColor)
                    .setDepth(5);
                  const core = this.add
                    .circle(blast.x, blast.y, 10, 0xffffff)
                    .setDepth(6);
                  blast.setBlendMode(Phaser.BlendModes.ADD);

                  // Continuous Beam trail
                  const trailLine = this.add.graphics().setDepth(3);
                  trailLine.setBlendMode(Phaser.BlendModes.ADD);

                  const trailUpdateEvent = this.time.addEvent({
                    delay: 10,
                    callback: () => {
                      if (!this.scene.isActive() || !blast.active) return;
                      trailLine.clear();
                      trailLine.lineStyle(20, blastColor, 0.6);
                      trailLine.lineBetween(originX, originY, blast.x, blast.y);
                      trailLine.lineStyle(10, 0xffffff, 0.8);
                      trailLine.lineBetween(originX, originY, blast.x, blast.y);
                    },
                    loop: true,
                  });

                  this.tweens.add({
                    targets: [blast, core],
                    x: target.x,
                    duration: 120, // Faster beam
                    ease: "Linear",
                    onComplete: () => {
                      trailUpdateEvent.remove();
                      this.tweens.add({
                        targets: trailLine,
                        alpha: 0,
                        duration: 150,
                        onComplete: () => trailLine.destroy(),
                      });
                      blast.destroy();
                      core.destroy();

                      if (!this.scene.isActive()) return;

                      // Impact
                      if (this.soundManager)
                        this.soundManager.playExplosion(false);

                      const baseDamage = isComboFinisher ? 15 : 10;
                      const damage = Math.floor(
                        baseDamage * this.getDamageMultiplier(transLevel, isPlayer),
                      );

                      this.takeRangedDamage(!isPlayer, damage);
                      this.modifyKi(isPlayer, 5);

                      // Visual Impact
                      this.createImpactEffect(
                        target.x,
                        target.y + 60,
                        blastColor,
                        "beam",
                        damage
                      );

                      // Target hit flash
                      this.tweens.add({
                        targets: target,
                        alpha: 0.5,
                        yoyo: true,
                        duration: 50,
                        repeat: 2,
                      });
                    },
                  });
                });
              }

              // Return
              this.tweens.add({
                targets: attacker,
                x: startX,
                y: startY,
                rotation: 0,
                scaleX: 3,
                scaleY: 3,
                duration: 300,
                ease: "Back.easeOut",
                delay: 150 + blastCount * 100,
                onComplete: () => {
                  if (this.scene.isActive()) {
                    attacker.play(
                      this.getAnimKey(attackerData.key, transLevel, "idle"),
                    );
                    this.setActionState(isPlayer, false);
                  }
                },
              });
            },
          });
        }
      },
    });
  }

  performCharge(isPlayer: boolean) {
    if (this.isDioActionLocked(isPlayer)) return;
    if (isPlayer && this.p1ActionActive) return;
    if (!isPlayer && this.p2ActionActive) return;
    if (this.isBattleOver) return;

    this.setActionState(isPlayer, true);
    this.modifyKi(isPlayer, 25);
    if (isPlayer && this.gameState && this.gameState.gameMode !== "training") {
      DailyChallenges.onKiCharged(25);
    }
    const index = isPlayer ? 0 : 1;
    this.chargeBurst[index] = true;
    this.playChargePose(isPlayer);
    this.time.delayedCall(600, () => {
      this.chargeBurst[index] = false;
      if (this.scene.isActive() && !this.isBattleOver) {
        this.stopContinuousCharge(isPlayer);
        this.setActionState(isPlayer, false);
      }
    });
  }

  performTransform(isPlayer: boolean) {
    if (this.isDioActionLocked(isPlayer)) return;
    if (this.isBattleOver) return;
    const data = isPlayer ? this.playerData : this.enemyData;
    const ki = isPlayer ? this.playerKi : this.enemyKi;
    const currentLevel = isPlayer
      ? this.playerTransformLevel
      : this.enemyTransformLevel;

    if (!data.transformAvailable || currentLevel >= maxTransformLevel(data) || (!this.isIncomingNetworkAction && ki < 100))
      return;

    const sprite = isPlayer ? this.player : this.enemy;
    const groundGear2 = luffyGear2StartsGrounded(data.key, currentLevel)
      && this.textures.exists(LUFFY_GEAR2_POSES) && this.anims.exists(LUFFY_GEAR2_ANIMATION);
    const floorY = isPlayer ? this.p1StartPos.y : this.p2StartPos.y;
    if (groundGear2 && !this.isIncomingNetworkAction && (Math.abs(sprite.y - floorY) > 3
      || (isPlayer ? this.isP1Jumping : this.isP2Jumping))) return;

    const transformAerial = isPlayer ? this.p1Aerial : this.p2Aerial;
    if (isAirborneState(transformAerial) && isAerialSuspended(transformAerial)) {
      this.cancelActiveSpecial(isPlayer, true);
      const released = finishAerialSpecial(transformAerial);
      if (isPlayer) this.p1Aerial = released;
      else this.p2Aerial = released;
    }

    const isLocal = isPlayer === (this.localPlayerIndex === 1);
    if (isLocal) {
      this.emitNetworkAction({ type: "transform", isPlayer });
    }

    this.setActionState(isPlayer, true);
    this.modifyKi(isPlayer, -100);
    this.clearChargeIndicator(isPlayer);

    const nextLevel = currentLevel + 1;
    if (isPlayer) {
      this.playerTransformLevel = nextLevel;
      if (this.gameState && this.gameState.gameMode !== "training") {
        DailyChallenges.onTransform();
      }
    } else {
      this.enemyTransformLevel = nextLevel;
    }

    if (groundGear2) {
      this.playGroundedLuffyGear2(sprite, isPlayer);
      return;
    }
    if (data.key === "tanjiro" && currentLevel === 0 && this.anims.exists("tanjiro_transform_full")) {
      this.playGroundedTanjiroTransform(sprite, isPlayer);
      return;
    }
    if (data.key === "kashimo" && currentLevel === 0 && this.anims.exists("kashimo_transform_full")) {
      this.playGroundedKashimoTransform(sprite, isPlayer);
      return;
    }
    if (data.key === "spiderman" && currentLevel === 0 && this.anims.exists("spiderman_transform_full")) {
      this.playGroundedSpidermanTransform(sprite, isPlayer);
      return;
    }
    if (data.key === "batman" && currentLevel === 0 && this.anims.exists("batman_transform_full")) {
      this.playGroundedBatmanTransform(sprite, isPlayer);
      return;
    }
    if (data.key === "ghostrider" && currentLevel === 0 && this.anims.exists("ghostrider_transform_full")) {
      this.playGroundedGhostRiderTransform(sprite, isPlayer);
      return;
    }
    if (data.key === "doom" && currentLevel === 0 && this.anims.exists("doom_transform_full")) {
      this.playGroundedDoomTransform(sprite, isPlayer);
      return;
    }

    const animKeyTransform = this.getAnimKey(
      data.key,
      currentLevel,
      "transform",
    );
    sprite.play(animKeyTransform);

    // Keep the old wind-up, reveal and recovery windows for combat.
    // The transformation is communicated by the pose and sprite change.
    this.time.delayedCall(1280, () => {
      if (!this.scene.isActive()) return;

      this.tweens.add({
        targets: sprite,
        y: sprite.y - 80,
        duration: 500,
        yoyo: true,
        ease: "Sine.easeInOut",
        onYoyo: () => {
          if (!this.scene.isActive()) return;

          const idle = this.getAnimKey(data.key, nextLevel, "idle");
          if (this.anims.exists(idle)) sprite.play(idle);
          if (data.key === "goku" && nextLevel === 2 && !this.isBattleOver && sprite.active) {
            // Carry the lowered-head pose through the reveal, then animate on landing.
            playGokuUltraInstinctEntry(sprite, 500);
          }
          this.soundManager?.playTransform(nextLevel);

        },
        onComplete: () => {
          if (!this.scene.isActive()) return;
          // Play the arrival only after the reveal finishes, within the existing recovery.
          if (data.key === "goku" && nextLevel === 2 && !this.isBattleOver && sprite.active) {
            playGokuUltraInstinctEntry(sprite);
          }
          this.time.delayedCall(500, () => this.setActionState(isPlayer, false));
        },
      });
    });
  }

  private playGroundedTanjiroTransform(sprite: Phaser.GameObjects.Sprite, isPlayer: boolean) {
    const events = Phaser.Animations.Events;
    const ticket = isPlayer ? this.p1ActionTimeout : this.p2ActionTimeout;
    const stillActing = () => (isPlayer ? this.p1ActionTimeout : this.p2ActionTimeout) === ticket;
    let ring: Phaser.GameObjects.Image | undefined;
    let flame: Phaser.GameObjects.Image | undefined;
    let transitioned = false;

    const cleanup = () => {
      sprite.off(events.ANIMATION_UPDATE, onFrame);
      sprite.off(events.ANIMATION_COMPLETE, finish);
      sprite.off(events.ANIMATION_STOP, onStop);
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      if (ring?.active) ring.destroy();
      if (flame?.active) flame.destroy();
    };

    const spawnWaterMist = () => {
      if (!this.textures.exists("tanjiro-water-vfx") || ring) return;
      const feet = getAttackSocket(sprite, [96, 122]);
      ring = this.add
        .image(feet.x, feet.y, "tanjiro-water-vfx", 11)
        .setName("tanjiro-transform-mist")
        .setDepth(sprite.depth + 1)
        .setScale(1.18)
        .setAlpha(0.92);
      this.tweens.add({
        targets: ring,
        scale: 1.52,
        alpha: 0.15,
        duration: 560,
        ease: "Sine.easeOut",
        onComplete: () => ring?.destroy(),
      });
    };

    const spawnHinokamiBurst = () => {
      if (transitioned) return;
      transitioned = true;
      this.soundManager?.playTransform(1);
      if (!this.textures.exists("tanjiro-hinokami-vfx")) return;
      const torso = getAttackSocket(sprite, [96, 92]);
      flame = this.add
        .image(torso.x, torso.y, "tanjiro-hinokami-vfx", 7)
        .setName("tanjiro-transform-spiral")
        .setDepth(sprite.depth + 2)
        .setScale(1.15)
        .setAlpha(0.96);
      this.tweens.add({
        targets: flame,
        angle: 165,
        scale: 1.72,
        alpha: 0,
        duration: 660,
        ease: "Cubic.Out",
        onComplete: () => flame?.destroy(),
      });
    };

    const onFrame = (anim: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
      if (anim.key !== "tanjiro_transform_full" || !stillActing()) return;
      const name = String(frame.frame.name);
      if (name === "transform-0") spawnWaterMist();
      if (name === "transform-3") spawnHinokamiBurst();
    };

    const finish = (anim: Phaser.Animations.Animation) => {
      if (anim.key !== "tanjiro_transform_full") return;
      cleanup();
      if (!sprite.active || !stillActing() || this.isBattleOver) return;
      const solarIdle = this.getAnimKey("tanjiro", 1, "idle");
      if (this.anims.exists(solarIdle)) sprite.play(solarIdle);
      this.time.delayedCall(220, () => {
        if (this.scene.isActive() && stillActing() && !this.isBattleOver) {
          this.setActionState(isPlayer, false);
        }
      });
    };

    const onStop = (anim: Phaser.Animations.Animation) => {
      if (anim.key !== "tanjiro_transform_full") return;
      cleanup();
      if (stillActing() && this.scene.isActive() && !this.isBattleOver) {
        this.time.delayedCall(0, () => {
          if (stillActing() && !this.isBattleOver) this.setActionState(isPlayer, false);
        });
      }
    };

    sprite.on(events.ANIMATION_UPDATE, onFrame);
    sprite.on(events.ANIMATION_COMPLETE, finish);
    sprite.on(events.ANIMATION_STOP, onStop);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    sprite.play("tanjiro_transform_full");
  }

  private playGroundedKashimoTransform(sprite: Phaser.GameObjects.Sprite, isPlayer: boolean) {
    const events = Phaser.Animations.Events;
    const ticket = isPlayer ? this.p1ActionTimeout : this.p2ActionTimeout;
    const stillActing = () => (isPlayer ? this.p1ActionTimeout : this.p2ActionTimeout) === ticket;
    let staticRing: Phaser.GameObjects.Image | undefined;
    let amberBurst: Phaser.GameObjects.Image | undefined;
    let transitioned = false;

    const cleanup = () => {
      sprite.off(events.ANIMATION_UPDATE, onFrame);
      sprite.off(events.ANIMATION_COMPLETE, finish);
      sprite.off(events.ANIMATION_STOP, onStop);
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      if (staticRing?.active) staticRing.destroy();
      if (amberBurst?.active) amberBurst.destroy();
    };

    const spawnStaticRing = () => {
      if (!this.textures.exists(KASHIMO_LIGHTNING_VFX) || staticRing) return;
      const feet = getAttackSocket(sprite, [96, 122]);
      staticRing = this.add
        .image(feet.x, feet.y, KASHIMO_LIGHTNING_VFX, KASHIMO_VFX_FRAMES.lightning.staticRing)
        .setName("kashimo-transform-static")
        .setDepth(sprite.depth + 1)
        .setScale(1.18)
        .setAlpha(0.94);
      this.tweens.add({
        targets: staticRing,
        scale: 1.56,
        alpha: 0.12,
        duration: 540,
        ease: "Sine.easeOut",
        onComplete: () => staticRing?.destroy(),
      });
    };

    const spawnAmberBurst = () => {
      if (transitioned) return;
      transitioned = true;
      this.soundManager?.playTransform(1);
      if (!this.textures.exists(KASHIMO_AMBER_VFX)) return;
      const torso = getAttackSocket(sprite, [96, 90]);
      amberBurst = this.add
        .image(torso.x, torso.y, KASHIMO_AMBER_VFX, KASHIMO_VFX_FRAMES.amber.amberBurst1)
        .setName("kashimo-transform-amber")
        .setDepth(sprite.depth + 2)
        .setScale(1.12)
        .setAlpha(0.96);
      this.tweens.add({
        targets: amberBurst,
        scale: 1.78,
        alpha: 0,
        duration: 640,
        ease: "Cubic.Out",
        onComplete: () => amberBurst?.destroy(),
      });
    };

    const onFrame = (anim: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
      if (anim.key !== "kashimo_transform_full" || !stillActing()) return;
      const name = String(frame.frame.name);
      if (name === "transform-0") spawnStaticRing();
      if (name === "transform-3") spawnAmberBurst();
    };

    const finish = (anim: Phaser.Animations.Animation) => {
      if (anim.key !== "kashimo_transform_full") return;
      cleanup();
      if (!sprite.active || !stillActing() || this.isBattleOver) return;
      const amberIdle = this.getAnimKey("kashimo", 1, "idle");
      if (this.anims.exists(amberIdle)) sprite.play(amberIdle);
      this.time.delayedCall(220, () => {
        if (this.scene.isActive() && stillActing() && !this.isBattleOver) {
          this.setActionState(isPlayer, false);
        }
      });
    };

    const onStop = (anim: Phaser.Animations.Animation) => {
      if (anim.key !== "kashimo_transform_full") return;
      cleanup();
      if (stillActing() && this.scene.isActive() && !this.isBattleOver) {
        this.time.delayedCall(0, () => {
          if (stillActing() && !this.isBattleOver) this.setActionState(isPlayer, false);
        });
      }
    };

    sprite.on(events.ANIMATION_UPDATE, onFrame);
    sprite.on(events.ANIMATION_COMPLETE, finish);
    sprite.on(events.ANIMATION_STOP, onStop);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    sprite.play("kashimo_transform_full");
  }

  private playGroundedGhostRiderTransform(sprite: Phaser.GameObjects.Sprite, isPlayer: boolean) {
    const events = Phaser.Animations.Events;
    const ticket = isPlayer ? this.p1ActionTimeout : this.p2ActionTimeout;
    const stillActing = () => (isPlayer ? this.p1ActionTimeout : this.p2ActionTimeout) === ticket;
    let compressRing: Phaser.GameObjects.Image | undefined;
    let blueBurst: Phaser.GameObjects.Image | undefined;
    let transitioned = false;

    const cleanup = () => {
      sprite.off(events.ANIMATION_UPDATE, onFrame);
      sprite.off(events.ANIMATION_COMPLETE, finish);
      sprite.off(events.ANIMATION_STOP, onStop);
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      if (compressRing?.active) compressRing.destroy();
      if (blueBurst?.active) blueBurst.destroy();
    };

    const spawnCompress = () => {
      if (!this.textures.exists(GHOSTRIDER_HELLFIRE_VFX) || compressRing) return;
      const torso = getAttackSocket(sprite, [96, 86]);
      compressRing = this.add
        .image(torso.x, torso.y, GHOSTRIDER_HELLFIRE_VFX, GHOSTRIDER_VFX_FRAMES.compressRing)
        .setName("ghostrider-transform-orange")
        .setDepth(sprite.depth + 2)
        .setScale(1.15)
        .setAlpha(0.95);
      this.tweens.add({
        targets: compressRing,
        scale: 0.72,
        alpha: 0.3,
        duration: 460,
        ease: "Sine.easeIn",
        onComplete: () => compressRing?.destroy(),
      });
    };

    const spawnBlueBurst = () => {
      if (transitioned) return;
      transitioned = true;
      this.soundManager?.playTransform(1);
      if (!this.textures.exists(GHOSTRIDER_BLUEFIRE_VFX)) return;
      const torso = getAttackSocket(sprite, [96, 86]);
      blueBurst = this.add
        .image(torso.x, torso.y, GHOSTRIDER_BLUEFIRE_VFX, GHOSTRIDER_VFX_FRAMES.flameBurst)
        .setName("ghostrider-transform-blue")
        .setDepth(sprite.depth + 3)
        .setScale(0.9)
        .setAlpha(0.98);
      this.tweens.add({
        targets: blueBurst,
        scale: 1.95,
        alpha: 0,
        duration: 620,
        ease: "Cubic.Out",
        onComplete: () => blueBurst?.destroy(),
      });
    };

    const onFrame = (anim: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
      if (anim.key !== "ghostrider_transform_full" || !stillActing()) return;
      const name = String(frame.frame.name);
      if (name === "transform-0") spawnCompress();
      if (name === "transform-3") spawnBlueBurst();
    };

    const finish = (anim: Phaser.Animations.Animation) => {
      if (anim.key !== "ghostrider_transform_full") return;
      cleanup();
      if (!sprite.active || !stillActing() || this.isBattleOver) return;
      const blueIdle = this.getAnimKey("ghostrider", 1, "idle");
      if (this.anims.exists(blueIdle)) sprite.play(blueIdle);
      this.time.delayedCall(180, () => {
        if (this.scene.isActive() && stillActing() && !this.isBattleOver) {
          this.setActionState(isPlayer, false);
        }
      });
    };

    const onStop = (anim: Phaser.Animations.Animation) => {
      if (anim.key !== "ghostrider_transform_full") return;
      cleanup();
      if (stillActing() && this.scene.isActive() && !this.isBattleOver) {
        this.time.delayedCall(0, () => {
          if (stillActing() && !this.isBattleOver) this.setActionState(isPlayer, false);
        });
      }
    };

    sprite.on(events.ANIMATION_UPDATE, onFrame);
    sprite.on(events.ANIMATION_COMPLETE, finish);
    sprite.on(events.ANIMATION_STOP, onStop);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    sprite.play("ghostrider_transform_full");
  }

  private playGroundedDoomTransform(sprite: Phaser.GameObjects.Sprite, isPlayer: boolean) {
    const events = Phaser.Animations.Events;
    const ticket = isPlayer ? this.p1ActionTimeout : this.p2ActionTimeout;
    const stillActing = () => (isPlayer ? this.p1ActionTimeout : this.p2ActionTimeout) === ticket;
    let greenRing: Phaser.GameObjects.Image | undefined;
    let godBurst: Phaser.GameObjects.Image | undefined;
    let transitioned = false;

    const cleanup = () => {
      sprite.off(events.ANIMATION_UPDATE, onFrame);
      sprite.off(events.ANIMATION_COMPLETE, finish);
      sprite.off(events.ANIMATION_STOP, onStop);
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      if (greenRing?.active) greenRing.destroy();
      if (godBurst?.active) godBurst.destroy();
    };

    const spawnGreenRing = () => {
      if (!this.textures.exists(DOOM_POWERS_VFX) || greenRing) return;
      const groundY = this.arenaGroundY();
      greenRing = this.add
        .image(sprite.x, groundY + 4, DOOM_POWERS_VFX, DOOM_POWER_FRAMES.groundSeal)
        .setName("doom-transform-green")
        .setOrigin(0.5, 0.72)
        .setDepth(sprite.depth + 2)
        .setDisplaySize(190, 56)
        .setAlpha(0.92);
      this.tweens.add({
        targets: greenRing,
        scaleX: 1.25,
        alpha: 0.25,
        duration: 520,
        ease: "Sine.easeIn",
        onComplete: () => greenRing?.destroy(),
      });
    };

    const spawnGodBurst = () => {
      if (transitioned) return;
      transitioned = true;
      this.soundManager?.playTransform(1);
      if (!this.textures.exists(DOOM_GOD_POWERS_VFX)) return;
      const torso = getAttackSocket(sprite, [96, 86]);
      godBurst = this.add
        .image(torso.x, torso.y, DOOM_GOD_POWERS_VFX, DOOM_POWER_FRAMES.arcaneImpact)
        .setName("doom-transform-god")
        .setDepth(sprite.depth + 3)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setScale(0.75)
        .setAlpha(0.96);
      this.tweens.add({
        targets: godBurst,
        scale: 1.75,
        alpha: 0,
        duration: 580,
        ease: "Cubic.Out",
        onComplete: () => godBurst?.destroy(),
      });
    };

    const onFrame = (anim: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
      if (anim.key !== "doom_transform_full" || !stillActing()) return;
      const name = String(frame.frame.name);
      if (name === "transform-0") spawnGreenRing();
      if (name === "transform-3") spawnGodBurst();
    };

    const finish = (anim: Phaser.Animations.Animation) => {
      if (anim.key !== "doom_transform_full") return;
      cleanup();
      if (!sprite.active || !stillActing() || this.isBattleOver) return;
      const godIdle = this.getAnimKey("doom", 1, "idle");
      if (this.anims.exists(godIdle)) sprite.play(godIdle);
      this.time.delayedCall(180, () => {
        if (this.scene.isActive() && stillActing() && !this.isBattleOver) {
          this.setActionState(isPlayer, false);
        }
      });
    };

    const onStop = (anim: Phaser.Animations.Animation) => {
      if (anim.key !== "doom_transform_full") return;
      cleanup();
      if (stillActing() && this.scene.isActive() && !this.isBattleOver) {
        this.time.delayedCall(0, () => {
          if (stillActing() && !this.isBattleOver) this.setActionState(isPlayer, false);
        });
      }
    };

    sprite.on(events.ANIMATION_UPDATE, onFrame);
    sprite.on(events.ANIMATION_COMPLETE, finish);
    sprite.on(events.ANIMATION_STOP, onStop);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    sprite.play("doom_transform_full");
  }

  private playGroundedSpidermanTransform(sprite: Phaser.GameObjects.Sprite, isPlayer: boolean) {
    const events = Phaser.Animations.Events;
    const ticket = isPlayer ? this.p1ActionTimeout : this.p2ActionTimeout;
    const stillActing = () => (isPlayer ? this.p1ActionTimeout : this.p2ActionTimeout) === ticket;
    let nanoRing: Phaser.GameObjects.Image | undefined;
    let ironBurst: Phaser.GameObjects.Image | undefined;
    let transitioned = false;

    const cleanup = () => {
      sprite.off(events.ANIMATION_UPDATE, onFrame);
      sprite.off(events.ANIMATION_COMPLETE, finish);
      sprite.off(events.ANIMATION_STOP, onStop);
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      if (nanoRing?.active) nanoRing.destroy();
      if (ironBurst?.active) ironBurst.destroy();
    };

    const spawnNanoRing = () => {
      if (!this.textures.exists(SPIDERMAN_IRON_VFX) || nanoRing) return;
      const feet = getAttackSocket(sprite, [96, 122]);
      nanoRing = this.add
        .image(feet.x, feet.y, SPIDERMAN_IRON_VFX, SPIDERMAN_VFX_FRAMES.iron.ironRing)
        .setName("spiderman-transform-ring")
        .setDepth(sprite.depth + 1)
        .setScale(1.12)
        .setAlpha(0.94);
      this.tweens.add({
        targets: nanoRing,
        scale: 1.54,
        alpha: 0.14,
        duration: 540,
        ease: "Sine.easeOut",
        onComplete: () => nanoRing?.destroy(),
      });
    };

    const spawnIronBurst = () => {
      if (transitioned) return;
      transitioned = true;
      this.soundManager?.playTransform(1);
      if (!this.textures.exists(SPIDERMAN_IRON_VFX)) return;
      const torso = getAttackSocket(sprite, [96, 90]);
      ironBurst = this.add
        .image(torso.x, torso.y, SPIDERMAN_IRON_VFX, SPIDERMAN_VFX_FRAMES.iron.nanoBurst1)
        .setName("spiderman-transform-nano")
        .setDepth(sprite.depth + 2)
        .setScale(1.1)
        .setAlpha(0.96);
      this.tweens.add({
        targets: ironBurst,
        scale: 1.76,
        alpha: 0,
        duration: 620,
        ease: "Cubic.Out",
        onComplete: () => ironBurst?.destroy(),
      });
      if (this.textures.exists(SPIDERMAN_WEB_VFX)) {
        const spark = this.add
          .image(torso.x, torso.y, SPIDERMAN_WEB_VFX, SPIDERMAN_VFX_FRAMES.web.webRing)
          .setName("spiderman-transform-web-ring")
          .setDepth(sprite.depth + 1)
          .setScale(0.95)
          .setAlpha(0.85);
        this.tweens.add({
          targets: spark,
          scale: 1.65,
          alpha: 0,
          duration: 500,
          ease: "Sine.easeOut",
          onComplete: () => spark.destroy(),
        });
      }
    };

    const onFrame = (anim: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
      if (anim.key !== "spiderman_transform_full" || !stillActing()) return;
      const name = String(frame.frame.name);
      if (name === "transform-0") spawnNanoRing();
      if (name === "transform-3") spawnIronBurst();
    };

    const finish = (anim: Phaser.Animations.Animation) => {
      if (anim.key !== "spiderman_transform_full") return;
      cleanup();
      if (!sprite.active || !stillActing() || this.isBattleOver) return;
      const ironIdle = this.getAnimKey("spiderman", 1, "idle");
      if (this.anims.exists(ironIdle)) sprite.play(ironIdle);
      this.time.delayedCall(220, () => {
        if (this.scene.isActive() && stillActing() && !this.isBattleOver) {
          this.setActionState(isPlayer, false);
        }
      });
    };

    const onStop = (anim: Phaser.Animations.Animation) => {
      if (anim.key !== "spiderman_transform_full") return;
      cleanup();
      if (stillActing() && this.scene.isActive() && !this.isBattleOver) {
        this.time.delayedCall(0, () => {
          if (stillActing() && !this.isBattleOver) this.setActionState(isPlayer, false);
        });
      }
    };

    sprite.on(events.ANIMATION_UPDATE, onFrame);
    sprite.on(events.ANIMATION_COMPLETE, finish);
    sprite.on(events.ANIMATION_STOP, onStop);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    sprite.play("spiderman_transform_full");
  }

  /** Renders subtle flickering electric-cyan/white mini-lightning arcs around transformed Batman's fists. */
  private updateBatmanShockGauntlets(isP: boolean, time: number) {
    const idx = isP ? 0 : 1;
    let g = this.shockGauntletInk[idx];
    const sprite = isP ? this.player : this.enemy;
    const data = isP ? this.playerData : this.enemyData;
    const level = isP ? this.playerTransformLevel : this.enemyTransformLevel;
    const hp = isP ? this.playerHp : this.enemyHp;
    const active =
      data?.key === "batman" &&
      level > 0 &&
      hp > 0 &&
      sprite?.active &&
      sprite.visible &&
      !this.isBattleOver;

    if (!active) {
      if (g?.active) g.clear();
      return;
    }
    if (!g?.active) {
      g = this.shockGauntletInk[idx] = this.add
        .graphics()
        .setName(isP ? "p1-shock-gauntlets" : "p2-shock-gauntlets")
        .setDepth(sprite.depth + 3);
    }
    g.clear();
    const fist = getAttackSocket(sprite);
    const facing = sprite.flipX ? -1 : 1;
    const fx = fist.x - facing * 4;
    const fy = fist.y;
    // Step flicker at ~14Hz so mini-lightning bolts read as crisp crackling electricity
    const tick = Math.floor(time / 70) + idx * 17;
    const rand = (n: number) => {
      const s = Math.sin(tick * 12.9898 + n * 78.233) * 43758.5453;
      return s - Math.floor(s);
    };

    for (let b = 0; b < 3; b++) {
      const angle = rand(b * 3) * Math.PI * 2;
      const r1 = 5 + rand(b * 3 + 1) * 7;
      const r2 = r1 + 6 + rand(b * 3 + 2) * 8;
      const perpX = -Math.sin(angle);
      const perpY = Math.cos(angle);
      const jig = (rand(b * 5 + 9) - 0.5) * 9;
      const pts = [
        { x: fx + Math.cos(angle) * 2, y: fy + Math.sin(angle) * 2 },
        { x: fx + Math.cos(angle) * r1 + perpX * jig, y: fy + Math.sin(angle) * r1 + perpY * jig },
        { x: fx + Math.cos(angle) * r2 - perpX * jig * 0.6, y: fy + Math.sin(angle) * r2 - perpY * jig * 0.6 },
      ];
      g.lineStyle(3, 0x22d3ee, 0.72).strokePoints(pts);
      g.lineStyle(1.4, 0xf0fdff, 0.98).strokePoints(pts);
    }
  }

  private playGroundedBatmanTransform(sprite: Phaser.GameObjects.Sprite, isPlayer: boolean) {
    const events = Phaser.Animations.Events;
    const ticket = isPlayer ? this.p1ActionTimeout : this.p2ActionTimeout;
    const stillActing = () => (isPlayer ? this.p1ActionTimeout : this.p2ActionTimeout) === ticket;
    let smokeRing: Phaser.GameObjects.Image | undefined;
    let empRing: Phaser.GameObjects.Image | undefined;
    let armorBurst: Phaser.GameObjects.Image | undefined;
    let transitioned = false;

    const cleanup = () => {
      sprite.off(events.ANIMATION_UPDATE, onFrame);
      sprite.off(events.ANIMATION_COMPLETE, finish);
      sprite.off(events.ANIMATION_STOP, onStop);
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      if (smokeRing?.active) smokeRing.destroy();
      if (empRing?.active) empRing.destroy();
      if (armorBurst?.active) armorBurst.destroy();
    };

    const spawnSmokeRing = () => {
      if (!this.textures.exists(BATMAN_GADGET_VFX) || smokeRing) return;
      const feet = getAttackSocket(sprite, [96, 122]);
      smokeRing = this.add
        .image(feet.x, feet.y, BATMAN_GADGET_VFX, BATMAN_VFX_FRAMES.gadget.smokeRing)
        .setName("batman-transform-smoke")
        .setDepth(sprite.depth + 1)
        .setScale(1.14)
        .setAlpha(0.92);
      this.tweens.add({
        targets: smokeRing,
        scale: 1.56,
        alpha: 0.12,
        duration: 540,
        ease: "Sine.easeOut",
        onComplete: () => smokeRing?.destroy(),
      });
    };

    const spawnShockGauntletSurge = () => {
      if (transitioned) return;
      transitioned = true;
      this.soundManager?.playTransform(1);
      this.battleUI?.showLog("PUNHOS DE CHOQUE!");
      if (!this.textures.exists(BATMAN_KNIGHT_VFX)) return;
      const fist = getAttackSocket(sprite, [132, 82]);
      empRing = this.add
        .image(fist.x, fist.y, BATMAN_KNIGHT_VFX, BATMAN_VFX_FRAMES.knight.empRing)
        .setName("batman-transform-emp")
        .setDepth(sprite.depth + 2)
        .setScale(0.62)
        .setAlpha(0.96);
      this.tweens.add({
        targets: empRing,
        scale: 1.48,
        alpha: 0,
        duration: 580,
        ease: "Cubic.Out",
        onComplete: () => empRing?.destroy(),
      });
      const torso = getAttackSocket(sprite, [96, 90]);
      armorBurst = this.add
        .image(torso.x, torso.y, BATMAN_KNIGHT_VFX, BATMAN_VFX_FRAMES.knight.armorBurst0)
        .setName("batman-transform-armor-burst")
        .setDepth(sprite.depth + 1)
        .setScale(1.06)
        .setAlpha(0.92);
      this.tweens.add({
        targets: armorBurst,
        scale: 1.68,
        alpha: 0,
        duration: 600,
        ease: "Cubic.Out",
        onComplete: () => armorBurst?.destroy(),
      });
    };

    const onFrame = (anim: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
      if (anim.key !== "batman_transform_full" || !stillActing()) return;
      const name = String(frame.frame.name);
      if (name === "transform-0") spawnSmokeRing();
      if (name === "transform-3" || name === "transform-4") spawnShockGauntletSurge();
    };

    const finish = (anim: Phaser.Animations.Animation) => {
      if (anim.key !== "batman_transform_full") return;
      cleanup();
      if (!sprite.active || !stillActing() || this.isBattleOver) return;
      const armoredIdle = this.getAnimKey("batman", 1, "idle");
      if (this.anims.exists(armoredIdle)) sprite.play(armoredIdle);
      this.time.delayedCall(220, () => {
        if (this.scene.isActive() && stillActing() && !this.isBattleOver) {
          this.setActionState(isPlayer, false);
        }
      });
    };

    const onStop = (anim: Phaser.Animations.Animation) => {
      if (anim.key !== "batman_transform_full") return;
      cleanup();
      if (stillActing() && this.scene.isActive() && !this.isBattleOver) {
        this.time.delayedCall(0, () => {
          if (stillActing() && !this.isBattleOver) this.setActionState(isPlayer, false);
        });
      }
    };

    sprite.on(events.ANIMATION_UPDATE, onFrame);
    sprite.on(events.ANIMATION_COMPLETE, finish);
    sprite.on(events.ANIMATION_STOP, onStop);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    sprite.play("batman_transform_full");
  }

  private playGroundedLuffyGear2(sprite: Phaser.GameObjects.Sprite, isPlayer: boolean) {
    const events = Phaser.Animations.Events;
    const ticket = isPlayer ? this.p1ActionTimeout : this.p2ActionTimeout;
    const stillActing = () => (isPlayer ? this.p1ActionTimeout : this.p2ActionTimeout) === ticket;
    let steam = false;
    const cleanup = () => {
      sprite.off(events.ANIMATION_UPDATE, contact);
      sprite.off(events.ANIMATION_COMPLETE, finish);
      sprite.off(events.ANIMATION_STOP, onStop);
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    };
    const contact = (anim: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
      if (anim.key !== LUFFY_GEAR2_ANIMATION || steam || !stillActing()) return;
      if (Number(frame.frame.name) < LUFFY_GEAR2_CONTACT_FRAME) return;
      steam = true;
      this.playLuffyGear2Steam(sprite);
      this.soundManager?.playTransform(1);
    };
    const finish = (anim: Phaser.Animations.Animation) => {
      if (anim.key !== LUFFY_GEAR2_ANIMATION) return;
      cleanup();
      if (!sprite.active || !stillActing() || this.isBattleOver) return;
      sprite.play(this.getAnimKey("luffy",1,"idle"));
      this.time.delayedCall(LUFFY_GEAR2_RECOVERY_MS, () => {
        if (this.scene.isActive() && stillActing() && !this.isBattleOver) this.setActionState(isPlayer,false);
      });
    };
    const onStop = (anim: Phaser.Animations.Animation) => {
      if (anim.key !== LUFFY_GEAR2_ANIMATION) return;
      cleanup();
      if (stillActing() && this.scene.isActive() && !this.isBattleOver) {
        this.time.delayedCall(0, () => {
          if (stillActing() && !this.isBattleOver) this.setActionState(isPlayer,false);
        });
      }
    };
    sprite.on(events.ANIMATION_UPDATE,contact);
    sprite.on(events.ANIMATION_COMPLETE,finish);
    sprite.on(events.ANIMATION_STOP,onStop);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN,cleanup);
    sprite.play(LUFFY_GEAR2_ANIMATION);
  }

  private playLuffyGear2Steam(sprite: Phaser.GameObjects.Sprite) {
    if (!sprite.active || this.isBattleOver || !this.textures.exists("luffy-gear2-steam")) return;
    const ground = getAttackSocket(sprite,[96,126]);
    const x = ground.x + (sprite.flipX ? -1 : 1) * 22;
    const ink = this.add.image(x, ground.y, "luffy-gear2-steam", 0)
      .setName("luffy-gear2-steam").setOrigin(.5, .83)
      .setDepth(sprite.depth + 1).setScale(1.38);
    const state = { time: 0 };
    const duration = 620;
    this.tweens.add({
      targets: state, time: duration, duration, ease: "Linear",
      onUpdate: () => {
        if (!ink.active) return;
        if (!sprite.active || this.isBattleOver) { ink.destroy(); return; }
        const fraction = state.time / duration;
        ink.setFrame(Math.min(7, Math.floor(fraction * 8)))
          .setPosition(x, ground.y - 13 * fraction)
          .setAlpha(fraction < .58 ? .94 : .94 * (1 - fraction) / .42);
      },
      onComplete: () => { if (ink.active) ink.destroy(); },
    });
  }

  // Artwork cues the shot; no attack may fire while the launch pose still
  // has the hands, staff or gadget drawn back.
  animateCastSequence(
    attacker: Phaser.GameObjects.Sprite,
    isPlayer: boolean,
    fighter: string,
    color: number,
    level: number,
    isSuper: boolean,
    onFire: () => void,
  ) {
    const stillInBattle = () => this.scene.isActive() && attacker.active && !this.isBattleOver;
    // These authored weapon moves own their windup and their hand/blade contact.
    if (fighter === "chapolim" || fighter === "tanjiro" || fighter === "kashimo" || fighter === "spiderman" || fighter === "batman" || fighter === "ghostrider" || fighter === "doom") {
      if (stillInBattle()) onFire();
      return;
    }
    const genki = isSuper && fighter === "goku";
    const windup = genki ? undefined : this.getSpriteCastAnimKey(attacker, level, "windup",isSuper);
    const release = genki ? undefined : this.getSpriteCastAnimKey(attacker, level, "release",isSuper);
    const fallback = this.getSpriteAnimKey(attacker, level, genki ? "genki" : "special");
    // Replace the beams' former charge tweens with a longer pose hold, not
    // a second delay after release. Existing impact windows stay comparable.
    const oldBeamWindups: Record<string, number> = {
      goku:1080, cell:710, vegeta:710, gohan:710, piccolo:710, frieren:490, madara:420,
    };
    const floor = isSuper ? (fighter === "cell" ? 710 :
      ["vegeta","gohan","optimus"].includes(fighter) ? 1490 : 0) : oldBeamWindups[fighter] ?? 0;
    const variant = isSuper ? ({vegeta:0xffd537, cell:0xffd537, gohan:0x78d9ff,
      optimus:0x00eaff, frieren:0xa574e0} as Record<string, number>)[fighter] : undefined;
    const visibleColor = variant ?? (color || 0x9d4ad2);
    const low = !!this.gameState.settings?.lowPerformanceMode;
    const start = this.time.now;
    const focus = this.add.graphics().setName("power-focus").setDepth(attacker.depth + 1);
    const facing = getAttackDirection(attacker);
    let done = false;
    let releaseStarted = false;
    let releaseFallback: Phaser.Time.TimerEvent | undefined;
    let windupFallback: Phaser.Time.TimerEvent | undefined;
    const elapsed = () => Math.max(0, this.time.now - start);
    const castOrigin = () => getPowerOrigin(attacker, fighter, isSuper);
    const drawFocus = () => {
      if (!stillInBattle()) { done = true; detach(); return; }
      const origin = castOrigin();
      drawPowerAccent(focus, {...origin, direction:facing, age:elapsed(),
        duration: floor ? floor + 160 : genki ? 170 : 420, color:visibleColor, low,
        fighter, super:isSuper, phase:"prep"});
    };
    const slot = isPlayer ? 0 : 1;
    const abort = () => {
      if (done) return;
      done = true;
      detach();
      if (attacker.active && attacker.rotation !== 0) attacker.setRotation(0);
    };
    const detach = () => {
      if (this.activeCastAbort[slot] === abort) this.activeCastAbort[slot] = null;
      this.events.off(Phaser.Scenes.Events.POST_UPDATE, drawFocus);
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, detach);
      attacker.off(Phaser.Animations.Events.ANIMATION_COMPLETE, windupComplete);
      attacker.off(Phaser.Animations.Events.ANIMATION_UPDATE, releaseFrame);
      if (focus.active) focus.destroy();
      windupFallback?.remove();
      releaseFallback?.remove();
    };
    this.activeCastAbort[slot] = abort;
    const fire = () => {
      if (done) return;
      done = true;
      detach();
      if (!stillInBattle()) return;
      if (isPlayer && isAerialSuspended(this.p1Aerial)) {
        this.p1Aerial = enterAerialExecute(this.p1Aerial, this.p1Aerial.actionToken);
      } else if (!isPlayer && isAerialSuspended(this.p2Aerial)) {
        this.p2Aerial = enterAerialExecute(this.p2Aerial, this.p2Aerial.actionToken);
      }
      const ink = this.add.graphics().setName("power-release").setDepth(attacker.depth + 1);
      const initialOrigin = castOrigin();
      const phase = {age:0};
      const duration = low ? 270 : 330;
      this.tweens.add({
        targets:phase, age:duration, duration,
        onUpdate: () => {
          const curOrigin = attacker.active ? castOrigin() : initialOrigin;
          drawPowerAccent(ink, {...curOrigin, direction:facing, age:phase.age,
            duration, color:visibleColor, low, fighter, super:isSuper, phase:"release"});
        },
        onComplete: () => ink.destroy(),
      });
      try {
        onFire();
      } catch (error) {
        console.error("Error evaluating special attack!", error);
        this.onSpecialComplete(isPlayer);
      }
    };
    const releaseFrame = (animation:Phaser.Animations.Animation, frame:Phaser.Animations.AnimationFrame) => {
      if (animation.key === release && frame.isLast) fire();
    };
    const beginRelease = () => {
      if (done || releaseStarted) return;
      releaseStarted = true;
      if (!stillInBattle()) { fire(); return; }
      if (!release) { fire(); return; }
      attacker.on(Phaser.Animations.Events.ANIMATION_UPDATE, releaseFrame);
      const animation = this.anims.get(release);
      const deadline = (animation?.duration ?? 100) +
        (animation?.frames.reduce((ms, frame) => ms + frame.duration, 0) ?? 0) + 180;
      releaseFallback = this.time.delayedCall(deadline, fire);
      attacker.play(release);
      if (attacker.anims.currentAnim?.key === release && attacker.anims.currentFrame?.isLast) fire();
    };
    const windupComplete = (animation:Phaser.Animations.Animation) => {
      if (animation.key !== windup) return;
      attacker.off(Phaser.Animations.Events.ANIMATION_COMPLETE, windupComplete);
      windupFallback?.remove();
      windupFallback = this.time.delayedCall(Math.max(0, floor - elapsed()), beginRelease);
    };
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, drawFocus);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, detach);
    if (!windup) {
      attacker.play(fallback);
      windupFallback = this.time.delayedCall(floor || (genki ? 50 : 160), beginRelease);
    } else {
      const animation = this.anims.get(windup);
      const deadline = (animation?.duration ?? 100) +
        (animation?.frames.reduce((ms, frame) => ms + frame.duration, 0) ?? 0) + 140;
      attacker.on(Phaser.Animations.Events.ANIMATION_COMPLETE, windupComplete);
      windupFallback = this.time.delayedCall(Math.max(floor, deadline), beginRelease);
      attacker.play(windup);
    }
  }

  public canAiUseDioFollowup(): boolean {
    return this.enemyData.key === "dio" && this.enemyTransformLevel > 0 &&
      this.enemyKi >= specialKiCost(false) && this.dioTimeStop.canUseFollowup(false) &&
      dioAlarmHits(this.player.x - this.enemy.x, this.player.y - this.enemy.y);
  }

  private playDioFollowup(isPlayer: boolean, remoteVisual: boolean) {
    const data = isPlayer ? this.playerData : this.enemyData;
    const transformLevel = isPlayer ? this.playerTransformLevel : this.enemyTransformLevel;
    const attacker = isPlayer ? this.player : this.enemy;
    const defender = isPlayer ? this.enemy : this.player;
    if (data.key !== "dio" || transformLevel < 1 || !attacker.active || !defender.active || this.isBattleOver) return;
    attacker.setFlipX(attacker.x > defender.x);
    (getFighter("dio") as DioFighter).performAlarm(this, {
      scene: this, attacker, defender, isPlayer, attackType: "ki", comboCount: 0,
      isComboFinisher: false, transformLevel,
    }, remoteVisual);
  }

  performSpecial(isPlayer: boolean, isSuper: boolean, remoteAerialHint = false) {
    if (this.isDioActionLocked(isPlayer)) return;
    if (this.isBattleOver) return;
    const stunnedUntil = isPlayer ? this.p1StunnedUntil : this.p2StunnedUntil;
    if (this.time.now < stunnedUntil) return;
    const isActing = isPlayer ? this.p1ActionActive : this.p2ActionActive;
    const ki = isPlayer ? this.playerKi : this.enemyKi;
    const cost = specialKiCost(isSuper);

    if (!this.isIncomingNetworkAction && ki < cost) return;

    const data = isPlayer ? this.playerData : this.enemyData;
    const transLevel = isPlayer ? this.playerTransformLevel : this.enemyTransformLevel;
    const isLocal = isPlayer === (this.localPlayerIndex === 1);
    const abilityBase = data.key === "custom_999"
      ? (isSuper ? data.customData?.sp2_id : data.customData?.sp1_id) || data.baseKey
      : data.key;
    const currentAerial = isPlayer ? this.p1Aerial : this.p2Aerial;
    const isAirborneCast = isAirborneState(currentAerial) || remoteAerialHint;
    const aerialProfile = getAerialSpecialProfile(abilityBase || data.key, isSuper, transLevel);
    if (!this.isIncomingNetworkAction && isAirborneCast) {
      if (isActing || !canStartAerialSpecial(currentAerial, aerialProfile)) return;
    }

    if (!isSuper && data.key === "dio" && transLevel > 0 && this.dioTimeStop.ownsTimeStop(isPlayer)) {
      // Resolve the input before the generic windup: the player may press the
      // button with only a few milliseconds left. A replay packet must never
      // spend Ki again, create another stop, or apply a second hit.
      if (this.isIncomingNetworkAction || isActing ||
          !this.dioTimeStop.tryFollowup(isPlayer)) return;
      this.setActionState(isPlayer, true);
      this.modifyKi(isPlayer, -cost);
      if (isPlayer && this.gameState.gameMode !== "training") DailyChallenges.onSpecialUsed(false);
      if (isPlayer) this.p1ComboCount = 0;
      else this.p2ComboCount = 0;
      if (isLocal) this.emitNetworkAction({ type: "dio-alarm", isPlayer });
      this.playDioFollowup(isPlayer, false);
      return;
    }

    const sprite = isPlayer ? this.player : this.enemy;
    if (isAirborneCast && aerialProfile.mode !== "ground_only") {
      const token = ++this.aerialTokenSeq;
      const floorY = isPlayer ? this.p1StartPos.y : this.p2StartPos.y;
      const synced = currentAerial.groundY === floorY && isAirborneState(currentAerial)
        ? currentAerial
        : { ...currentAerial, groundY: floorY, y: Math.min(sprite.y, floorY), state: currentAerial.state === "grounded" ? "falling" as const : currentAerial.state };
      const suspended = beginAerialSpecial(synced, aerialProfile, token);
      if (isPlayer) {
        this.p1Aerial = suspended;
        this.isP1Jumping = true;
      } else {
        this.p2Aerial = suspended;
        this.isP2Jumping = true;
      }
      const signX = Math.sign(sprite.scaleX || 1) || 1;
      sprite.setScale(3 * signX, 3);
      sprite.setAngle(0);
    }

    if (isLocal) {
      this.emitNetworkAction({
        type: "special",
        isPlayer,
        isSuper,
        ...(isAirborneCast ? { aerial: true } : {}),
      });
    }

    sprite.setFlipX(sprite.x > (isPlayer ? this.enemy : this.player).x);
    this.setActionState(isPlayer, true);
    if (isSuper) {
      if (isPlayer) this.p1SuperActive = true;
      else this.p2SuperActive = true;
    }
    if (!this.isIncomingNetworkAction) {
      this.modifyKi(isPlayer, -cost);
    }

    if (isPlayer && this.gameState && this.gameState.gameMode !== "training") {
      DailyChallenges.onSpecialUsed(isSuper);
    }

    if (isPlayer) {
      this.p1ComboCount = 0;
    } else {
      this.p2ComboCount = 0;
    }

    this.clearWalk(sprite, false);
    this.animateCastSequence(
      sprite,
      isPlayer,
      abilityBase || "goku",
      data.specialColor,
      transLevel,
      isSuper,
      () => {
        if (this.isDioActionLocked(isPlayer)) { this.onSpecialComplete(isPlayer); return; }
        const specialBaseKey = abilityBase || "goku";
        switch (specialBaseKey) {
          case "goku": {
            const fighter = getFighter("goku");
            if (isSuper)
              fighter.performSuper({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            else
              fighter.performSpecial({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            break;
          }
          case "spiderman": {
            const fighter = getFighter("spiderman");
            if (isSuper)
              fighter.performSuper({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            else
              fighter.performSpecial({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            break;
          }
          case "vegeta": {
            const fighter = getFighter("vegeta");
            if (isSuper)
              fighter.performSuper({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            else
              fighter.performSpecial({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            break;
          }
          case "gohan": {
            const fighter = getFighter("gohan");
            if (isSuper)
              fighter.performSuper({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            else
              fighter.performSpecial({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            break;
          }
          case "piccolo": {
            const fighter = getFighter("piccolo");
            if (isSuper)
              fighter.performSuper({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            else
              fighter.performSpecial({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            break;
          }
          case "cell": {
            const fighter = getFighter("cell");
            if (isSuper)
              fighter.performSuper({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            else
              fighter.performSpecial({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            break;
          }
          case "leonardo": {
            const fighter = getFighter("leonardo");
            if (isSuper)
              fighter.performSuper({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            else
              fighter.performSpecial({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            break;
          }
          case "frieren": {
            const fighter = getFighter("frieren");
            if (isSuper)
              fighter.performSuper({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            else
              fighter.performSpecial({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            break;
          }
          case "optimus": {
            const fighter = getFighter("optimus");
            if (isSuper)
              fighter.performSuper({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            else
              fighter.performSpecial({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            break;
          }
          case "cyberninja": {
            const fighter = getFighter("cyberninja");
            if (isSuper)
              fighter.performSuper({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            else
              fighter.performSpecial({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            break;
          }
          case "chapolim": {
            const fighter = getFighter("chapolim");
            if (isSuper)
              fighter.performSuper({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            else
              fighter.performSpecial({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            break;
          }
          case "naruto": {
            const fighter = getFighter("naruto");
            if (isSuper)
              fighter.performSuper({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            else
              fighter.performSpecial({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            break;
          }
          case "batman": {
            const fighter = getFighter("batman");
            if (isSuper)
              fighter.performSuper({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            else
              fighter.performSpecial({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            break;
          }
          case "thukuna": {
            const fighter = getFighter("thukuna");
            if (isSuper)
              fighter.performSuper({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            else
              fighter.performSpecial({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            break;
          }
          case "gojo": {
            const fighter = getFighter("gojo");
            if (isSuper)
              fighter.performSuper({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            else
              fighter.performSpecial({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            break;
          }
          case "obito": {
            const fighter = getFighter("obito");
            if (isSuper)
              fighter.performSuper({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            else
              fighter.performSpecial({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            break;
          }
          case "itachi": {
            const fighter = getFighter("itachi");
            if (isSuper)
              fighter.performSuper({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            else
              fighter.performSpecial({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            break;
          }
          case "luffy":
          case "dio":
          case "jotaro":
          case "tanjiro":
          case "kashimo":
          case "ghostrider":
          case "doom": {
            const fighter = getFighter(specialBaseKey);
            if (isSuper)
              fighter.performSuper({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            else
              fighter.performSpecial({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            break;
          }
          case "madara": {
            const fighter = getFighter("madara");
            if (isSuper)
              fighter.performSuper({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            else
              fighter.performSpecial({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            break;
          }
          case "saitama": {
            const fighter = getFighter("saitama");
            if (isSuper)
              fighter.performSuper({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            else
              fighter.performSpecial({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            break;
          }
          case "minipekka": {
            const fighter = getFighter("minipekka");
            if (isSuper)
              fighter.performSuper({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            else
              fighter.performSpecial({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            break;
          }
          case "static": {
            const fighter = getFighter("static");
            if (isSuper)
              fighter.performSuper({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            else
              fighter.performSpecial({
                scene: this,
                attacker: sprite,
                defender: isPlayer ? this.enemy : this.player,
                isPlayer,
                attackType: "ki",
                comboCount: 0,
                isComboFinisher: false,
                transformLevel: transLevel,
              });
            break;
          }
          default:
            this.effects.specialBeam(
              isPlayer,
              isSuper,
              data.specialColor,
              false,
              false,
              "generic",
            );
            break;
        }
      },
    );
  }

  public onSpecialComplete(isPlayer: boolean) {
    const data = isPlayer ? this.playerData : this.enemyData;
    const transLevel = isPlayer
      ? this.playerTransformLevel
      : this.enemyTransformLevel;
    const animKeyIdle = this.getAnimKey(data.key, transLevel, "idle");
    const attacker = isPlayer ? this.player : this.enemy;
    const defender = isPlayer ? this.enemy : this.player;

    const wasSuper = isPlayer ? this.p1SuperActive : this.p2SuperActive;
    if (isPlayer) this.p1SuperActive = false;
    else this.p2SuperActive = false;

    if (this.scene.isActive()) {
      const slot = isPlayer ? 0 : 1;
      this.activeCastAbort[slot] = null;
      this.activeSpecialAbort[slot] = null;
      const aerial = isPlayer ? this.p1Aerial : this.p2Aerial;
      if (isAirborneState(aerial) && isAerialSuspended(aerial)) {
        const nextAerial = finishAerialSpecial(aerial);
        if (isPlayer) this.p1Aerial = nextAerial;
        else this.p2Aerial = nextAerial;
        this.aerialHoverInk[slot]?.clear();
        if (attacker && attacker.active) {
          if (attacker.rotation !== 0) attacker.setRotation(0);
          if (nextAerial.state === "landing") {
            const landAnim = this.getSpriteAnimKey(attacker, transLevel, "land");
            if (this.anims.exists(landAnim)) attacker.play(landAnim, true);
            else attacker.play(animKeyIdle, true);
            attacker.y = isPlayer ? this.p1StartPos.y : this.p2StartPos.y;
          } else {
            const recovery = this.getSpriteCastAnimKey(attacker, transLevel, "recovery", wasSuper);
            const fallAnim = this.getSpriteAnimKey(attacker, transLevel, "fall");
            if (recovery && this.anims.exists(recovery) && !wasSuper) {
              attacker.play(recovery);
            } else if (this.anims.exists(fallAnim)) {
              attacker.play(fallAnim);
            }
          }
          attacker.setAlpha(1);
          attacker.setVisible(true);
        }
        if (defender && defender.active) {
          defender.setVisible(true);
          if (this.time.now >= (isPlayer ? this.p2InvulnerableUntil : this.p1InvulnerableUntil)) {
            defender.setAlpha(1);
          }
        }
        if (nextAerial.state === "landing") {
          this.setActionState(isPlayer, false);
        }
        // Mantém ação bloqueada durante aerial_recovery até entered_fall/landed destravar o controle.
        return;
      }

      if (attacker && attacker.active) {
        const current = attacker.anims.currentAnim?.key;
        const recovery = this.getSpriteCastAnimKey(attacker, transLevel, "recovery",wasSuper);
        if (recovery && (current?.endsWith("_special") || current?.endsWith("_castrelease"))) {
          attacker.play(recovery);
        } else {
          attacker.play(animKeyIdle);
        }
        attacker.setAlpha(1);
        attacker.setVisible(true);
      }
      if (defender && defender.active) {
        defender.setVisible(true);
        if (this.time.now >= (isPlayer ? this.p2InvulnerableUntil : this.p1InvulnerableUntil)) {
          defender.setAlpha(1);
        }
      }
      this.setActionState(isPlayer, false);
    }
  }

  // Helper to calculate damage multiplier based on transformation level
  public getDamageMultiplier(transLevel: number, isPlayer: boolean = true): number {
    let mult = 1.0;
    if (transLevel === 1) mult = 1.25;
    if (transLevel === 2) mult = 1.5;
    
    const isStoryMode = this.gameState.gameMode === "story";
    if (isStoryMode && isPlayer) {
      const attackStat = this.gameState.storyState?.stats.attack || 0;
      const attackBonus = StoryStatsMath.getAttackDamageMultiplier(attackStat);
      mult *= attackBonus;
    } else if (isStoryMode && !isPlayer) {
      const enemyMult = this.gameState.storyEnemyState
        ? this.gameState.storyEnemyState.attackMultiplier
        : (1 + Math.min(1.5, (this.gameState.storyState?.stage || 1) * 0.02));
      mult *= enemyMult;
    }
    
    // Parry Counter-Attack Bonus
    if (isPlayer && this.time.now < this.p1CounterBonusUntil) {
      mult *= this.p1CounterBonus;
      this.p1CounterBonusUntil = 0; // Consume counter buff on hit

      if (this.player && this.player.active) {
        const floatCounter = this.add.text(this.player.x, this.player.y - 70, "⚡ CONTRA-ATAQUE!", {
          fontSize: "30px",
          color: "#ff6600",
          fontStyle: "bold",
          stroke: "#000000",
          strokeThickness: 6,
          shadow: { color: "#ffcc00", blur: 6, fill: true },
        }).setOrigin(0.5).setDepth(150);

        this.tweens.add({
          targets: floatCounter,
          y: this.player.y - 120,
          scale: { from: 1.2, to: 1.0 },
          alpha: { start: 1, end: 0 },
          duration: 900,
          ease: "Power2",
          onComplete: () => floatCounter.destroy(),
        });
      }
    } else if (!isPlayer && this.time.now < this.p2CounterBonusUntil) {
      mult *= this.p2CounterBonus;
      this.p2CounterBonusUntil = 0;
    }

    return mult;
  }

  // Helper to get EXACT hand position based on sprite flipping
  getHandPosition(isPlayer: boolean): { x: number; y: number } {
    const sprite = isPlayer ? this.player : this.enemy;
    return getAttackSocket(sprite);
  }

  // REMASTERED SPECIAL ATTACKS (VISUALLY UPGRADED FOR ALL)
  // =========================================================================

  // 1. BEAM ENGINE (KAMEHAMEHA, GALICK GUN, MASENKO)
  // 2. MAKANKOSAPPO (DOUBLE HELIX REMASTER)

  // 4. KATANA SLASH (DIMENSIONAL CUT REMASTER)

  // 5. ZOLTRAAK (MASSIVE MAGIC REMASTER)

  // 6. MISSILES (SMOKE TRAIL REMASTER)

  // 7. PANCAKE (JUMP ATTACK - Uses specific tweens)

  // 8. PLASMA DASH (CYBER NINJA SPECIAL)

  // =========================================================================
  // SPIDERMAN SPECIAL & SUPER ATTACKS
  // =========================================================================

  // =========================================================================
  // 100% ULTIMATE ATTACKS




  specialBeam(isP: boolean, isS: boolean, col: number, hasInner: boolean, vibrate: boolean, type: string) {
    if (this.effects) {
      this.effects.specialBeam(isP, isS, col, hasInner, vibrate, type);
    }
  }

  createImpactEffect(
    x: number,
    y: number,
    color: number,
    type: "melee" | "beam" | "block" | "super" | "clash" = "melee",
    damage: number = 0
  ) {
    if (this.effects) {
      this.effects.createImpactEffect(x, y, color, type, damage);
    }
  }

  createSwordSweepSlash(
    x: number,
    y: number,
    isPlayer: boolean,
    color: number = 0xffffff,
    scale: number = 1.0,
    isSpecial: boolean = false
  ) {
    if (this.effects) {
      this.effects.createSwordSweepSlash(x, y, isPlayer, color, scale, isSpecial);
    }
  }

  isSwordCharacter(data: any): boolean {
    if (!data) return false;
    const key = data.key;
    if (key === "leonardo" || key === "cyberninja" || key === "minipekka" || key === "madara" || key === "itachi") {
      return true;
    }
    if (key === "custom_999") {
      const accessory = data.customData?.part_accessory ?? data.customData?.accessory;
      if (accessory === "sword" || (accessory === undefined && data.customData?.sword)) return true;
      if (data.baseKey === "leonardo" || data.baseKey === "cyberninja" || data.baseKey === "minipekka") return true;
    }
    return false;
  }

  playTurnTransitionEffect() {
    if (!this.scene.isActive()) return;

    // Screen shake to emphasize the shift in intensity
    if (this.battleCamera) {
      this.battleCamera.shake(200, 0.015);
    }

    // Particle dust effect at the midway point
    const midX = (this.player.x + this.enemy.x) / 2;
    const midY = (this.player.y + this.enemy.y) / 2 + 100; // Closer to the ground/feet

    for (let i = 0; i < 20; i++) {
      const size = Phaser.Math.Between(8, 20);
      const dustColors = [0xdad7cd, 0xa3b19b, 0xededed, 0xdbd5c9];
      const color = dustColors[Math.floor(Math.random() * dustColors.length)];

      const dust = this.add.circle(midX, midY, size, color, 0.7).setDepth(4);

      this.tweens.add({
        targets: dust,
        x: midX + Phaser.Math.Between(-200, 200),
        y: midY + Phaser.Math.Between(-80, 80),
        scale: { start: 1, end: 3 },
        alpha: { start: 0.7, end: 0 },
        duration: Phaser.Math.Between(500, 900),
        ease: "Quad.easeOut",
        onComplete: () => dust.destroy(),
      });
    }
  }

  createHealEffect(x: number, y: number, amount: number = 10) {
    if (!this.scene.isActive()) return;
    // Scale count by amount, max 10 particles
    const count = Math.max(1, Math.min(10, Math.ceil(amount / 5)));
    for (let i = 0; i < count; i++) {
      const size = Phaser.Math.Between(3, 7);
      // Glowing green colors
      const colors = [0x2ecc71, 0x27ae60, 0x58d68d, 0xabebc6];
      const color = Phaser.Utils.Array.GetRandom(colors);
      
      const px = x + Phaser.Math.Between(-40, 40);
      const py = y + Phaser.Math.Between(0, 150);

      const p = this.add
        .circle(px, py, size, color, Math.random() * 0.5 + 0.5)
        .setDepth(15)
        .setBlendMode(Phaser.BlendModes.ADD);

      this.tweens.add({
        targets: p,
        y: py - Phaser.Math.Between(40, 100),
        alpha: 0,
        scale: 0.1,
        duration: Phaser.Math.Between(600, 1000),
        ease: "Sine.easeOut",
        onComplete: () => p.destroy(),
      });
    }
  }

  createDustEffect(
    x: number,
    y: number,
    count: number = 10,
    isDash: boolean = false,
    direction: number = 0,
  ) {
    if (!this.scene.isActive()) return;

    for (let i = 0; i < count; i++) {
      const size = Phaser.Math.Between(4, 12);
      // Colors representing soil/dust (translucent desert sandy and grey tones)
      const dustColors = [0xdad7cd, 0xa3b19b, 0xededed, 0xdbd5c9, 0xc0b299];
      const color = Phaser.Utils.Array.GetRandom(dustColors);

      const p = this.add
        .circle(
          x + Phaser.Math.Between(-25, 25),
          y + Phaser.Math.Between(-8, 8),
          size,
          color,
          Phaser.Math.FloatBetween(0.25, 0.55),
        )
        .setDepth(1); // Set depth above or on level with shadow but below character typically

      let targetX = x;
      let targetY = y - Phaser.Math.Between(15, 65);

      if (isDash && direction !== 0) {
        // Dust blows backwards away from quick motion
        targetX =
          x -
          direction * Phaser.Math.Between(70, 180) +
          Phaser.Math.Between(-15, 15);
        targetY = y - Phaser.Math.Between(5, 30);
      } else {
        // Landing dust expands outwards
        const angle = Phaser.Math.FloatBetween(Math.PI, Math.PI * 2); // semi-circle upwards
        const dist = Phaser.Math.Between(30, 130);
        targetX = x + Math.cos(angle) * dist;
        targetY =
          y + Math.sin(angle) * dist * 0.25 - Phaser.Math.Between(10, 35);
      }

      this.tweens.add({
        targets: p,
        x: targetX,
        y: targetY,
        alpha: 0,
        scale: Phaser.Math.FloatBetween(1.6, 2.8),
        duration: Phaser.Math.Between(350, 750),
        ease: "Cubic.easeOut",
        onComplete: () => p.destroy(),
      });
    }
  }

  createFloatingDamage(
    x: number,
    y: number,
    amount: number,
    isCritical: boolean = false,
    isBlock: boolean = false,
  ) {
    if (!this.scene.isActive()) return;
    if (this.effects) {
      this.effects.createFloatingDamage(x, y, amount, isCritical, isBlock);
    }
  }

  createGhostingAfterimage(
    sprite: Phaser.GameObjects.Sprite,
    options?: {
      color?: number;
      alpha?: number;
      duration?: number;
      scaleXMult?: number;
      scaleYMult?: number;
      offsetX?: number;
      offsetY?: number;
      blendMode?: Phaser.BlendModes | number;
      useTintFill?: boolean;
    }
  ) {
    if (!this.scene.isActive() || !this.effects) return null;
    return this.effects.createGhostingAfterimage(sprite, options);
  }

  createSpeedDashTrail(
    sprite: Phaser.GameObjects.Sprite,
    color: number,
    direction: number,
    count: number = 7,
    intervalMs: number = 28
  ) {
    if (!this.scene.isActive() || !this.effects) return;
    this.effects.createSpeedDashTrail(sprite, color, direction, count, intervalMs);
  }

  triggerSuccessfulDodge(isPlayer: boolean) {
    const target = isPlayer ? this.player : this.enemy;
    if (!target || !target.active) return;
    
    // Floating text
    this.createFloatingDamage(target.x, target.y + 20, 0, false, true);
    const floatText = this.add.text(target.x, target.y - 45, "💨 ESQUIVA PERFEITA!", { 
      fontFamily: "Impact, system-ui, sans-serif",
      fontSize: "30px",
      color: "#00ff88",
      fontStyle: "italic",
      stroke: "#003319",
      strokeThickness: 5,
      shadow: {
        color: "#00ff88",
        blur: 10,
        offsetX: 0,
        offsetY: 0,
        fill: true,
      },
    }).setOrigin(0.5).setDepth(200);

    this.tweens.add({
      targets: floatText,
      y: target.y - 95,
      scaleX: 1.1,
      scaleY: 1.1,
      alpha: 0,
      duration: 850,
      ease: "Cubic.easeOut",
      onComplete: () => floatText.destroy(),
    });
    
    // Smoke / dust puff
    for (let i = 0; i < 5; i++) {
      const smoke = this.add.circle(
        target.x + Phaser.Math.Between(-30, 30),
        target.y + Phaser.Math.Between(-10, 50),
        Phaser.Math.Between(12, 25),
        0xe8f8f5,
        0.75
      ).setDepth(target.depth - 2);
      this.tweens.add({
        targets: smoke,
        y: smoke.y - Phaser.Math.Between(30, 70),
        scale: 2.2,
        alpha: 0,
        duration: Phaser.Math.Between(350, 600),
        onComplete: () => smoke.destroy(),
      });
    }

    // Retrieve character aura color
    const targetData = isPlayer ? this.playerData : this.enemyData;
    const fighterData = getFighter(targetData.key, targetData.baseKey);
    const color = fighterData?.specialColor || 0x00ff88;

    // Trigger high-velocity cinematic ghosting & motion blur
    if (this.effects) {
      this.effects.createPerfectDodgeGhosting(target, color);
    }

    // Sound effect & Haptics
    if (this.soundManager) this.soundManager.playDodge();
    triggerVibration("light");

    if (isPlayer && this.gameState && this.gameState.gameMode !== "training") {
      DailyChallenges.onDodge();
    }

    // Story Mode agility feedback
    if (this.gameState.gameMode === "story" && isPlayer) {
      this.modifyKi(true, 10);
      this.battleUI.showLog("💨 ESQUIVA PERFEITA! Rastro de velocidade ativado (+10 Ki)");
    }
  }

  private hitStopTimeout: any = null;
  private isHitStopped = false;

  /**
   * Impact freeze. It must not use scene.pause(): pausing the scene fires the "pause"
   * event, which releases every held touch control (joystick, DEF, CHG) while the finger
   * is still down, and its timed resume could also unpause the real pause menu.
   * Freeze tweens, timers, animations and the update loop instead; input keeps flowing.
   */
  triggerHitStop(duration: number) {
    if (!this.scene.isActive() || this.isBattleOver) return;
    const isPotato = this.gameState.settings?.lowPerformanceMode;
    const finalDuration = isPotato ? Math.min(duration, 35) : Math.min(duration, 70);

    if (this.hitStopTimeout) {
      clearTimeout(this.hitStopTimeout);
    } else {
      this.tweens.pauseAll();
      this.time.paused = true;
      this.anims.pauseAll();
      this.isHitStopped = true;
    }

    // Native setTimeout: the scene clock is frozen
    this.hitStopTimeout = setTimeout(() => this.endHitStop(), finalDuration);
  }

  private endHitStop() {
    if (this.hitStopTimeout) {
      clearTimeout(this.hitStopTimeout);
      this.hitStopTimeout = null;
    }
    if (!this.isHitStopped) return;
    this.isHitStopped = false;
    try {
      this.tweens.resumeAll();
      this.time.paused = false;
    } catch (e) {
      console.warn("Hitstop resume error:", e);
    }
    // The animation manager is global: always resume it, even if the scene is gone
    this.anims.resumeAll();
  }

  private getSignatureGuardStyle(isP: boolean) {
    const data = isP ? this.playerData : this.enemyData;
    const level = isP ? this.playerTransformLevel : this.enemyTransformLevel;
    return guardStyle(data.key, level, data.customData?.part_accessory);
  }

  private drawSignatureGuard(isP: boolean) {
    const index = isP ? 0 : 1;
    const target = isP ? this.player : this.enemy;
    const rival = isP ? this.enemy : this.player;
    let ink = this.signatureInk[index];
    ink?.clear();
    if (!target?.active || !rival?.active || this.isBattleOver ||
        !(isP ? this.playerDefending : this.enemyDefending) ||
        (isP ? this.isP1Jumping : this.isP2Jumping) ||
        this.time.now < (isP ? this.p1StunnedUntil : this.p2StunnedUntil)) return;
    const style = this.getSignatureGuardStyle(isP);
    const timeLeft = this.signaturePose[index] - this.time.now;
    const impact = timeLeft > 0;
    const close = Math.abs(target.x - rival.x) <= CLOSE_GUARD_RANGE;
    if (!(style === "shield" || style === "absorb" || style === "dodge" ||
        ((close || impact) && (style === "staff" || style === "cross" || style === "blade")))) return;
    (isP ? this.p1Shield : this.p2Shield)?.setVisible(false);
    ink ??= this.signatureInk[index] = this.add.graphics().setDepth(3);
    const hand = this.getHandPosition(isP);
    const side = rival.x >= target.x ? 1 : -1;
    const x = Phaser.Math.Clamp(hand.x, target.x - 56, target.x + 56) + side * 12;
    const y = Phaser.Math.Clamp(hand.y, target.y + 8, target.y + 92);
    const stroke = (x1: number, y1: number, x2: number, y2: number, w: number, color: number) =>
      ink!.lineStyle(w, color, .95).lineBetween(x1, y1, x2, y2);
    if (style === "shield") {
      const sx = target.x + 82 * side, sy = target.y + 57;
      const points = [[0,-66],[24,-47],[24,38],[0,67],[-24,38],[-24,-47]]
        .map(([dx,dy])=>new Phaser.Geom.Point(sx + dx * side, sy + dy));
      ink.fillStyle(0x106da6, .39).fillPoints(points, true);
      ink.lineStyle(impact ? 6 : 4, 0x9bf5ff, .92).strokePoints(points, true);
      stroke(sx - 19 * side, sy - 19, sx + 19 * side, sy - 19, 2, 0x9bf5ff);
      stroke(sx - 19 * side, sy + 14, sx + 19 * side, sy + 14, 2, 0x9bf5ff);
    } else if (style === "absorb" || style === "dodge") {
      const senseGuard = style === "dodge" && isLocalSpiderSenseGuard(
        (isP ? this.playerData : this.enemyData).key,
        isOnlineMode(this.gameState.gameMode),
      );
      if (senseGuard) {
        if (!target.texture.has("sense-dodge-0") || !impact) {
          const isIron = (isP ? this.playerTransformLevel : this.enemyTransformLevel) > 0;
          const pulse = impact ? 1 : 0.45 + 0.25 * Math.sin(this.time.now * 0.015);
          drawSpiderSenseTingle(ink, target.x, target.y + 18, 22, pulse, this.time.now * 0.04, isIron);
        }
      } else if (impact && !(style === "dodge" && target.texture.has("ui-dodge-0"))) {
        const color = style === "absorb" ? 0xf57aff : 0xe6fbff;
        ink.lineStyle(3, color, .8).strokeEllipse(target.x, target.y + 63, 108, 145);
      }
    } else {
      const phase = impact ? 1 - Phaser.Math.Clamp(timeLeft / 260, 0, 1) : 0;
      // Open the weapon guard through contact and retract it once, rather than looping a swing.
      const swing = impact ? Math.sin(Math.PI * phase) : 0;
      const weapon = (dir: number, second = false) => {
        const a = Phaser.Math.DegToRad(-49 + swing * (style === "staff" ? 129 : 98));
        const reach = style === "staff" ? 69 : 60;
        const dx = dir * Math.cos(a) * reach, dy = Math.sin(a) * reach;
        const px = x + side * swing * 26 + (second ? -side * swing * 13 : 0);
        const py = y - swing * 10 + (second ? swing * 13 : 0);
        stroke(px - dx, py - dy, px + dx, py + dy, 10, 0x241b27);
        stroke(px - dx, py - dy, px + dx, py + dy, 6, style === "staff" ? 0xba8150 : 0xcfe7f9);
        if (style === "staff") {
          ink!.fillStyle(0xd6b695, .9).fillCircle(px + dx, py + dy, 5);
        } else {
          const hx = px - dx * .53, hy = py - dy * .53;
          stroke(hx - dy * .18, hy + dx * .18, hx + dy * .18, hy - dx * .18, 5, 0xdaa748);
        }
      };
      weapon(side);
      if (style === "cross") weapon(-side, true);
    }
  }

  private playSignatureGuardImpact(isP: boolean, reaction: GuardReaction) {
    const target = isP ? this.player : this.enemy;
    const rival = isP ? this.enemy : this.player;
    const direction = rival.x >= target.x ? 1 : -1;
    const time = this.time.now;
    this.signaturePose[isP ? 0 : 1] = time + 260;
    const color = reaction === "absorb" ? 0xf57aff : reaction === "staff-break" ? 0xffc382 : 0xbaefff;
    const x = target.x + direction * 54;
    const y = target.y + 58;
    const defenderKey = (isP ? this.playerData : this.enemyData).key;
    const senseGuard = reaction === "dodge" && isLocalSpiderSenseGuard(defenderKey, isOnlineMode(this.gameState.gameMode));
    if (!senseGuard) this.createImpactEffect(x, y, color, "block");
    if (reaction === "blade-break" && defenderKey === "tanjiro") {
      const level = isP ? this.playerTransformLevel : this.enemyTransformLevel;
      const parryAnim = level > 0 ? "tanjiro_ssj_parry" : "tanjiro_parry";
      if (this.anims.exists(parryAnim)) target.play(parryAnim);
    } else if (reaction === "blade-break" && defenderKey === "batman") {
      const level = isP ? this.playerTransformLevel : this.enemyTransformLevel;
      const parryAnim = level > 0 ? "batman_ssj_parry" : "batman_parry";
      if (this.anims.exists(parryAnim)) target.play(parryAnim);
    } else if (reaction === "staff-break" && defenderKey === "kashimo") {
      const level = isP ? this.playerTransformLevel : this.enemyTransformLevel;
      const parryAnim = level > 0 ? "kashimo_ssj_parry" : "kashimo_parry";
      if (this.anims.exists(parryAnim)) target.play(parryAnim);
    } else if (reaction === "staff-break" && defenderKey === "chapolim") {
      if (this.anims.exists("chapolim_parry")) target.play("chapolim_parry");
    }
    const animatedDodge = reaction === "dodge" && (senseGuard
      ? this.animateSpiderSenseContact(isP, "power")
      : this.animateUltraInstinctContact(isP, "power"));
    if (reaction === "dodge" && !animatedDodge) {
      const ghost = this.add.sprite(target.x, target.y, target.texture.key, target.frame.name)
        .setOrigin(target.originX, target.originY).setScale(target.scaleX, target.scaleY)
        .setFlipX(target.flipX).setDepth(target.depth + 1).setTintFill(color).setAlpha(.65);
      this.tweens.add({ targets: ghost, x: target.x - direction * 55, angle: -direction * 15,
        alpha: 0, duration: 230, onComplete: () => ghost.destroy() });
    }
    const label: Partial<Record<GuardReaction, string>> = {
      "staff-break": "PODER REBATIDO", "blade-break": "PODER CORTADO",
      dodge: "ESQUIVA", absorb: "KI ABSORVIDO", shield: "ESCUDO",
    };
    this.battleUI?.showLog(senseGuard ? "SENTIDO ARANHA!" : (label[reaction] ?? ""));
    this.soundManager?.playBlock();
  }

  private animateUltraInstinctContact(isP: boolean, contact: UltraInstinctContact) {
    const target = isP ? this.player : this.enemy;
    const rival = isP ? this.enemy : this.player;
    const direction = rival.x >= target.x ? 1 : -1;
    const data = isP ? this.playerData : this.enemyData;
    const level = isP ? this.playerTransformLevel : this.enemyTransformLevel;
    if (!isLocalUltraInstinctGuard(data.key, level, isOnlineMode(this.gameState.gameMode))) return false;
    return playUltraInstinctDodge(this, target, direction, () =>
      !this.isBattleOver && !this.isDioActionLocked(isP) && !this.isDioTimeFrozen(isP) &&
      (isP ? this.playerHp : this.enemyHp) > 0 &&
      (isP ? this.playerTransformLevel : this.enemyTransformLevel) === 2 &&
      !(isP ? this.p1ActionActive || this.isP1Jumping : this.p2ActionActive || this.isP2Jumping) &&
      this.time.now >= (isP ? this.p1StunnedUntil : this.p2StunnedUntil), contact);
  }

  private animateSpiderSenseContact(isP: boolean, contact: UltraInstinctContact) {
    const target = isP ? this.player : this.enemy;
    const rival = isP ? this.enemy : this.player;
    const direction = rival.x >= target.x ? 1 : -1;
    const data = isP ? this.playerData : this.enemyData;
    const level = isP ? this.playerTransformLevel : this.enemyTransformLevel;
    if (!isLocalSpiderSenseGuard(data.key, isOnlineMode(this.gameState.gameMode))) return false;
    return playSpiderSenseDodge(this, target, direction, level > 0, () =>
      !this.isBattleOver && !this.isDioActionLocked(isP) && !this.isDioTimeFrozen(isP) &&
      (isP ? this.playerHp : this.enemyHp) > 0 &&
      !(isP ? this.p1ActionActive || this.isP1Jumping : this.p2ActionActive || this.isP2Jumping) &&
      this.time.now >= (isP ? this.p1StunnedUntil : this.p2StunnedUntil), contact);
  }

  // True means the incoming cast was negated. Callers can skip their normal impact.
  takeRangedDamage(isP: boolean, baseDmg: number, onHit?: () => void): boolean {
    return this.takeDamage(isP, baseDmg, false, true, undefined, "power", onHit) === true;
  }

  takeDamage(isP: boolean, baseDmg: number, fromNetwork = false, ranged = false, reaction?: "dio-roller",
    contact: UltraInstinctContact = ranged ? "power" : "punch", onHit?: () => void) {
    if (this.isBattleOver || this.isIntroActive || !this.scene.isActive() || this.dioKnockdowns.has(isP)) return;
    // This reaction belongs to transformed DIO's super, never to standard hits.
    if (reaction && ((isP ? this.enemyData : this.playerData).key !== "dio" ||
        (isP ? this.enemyTransformLevel : this.playerTransformLevel) < 1)) reaction = undefined;
    const victimFrozen = this.isDioTimeFrozen(isP);
    // Sender applies the coefficient once before replication; the receiver uses
    // that value, independent of its local animation/network timing.
    if (!fromNetwork) {
      baseDmg = this.dioTimeStop.outgoingDamage(!isP, baseDmg);
      if (baseDmg <= 0) return;
    }

    // Check for successful dodge (dashing i-frames)
    if (!victimFrozen && this.time.now < (isP ? this.p1DashingUntil : this.p2DashingUntil)) {
      this.triggerSuccessfulDodge(isP);
      return;
    }

    if (this.time.now < (isP ? this.p1InvulnerableUntil : this.p2InvulnerableUntil)) return; // Wake-up I-frames

    if (isOnlineMode(this.gameState.gameMode) && !fromNetwork) {
       const attackerIsLocal = isP !== (this.localPlayerIndex === 1);
       if (attackerIsLocal) {
           this.emitNetworkAction({ type: "hit", isPlayer: isP, damage: baseDmg, ...(reaction ? { reaction } : {}) });
       } else {
           return;
       }
    }

    const guardTarget = isP ? this.player : this.enemy;
    const guardRival = isP ? this.enemy : this.player;
    const signatureIndex = isP ? 0 : 1;
    const guardStart = isP ? this.p1DefendStartTime : this.p2DefendStartTime;
    const now = this.time.now;
    const guarding = !victimFrozen && (isP ? this.playerDefending : this.enemyDefending) &&
      now >= (isP ? this.p1StunnedUntil : this.p2StunnedUntil);
    const uiGuard = isLocalUltraInstinctGuard((isP ? this.playerData : this.enemyData).key,
      isP ? this.playerTransformLevel : this.enemyTransformLevel, isOnlineMode(this.gameState.gameMode));
    const senseGuard = isLocalSpiderSenseGuard((isP ? this.playerData : this.enemyData).key,
      isOnlineMode(this.gameState.gameMode));
    const dodgeGuard = uiGuard || senseGuard;
    const signature = guarding && !isOnlineMode(this.gameState.gameMode)
      ? guardReaction({ style: this.getSignatureGuardStyle(isP),
          distance: Math.abs(guardTarget.x - guardRival.x), ranged,
          grounded: !(isP ? this.isP1Jumping : this.isP2Jumping),
          guardAge: now - guardStart,
          sinceUse: now - this.signatureGuardUse[signatureIndex],
          alreadyUsed: this.signatureGuardPress[signatureIndex] === guardStart })
      : "standard";
    if (signature === "staff-break" || signature === "blade-break" || (signature === "dodge" && !dodgeGuard)) {
      this.signatureGuardUse[signatureIndex] = now;
      this.signatureGuardPress[signatureIndex] = guardStart;
      this.playSignatureGuardImpact(isP, signature);
      return true;
    }

    let dmg = baseDmg;

    // Trigger hit stop effect for heavy hits
    if (baseDmg >= 15) {
      this.triggerHitStop(baseDmg >= 30 ? 120 : 60);
    }
    if (this.gameState.gameMode === "story") {
       if (isP) {
          const defenseStat = this.gameState.storyState?.stats.defense || 0;
          const reduction = StoryStatsMath.getDefenseDamageReduction(defenseStat);
          dmg = Math.floor(dmg * (1 - reduction));
       } else {
          const enemyReduction = this.gameState.storyEnemyState
            ? this.gameState.storyEnemyState.defenseReduction
            : Math.min(0.5, (this.gameState.storyState?.stage || 1) * 0.015);
          dmg = Math.max(1, Math.floor(dmg * (1 - enemyReduction)));
       }
    }

    // Update hit combo counter (BEFORE damage application)
    const currentTime = this.time.now;
    const isStoryMode = this.gameState.gameMode === "story";
    const speedStat = (isStoryMode && !isP) ? (this.gameState.storyState?.stats.speed || 0) : 0;
    const p1ComboWindow = StoryStatsMath.getComboWindow(speedStat, isStoryMode);
    const p2ComboWindow = 2000;

    if (isP) { // Player took damage, so Enemy (P2) gets the combo
      if (currentTime - this.p2LastHitTime < p2ComboWindow) {
        this.p2HitCombo++;
      } else {
        this.p2HitCombo = 1;
        this.p2HitComboDamage = 0;
      }
      this.p2LastHitTime = currentTime;
      this.p1HitCombo = 0; // Reset player's combo because they got hit
    } else { // Enemy took damage, Player (P1) gets the combo
      if (currentTime - this.p1LastHitTime < p1ComboWindow) {
        this.p1HitCombo++;
      } else {
        this.p1HitCombo = 1;
        this.p1HitComboDamage = 0;
      }
      this.p1LastHitTime = currentTime;
      this.p2HitCombo = 0; // Reset enemy's combo
      if (this.gameState && this.gameState.gameMode !== "training") {
        DailyChallenges.onComboHit(this.p1HitCombo);
      }
      if (isStoryMode) {
        this.maxStoryCombo = Math.max(this.maxStoryCombo, this.p1HitCombo);
      }
    }

    // Apply combo multiplier ONLY if the target isn't defending
    const hitComboCount = isP ? this.p2HitCombo : this.p1HitCombo;
    let comboMultiplier = 1.0;

    if (hitComboCount > 1) {
      if (isStoryMode && !isP) {
        // Story Mode Player: Escalating Combo Multiplier based on Speed & Hit count
        const perHitScale = StoryStatsMath.getPerHitScale(speedStat); // 15% base + 2% per point of Speed
        let extraSurge = 0;
        if (hitComboCount >= 12) {
          extraSurge = 0.80; // +80% flat surge
          this.modifyKi(true, 15);
        } else if (hitComboCount >= 8) {
          extraSurge = 0.45; // +45% flat surge
          this.modifyKi(true, 8);
        } else if (hitComboCount >= 5) {
          extraSurge = 0.20; // +20% flat surge
          this.modifyKi(true, 4);
        } else if (hitComboCount >= 3) {
          extraSurge = 0.08;
        }

        comboMultiplier = 1 + (hitComboCount - 1) * perHitScale + extraSurge;
      } else {
        comboMultiplier = 1 + (hitComboCount - 1) * 0.1;
      }
      dmg = Math.floor(dmg * comboMultiplier);
    }
    if (isP) {
      this.p2HitComboDamage += dmg;
    } else {
      this.p1HitComboDamage += dmg;
    }

    const isTargetStunned = this.time.now < (isP ? this.p1StunnedUntil : this.p2StunnedUntil);
    const def = !victimFrozen && !isTargetStunned && (isP ? this.playerDefending : this.enemyDefending);
    const target = isP ? this.player : this.enemy;
    const attacker = isP ? this.enemy : this.player;

    let isCritical = false;
    if (def) {
      this.applyGokuGuardPose(isP, ranged ? "energy" : "melee");
      const isStoryMode = this.gameState.gameMode === "story";
      const defStat = (isStoryMode && isP) ? (this.gameState.storyState?.stats.defense || 0) : 0;
      // Base parry window: 220ms. In Story Mode, defense stat expands parry window (+10ms per point, up to 360ms)
      const parryWindow = (isStoryMode && isP) ? Math.min(360, 220 + defStat * 10) : 200;
      const defendStartTime = isP ? this.p1DefendStartTime : this.p2DefendStartTime;
      const rangedSignature = ranged && !isOnlineMode(this.gameState.gameMode) &&
        ["staff", "cross", "blade", "dodge", "absorb"].includes(this.getSignatureGuardStyle(isP));
      const guardAge = now - defendStartTime;
      const isParry = dodgeGuard
        ? ultraInstinctParry({ ranged, signatureDodge: signature === "dodge", age: guardAge,
            window: parryWindow, used: this.signatureGuardPress[signatureIndex] === defendStartTime })
        : !rangedSignature && guardAge < parryWindow;

      if (isParry) {
        // Successful parry completely resets defender's posture and consecutive block pressure
        if (isP) {
          this.p1GuardGauge = 0;
          this.p1ConsecutiveBlocks = 0;
        } else {
          this.p2GuardGauge = 0;
          this.p2ConsecutiveBlocks = 0;
        }
        dmg = uiGuard ? ultraInstinctGuardDamage(baseDmg, true) : 0;
        if (uiGuard) {
          this.signatureGuardPress[signatureIndex] = defendStartTime;
          if (ranged) this.signatureGuardUse[signatureIndex] = now;
          this.animateUltraInstinctContact(isP, contact);
        } else if (senseGuard) {
          this.signatureGuardPress[signatureIndex] = defendStartTime;
          if (ranged) this.signatureGuardUse[signatureIndex] = now;
          this.animateSpiderSenseContact(isP, contact);
          this.battleUI?.showLog("SENTIDO ARANHA!");
        }
        // The HUD is the only parry callout. Keep actual chip damage visible.
        if (dmg > 0) this.createFloatingDamage(target.x, target.y + 20, dmg, false, false);

        if (!senseGuard) this.createImpactEffect(target.x, target.y + 40, 0xffd700, "super");

        if (this.soundManager) this.soundManager.playParry();
        if ((isP ? this.playerData : this.enemyData)?.key === "doom") {
          this.doomShield?.onBlockImpact(isP, true, target);
        }
        triggerVibration("heavy");

        // Quick color flash on the parrying character's sprite (skip for Spider-Sense so the dodge cel & tingle stay readable)
        if (!senseGuard && target && target.active) {
          target.setTintFill(0xffffff); // Instant bright white flash
          this.time.delayedCall(45, () => {
            if (target && target.active) {
              target.setTintFill(0x00ffff); // Electric Cyan flash
              this.time.delayedCall(65, () => {
                if (target && target.active) {
                  target.setTint(0xffd700); // Golden resonant glow
                  this.time.delayedCall(130, () => {
                    if (target && target.active) {
                      target.clearTint(); // Restore normal sprite colors
                    }
                  });
                }
              });
            }
          });

          // Energy radial ghost flash radiating outward from the character
          try {
            const parryGhost = this.add
              .sprite(target.x, target.y, target.texture.key, target.frame.name)
              .setFlipX(target.flipX)
              .setOrigin(target.originX, target.originY)
              .setScale(target.scaleX * 1.08, target.scaleY * 1.08)
              .setTintFill(0x00ffff)
              .setAlpha(0.85)
              .setDepth(target.depth - 1);

            this.tweens.add({
              targets: parryGhost,
              scaleX: target.scaleX * 1.35,
              scaleY: target.scaleY * 1.35,
              alpha: 0,
              duration: 250,
              ease: "Cubic.easeOut",
              onComplete: () => parryGhost.destroy(),
            });
          } catch (e) {
            // Ignore ghost creation if frame not available
          }
        }

        if (isP) {
          this.storyParryCount++;
          if (this.gameState && this.gameState.gameMode !== "training") {
            DailyChallenges.onParry();
          }
          // Ki boost for player parry (scaled with Ki stat if in Story Mode)
          const kiStat = isStoryMode ? (this.gameState.storyState?.stats.ki || 0) : 0;
          const kiBonus = StoryStatsMath.getKiRewardBonus(defStat, kiStat);
          this.modifyKi(true, kiBonus);

          // Counter-attack damage buff (+45% base, plus defense scaling)
          this.p1CounterBonusUntil = this.time.now + 2500;
          this.p1CounterBonus = 1.45 + (defStat * 0.05);

          // Stagger & Recoil Attacker (Hitstun / Guard Break)
          this.p2ActionActive = false;
          this.aiMoveDir = 0;
          if (attacker && attacker.active) {
            attacker.setTint(0xffd700);
            const recoilDir = attacker.x < target.x ? -1 : 1;
            this.tweens.add({
              targets: attacker,
              x: attacker.x + recoilDir * 70,
              duration: 180,
              ease: "Quad.easeOut",
              onComplete: () => {
                this.time.delayedCall(500, () => {
                  if (attacker && attacker.active) attacker.clearTint();
                });
              },
            });
          }
        } else {
          // AI / P2 Parried
          this.p1ActionActive = false;
          this.p2CounterBonusUntil = this.time.now + 2000;
          this.p2CounterBonus = 1.35;
          this.modifyKi(false, 20);
          if (attacker && attacker.active) {
            attacker.setTint(0xffd700);
            const recoilDir = attacker.x < target.x ? -1 : 1;
            this.tweens.add({
              targets: attacker,
              x: attacker.x + recoilDir * 60,
              duration: 180,
              ease: "Quad.easeOut",
              onComplete: () => {
                this.time.delayedCall(400, () => {
                  if (attacker && attacker.active) attacker.clearTint();
                });
              },
            });
          }
        }

        this.battleUI?.showParry(isP);
        if (uiGuard) this.applyBattleHpDamage(isP, dmg);
        return; // Stop processing normal hit or block reactions
      } else {
        // Normal block without parry: posture damage accumulates from consecutive hits!
        const currentNow = this.time.now;
        if (isP) {
          if (currentNow - this.p1LastBlockTime < 1800) {
            this.p1ConsecutiveBlocks++;
          } else {
            this.p1ConsecutiveBlocks = 1;
          }
          this.p1LastBlockTime = currentNow;
        } else {
          if (currentNow - this.p2LastBlockTime < 1800) {
            this.p2ConsecutiveBlocks++;
          } else {
            this.p2ConsecutiveBlocks = 1;
          }
          this.p2LastBlockTime = currentNow;
        }

        const blocks = isP ? this.p1ConsecutiveBlocks : this.p2ConsecutiveBlocks;
        const postureDmg = Math.max(26, Math.floor(baseDmg * (signature === "shield" ? 1 : 1.5) + blocks * 8));

        if (isP) {
          this.p1GuardGauge = Math.min(100, this.p1GuardGauge + postureDmg);
        } else {
          this.p2GuardGauge = Math.min(100, this.p2GuardGauge + postureDmg);
        }

        const currentGuard = isP ? this.p1GuardGauge : this.p2GuardGauge;

        // Posture ruptured! Trigger Quebra de Guarda!
        if (currentGuard >= 100 || blocks >= 4) {
          this.triggerGuardBreak(isP);
          return;
        }

        if (signature === "absorb") {
          const split = splitAbsorption(baseDmg);
          dmg = split.damage;
          this.modifyKi(isP, split.ki);
          this.playSignatureGuardImpact(isP, signature);
        } else {
          dmg = dodgeGuard ? ultraInstinctGuardDamage(baseDmg, false)
            : Math.floor(baseDmg * (signature === "shield" ? 0.15 : 0.3));
          if (uiGuard) this.animateUltraInstinctContact(isP, contact);
          else if (senseGuard) this.animateSpiderSenseContact(isP, contact);
          if (signature === "shield") this.playSignatureGuardImpact(isP, signature);
        }
      }

      const currentGuard = isP ? this.p1GuardGauge : this.p2GuardGauge;
      const isGuardStrained = currentGuard >= 60;

      // Special reactions already drew their impact: avoid doubling the sparks.
      if (signature !== "absorb" && signature !== "shield" && !senseGuard) {
        const goku = (isP ? this.playerData : this.enemyData).key === "goku" &&
          !isOnlineMode(this.gameState.gameMode);
        const close = Math.abs(target.x - attacker.x) <= CLOSE_GUARD_RANGE;
        const energy = goku && ranged;
        const offset = energy ? 41 : goku && close ? 22 : 0;
        const side = attacker.x >= target.x ? 1 : -1;
        this.createImpactEffect(
          target.x + side * offset,
          target.y + (energy ? 45 : goku && close ? 54 : 40),
          isGuardStrained ? 0xff4400 : energy ? 0x8cceff : 0x3498db,
          "block",
        );
      }
      if (this.soundManager && signature !== "absorb" && signature !== "shield" && !senseGuard) {
        if (isGuardStrained) {
          this.soundManager.playMetalSparks();
        } else {
          this.soundManager.playBlock();
        }
      }
      
      // Floating text for block (Spider-Sense dodge skips "BLOCKED" and generic shield flash)
      if (!senseGuard) {
        this.createFloatingDamage(target.x, target.y + 20, 0, false, true); // We'll hijack this to show "BLOCKED"
      } else {
        this.battleUI?.showLog("SENTIDO ARANHA!");
      }
      
      // Shield Hit Flash
      const isDoomDefender = (isP ? this.playerData : this.enemyData)?.key === "doom";
      if (isDoomDefender) {
        this.doomShield?.onBlockImpact(isP, false, target);
      }
      const shield = isP ? this.p1Shield : this.p2Shield;
      if (shield && !senseGuard && !isDoomDefender) {
        if (isGuardStrained) {
          (shield as Phaser.GameObjects.Arc).setStrokeStyle(5, 0xff3300, 1);
        }
        this.tweens.add({
          targets: shield,
          scale: isGuardStrained ? 2.1 : 1.8,
          alpha: 1,
          yoyo: true,
          duration: 100,
          onComplete: () => {
             // Let it return to normal scale
          }
        });
      }


      // Haptic feedback: Subtle block haptic
      triggerVibration("light");
    } else {
      const isChargedAttack = isP
        ? (this.p2SuperActive || this.p2SpecialHoldTime > 0 || baseDmg >= 16)
        : (this.p1SuperActive || this.p1SpecialHoldTime > 0 || baseDmg >= 16);

      if (isTargetStunned) {
        if (isChargedAttack) {
          // Devastating charged attack punish against guard-broken target!
          dmg = Math.floor(dmg * 1.85);
          isCritical = true;
          this.triggerHitStop(140);
          if (this.soundManager) this.soundManager.playExplosion(true);
        } else {
          dmg = Math.floor(dmg * 1.4);
          isCritical = true;
        }
        this.clearDizzyStun(isP);
      } else {
        isCritical = dmg > 25; // threshold for critical visual
      }
      const targetActing = isP ? this.p1ActionActive : this.p2ActionActive;

      // Add requested screen-shake and particle burst
      if (targetActing) {
        // CLASH EFFECT! (Both attacking / exchanging blows)
        this.createImpactEffect(target.x, target.y + 60, 0xfffc00, "clash", dmg);
        if (this.soundManager) this.soundManager.playDamageImpact(dmg, isCritical, false, true);

        // Haptic feedback: Quick double pulse for clash
        triggerVibration("clash");
      } else {
        // normal hit
        if (this.battleCamera) {
          this.battleCamera.shake(isCritical ? 145 : 95, isCritical ? 0.016 : 0.008);
        }
        this.createImpactEffect(target.x, target.y + 60, 0xffaa00, "melee", dmg);
        if (this.soundManager) this.soundManager.playDamageImpact(dmg, isCritical, false, false);

        // Haptic feedback: Standard vs Critical hits
        triggerVibration(isCritical ? "critical" : "medium");
      }

      // Keep combo feedback in the HUD. Drawing an extra super impact for
      // every other hit used to paint giant rings over the entire arena.
      if (this.battleUI) {
        if (isP && (this.p2HitCombo > 1 || this.gameState.gameMode === "training")) {
          this.battleUI.updateCombo(this.p2HitCombo, false, this.p2HitComboDamage);
        } else if (!isP && (this.p1HitCombo > 1 || this.gameState.gameMode === "training")) {
          this.battleUI.updateCombo(this.p1HitCombo, true, this.p1HitComboDamage);
          if (isStoryMode && (this.p1HitCombo === 8 || this.p1HitCombo === 12)) {
            if (this.soundManager) this.soundManager.playClash();
            triggerVibration(this.p1HitCombo === 12 ? "critical" : "heavy");
          }
        }
      }
    }

    // Attack combo count reset is kept here just in case, but hit combo is now handled above.
    if (isP) {
      this.p1ComboCount = 0;
    } else {
      this.p2ComboCount = 0;
    }

    // Spawn floating damage number
    this.createFloatingDamage(target.x, target.y + 60, dmg, isCritical, def);

    this.applyBattleHpDamage(isP, dmg);
    if (dmg > 0) onHit?.();

    if (victimFrozen || signature === "absorb" || signature === "shield" || (uiGuard && def)) return;
    if (reaction === "dio-roller" && !def && (isP ? this.playerHp : this.enemyHp) > 0) {
      this.playDioRollerKnockdown(isP, target, attacker);
      return;
    }
    if (target.active) {
      // The single local impact already communicates a hit. Keep the
      // read on the character itself without a second critical particle cloud.
      target.setTint(isCritical ? 0xffaa77 : 0xffcccc);
      if (isCritical) {
        // Wake-up i-frames are gameplay, independent of the visual effect.
        if (isP) this.p1InvulnerableUntil = this.time.now + 1500;
        else this.p2InvulnerableUntil = this.time.now + 1500;
      }
      this.time.delayedCall(110, () => {
        if (target.active) target.clearTint();
      });

      const targetAerial = isP ? this.p1Aerial : this.p2Aerial;
      const isVictimAirborne = isAirborneState(targetAerial);
      const wasAirborneHit = !def && dmg > 0 && isVictimAirborne;
      if (wasAirborneHit) {
        this.cancelActiveSpecial(isP);
        if (isP) {
          this.p1ActionActive = false;
          this.p1SuperActive = false;
          if (this.p1ActionTimeout) {
            this.p1ActionTimeout.remove();
            this.p1ActionTimeout = null;
          }
          this.p1Aerial = interruptAerialOnDamage(targetAerial, target.x < attacker.x ? -1 : 1);
          this.isP1Jumping = true;
        } else {
          this.p2ActionActive = false;
          this.p2SuperActive = false;
          if (this.p2ActionTimeout) {
            this.p2ActionTimeout.remove();
            this.p2ActionTimeout = null;
          }
          this.p2Aerial = interruptAerialOnDamage(targetAerial, target.x < attacker.x ? -1 : 1);
          this.isP2Jumping = true;
        }
      }

      const isTargetActing = isP ? this.p1ActionActive : this.p2ActionActive;
      // Knockback / Shake effect
      const originalX = target.x;
      // Push back further if not defending
      const knockbackDist = def ? 10 : 30;
      const knockbackDir = target.x < attacker.x ? -knockbackDist : knockbackDist;
      const rotDir = isP ? -0.1 : 0.1;

      if (!isTargetActing || wasAirborneHit) {
        // Do not teleport a fighter to its spawn position whenever hit.
        this.tweens.killTweensOf(target);
        if (!def && dmg > 0) {
          const hitLevel = isP ? this.playerTransformLevel : this.enemyTransformLevel;
          const victimKey = (isP ? this.playerData : this.enemyData).key;
          const victimHp = isP ? this.playerHp : this.enemyHp;
          if (!wasAirborneHit && isCritical && (victimKey === "tanjiro" || victimKey === "kashimo" || victimKey === "spiderman" || victimKey === "batman" || victimKey === "chapolim" || victimKey === "ghostrider" || victimKey === "doom") && victimHp > 0) {
            const critKdKey = hitLevel > 0 ? `${victimKey}_ssj_knockdown` : `${victimKey}_knockdown`;
            const critGuKey = hitLevel > 0 ? `${victimKey}_ssj_getup` : `${victimKey}_getup`;
            if (this.anims.exists(critKdKey) && this.anims.exists(critGuKey)) {
              target.play(critKdKey);
              target.once(Phaser.Animations.Events.ANIMATION_COMPLETE, (anim: Phaser.Animations.Animation) => {
                if (anim.key === critKdKey && target.active && !this.isBattleOver && this.scene.isActive()) {
                  target.play(critGuKey);
                }
              });
            } else {
              const hitAnim = this.getSpriteAnimKey(target, hitLevel, "hit");
              if (this.anims.exists(hitAnim)) target.play(hitAnim);
            }
          } else {
            const hitAnim = this.getSpriteAnimKey(target, hitLevel, "hit");
            if (this.anims.exists(hitAnim)) target.play(hitAnim);
          }
        }
        // A cancelled airborne tween must also restore the grounded scale.
        const floor = isP ? this.p1StartPos.y : this.p2StartPos.y;
        const stillAirborne = isVictimAirborne || (isP ? this.isP1Jumping : this.isP2Jumping);
        if (target.y < floor && !stillAirborne) {
          target.y = floor;
          target.setScale(3 * Math.sign(target.scaleX || 1), 3);
        }

        if (stillAirborne) {
          // While falling under AerialCombat physics, shake rotation only so X/Y stay physical.
          this.tweens.add({
            targets: target,
            rotation: rotDir * 0.7,
            yoyo: true,
            duration: 60,
            onComplete: () => {
              if (target.active) {
                target.clearTint();
                target.rotation = 0;
                if (this.time.now >= (isP ? this.p1InvulnerableUntil : this.p2InvulnerableUntil)) {
                  target.setAlpha(1);
                }
              }
            },
          });
        } else {
          this.tweens.add({
            targets: target,
            x: Phaser.Math.Clamp(originalX + knockbackDir, 50, 1950),
            rotation: def ? 0 : rotDir,
            yoyo: true,
            duration: def ? 50 : 100,
            repeat: def ? 1 : 0,
            ease: "Sine.easeOut",
            onComplete: () => {
              if (target.active) {
                target.clearTint();
                target.x = originalX;
                target.rotation = 0;
                if (this.time.now >= (isP ? this.p1InvulnerableUntil : this.p2InvulnerableUntil)) {
                  target.setAlpha(1);
                }
              }
            },
          });
        }
      } else {
        // If acting, just do a small rotation shake to avoid breaking x position
        this.tweens.add({
          targets: target,
          rotation: rotDir * 0.5,
          yoyo: true,
          duration: 50,
          onComplete: () => {
            if (target.active) {
              target.clearTint();
              target.rotation = 0;
              if (this.time.now >= (isP ? this.p1InvulnerableUntil : this.p2InvulnerableUntil)) {
                target.setAlpha(1);
              }
            }
          },
        });
      }
    }
  }

  private applyBattleHpDamage(isP: boolean, dmg: number) {
    if (isP) {
      this.playerHp = Math.max(0, this.playerHp - dmg);
    } else {
      this.enemyHp = Math.max(0, this.enemyHp - dmg);
      if (this.gameState && this.gameState.gameMode !== "training") {
        DailyChallenges.onDamageDealt(dmg);
      }
    }

    if (this.gameState.gameMode === "training") {
      if (!isP) this.enemyHp = this.enemyData.maxHp;
      if (isP) this.playerHp = this.playerData.maxHp;
    }
  }

  /**
   * Quebra de Guarda (Guard Break):
   * Postura rompida por defender golpes consecutivos sem parry ou por tempo prolongado.
   * O atordoamento é sinalizado apenas na barra de postura.
   */
  public triggerGuardBreak(isP: boolean) {
    if (this.isBattleOver || !this.scene.isActive()) return;

    const target = isP ? this.player : this.enemy;
    const targetData = isP ? this.playerData : this.enemyData;
    const targetLevel = isP ? this.playerTransformLevel : this.enemyTransformLevel;

    // 1. Reset guard, shields and posture values
    this.cancelActiveSpecial(isP);
    if (targetData?.key === "doom") {
      this.doomShield?.onGuardBreak(isP, target);
    }
    const guardAerial = isP ? this.p1Aerial : this.p2Aerial;
    if (isP) {
      this.playerDefending = false;
      this.p1GuardGauge = 0;
      this.p1ConsecutiveBlocks = 0;
      this.p1StunnedUntil = this.time.now + 2400; // 2.4s dizzy stun window
      if (this.p1Shield) this.p1Shield.setVisible(false);
      if (isAirborneState(guardAerial)) {
        this.p1Aerial = interruptAerialOnDamage(guardAerial, -1);
        this.isP1Jumping = true;
      }
      this.setActionState(true, false);
    } else {
      this.enemyDefending = false;
      this.p2GuardGauge = 0;
      this.p2ConsecutiveBlocks = 0;
      this.p2StunnedUntil = this.time.now + 2400; // 2.4s dizzy stun window
      if (this.p2Shield) this.p2Shield.setVisible(false);
      if (isAirborneState(guardAerial)) {
        this.p2Aerial = interruptAerialOnDamage(guardAerial, 1);
        this.isP2Jumping = true;
      }
      this.setActionState(false, false);
    }

    // 2. Audio & Haptics
    if (this.soundManager) {
      this.soundManager.playGuardBreak();
    }
    triggerVibration("critical");

    // A normal hit pose gives the fighter a brief reaction without overlaying the arena.
    const hitAnim = this.getAnimKey(targetData.key, targetLevel, "hit");
    if (this.anims.exists(hitAnim)) target.play(hitAnim, true);
  }

  public clearDizzyStun(isP: boolean) {
    if (isP) this.p1StunnedUntil = 0;
    else this.p2StunnedUntil = 0;
  }

  public cleanupAndShowVictory(win: boolean) {
    if (this.effects) {
      try {
        this.effects.clearAll();
      } catch (e) {
        console.warn("Error clearing battle effects:", e);
      }
    }

    if (this.p1Shield) this.p1Shield.setVisible(false);
    if (this.p2Shield) this.p2Shield.setVisible(false);
    this.doomShield?.clear();
    this.signatureInk.forEach(ink => ink?.clear());
    this.aerialHoverInk.forEach(ink => ink?.clear());
    this.kiChargeEffects?.clear();
    this.cancelActiveSpecial(true);
    this.cancelActiveSpecial(false);
    this.p1Aerial = resetAerialToGround(this.p1Aerial, this.p1StartPos?.y ?? 280);
    this.p2Aerial = resetAerialToGround(this.p2Aerial, this.p2StartPos?.y ?? 280);
    this.isP1Jumping = false;
    this.isP2Jumping = false;
    if (this.p1Aura) this.p1Aura.setVisible(false);
    if (this.p2Aura) this.p2Aura.setVisible(false);
    if (this.p1DebugCircle) this.p1DebugCircle.setVisible(false);
    if (this.p2DebugCircle) this.p2DebugCircle.setVisible(false);

    // Stop any persistent attack effects or tweens on fighters
    if (this.player && this.player.active) {
      this.tweens.killTweensOf(this.player);
      this.player.clearTint();
      this.player.setRotation(0);
    }
    if (this.enemy && this.enemy.active) {
      this.tweens.killTweensOf(this.enemy);
      this.enemy.clearTint();
      this.enemy.setRotation(0);
    }

    if (this.battleInput && this.battleInput.mobileControls) {
      this.battleInput.mobileControls.forEach((c: any) => {
        try {
          c.destroy();
        } catch (e) {
          console.warn("Error destroying mobile control:", e);
        }
      });
      this.battleInput.mobileControls = [];
    }

    if (this.battleUI && this.battleUI.uiContainer) {
      this.battleUI.uiContainer.setAlpha(0);
    }

    if (this.battleCamera) this.battleCamera.camera.resetFX();
    else this.cameras.main.resetFX();

    this.cameras.main.setZoom(1);
    this.cameras.main.centerOn(480, 270);

    if (this.battleReward) {
      this.battleReward.endBattle(win);
    }
  }

  getPlayerName(): string {
    const authUser = auth.currentUser;
    if (authUser?.displayName) {
      return authUser.displayName;
    }
    if (authUser?.email) {
      return authUser.email.split("@")[0];
    }
    return "Guerreiro";
  }

  emitNetworkAction(actionData: any) {
    if (
      isOnlineMode(this.gameState.gameMode) &&
      !this.isIncomingNetworkAction
    ) {
      MultiplayerManager.getInstance().emitAction(actionData);
    }
  }

  modifyKi(isP: boolean, amt: number) {
    const oldKi = isP ? this.playerKi : this.enemyKi;
    if (isP) this.playerKi = Phaser.Math.Clamp(this.playerKi + amt, 0, 100);
    else this.enemyKi = Phaser.Math.Clamp(this.enemyKi + amt, 0, 100);
    if (oldKi !== (isP ? this.playerKi : this.enemyKi)) {
      if (this.battleUI)
        this.battleUI.updateBars(
          this.playerHp / (this.playerMaxHp || this.playerData.maxHp),
          this.enemyHp / (this.enemyMaxHp || this.enemyData.maxHp),
          this.playerKi / 100,
          this.enemyKi / 100,
          this.p1GuardGauge / 100,
          this.p2GuardGauge / 100,
        );
    }
  }

  public handleShutdown() {
    this.isIntroActive = false;
    this.battleIntro?.destroy();
    this.battleIntro = undefined;
    this.kiChargeEffects?.clear();
    this.cancelActiveSpecial(true);
    this.cancelActiveSpecial(false);
    this.aerialHoverInk.forEach((ink) => {
      try { if (ink?.active) ink.destroy(); } catch {}
    });
    this.aerialHoverInk = [undefined, undefined];
    this.p1Aerial = resetAerialToGround(this.p1Aerial, this.p1StartPos?.y ?? 280);
    this.p2Aerial = resetAerialToGround(this.p2Aerial, this.p2StartPos?.y ?? 280);
    this.isP1Jumping = false;
    this.isP2Jumping = false;
    // 0. HitStop (also resumes the game-wide animation manager)
    this.endHitStop();

    // 1. Timers & Tweens
    if (this.turnTimer) {
      this.turnTimer.remove();
      this.turnTimer = undefined;
    }
    if (this.regenTimer) {
      this.regenTimer.remove();
      this.regenTimer = undefined;
    }
    this.time.removeAllEvents();
    this.tweens.killAll();

    // 2. Secondary Subsystems Teardown
    if (this.battleAI) {
      try {
        this.battleAI.destroy();
      } catch (e) {}
    }
    if (this.battleInput) {
      try {
        this.battleInput.destroy();
      } catch (e) {}
    }
    if (this.battleUI) {
      try {
        this.battleUI.destroy();
      } catch (e) {}
    }
    if (this.battleEnvironment) {
      try {
        this.battleEnvironment.destroy();
      } catch (e) {}
    }
    if (this.effects) {
      try {
        this.effects.destroy();
      } catch (e) {}
    }

    // 3. Audio Cleanup
    if (this.sound) {
      try {
        this.sound.stopByKey("bgm_battle");
      } catch (e) {}
    }

    // 4. Inputs & Keyboard
    if (this.input) {
      try {
        this.input.keyboard?.removeAllKeys();
        this.input.keyboard?.removeAllListeners();
        this.input.removeAllListeners();
      } catch (e) {}
    }

    // 5. Multiplayer Cleanup
    const mm = MultiplayerManager.getInstance();
    mm.onMatchPausedCallback = undefined;
    mm.onMatchResumedCallback = undefined;
    mm.onRemoteStateCallback = undefined;
    mm.onRemoteActionCallback = undefined;
    mm.onOpponentLeftCallback = undefined;
    mm.onConnectionStatusCallback = undefined;
    if (isOnlineMode(this.gameState?.gameMode)) {
      try {
        mm.disconnect();
      } catch (e) {}
    }

    // 6. Particle Emitters & Dynamic Objects
    if (this.children && this.children.list) {
      this.children.list
        .filter(
          (child) =>
            child.type === "ParticleEmitter" || (child as any).emitters,
        )
        .forEach((emitter) => {
          try {
            (emitter as any).destroy();
          } catch (e) {}
        });
    }

    // 7. Nullify Display Object references to allow GC immediate collection
    this.player = null!;
    this.enemy = null!;
    this.p1Shadow = null!;
    this.p2Shadow = null!;
    this.p1Aura = null!;
    this.p2Aura = null!;
    this.p1Shield = null!;
    this.p2Shield = null!;
    if (this.doomShieldPostUpdate) {
      this.events.off(Phaser.Scenes.Events.POST_UPDATE, this.doomShieldPostUpdate);
      this.doomShieldPostUpdate = undefined;
    }
    this.doomShield?.destroy();
    this.doomShield = undefined;
    this.shockGauntletInk[0]?.destroy();
    this.shockGauntletInk[1]?.destroy();
    this.shockGauntletInk = [undefined, undefined];
    this.p1ChargeIndicator = null!;
    this.p2ChargeIndicator = null!;
    this.trnBtnGroup = undefined;
  }

  public handleDestroy() {
    this.handleShutdown();
    this.events.off(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
    this.events.off(Phaser.Scenes.Events.DESTROY, this.handleDestroy, this);
  }
}
