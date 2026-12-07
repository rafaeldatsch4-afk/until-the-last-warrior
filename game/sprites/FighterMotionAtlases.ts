/// <reference types="vite/client" />
import Phaser from 'phaser';
import type { AlternatingGait } from './AlternatingGait';
import { motionTextureKey, type MotionSocketMap } from './FighterMotionClips';

import { createAtlasWalkCycle, WALK_FRAME_COUNT, type FootContact } from './WalkCycle';

const originalImages = import.meta.glob<string>('../assets/fighter-motion/*.png', {
  eager: true, query: '?url', import: 'default',
});
const originalAtlases = import.meta.glob<MotionAtlas>('../assets/fighter-motion/*.json', {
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

export function registerFighterMotionSockets(scene: Pick<Phaser.Scene, 'textures'>) {
  for (const [path, atlas] of Object.entries(atlases)) {
    const fighter = path.slice(atlasRoot.length, -5);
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
