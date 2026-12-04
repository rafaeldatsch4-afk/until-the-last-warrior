import Phaser from "phaser";
import type BattleScene from "../scenes/BattleScene";
import { fillVignetteAlpha } from "./BattleVignette";
import { hasAlignedIntegerUpscale } from "./BattleCanvasSampling";

const VIGNETTE_TEXTURE = "battle:vignette";
const VIGNETTE_WIDTH = 128;
const VIGNETTE_HEIGHT = 72;

export class BattleCamera {
  scene: BattleScene;
  camera: Phaser.Cameras.Scene2D.Camera;
  private lastShakeTime: number = 0;
  private vignette?: Phaser.GameObjects.Image;

  constructor(scene: BattleScene) {
    this.scene = scene;
    this.camera = scene.cameras.main;
  }

  setupCamera(mapWidth: number) {
    this.camera.setBounds(-500, -500, mapWidth + 1000, 1500);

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

  updateZoomAndPan(playerX: number, enemyX: number) {
    let midX = (playerX + enemyX) / 2;
    let dist = Math.abs(playerX - enemyX);

    let targetZoom = 1.0;
    if (dist > 600) {
      targetZoom = 960 / (dist + 360);
    }
    targetZoom = Phaser.Math.Clamp(targetZoom, 0.6, 1.0);

    this.camera.setZoom(Phaser.Math.Linear(this.camera.zoom, targetZoom, 0.1));
    this.camera.centerOnX(
      Phaser.Math.Linear(this.camera.midPoint.x, midX, 0.1),
    );

    if (this.scene.battleUI?.uiContainer) {
      this.scene.battleUI.uiContainer.setScale(1 / this.camera.zoom);
      this.scene.battleUI.uiContainer.setPosition(
        (960 - 960 / this.camera.zoom) / 2,
        (540 - 540 / this.camera.zoom) / 2,
      );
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
    this.camera.setZoom(1);
    this.camera.centerOn(480, 270);
  }
}
