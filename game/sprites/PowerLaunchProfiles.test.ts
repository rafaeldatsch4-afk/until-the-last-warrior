import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import sharp from 'sharp';
import { INITIAL_CHARACTERS } from '../data';
import { getAttackSocket } from './CombatPoses';
import { powerLaunchClips } from './FighterMotionClips';
import { POWER_HAND_TRACKS, POWER_LAUNCH_PROFILES, POWER_RELEASE_FRAME } from './PowerLaunchProfiles';
import { animIdToSuffix, animKeyToId } from '../systems/AnimKeyMap';

test('each roster member has a finite preparation, carry, release and recovery', () => {
  for (const {key} of INITIAL_CHARACTERS) {
    assert.ok(key in POWER_LAUNCH_PROFILES, key);
    const clips = powerLaunchClips(key);
    assert.equal(clips.castrelease.frames.at(-1)?.[0], key === 'luffy' ? 'punch-3' : POWER_RELEASE_FRAME);
    for (const clip of Object.values(clips)) assert.ok(!clip.repeat && !clip.yoyo);
    const preEmission = [...clips.castwindup.frames, ...clips.castrelease.frames.slice(0,-1)];
    const expected = preEmission.reduce((total,[,duration]) => total + duration + 1000 / 60, 0);
    assert.ok(key === 'goku' ? expected >= 420 && expected <= 550 : expected >= 215 && expected <= 338,key+': '+expected);
    for (const phase of Object.keys(clips)) assert.equal(animIdToSuffix(animKeyToId(key+'_'+phase)),phase);
  }
});

test('each atlas has nine launch drawings and mirrored per-cel sockets', async () => {
  const path = new URL('../assets/fighter-motion-generated/', import.meta.url);
  for (const file of readdirSync(path).filter(file=>file.endsWith('.json'))) {
    const fighter = file.slice(0,-5);
    const atlas = JSON.parse(readFileSync(new URL(file,path),'utf8'));
    assert.ok(fighter in POWER_HAND_TRACKS, fighter);
    const image = sharp(readFileSync(new URL(atlas.meta.image,path)));
    const meta = await image.metadata();
    assert.ok(meta.height! <= 2048 && meta.width! <= 2048, fighter);
    for(let i=0;i<9;i++){
      const frame=atlas.frames['launch-'+i];
      assert.equal(frame.sourceSize.h,128);
      assert.equal(frame.sourceSize.w,192);
      const point=atlas.motions.frames['launch-'+i];
      assert.ok(point[0]>=0 && point[0]<192 && point[1]>=0 && point[1]<128, fighter);
      const sprite={x:200,y:100,width:192,height:128,originX:.5,originY:.5,scaleX:3,scaleY:3,
        flipX:false,flipY:false,rotation:0,texture:{key:'fighter-motion:'+fighter,motionSockets:atlas.motions},
        frame:{name:'launch-'+i}};
      const direct=getAttackSocket(sprite), mirrored=getAttackSocket({...sprite,flipX:true});
      assert.equal(direct.x+mirrored.x,400);
      assert.equal(direct.y,mirrored.y);
    }
    if(fighter.startsWith('goku')){
      const track=atlas.motions.frames;
      assert.ok(track['launch-2'][0]<86 && track['launch-5'][0]>=110, fighter);
      assert.ok(track['launch-3'][0]>track['launch-2'][0], fighter);
      assert.deepEqual(track['launch-4'], track['launch-3'], fighter);
      assert.ok(track['launch-5'][0]>track['launch-4'][0], fighter);
    }
  }
});
