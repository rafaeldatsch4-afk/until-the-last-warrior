import Phaser from "phaser";
import { illustrationVariantKey } from "./FighterIllustrationVariant";

type Fighter = Phaser.GameObjects.Sprite | Phaser.GameObjects.Image;
type DrawArgs<R> = [R, Fighter, Phaser.Cameras.Scene2D.Camera, Phaser.GameObjects.Components.TransformMatrix?];
type Offset = readonly [x: number, y: number];

export type IllustrationAtlas = {
  variants: Record<string, string>;
  superVariants?: Record<string, string>;
  offsets?: Record<string, readonly number[]>;
  pageByFrame?: Record<string, number>;
  renderRatio?: 2 | 3 | 4;
  webSockets?: Record<string, readonly [number, number]>;
};

type Source = { atlas: string; image: string };
const ATLAS_ROOT = "../assets/fighter-illustration/";
const atlasFiles = import.meta.glob<string>("../assets/fighter-illustration/*.json", {
  eager: true, query: "?url", import: "default",
});
const atlasImages = import.meta.glob<string>(["../assets/fighter-illustration/*.webp", "../assets/fighter-illustration/*.png"], {
  eager: true, query: "?url", import: "default",
});
const RATIO = 4;

function source(form: string, page = 0): Source | undefined {
  const base = ATLAS_ROOT + form + "-hd" + (page ? "-page" + page : "");
  const atlas = atlasFiles[base + ".json"];
  const image = atlasImages[base + ".webp"] ?? atlasImages[base + ".png"];
  return atlas && image ? { atlas, image } : undefined;
}

const textureKey = (form: string, page = 0) => "fighter-illustration:" + form + (page ? ":page" + page : "");

/**
 * Only the selected fighters' forms are queued for the current battle.
 * Files never block the menu or change the simulation; original sprites
 * remain a fallback while loading or if the asset cannot be fetched.
 */
export function loadActiveFighterIllustrations(scene: Phaser.Scene, fighters: readonly string[]) {
  const keys = new Set<string>();
  for (const fighter of new Set(fighters)) {
    for (const suffix of ["", "_ssj", "_ui"]) {
      const form = fighter + suffix;
      for (let page = 0, asset = source(form); asset; asset = source(form, ++page)) {
        const key = textureKey(form, page);
        keys.add(key);
        if (!scene.textures.exists(key)) scene.load.atlas(key, asset.image, asset.atlas);
      }
    }
  }
  if (!keys.size) return;
  const ready = () => {
    for (const key of keys) {
      if (scene.textures.exists(key)) scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
  };
  scene.load.once(Phaser.Loader.Events.COMPLETE, ready);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.load.off(Phaser.Loader.Events.COMPLETE, ready);
    for (const key of keys) if (scene.textures.exists(key)) scene.textures.remove(key);
  });
  if (!scene.load.isLoading()) scene.load.start();
}

const wrapped = new WeakSet<Fighter>();
const poseOverrides = new WeakMap<Fighter, string>();
export function setFighterIllustrationPose(sprite: Fighter, pose?: string) {
  if (pose) poseOverrides.set(sprite, pose);
  else poseOverrides.delete(sprite);
}

export function getFighterIllustrationWebSocket(sprite: Fighter, pose: string) {
  const key = textureKey(logicalForm(sprite.texture.key));
  if (!sprite.scene.textures.exists(key)) return;
  const atlas = sprite.scene.textures.get(key).customData as Partial<IllustrationAtlas>;
  return atlas.webSockets?.[pose];
}

const motionPrefix = "fighter-motion:";
const logicalForm = (key: string) => key.startsWith(motionPrefix)
  ? key.slice(motionPrefix.length).replace(/:stride$/, "")
  : key;

/** Replaces only the rendering coordinates, restoring them even on a failed draw. */
export function drawFighterIllustration<T extends Fighter>(sprite: T, isSuperCast?: () => boolean): T {
  if (wrapped.has(sprite)) return sprite;
  // Only install the wrapper for current fighters with authored forms.
  if (!source(logicalForm(sprite.texture.key))) return sprite;
  wrapped.add(sprite);
  let renderedSuper = false;

  function substitute(src: Fighter, draw: () => void) {
    const original = src.frame;
    if (src.isCropped || original.realWidth !== 192 || original.realHeight !== 128) return draw();
    const key = src.texture.key;
    const motion = key.startsWith(motionPrefix);
    const form = logicalForm(key);
    const name = (motion ? "" : "classic-") + original.name;
    const textures = src.scene.textures;
    if (!textures.exists(textureKey(form))) return draw();
    const illustration = textures.get(textureKey(form));
    const variant = illustration.customData as Partial<IllustrationAtlas>;
    // Optional contextual illustration for distinct actions that share a
    // logical frame or combat socket. Phaser's AnimationFrame index starts at 1.
    const anim = "anims" in src ? src.anims : undefined;
    const clip = anim?.currentAnim?.key;
    const authored = anim?.currentFrame?.frame === original && clip?.startsWith(form + "_")
      ? clip.slice(form.length + 1) + ":" + anim.currentFrame.index + ":" + name
      : undefined;
    // Only swap the painted gesture while a known super cast is active.
    // Animation keys, duration, hit geometry and the existing flag stay untouched.
    if (!variant.superVariants || !clip || !/_cast(?:windup|release|recovery)$/.test(clip)) renderedSuper = false;
    else if (!clip.endsWith("_castrecovery")) renderedSuper = !!isSuperCast?.();
    // Keep the painted follow-through through recovery even if the game's
    // super flag cleared. No gameplay state is changed by this draw path.
    const poseOverride = poseOverrides.get(src);
    const poseFrame = poseOverride ? variant.variants?.[poseOverride] : undefined;
    const { key: selected, frame: frameName } = poseFrame
      ? { key: poseOverride!, frame: poseFrame }
      : illustrationVariantKey(variant, name, authored, renderedSuper);
    if (!frameName) return draw();
    const page = variant.pageByFrame?.[frameName] ?? 0;
    const pageTextureKey = textureKey(form, page);
    if (!textures.exists(pageTextureKey)) return draw();
    const artPage = textures.get(pageTextureKey);
    if (!artPage.has(frameName)) return draw();

    // Low-memory pages may rasterize at 2× or 3× without moving logical anchors.
    const ratio = variant.renderRatio === 2 || variant.renderRatio === 3 ? variant.renderRatio : RATIO;
    const delta = (variant.offsets?.[selected] ?? variant.offsets?.[name]) as Offset | undefined;
    const x = src.displayOriginX, y = src.displayOriginY;
    const sx = src.scaleX, sy = src.scaleY;
    src.frame = artPage.get(frameName);
    try {
      // The offsets are expressed in local, unflipped texture pixels.
      // Incorporate the flip here because Phaser mirrors displayOrigin math.
      src.setDisplayOrigin((x - (src.flipX ? -1 : 1) * (delta?.[0] ?? 0)) * ratio,
        (y - (src.flipY ? -1 : 1) * (delta?.[1] ?? 0)) * ratio);
      src.setScale(sx / ratio, sy / ratio);
      draw();
    } finally {
      src.frame = original;
      src.setDisplayOrigin(x, y);
      src.setScale(sx, sy);
    }
  }

  const target = sprite as T & {
    renderWebGL(...args: DrawArgs<Phaser.Renderer.WebGL.WebGLRenderer>): void;
    renderCanvas(...args: DrawArgs<Phaser.Renderer.Canvas.CanvasRenderer>): void;
  };
  const renderGL = target.renderWebGL;
  const render2D = target.renderCanvas;
  target.renderWebGL = function (...args) { substitute(args[1], () => renderGL.apply(this, args)); };
  target.renderCanvas = function (...args) { substitute(args[1], () => render2D.apply(this, args)); };
  return sprite;
}
