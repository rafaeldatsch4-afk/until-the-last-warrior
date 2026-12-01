/// <reference types="vite/client" />
import Phaser from 'phaser';
import { motionTextureKey, type MotionSocketMap } from './FighterMotionClips';

import { createWalkCycle, WALK_FRAME_COUNT, type FootContact } from './WalkCycle';

const images = import.meta.glob<string>('../assets/fighter-motion/*.png', {
  eager: true, query: '?url', import: 'default',
});
const atlases = import.meta.glob<MotionAtlas>('../assets/fighter-motion/*.json', {
  eager: true, import: 'default',
});

type MotionAtlas = { motions: MotionSocketMap; walk?: FootContact[] };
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
      Object.assign(texture, { motionSockets: atlas.motions });
      if (atlas.walk?.length === WALK_FRAME_COUNT) {
        Object.assign(texture, { walkCycle: createWalkCycle(atlas.walk, fighter === 'optimus_ssj') });
      }
    }
  }
}
