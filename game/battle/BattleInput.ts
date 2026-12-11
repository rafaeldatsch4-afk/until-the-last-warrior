import { isOnlineMode } from "../types";
import { ResponsiveUtils } from "../utils/ResponsiveUtils";
import Phaser from "phaser";
import { MobileButtonInput, buttonsOverlap, clampButton } from "../utils/MobileButtonInput";

import { HUD_COLORS, HUD_KEYS, TOUCH_HUD_CHANGED, joystickScale, normalizeHudPoint, resolveTouchHud, touchHudBounds, loadLegacyTouchHud } from "../utils/TouchHudLayout";
import type { HudKey, HudPositions } from "../utils/TouchHudLayout";

import type BattleScene from "../scenes/BattleScene";

export interface BattleKeys {
  p1_up: Phaser.Input.Keyboard.Key;
  p1_down: Phaser.Input.Keyboard.Key;
  p1_left: Phaser.Input.Keyboard.Key;
  p1_right: Phaser.Input.Keyboard.Key;
  p1_attack: Phaser.Input.Keyboard.Key;
  p1_kiblast: Phaser.Input.Keyboard.Key;
  p1_defend: Phaser.Input.Keyboard.Key;
  p1_charge: Phaser.Input.Keyboard.Key;
  p1_special: Phaser.Input.Keyboard.Key;
  p1_transform: Phaser.Input.Keyboard.Key;

  p2_up: Phaser.Input.Keyboard.Key;
  p2_down: Phaser.Input.Keyboard.Key;
  p2_left: Phaser.Input.Keyboard.Key;
  p2_right: Phaser.Input.Keyboard.Key;
  p2_attack: Phaser.Input.Keyboard.Key;
  p2_kiblast: Phaser.Input.Keyboard.Key;
  p2_charge: Phaser.Input.Keyboard.Key;
  p2_defend: Phaser.Input.Keyboard.Key;
  p2_special: Phaser.Input.Keyboard.Key;
  p2_transform: Phaser.Input.Keyboard.Key;

  pause: Phaser.Input.Keyboard.Key;
}

export type InputAction = "attack" | "kiblast" | "transform" | "special" | "left" | "right" | "up" | "down" | "defend" | "charge";

export class BattleInput {
  scene: BattleScene;
  keys!: BattleKeys;
  mobileJoystickPointerId: number | null = null;
  mobileJoystickVector = { x: 0, y: 0 };
  mobileControls: Phaser.GameObjects.GameObject[] = [];

  // Mobile state flags (accessible to scene)
  mobileP1Attack = false;
  mobileP1KiBlast = false;
  mobileP1Defend = false;
  mobileP1Charge = false;
  mobileP1Special = false;
  mobileP1Transform = false;
  mobileP1Dash: number = 0;
  mobileP1SpecialJustUp = false;
  isEditingHUD = false;
  editHudTextObj: Phaser.GameObjects.Text | null = null;
  updateJoystickPositionFn: ((p: Phaser.Input.Pointer) => void) | null = null;
  releaseJoystickFn: ((p?: Phaser.Input.Pointer) => void) | null = null;
  enableJoyDragFn: ((enable: boolean) => void) | null = null;

  private mobileButtons = new MobileButtonInput();
  private localP2Cleanup: (() => void)[] = [];
  private mobileCleanup: (() => void)[] = [];
  private touchControlsSuspended = false;
  private resetTopTouchButtons: (() => void) | null = null;

  public setTouchControlsSuspended(suspended: boolean) {
    if (this.touchControlsSuspended === suspended) return;
    this.touchControlsSuspended = suspended;
    if (suspended && this.mobileControls.length) {
      this.resetMobile();
      this.resetTopTouchButtons?.();
    }
    this.syncTouchControlVisibility();
  }

  private syncTouchControlVisibility() {
    for (const control of this.mobileControls) {
      const hint = control === this.editHudTextObj;
      // Battle health/Ki containers are separate; leave their visibility untouched.
      (control as Phaser.GameObjects.Container | Phaser.GameObjects.Text)
        .setVisible(!this.touchControlsSuspended && (!hint || this.isEditingHUD));
    }
  }

  private listenMobile(emitter: Phaser.Events.EventEmitter, event: string, handler: (...args: any[]) => void) {
    emitter.on(event, handler);
    this.mobileCleanup.push(() => emitter.off(event, handler));
  }

  private resetMobile = () => {
    this.mobileButtons.reset();
    this.releaseJoystickFn?.();
    this.mobileP1Defend = this.mobileP1Charge = this.mobileP1Special = false;
    this.mobileP1SpecialJustUp = false;
    this.mobileP1Dash = 0;
    this.mobileP1Attack = this.mobileP1KiBlast = this.mobileP1Transform = false;
    this.scene.p1AttackBuffer = this.scene.p1KiBlastBuffer = this.scene.p1TransformBuffer = 0;
  };

  constructor(scene: BattleScene) {
    this.scene = scene;
  }

  public update() {
    this.mobileButtons.reconcile(id => !!this.scene.input.manager.pointers.find(p => p.id === id)?.isDown);
    if (this.mobileJoystickPointerId !== null) {
      const activePtr = (this.scene.input.manager as any)?.pointers?.find(
        (p: any) => p.id === this.mobileJoystickPointerId
      );
      if (!activePtr || !activePtr.isDown) {
        if (this.releaseJoystickFn) {
          this.releaseJoystickFn();
        }
      } else if (this.updateJoystickPositionFn) {
        this.updateJoystickPositionFn(activePtr);
      }
    }
  }

  // --- Abstraction Layer ---
  public checkActionDown(action: InputAction, isPlayer1: boolean): boolean {
    if (isPlayer1) {
      const vx = this.mobileJoystickVector.x;
      const vy = this.mobileJoystickVector.y;
      switch (action) {
        case "defend": return this.keys.p1_defend.isDown || this.mobileP1Defend;
        case "charge": return this.keys.p1_charge.isDown || this.mobileP1Charge;
        case "left": return this.keys.p1_left.isDown || vx < -0.22;
        case "right": return this.keys.p1_right.isDown || vx > 0.22;
        case "up": {
          // Jump triggers smoothly when stick is pushed up
          const isJoyUp = vy < -0.45 && Math.abs(vx) < 0.7;
          return this.keys.p1_up.isDown || isJoyUp;
        }
        case "down": {
          const isJoyDown = vy > 0.45 && Math.abs(vx) < 0.7;
          return this.keys.p1_down.isDown || isJoyDown;
        }
        case "special": return this.keys.p1_special.isDown || this.mobileP1Special;
        case "attack": return this.keys.p1_attack.isDown || this.mobileP1Attack;
        case "kiblast": return this.keys.p1_kiblast.isDown || this.mobileP1KiBlast;
        case "transform": return this.keys.p1_transform.isDown || this.mobileP1Transform;
        default: return false;
      }
    } else {
      switch (action) {
        case "defend": return this.keys.p2_defend.isDown;
        case "charge": return this.keys.p2_charge.isDown;
        case "left": return this.keys.p2_left.isDown;
        case "right": return this.keys.p2_right.isDown;
        case "up": return this.keys.p2_up.isDown;
        case "down": return this.keys.p2_down.isDown;
        case "special": return this.keys.p2_special.isDown;
        case "attack": return this.keys.p2_attack.isDown;
        case "kiblast": return this.keys.p2_kiblast.isDown;
        case "transform": return this.keys.p2_transform.isDown;
        default: return false;
      }
    }
  }

  public checkActionJustUp(action: InputAction, isPlayer1: boolean): boolean {
    if (isPlayer1) {
      switch (action) {
        case "special":
          if (this.mobileP1SpecialJustUp) {
            this.mobileP1SpecialJustUp = false;
            return true;
          }
          return Phaser.Input.Keyboard.JustUp(this.keys.p1_special);
        default: return false;
      }
    } else {
      switch (action) {
        case "special":
          return Phaser.Input.Keyboard.JustUp(this.keys.p2_special);
        default: return false;
      }
    }
  }

  public checkActionJustDown(action: InputAction, isPlayer1: boolean): boolean {
    if (isPlayer1) {
      switch (action) {
        case "attack":
          if (this.mobileP1Attack) {
            this.mobileP1Attack = false;
            return true;
          }
          return Phaser.Input.Keyboard.JustDown(this.keys.p1_attack);
        case "kiblast":
          if (this.mobileP1KiBlast) {
            this.mobileP1KiBlast = false;
            return true;
          }
          return Phaser.Input.Keyboard.JustDown(this.keys.p1_kiblast);
        case "transform":
          if (this.mobileP1Transform) {
            this.mobileP1Transform = false;
            return true;
          }
          return Phaser.Input.Keyboard.JustDown(this.keys.p1_transform);
        case "left": return Phaser.Input.Keyboard.JustDown(this.keys.p1_left);
        case "right": return Phaser.Input.Keyboard.JustDown(this.keys.p1_right);
        case "up": return Phaser.Input.Keyboard.JustDown(this.keys.p1_up);
        case "down": return Phaser.Input.Keyboard.JustDown(this.keys.p1_down);
        case "special": return Phaser.Input.Keyboard.JustDown(this.keys.p1_special);
        default: return false;
      }
    } else {
      switch (action) {
        case "attack":
          if (this.scene.p2BufferedAttack) {
            this.scene.p2BufferedAttack = false;
            return true;
          }
          return this.scene.gameState.gameMode !== "local_pvp" && Phaser.Input.Keyboard.JustDown(this.keys.p2_attack);
        case "kiblast":
          if (this.scene.p2BufferedKiBlast) {
            this.scene.p2BufferedKiBlast = false;
            return true;
          }
          return this.scene.gameState.gameMode !== "local_pvp" && Phaser.Input.Keyboard.JustDown(this.keys.p2_kiblast);
        case "transform":
          if (this.scene.p2BufferedTransform) {
            this.scene.p2BufferedTransform = false;
            return true;
          }
          return this.scene.gameState.gameMode !== "local_pvp" && Phaser.Input.Keyboard.JustDown(this.keys.p2_transform);
        case "left": return Phaser.Input.Keyboard.JustDown(this.keys.p2_left);
        case "right": return Phaser.Input.Keyboard.JustDown(this.keys.p2_right);
        case "up": return Phaser.Input.Keyboard.JustDown(this.keys.p2_up);
        case "down": return Phaser.Input.Keyboard.JustDown(this.keys.p2_down);
        case "special": return Phaser.Input.Keyboard.JustDown(this.keys.p2_special);
        default: return false;
      }
    }
  }


  createInputs() {
    if (!this.scene.input.keyboard) return;

    // Clean up old keys if any (defensive)
    this.scene.input.keyboard.removeAllKeys();

    this.keys = this.scene.input.keyboard.addKeys({
      p1_up: Phaser.Input.Keyboard.KeyCodes.W,
      p1_down: Phaser.Input.Keyboard.KeyCodes.S,
      p1_left: Phaser.Input.Keyboard.KeyCodes.A,
      p1_right: Phaser.Input.Keyboard.KeyCodes.D,
      p1_attack: Phaser.Input.Keyboard.KeyCodes.E,
      p1_kiblast: Phaser.Input.Keyboard.KeyCodes.C,
      p1_defend: Phaser.Input.Keyboard.KeyCodes.Q,
      p1_charge: Phaser.Input.Keyboard.KeyCodes.R,
      p1_special: Phaser.Input.Keyboard.KeyCodes.V,
      p1_transform: Phaser.Input.Keyboard.KeyCodes.X,

      p2_up: Phaser.Input.Keyboard.KeyCodes.UP,
      p2_down: Phaser.Input.Keyboard.KeyCodes.DOWN,
      p2_left: Phaser.Input.Keyboard.KeyCodes.LEFT,
      p2_right: Phaser.Input.Keyboard.KeyCodes.RIGHT,
      p2_attack: Phaser.Input.Keyboard.KeyCodes.I,
      p2_kiblast: Phaser.Input.Keyboard.KeyCodes.L,
      p2_defend: Phaser.Input.Keyboard.KeyCodes.O,
      p2_charge: Phaser.Input.Keyboard.KeyCodes.U,
      p2_special: Phaser.Input.Keyboard.KeyCodes.K,
      p2_transform: Phaser.Input.Keyboard.KeyCodes.P,

      pause: Phaser.Input.Keyboard.KeyCodes.ESC,
    }) as unknown as BattleKeys;

    if (this.scene.gameState.gameMode === "local_pvp") {
      // Polling JustDown loses very short taps when down and up share a frame.
      const scene = this.scene;
      const bind = (key: Phaser.Input.Keyboard.Key, press: () => void) => {
        key.on("down", press);
        this.localP2Cleanup.push(() => key.off("down", press));
      };
      const bufferMs = 120; // Keep end-of-recovery inputs, discard older presses.
      bind(this.keys.p2_attack, () => {
        scene.p2BufferedAttack = true;
        scene.p2AttackBuffer = bufferMs;
      });
      bind(this.keys.p2_kiblast, () => {
        scene.p2BufferedKiBlast = true;
        scene.p2KiBlastBuffer = bufferMs;
      });
      bind(this.keys.p2_transform, () => {
        scene.p2BufferedTransform = true;
        scene.p2TransformBuffer = bufferMs;
      });
      const clear = () => {
        scene.p2BufferedAttack = scene.p2BufferedKiBlast = scene.p2BufferedTransform = false;
        scene.p2AttackBuffer = scene.p2KiBlastBuffer = scene.p2TransformBuffer = 0;
        scene.p2SpecialHoldTime = 0;
        Phaser.Input.Keyboard.JustUp(this.keys.p2_special);
      };
      for (const [emitter, event] of [[scene.events, "pause"], [scene.game.events, "blur"]] as const) {
        emitter.on(event, clear);
        this.localP2Cleanup.push(() => emitter.off(event, clear));
      }
    }

    // Pause handler
    this.scene.input.keyboard.on("keydown-ESC", () => {
      if (!this.scene.isBattleOver) {
        if (isOnlineMode(this.scene.gameState.gameMode)) {
          this.scene.scene.launch("PauseScene", { online: true });
        } else {
          this.scene.scene.pause();
          this.scene.scene.launch("PauseScene", { online: false });
        }
      }
    });
  }

  createMobileControls() {
    // Ensure accurate isMobile check
    const isMobile =
      this.scene.sys.game.device.input.touch ||
      /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

    if (!isMobile) return;

    const gw = this.scene.cameras.main.width;
    const gh = this.scene.cameras.main.height;
    
    const cfg = this.scene.gameState.settings?.hudConfig;
    const opacity = Number.isFinite(cfg?.opacity) ? Phaser.Math.Clamp(cfg!.opacity, .1, 1) : .5;
    const dpadScale = joystickScale(cfg);
    const visible = ResponsiveUtils.getSafeBounds(this.scene);
    const actionBounds = touchHudBounds(visible);
    const legacy=cfg?.positions ? {} : loadLegacyTouchHud(localStorage);
    const positions = resolveTouchHud(visible, cfg, legacy);
    const oldJoy=cfg?.dpadPos;
    const customJoy=Boolean(cfg?.positions ? cfg.positions.JOYSTICK : legacy.JOYSTICK ||
      oldJoy && (oldJoy.x!==150 || oldJoy.y!==380));
    const rebuild = () => {
      if (this.isEditingHUD || !this.mobileControls.length) return;
      this.destroyMobile();
      this.createMobileControls();
    };
    this.listenMobile(this.scene.game.events, TOUCH_HUD_CHANGED, rebuild);
    this.listenMobile(this.scene.scale, Phaser.Scale.Events.RESIZE, rebuild);
    const camera = this.scene.cameras.main;
    const hudOrigin=camera.getWorldPoint(0,0);
    this.listenMobile(camera, Phaser.Cameras.Scene2D.Events.PRE_RENDER, () => {
      const hud=this.scene.battleUI?.uiContainer;
      if (!hud) return;
      // Phaser has already applied shake to the camera matrix at this point.
      // Keep the whole touch HUD fixed in screen space while the arena shakes.
      camera.getWorldPoint(0,0,hudOrigin);
      hud.setPosition(hudOrigin.x-camera.scrollX,hudOrigin.y-camera.scrollY)
        .setScale(1/camera.zoomX,1/camera.zoomY);
    });

    const buttonLayouts: { key: HudKey; group: Phaser.GameObjects.Container; radius: number }[] = [];
    const finishPointer = (pointer: Phaser.Input.Pointer) => {
      this.mobileButtons.release(pointer.id, pointer.event?.type === "touchcancel");
      this.releaseJoystickFn?.(pointer);
    };
    this.listenMobile(this.scene.input, "pointerup", finishPointer);
    this.listenMobile(this.scene.input, "pointerupoutside", finishPointer);
    this.listenMobile(this.scene.events, "pause", this.resetMobile);
    this.listenMobile(this.scene.events, "sleep", this.resetMobile);
    this.listenMobile(this.scene.game.events, "blur", this.resetMobile);
    const visibility = () => { if (document.hidden) this.resetMobile(); };
    document.addEventListener("visibilitychange", visibility);
    this.mobileCleanup.push(() => document.removeEventListener("visibilitychange", visibility));

    const createBtn = (
      text: HudKey,
      onDown: () => void,
      onUp?: () => void,
    ) => {
      const {x,y,radius}=positions[text];
      const color=HUD_COLORS[text];
      // Modern Glassy Button Setup
      const btnGroup = this.scene.add
        .container(x, y)
        .setName("touch-" + text)
        .setScrollFactor(0)
        .setDepth(100);

      const outerBtn = this.scene.add
        .circle(0, 0, radius - 1.5, color, opacity)
        .setStrokeStyle(3, 0xffffff, 0.5);
      const innerBtn = this.scene.add.circle(0, 0, radius * 0.85, 0x000000, Math.min(1, opacity * 1.5));

      const txt = this.scene.add
        .text(0, 0, text, {
          fontFamily: "Impact, sans-serif",
          fontSize: text === "ATK" ? "19px" : "15px",
          color: "#ffffff",
          stroke: "#000",
          strokeThickness: 3,
        })
        .setOrigin(0.5);

      btnGroup.add([outerBtn, innerBtn, txt]);

      this.mobileControls.push(btnGroup);
      if (this.scene.battleUI?.uiContainer) {
        this.scene.battleUI?.uiContainer.add(btnGroup);
      }

      buttonLayouts.push({ key:text, group:btnGroup, radius });
      let isPressed = false;

      const press = () => {
        if (isPressed) return;
        isPressed = true;
        outerBtn.setAlpha(0.8);
        outerBtn.setScale(0.9);
        innerBtn.setScale(0.9);
        txt.setScale(0.9);
        onDown();
      };

      const release = (cancelled: boolean) => {
        if (!isPressed) return;
        isPressed = false;
        outerBtn.setAlpha(1);
        outerBtn.setScale(1);
        innerBtn.setScale(1);
        txt.setScale(1);
        if (onUp) onUp();
        // Cancelling SPC must not synthesize its release-to-fire action.
        if (cancelled && text === "SPC") this.mobileP1SpecialJustUp = false;
        if (cancelled && text === "ATK") { this.mobileP1Attack = false; this.scene.p1AttackBuffer = 0; }
        if (cancelled && text === "KI") { this.mobileP1KiBlast = false; this.scene.p1KiBlastBuffer = 0; }
        if (cancelled && text === "TRN") { this.mobileP1Transform = false; this.scene.p1TransformBuffer = 0; }
        if (cancelled && text === "DSH") this.mobileP1Dash = 0;
      };

      const circleContains = (c: Phaser.Geom.Circle, x: number, y: number) => {
        if (c.radius <= 0) return false;
        const dx = c.x - x;
        const dy = c.y - y;
        return dx * dx + dy * dy <= c.radius * c.radius;
      };

      const hitArea = new Phaser.Geom.Circle(0, 0, radius);
      btnGroup.setInteractive(hitArea, circleContains);
      this.scene.input.setDraggable(btnGroup, false);
      this.mobileButtons.register(text, press, release);
      let dragStart = { x, y };
      let dragOffset = {x:0,y:0};
      btnGroup.on("dragstart", (pointer:Phaser.Input.Pointer) => {
        dragStart = {x:btnGroup.x,y:btnGroup.y};
        const loc=getLocalPnt(pointer);
        dragOffset={x:btnGroup.x-loc.x,y:btnGroup.y-loc.y};
      });
      btnGroup.on("drag", (pointer:Phaser.Input.Pointer) => {
        if (this.touchControlsSuspended || !this.isEditingHUD) return;
        const loc=getLocalPnt(pointer);
        const point=clampButton({x:loc.x+dragOffset.x,y:loc.y+dragOffset.y},radius,actionBounds);
        btnGroup.setPosition(point.x,point.y);
      });
      btnGroup.on("dragend", () => {
        if (this.touchControlsSuspended || !this.isEditingHUD) return;
        const candidate={x:btnGroup.x,y:btnGroup.y,radius};
        if (buttonsOverlap(candidate,{x:defaultJoyX,y:defaultJoyY,radius:joyRadius}) ||
            buttonLayouts.some(other=>other.group!==btnGroup &&
              buttonsOverlap(candidate,{x:other.group.x,y:other.group.y,radius:other.radius}))) {
          btnGroup.setPosition(dragStart.x,dragStart.y);
        }
      });

      btnGroup.on("pointerdown", (pointer: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
        if (this.touchControlsSuspended || this.isEditingHUD || this.mobileJoystickPointerId === pointer.id) return;
        this.mobileButtons.press(pointer.id, text);
        // One touch must not also start the floating joystick or another button.
        event.stopPropagation();
      });
      // Release globally by owner, even outside the original button/canvas.
      // pointerout from another finger must never release a held action.

      return btnGroup;
    };

    // --- Virtual Joystick ---
    const joyRadius = 46 * dpadScale;
    const joyThumbRadius = 19 * dpadScale;
    const maxDist = joyRadius - joyThumbRadius + 4;
    const safeMargin = 8;

    // Strict boundary limits keeping the joystick 100% inside visible screen area
    const minJoyX = visible.left + joyRadius + safeMargin;
    const maxJoyX = Math.min(visible.centerX - 50, visible.left + 240);
    const maxJoyY = visible.bottom - joyRadius - safeMargin;
    const minJoyY = Math.min(maxJoyY, Math.max(visible.centerY + 24, visible.bottom - 200));

    let defaultJoyX=positions.JOYSTICK.x;
    let defaultJoyY=positions.JOYSTICK.y;

    let joyRootX = defaultJoyX;
    let joyRootY = defaultJoyY;

    const joyContainer = this.scene.add
      .container(joyRootX, joyRootY)
      .setName("touch-JOYSTICK")
      .setScrollFactor(0)
      .setDepth(100);

    const joyBase = this.scene.add
      .circle(0, 0, joyRadius - 1.25, 0x071026, 0.45)
      .setStrokeStyle(2.5, 0x38bdf8, 0.5);

    const joyBaseInner = this.scene.add
      .circle(0, 0, joyRadius * 0.45, 0x0f172a, 0.25)
      .setStrokeStyle(1.5, 0xffffff, 0.2);

    const joyThumb = this.scene.add
      .circle(0, 0, joyThumbRadius, 0xffffff, 0.85)
      .setStrokeStyle(2, 0x0284c7, 0.7);

    joyContainer.add([joyBase, joyBaseInner, joyThumb]);
    joyBase.setAlpha(opacity);
    this.mobileControls.push(joyContainer);

    if (this.scene.battleUI?.uiContainer) {
      this.scene.battleUI?.uiContainer.add(joyContainer);
    }

    // Draggable in HUD edit mode ONLY
    const joyCircleContains = (c: Phaser.Geom.Circle, x: number, y: number) => {
      if (c.radius <= 0) return false;
      const dx = c.x - x;
      const dy = c.y - y;
      return dx * dx + dy * dy <= c.radius * c.radius;
    };

    let joyOffset={x:0,y:0};
    joyContainer.on("dragstart", (pointer:Phaser.Input.Pointer) => {
      const loc=getLocalPnt(pointer);
      joyOffset={x:joyContainer.x-loc.x,y:joyContainer.y-loc.y};
    });
    joyContainer.on("drag", (pointer: Phaser.Input.Pointer) => {
      if (this.touchControlsSuspended || !this.isEditingHUD) return;
      const loc=getLocalPnt(pointer);
      const p=clampButton({x:loc.x+joyOffset.x,y:loc.y+joyOffset.y},joyRadius,actionBounds);
      joyContainer.setPosition(p.x,p.y);
    });

    joyContainer.on("dragend", () => {
      if (this.touchControlsSuspended || !this.isEditingHUD) return;
      const candidate = { x: joyContainer.x, y: joyContainer.y, radius: joyRadius };
      if (buttonLayouts.some(button => buttonsOverlap(candidate, { x: button.group.x, y: button.group.y, radius: button.radius }))) {
        joyContainer.setPosition(defaultJoyX, defaultJoyY);
        return;
      }
      defaultJoyX = joyRootX = joyContainer.x;
      defaultJoyY = joyRootY = joyContainer.y;
    });

    this.enableJoyDragFn = (enable: boolean) => {
      if (enable) {
        joyContainer.setInteractive(new Phaser.Geom.Circle(0, 0, joyRadius), joyCircleContains);
        this.scene.input.setDraggable(joyContainer);
      } else {
        joyContainer.disableInteractive();
      }
    };
    this.enableJoyDragFn(false);

    const getLocalPnt = (pointer: Phaser.Input.Pointer) => {
      // Match Phaser InputManager.hitTest: screen -> camera world -> HUD local.
      // pointer.worldX/Y may be from an earlier event while the battle camera zooms.
      const camera = this.scene.cameras.main;
      const world = camera.getWorldPoint(pointer.x, pointer.y);
      const hud = this.scene.battleUI?.uiContainer;
      if (hud) return hud.getLocalPoint(world.x, world.y, undefined, camera);
      return { x: world.x - camera.scrollX, y: world.y - camera.scrollY };
    };

    const updateJoystickWithPointer = (pointer: Phaser.Input.Pointer) => {
      if (this.mobileJoystickPointerId !== pointer.id) return;

      const loc = getLocalPnt(pointer);

      let dx = loc.x - joyRootX;
      let dy = loc.y - joyRootY;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist > maxDist) {
        dx = (dx / dist) * maxDist;
        dy = (dy / dist) * maxDist;
      }

      joyThumb.setPosition(dx, dy);

      // Deadzone is 2.5px to filter micro-jitter, followed by smooth normalized vector
      this.mobileJoystickVector = {
        x: dist > 2.5 ? dx / maxDist : 0,
        y: dist > 2.5 ? dy / maxDist : 0,
      };
    };
    this.updateJoystickPositionFn = updateJoystickWithPointer;

    const releaseJoystick = (pointer?: Phaser.Input.Pointer) => {
      if (!pointer || this.mobileJoystickPointerId === pointer.id) {
        this.mobileJoystickPointerId = null;

        joyRootX = defaultJoyX;
        joyRootY = defaultJoyY;
        joyContainer.setPosition(joyRootX, joyRootY);

        joyBase.setAlpha(opacity);
        joyThumb.setPosition(0, 0);
        this.mobileJoystickVector = { x: 0, y: 0 };
      }
    };
    this.releaseJoystickFn = releaseJoystick;

    this.listenMobile(this.scene.input, "pointerdown", (pointer: Phaser.Input.Pointer, currentlyOver: Phaser.GameObjects.GameObject[]) => {
      if (this.touchControlsSuspended || this.isEditingHUD) return;

      // Only actual mobile controls reserve touches. An editable health HUD
      // or other interactive decoration must not disable the movement zone.
      if (currentlyOver?.some(obj => {
        let node: Phaser.GameObjects.GameObject | null = obj;
        while (node) {
          if (node !== joyContainer && this.mobileControls.includes(node)) return true;
          node = node.parentContainer;
        }
        return false;
      })) return;

      const loc = getLocalPnt(pointer);

      // Move zone: left 50% of the screen and below 35% height
      const inMoveZone = !customJoy && loc.x < gw * .5 && loc.y > gh * .35;
      const distToDefault = Phaser.Math.Distance.Between(loc.x, loc.y, defaultJoyX, defaultJoyY);
      // The customized stick has a fixed home. Only its painted disk can
      // start movement; a neighboring finger must not own it from the gap.
      const isNearJoy = distToDefault <= joyRadius * (customJoy ? 1 : 1.5);

      if (inMoveZone || isNearJoy) {
        if (this.mobileJoystickPointerId === null) {
          this.mobileJoystickPointerId = pointer.id;

          if (isNearJoy) {
            // Keep home base stationary when touching near it for instant response
            joyRootX = defaultJoyX;
            joyRootY = defaultJoyY;
          } else {
            // Floating joystick: anchor near touch within safe screen bounds
            joyRootX = Phaser.Math.Clamp(loc.x, minJoyX, maxJoyX);
            joyRootY = Phaser.Math.Clamp(loc.y, minJoyY, maxJoyY);
          }

          joyContainer.setPosition(joyRootX, joyRootY);
          joyBase.setAlpha(Math.min(0.9, opacity * 1.6));

          updateJoystickWithPointer(pointer);
        }
      }
    });

    this.listenMobile(this.scene.input, "pointermove", (pointer: Phaser.Input.Pointer) => {
      if (this.mobileJoystickPointerId === pointer.id) {
        updateJoystickWithPointer(pointer);
      }
    });

    this.listenMobile(this.scene.input, "gameout", () => {
      if (this.mobileJoystickPointerId !== null) {
        const activePtr = (this.scene.input.manager as any)?.pointers?.find(
          (p: any) => p.id === this.mobileJoystickPointerId
        );
        if (!activePtr || !activePtr.isDown) {
          releaseJoystick();
        }
      }
    });
    // --- End Virtual Joystick ---

    // ATK (Center)
    createBtn("ATK", () => {
      this.mobileP1Attack = true;
      this.scene.p1AttackBuffer = this.scene.BUFFER_MS;
    });

    // KI BLAST (Top)
    createBtn("KI", () => {
      this.mobileP1KiBlast = true;
      this.scene.p1KiBlastBuffer = this.scene.BUFFER_MS;
    });

    // DEF (Left)
    createBtn(
      "DEF",
      () => { this.mobileP1Defend = true; },
      () => { this.mobileP1Defend = false; },
    );

    // DASH (Bottom)
    createBtn(
      "DSH",
      () => { 
        const isLeft = this.checkActionDown("left", true);
        const isRight = this.checkActionDown("right", true);
        this.mobileP1Dash = isLeft ? -1 : (isRight ? 1 : 0);
        if (this.mobileP1Dash === 0) {
            const activeObj = this.scene.localPlayerIndex === 1 ? this.scene.player : this.scene.enemy;
            this.mobileP1Dash = activeObj.flipX ? -1 : 1;
        }
      }
    );

    // CHG (Right)
    createBtn(
      "CHG",
      () => { this.mobileP1Charge = true; },
      () => { this.mobileP1Charge = false; },
    );

    // SPC (Special - Top Right)
    createBtn(
      "SPC",
      () => { this.mobileP1Special = true; },
      () => { this.mobileP1Special = false; this.mobileP1SpecialJustUp = true; },
    );

    // TRN (Transform - Above Joystick)
    const localData = this.scene.localPlayerIndex === 1 ? this.scene.playerData : this.scene.enemyData;
    if (localData.transformAvailable) {
      this.scene.trnBtnGroup = createBtn("TRN", () => {
        this.mobileP1Transform = true;
        this.scene.p1TransformBuffer = this.scene.BUFFER_MS;
      });
    }

    // --- Top Mobile Buttons (Pause, HUD Edit, HUD Visibility) ---
    const bounds = ResponsiveUtils.getSafeBounds(this.scene);
    const topBtnY = bounds.top + 24;
    const topCenterX = bounds.centerX;
    const btnSpacing = 84; // Hit zones are btnW + 8 wide, leaving a gap between buttons
    const btnW = 72; // Fits the widest label ("💾 SALVAR")
    const btnH = 32;
    const btnRadius = 10;
    // The touch layer cancels camera zoom. Convert through the CSS canvas scale
    // and keep the extra height above the reserved band for combat controls.
    const cssPerUnit = this.scene.scale.displaySize.height / gh;
    const pauseHitHeight = Phaser.Math.Clamp(Math.ceil(44 / cssPerUnit), btnH + 16, actionBounds.top - bounds.top);

    // Helper to create top mobile button with dedicated interactive hit zone & instant touch response
    const createTopBtn = (
      x: number,
      y: number,
      label: string,
      bgColor: number,
      borderColor: number,
      fontSize: string = "13px",
      onClick: () => void,
      hitHeight = btnH + 16,
    ) => {
      const container = this.scene.add.container(x, y).setScrollFactor(0).setDepth(250);
      const bg = this.scene.add.graphics();
      
      const drawState = (isActive: boolean, isPressed: boolean = false) => {
        bg.clear();
        // Drop shadow for crisp contrast over any background/effects
        bg.fillStyle(0x000000, 0.7);
        bg.fillRoundedRect(-btnW / 2, -btnH / 2 + 2, btnW, btnH, btnRadius);
        
        // Button surface
        const currentBg = isActive ? 0x16a34a : (isPressed ? 0x0f172a : bgColor);
        const currentBorder = isActive ? 0x86efac : (isPressed ? 0xffffff : borderColor);
        bg.fillStyle(currentBg, 0.95);
        bg.fillRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, btnRadius);
        bg.lineStyle(2, currentBorder, 1.0);
        bg.strokeRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, btnRadius);
      };
      drawState(false, false);

      const txt = this.scene.add.text(0, 0, label, {
        fontSize,
        fontStyle: "bold",
        color: "#ffffff",
        stroke: "#000000",
        strokeThickness: 3,
        fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif"
      }).setOrigin(0.5);

      // Dedicated hit zone with touch padding, narrower than the spacing so neighbours never overlap
      const hitZone = this.scene.add
        .zone(0, Math.max(0, bounds.top - y + hitHeight / 2), btnW + 8, hitHeight)
        .setOrigin(0.5)
        // Phaser's hit test reads the child's own scroll factor, not the container's
        .setScrollFactor(0)
        .setInteractive({ useHandCursor: true });

      container.add([bg, txt, hitZone]);

      let isPressed = false;
      let activeState = false;

      // Immediate trigger on pointerdown for instant response on mobile touch
      hitZone.on("pointerdown", () => {
        if (this.touchControlsSuspended) return;
        isPressed = true;
        drawState(activeState, true);
        container.setScale(0.92);

        if (this.scene.cache.audio.exists("sfx_select")) {
          this.scene.sound.play("sfx_select", { volume: 0.8 });
        }
        
        onClick();
      });

      hitZone.on("pointerup", () => {
        if (isPressed) {
          isPressed = false;
          drawState(activeState, false);
          container.setScale(1.0);
        }
      });

      hitZone.on("pointerout", () => {
        if (isPressed) {
          isPressed = false;
          drawState(activeState, false);
          container.setScale(1.0);
        }
      });

      const setActive = (active: boolean) => {
        activeState = active;
        drawState(activeState, false);
      };

      const setLabel = (newLabel: string) => {
        txt.setText(newLabel);
      };

      const resetPress = () => {
        isPressed = false;
        drawState(activeState, false);
        container.setScale(1);
      };
      return { container, bg, txt, hitZone, setActive, setLabel, resetPress };
    };

    // 1. Pause Button (Left of center)
    const pauseBtnObj = createTopBtn(
      topCenterX - btnSpacing,
      topBtnY,
      "⏸ PAUSA",
      0x1e293b,
      0x64748b,
      "12px",
      () => {
        this.resetMobile();
        if (isOnlineMode(this.scene.gameState.gameMode)) {
          this.scene.scene.launch("PauseScene", { online: true });
        } else {
          this.scene.scene.pause();
          this.scene.scene.launch("PauseScene", { online: false });
        }
      },
      pauseHitHeight,
    );

    // 2. HUD Edit Button (Center)
    let isEditing = false;
    const editBtnObj = createTopBtn(
      topCenterX,
      topBtnY,
      "🛠 HUD",
      0x1e3a8a,
      0x38bdf8,
      "12px",
      () => {
        this.resetMobile();
        isEditing = !isEditing;
        buttonLayouts.forEach(b => this.scene.input.setDraggable(b.group, isEditing));
        this.isEditingHUD = isEditing;
        if (this.enableJoyDragFn) this.enableJoyDragFn(isEditing);
        editBtnObj.setActive(isEditing);
        editBtnObj.setLabel(isEditing ? "💾 SALVAR" : "🛠 HUD");
        if (this.scene.battleUI?.setHudEditMode) {
          this.scene.battleUI.setHudEditMode(isEditing);
        }
        if (this.editHudTextObj) this.editHudTextObj.setVisible(isEditing);
        if (!isEditing) {
          const saved:HudPositions={};
          for (const k of HUD_KEYS) {
            const record=buttonLayouts.find(b=>b.key===k);
            const point=k==="JOYSTICK" ? joyContainer : record?.group ?? positions[k];
            saved[k]=normalizeHudPoint(point,positions[k].radius,actionBounds);
          }
          const settings=this.scene.gameState.settings ??= {};
          settings.hudConfig={...settings.hudConfig,positions:saved};
          window.UTLW.save();
          this.scene.time.delayedCall(0, rebuild);
        }

      }
    );

    // 3. Toggle HUD Button (Right of center - Tela Livre)
    let hudVisible = this.scene.battleUI?.p1HudContainer?.visible ?? true;
    const toggleBtnObj = createTopBtn(
      topCenterX + btnSpacing,
      topBtnY,
      "👁 HUD",
      0x581c87,
      0xc084fc,
      "12px",
      () => {
        hudVisible = !hudVisible;
        toggleBtnObj.setActive(!hudVisible);
        toggleBtnObj.setLabel(hudVisible ? "👁 HUD" : "🚫 HUD");
        if (this.scene.battleUI) {
          if (this.scene.battleUI.p1HudContainer) this.scene.battleUI.p1HudContainer.setVisible(hudVisible);
          if (this.scene.battleUI.p2HudContainer) this.scene.battleUI.p2HudContainer.setVisible(hudVisible);
        }
      }
    );

    toggleBtnObj.setActive(!hudVisible);
    toggleBtnObj.setLabel(hudVisible ? "👁 HUD" : "🚫 HUD");

    // Below the health/Ki/posture bars so the hint never covers them
    this.editHudTextObj = this.scene.add.text(topCenterX, bounds.centerY - 70, "MODO DE EDIÇÃO DO HUD\nArraste os botões para reposicionar\nToque em HUD para salvar", {
        fontSize: "15px",
        color: "#fffc00",
        fontStyle: "bold",
        stroke: "#000",
        strokeThickness: 3.5,
        align: "center",
        fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif"
    }).setOrigin(0.5).setScrollFactor(0).setDepth(105).setVisible(false);

    // Same layer as the other touch controls: uiContainer cancels the battle camera zoom.
    // Outside it these buttons shrank toward the centre when the camera zoomed out,
    // overlapping each other with touch areas that no longer matched the drawing.
    const topControls = [pauseBtnObj.container, editBtnObj.container, toggleBtnObj.container, this.editHudTextObj];
    this.scene.battleUI?.uiContainer?.add(topControls);

    this.mobileControls.push(...topControls);
    this.resetTopTouchButtons = () => {
      pauseBtnObj.resetPress();
      editBtnObj.resetPress();
      toggleBtnObj.resetPress();
    };
    // Resize / Settings can recreate the touch controls with PauseScene asleep.
    this.syncTouchControlVisibility();
  }

  public destroy() {
    this.localP2Cleanup.splice(0).forEach(cleanup => cleanup());
    this.destroyMobile();
  }

  private destroyMobile() {
    this.resetTopTouchButtons = null;
    if (this.mobileCleanup.length) this.resetMobile();
    this.isEditingHUD=false;
    this.scene.trnBtnGroup=undefined;
    this.mobileCleanup.splice(0).forEach(cleanup => cleanup());
    if (this.mobileControls && this.mobileControls.length > 0) {
      this.mobileControls.forEach((ctrl) => {
        try {
          ctrl.destroy();
        } catch (e) {}
      });
      this.mobileControls = [];
    }
    if (this.editHudTextObj) {
      try {
        this.editHudTextObj.destroy();
      } catch (e) {}
      this.editHudTextObj = null;
    }
  }
}
