/// <reference types="vite/client" />
import Phaser from 'phaser';
import type { AlternatingGait } from './AlternatingGait';
import { motionTextureKey, setDiskMotionAtlasChecker, type MotionSocketMap } from './FighterMotionClips';

import { createAtlasWalkCycle, WALK_FRAME_COUNT, type FootContact } from './WalkCycle';
import { registerFighterAnimations } from './FighterAnimations';

const originalImages = import.meta.glob<string>('../assets/fighter-motion/luffy*.png', {
  eager: true, query: '?url', import: 'default',
});
const originalAtlases = import.meta.glob<MotionAtlas>('../assets/fighter-motion/luffy*.json', {
  eager: true, import: 'default',
});
const generatedImages = import.meta.glob<string>('../assets/fighter-motion-generated/*.png', {
  eager: true, query: '?url', import: 'default',
});
const generatedAtlases = import.meta.glob<MotionAtlas>('../assets/fighter-motion-generated/*.json', {
  eager: true, import: 'default',
});
const images = { ...originalImages, ...Object.fromEntries(Object.entries(generatedImages)
  .map(([path, url]) => [path.replace('fighter-motion-generated/', 'fighter-motion/'), url])) };
const atlases = { ...originalAtlases, ...Object.fromEntries(Object.entries(generatedAtlases)
  .map(([path, atlas]) => [path.replace('fighter-motion-generated/', 'fighter-motion/'), atlas])) };

type MotionAtlas = { motions: MotionSocketMap; walk?: FootContact[]; smoothWalk?: boolean; contactGait?: AlternatingGait };
const atlasRoot = '../assets/fighter-motion/';
const MAX_CACHED_MOTION_FORMS = 12;
const MOTION_LOAD_TIMEOUT_MS = 10_000;
const recentMotionForms: string[] = [];
const pendingImages = new Map<string, Promise<HTMLImageElement | null>>();

// The selection scene can shut down during a download. Both scenes can await
// the same image, but only a live scene may register it with Phaser.
function loadMotionImage(url: string): Promise<HTMLImageElement | null> {
  const pending = pendingImages.get(url);
  if (pending) return pending;

  const attempt = () => new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    const timeout = window.setTimeout(() => {
      image.removeAttribute('src');
      resolve(null);
    }, MOTION_LOAD_TIMEOUT_MS);
    image.onload = () => {
      window.clearTimeout(timeout);
      resolve(image);
    };
    image.onerror = () => {
      window.clearTimeout(timeout);
      resolve(null);
    };
    image.src = url;
  });

  const request = attempt().then(async (first) => {
    if (first) return first;
    await new Promise((r) => window.setTimeout(r, 500));
    return attempt();
  }).finally(() => pendingImages.delete(url));
  pendingImages.set(url, request);
  return request;
}

export function hasFighterMotionAtlas(fighter: string): boolean {
  return Boolean(atlases[atlasRoot + fighter + '.json']);
}

setDiskMotionAtlasChecker(hasFighterMotionAtlas);

export function preloadFighterMotionAtlases(scene: Pick<Phaser.Scene, 'textures' | 'load'>) {
  for (const [path, url] of Object.entries(images)) {
    const fighter = path.slice(atlasRoot.length, -4);
    const key = motionTextureKey(fighter);
    const atlas = atlases[atlasRoot + fighter + '.json'];
    if (atlas && !scene.textures.exists(key)) {
      scene.load.atlas(key, url, atlas);
    }
  }
}

export function registerFighterMotionSocketsFor(
  scene: Pick<Phaser.Scene, 'textures'>,
  forms?: readonly string[],
) {
  const targets = forms ?? Object.keys(atlases).map(path => path.slice(atlasRoot.length, -5));
  for (const fighter of targets) {
    const atlas = atlases[atlasRoot + fighter + '.json'];
    if (!atlas) continue;
    const key = motionTextureKey(fighter);
    if (scene.textures.exists(key)) {
      const texture = scene.textures.get(key);
      texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      Object.assign(texture, { motionSockets: atlas.motions, contactGait: atlas.contactGait });
      if (atlas.walk?.length === WALK_FRAME_COUNT) {
        Object.assign(texture, { walkCycle: createAtlasWalkCycle(fighter, atlas.walk, true) });
      }
    }
  }
}

export function registerFighterMotionSockets(scene: Pick<Phaser.Scene, 'textures'>) {
  registerFighterMotionSocketsFor(scene);
}

function formToBaseKey(form: string): string {
  return form.replace(/_(ssj|ui)$/, '');
}

/**
 * Loads only the active fighters' HD motion atlases on demand instead of
 * downloading/uploading all ~50 sheets (~215 MB GPU VRAM) at boot.
 * Calls `onReady` synchronously when already cached.
 */
export function loadActiveFighterMotionAtlases(
  scene: Phaser.Scene,
  baseKeys: readonly string[],
  onReady?: () => void,
  options?: { allowEvict?: boolean },
): void {
  const expanded = new Set<string>();
  for (const raw of baseKeys) {
    if (!raw) continue;
    expanded.add(raw);
    if (raw === 'gohan') expanded.add('goku');
  }
  if (expanded.size === 0) {
    onReady?.();
    return;
  }

  const activeFormsSet = new Set<string>();
  for (const baseKey of expanded) {
    for (const suffix of ['', '_ssj', '_ui']) {
      const form = baseKey + suffix;
      if (images[atlasRoot + form + '.png'] && atlases[atlasRoot + form + '.json']) {
        activeFormsSet.add(form);
      }
    }
  }
  const activeForms = [...activeFormsSet];
  const expandedBaseKeys = [...expanded];

  // Update LRU cache order and optionally evict oldest inactive sheets past cap.
  for (const form of activeForms) {
    const idx = recentMotionForms.indexOf(form);
    if (idx !== -1) recentMotionForms.splice(idx, 1);
    recentMotionForms.push(form);
  }
  if (options?.allowEvict !== false) {
    const evictedBases = new Set<string>();
    let guard = recentMotionForms.length;
    while (recentMotionForms.length > MAX_CACHED_MOTION_FORMS && guard-- > 0) {
      const candidate = recentMotionForms.shift()!;
      if (activeFormsSet.has(candidate)) {
        recentMotionForms.push(candidate);
        continue;
      }
      const mk = motionTextureKey(candidate);
      if (scene.textures.exists(mk)) {
        scene.textures.remove(mk);
        evictedBases.add(formToBaseKey(candidate));
      }
    }
    for (const eb of evictedBases) {
      if (!expanded.has(eb)) {
        registerFighterAnimations(scene, eb);
      }
    }
  }

  const finalize = () => {
    registerFighterMotionSocketsFor(scene, activeForms);
    for (const bk of expandedBaseKeys) {
      registerFighterAnimations(scene, bk);
    }
    if (scene.scene?.isActive()) {
      onReady?.();
    }
  };

  const missing = activeForms.filter(form => !scene.textures.exists(motionTextureKey(form)));
  if (!missing.length) {
    finalize();
    return;
  }

  let stopped = false;
  const onShutdown = () => { stopped = true; };
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, onShutdown);
  const downloads = missing.map(async form => {
    const key = motionTextureKey(form);
    const image = await loadMotionImage(images[atlasRoot + form + '.png']);
    if (stopped || !image || scene.textures.exists(key)) return;
    scene.textures.addAtlas(key, image, atlases[atlasRoot + form + '.json']);
  });
  void Promise.all(downloads).then(() => {
    if (stopped) return;
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, onShutdown);
    finalize();
  });
}
