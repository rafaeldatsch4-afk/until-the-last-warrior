import { fitArenaView, type ArenaView, type SpiritBombEnvelope } from "./ArenaPlacement";
import { arenaFighterEnvelope } from "./FighterFootprint";
import Phaser from "phaser";
import type BattleScene from "../scenes/BattleScene";
import { fillVignetteAlpha } from "./BattleVignette";
import { hasAlignedIntegerUpscale } from "./BattleCanvasSampling";
import { isAerialSuspended, isAirborneState } from "../systems/AerialCombat";

const VIGNETTE_TEXTURE = "battle:vignette";
const VIGNETTE_WIDTH = 128;
const VIGNETTE_HEIGHT = 72;

export class BattleCamera {
  scene: BattleScene;
  camera: Phaser.Cameras.Scene2D.Camera;
  private lastShakeTime: number = 0;
  private framing?: ArenaView;
  private cinematicFocus?: { x: number; y: number; zoom: number };
  private readonly spiritBombs = new Map<Phaser.GameObjects.Image, () => number>();
  private vignette?: Phaser.GameObjects.Image;

  constructor(scene: BattleScene) {
    this.scene = scene;
    this.camera = scene.cameras.main;
  }

  setCinematicFocus(focus: { x: number; y: number; zoom: number } | null) {
    if (!focus) {
      this.cinematicFocus = undefined;
      return;
    }
    this.cinematicFocus = {
      x: focus.x,
      y: focus.y,
      zoom: Math.max(1, Math.min(1.15, focus.zoom)),
    };
  }

  setupCamera(mapWidth: number) {
    this.camera.setBounds(-2000, -1500, mapWidth + 4000, 3500);

    if (this.scene.gameState?.settings?.lowPerformanceMode) return;
    this.preserveCanvasSamples();
    if (this.scene.game.renderer.type !== Phaser.WEBGL) return;

    // Blend a small alpha texture over the scenery before drawing fighters
    // and HUD. A camera post-pipeline samples the entire battle again.
    const textures = this.scene.textures;
    if (!textures.exists(VIGNETTE_TEXTURE)) {
      const texture = textures.createCanvas(VIGNETTE_TEXTURE, VIGNETTE_WIDTH, VIGNETTE_HEIGHT);
      if (!texture) return;
      const ctx = texture.getContext();
      const image = ctx.createImageData(VIGNETTE_WIDTH, VIGNETTE_HEIGHT);
      fillVignetteAlpha(image.data, VIGNETTE_WIDTH, VIGNETTE_HEIGHT);
      ctx.putImageData(image, 0, 0);
      texture.refresh();
      texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
    this.vignette = this.scene.add.image(0, 0, VIGNETTE_TEXTURE).setScrollFactor(0).setDepth(-7);
    this.scene.events.on(Phaser.Scenes.Events.PRE_RENDER, this.fitVignette, this);
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scene.events.off(Phaser.Scenes.Events.PRE_RENDER, this.fitVignette, this);
      this.vignette = undefined;
      this.cinematicFocus = undefined;
    });
    this.fitVignette();
  }

  private fitVignette() {
    const { width, height, zoomX, zoomY } = this.camera;
    this.vignette?.setPosition(width / 2, height / 2).setDisplaySize(width / zoomX, height / zoomY);
  }

  private preserveCanvasSamples() {
    const { canvas } = this.scene.game;
    const previous = canvas.style.imageRendering;
    const update = () => {
      const bounds = canvas.getBoundingClientRect();
      const aligned = hasAlignedIntegerUpscale(canvas.width, canvas.height, bounds, window.devicePixelRatio);
      // Fractional sampling still needs interpolation for evenly spaced HUD
      // strokes. At an aligned integer scale every rendered pixel can be kept.
      canvas.style.imageRendering = aligned ? "pixelated" : previous;
    };
    this.scene.scale.on(Phaser.Scale.Events.RESIZE, update);
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scene.scale.off(Phaser.Scale.Events.RESIZE, update);
      canvas.style.imageRendering = previous;
    });
    update();
  }

  trackSpiritBomb(orb: Phaser.GameObjects.Image, upcomingRise: () => number) {
    this.spiritBombs.set(orb, upcomingRise);
    return () => { this.spiritBombs.delete(orb); };
  }

  private spiritBombBounds(): SpiritBombEnvelope | undefined {
    if (!this.spiritBombs.size) return;
    const bounds = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity, rise: 0 };
    let anticipatedTop = Infinity;
    for (const [orb, upcomingRise] of this.spiritBombs) {
      bounds.left = Math.min(bounds.left, orb.x - orb.displayWidth / 2);
      bounds.right = Math.max(bounds.right, orb.x + orb.displayWidth / 2);
      bounds.top = Math.min(bounds.top, orb.y - orb.displayHeight / 2);
      bounds.bottom = Math.max(bounds.bottom, orb.y + orb.displayHeight / 2);
      anticipatedTop = Math.min(anticipatedTop, orb.y - orb.displayHeight / 2 - upcomingRise());
    }
    bounds.rise = bounds.top - anticipatedTop;
    return bounds;
  }

  followFighters(player:Phaser.GameObjects.Sprite,enemy:Phaser.GameObjects.Sprite,floor:number,delta:number) {
    const {camera,scene}=this;
    const {displaySize,parentSize}=scene.scale;
    // Phaser ENVELOP crops one axis in ultrawide and 4:3 containers.
    const fraction=(parent:number,display:number)=>parent>0&&display>0?Math.min(1,parent/display):1;
    const width=camera.width*fraction(parentSize.width,displaySize.width);
    const height=camera.height*fraction(parentSize.height,displaySize.height);
    const initial=this.framing??{x:(player.x+enemy.x)/2,y:camera.height/2,zoom:1};
    const aerialFocus =
      isAerialSuspended(scene.p1Aerial) ||
      isAerialSuspended(scene.p2Aerial) ||
      (isAirborneState(scene.p1Aerial) && player.y < scene.p1StartPos.y - 110) ||
      (isAirborneState(scene.p2Aerial) && enemy.y < scene.p2StartPos.y - 110);
    let view=fitArenaView(arenaFighterEnvelope(player),arenaFighterEnvelope(enemy),floor,width,height,initial,delta,
      !!scene.battleInput?.mobileControls.length,this.spiritBombBounds(),aerialFocus);
    if (this.cinematicFocus) {
      const k = 1 - Math.exp(-Math.max(0, delta) / 95);
      const zoom = view.zoom + (this.cinematicFocus.zoom - view.zoom) * k;
      // Keep both fighters safely framed while gently closing in on the eye-to-eye stare
      const x = view.x + (this.cinematicFocus.x - view.x) * k;
      const y = view.y + (this.cinematicFocus.y - view.y) * k;
      view = { x, y, zoom };
    }
    this.framing=view;
    camera.setZoom(view.zoom).centerOn(view.x,view.y);
    scene.battleEnvironment?.fitToCamera(camera,floor);
    if(scene.battleUI?.uiContainer){
      scene.battleUI.uiContainer.setScale(1/view.zoom).setPosition(
        (camera.width-camera.width/view.zoom)/2,(camera.height-camera.height/view.zoom)/2);
    }
  }

  shake(duration: number = 200, intensity: number = 0.05) {
    const isPotato = this.scene.gameState?.settings?.lowPerformanceMode;

    // Determine shake intensity tier for synchronized audio feedback
    let intensityTier: "light" | "medium" | "heavy" | "super" = "medium";
    if (intensity >= 0.08 || duration >= 600) {
      intensityTier = "super";
    } else if (intensity >= 0.035 || duration >= 350) {
      intensityTier = "heavy";
    } else if (intensity <= 0.015 && duration <= 150) {
      intensityTier = "light";
    }

    if (this.scene.soundManager) {
      this.scene.soundManager.playShakeScreenAudio(intensityTier, duration);
    }

    if (isPotato) {
      const now = this.scene.time?.now || Date.now();
      // Throttle micro-shakes to prevent rendering frame-time spikes on low-end devices
      if (now - this.lastShakeTime < 75) return;
      this.lastShakeTime = now;

      // Deliver a punchy, short micro-shake that preserves impact feel
      const balancedDuration = Math.min(Math.round(duration * 0.45), 140);
      const balancedIntensity = Math.min(intensity * 0.4, 0.015);
      this.camera.shake(balancedDuration, balancedIntensity);
      return;
    }
    this.camera.shake(duration, intensity);
  }

  flash(
    duration: number = 100,
    r: number = 255,
    g: number = 255,
    b: number = 255,
    force: boolean = false,
  ) {
    // Keep flash punchy and brief (capped at 220ms) to avoid blocking gameplay or getting stuck
    const safeDuration = Math.min(duration, 220);
    const isPotato = this.scene.gameState?.settings?.lowPerformanceMode;
    const finalDuration = isPotato ? Math.min(safeDuration * 0.6, 100) : safeDuration;

    try {
      this.camera.flash(finalDuration, r, g, b, force);
    } catch (e) {
      console.warn("Camera flash error:", e);
    }

    // Safety watchdog: ensure flashEffect is guaranteed to reset and never stay frozen on screen
    if (this.scene.time) {
      this.scene.time.delayedCall(finalDuration + 60, () => {
        try {
          const flashEffect = (this.camera as any).flashEffect;
          if (flashEffect && flashEffect.isRunning) {
            flashEffect.reset();
          }
        } catch (e) {}
      });
    }
  }

  reset() {
    this.framing=undefined;
    this.cinematicFocus=undefined;
    this.camera.setZoom(1);
    this.camera.centerOn(480, 270);
  }
}
