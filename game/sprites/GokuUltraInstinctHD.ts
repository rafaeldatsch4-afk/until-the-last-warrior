import Phaser from "phaser";
import atlas from "../assets/goku-ui-hd/atlas.json";
import sheet from "../assets/goku-ui-hd/atlas.png?url";

const HD_KEY = "goku-ui-hd-illustration";
const RATIO = 4;
const variants: Readonly<Record<string, string>> = atlas.variants;
const dodgeCel = new WeakMap<Fighter, string>();
const entryAt = new WeakMap<Fighter, number>();
const entrySpan = [104, 208, 334, 448] as const;

export function playGokuUltraInstinctEntry(sprite: Phaser.GameObjects.Sprite, holdMs = 0) {
  entryAt.set(sprite, sprite.scene.time.now + holdMs);
}

function getEntryCel(src: Fighter) {
  const start = entryAt.get(src);
  if (start === undefined) return;
  const elapsed = src.scene.time.now - start;
  const pose = entrySpan.findIndex(through => elapsed < through);
  // Movement or a hit can always replace the cosmetic entrance.
  if (pose < 0 || !("anims" in src) || src.anims.currentAnim?.key !== "goku_ui_idle") {
    entryAt.delete(src);
    return;
  }
  return "hd-entry-" + pose;
}

export function setGokuUltraInstinctDodgeCel(sprite: Fighter, cel?: string) {
  if (cel) dodgeCel.set(sprite, cel);
  else dodgeCel.delete(sprite);
}

export function preloadGokuUltraInstinctHD(scene: Pick<Phaser.Scene, "textures" | "load">) {
  if (!scene.textures.exists(HD_KEY)) scene.load.atlas(HD_KEY, sheet, atlas);
}

export function registerGokuUltraInstinctHD(scene: Pick<Phaser.Scene, "textures">) {
  if (scene.textures.exists(HD_KEY)) scene.textures.get(HD_KEY).setFilter(Phaser.Textures.FilterMode.LINEAR);
}

type Fighter = Phaser.GameObjects.Sprite | Phaser.GameObjects.Image;
type RenderArgs<R> = [R, Fighter, Phaser.Cameras.Scene2D.Camera, Phaser.GameObjects.Components.TransformMatrix?];

/**
 * Swap only the draw call: the logical 192 × 128 frame stays authoritative
 * for animation/network names, foot planting, sockets, physics and camera.
 */
export function drawGokuUltraInstinctHD<T extends Fighter>(sprite: T): T {
  function useIllustration(src: Fighter, render: () => void) {
    const key = src.texture.key;
    if (key !== "fighter-motion:goku_ui" && key !== "goku_ui") return render();
    const name = key === "goku_ui" ? "classic-" + src.frame.name : String(src.frame.name);
    const cut = dodgeCel.get(src) ?? getEntryCel(src);
    const cell = (cut ? variants[cut] : undefined) ?? variants[name];
    const textures = src.scene.textures;
    if (!cell || !textures.exists(HD_KEY) || src.isCropped) return render();
    const texture = textures.get(HD_KEY);
    if (!texture.has(cell)) return render();
    const frame = src.frame;
    const ox = src.displayOriginX, oy = src.displayOriginY;
    const sx = src.scaleX, sy = src.scaleY;
    // No change to the texture/animation state or game object's position.
    src.frame = texture.get(cell);
    try {
      src.setDisplayOrigin(ox * RATIO, oy * RATIO);
      src.setScale(sx / RATIO, sy / RATIO);
      render();
    } finally {
      src.frame = frame;
      src.setDisplayOrigin(ox, oy);
      src.setScale(sx, sy);
    }
  }

  const art = sprite as T & {
    renderWebGL(...args: RenderArgs<Phaser.Renderer.WebGL.WebGLRenderer>): void;
    renderCanvas(...args: RenderArgs<Phaser.Renderer.Canvas.CanvasRenderer>): void;
  };
  const webgl = art.renderWebGL;
  const canvas = art.renderCanvas;
  art.renderWebGL = function (...args) { useIllustration(args[1], () => webgl.apply(this, args)); };
  art.renderCanvas = function (...args) { useIllustration(args[1], () => canvas.apply(this, args)); };
  return sprite;
}
