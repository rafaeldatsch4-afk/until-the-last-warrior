import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import sharp from 'sharp';
import { WALK_FRAME_COUNT, measureFootContact, createAtlasWalkCycle, advanceWalkCycle } from './WalkCycle';
import guardianHands from './guardian-hands.json';
import { getAttackSocket } from './CombatPoses';
import { FIGHTER_AUXILIARY_CLIPS, FIGHTER_GENKI_CLIPS, FIGHTER_MOTION_CLIPS, fighterMotionClip } from './FighterMotionClips';
import { registerFighterAnimations } from './FighterAnimations';
import { animIdToSuffix, animKeyToId } from '../systems/AnimKeyMap';

const assetDir = new URL('../assets/fighter-motion/', import.meta.url);
const atlasFiles = readdirSync(assetDir).filter(file => file.endsWith('.json'));
const allFrames = [...new Set(Object.values(FIGHTER_MOTION_CLIPS).flatMap(clip => clip.frames.map(([frame]) => frame)))];

test('every new atlas contains all configured frames on the same logical 192 by 128 canvas', async () => {
  assert.ok(atlasFiles.length > 0);
  await Promise.all(atlasFiles.map(async file => {
    const atlas = JSON.parse(readFileSync(new URL(file, assetDir), 'utf8'));
    const png = new URL(atlas.meta.image, assetDir);
    const { width, height, hasAlpha } = await sharp(readFileSync(png)).metadata();
    assert.ok(hasAlpha);
    assert.equal(atlas.walk.length, WALK_FRAME_COUNT);
    assert.ok(atlas.walk.every(([back, front, ground]: number[]) =>
      back > 0 && back <= front && front < 192 && ground >= 100 && ground < 128));
    const extra = /^goku(?:_ssj|_ui)?\.json$/.test(file)
      ? Object.values(FIGHTER_GENKI_CLIPS).flatMap(clip => clip.frames.map(([frame]) => frame))
      : [];
    for (const key of [...allFrames, ...extra]) {
      const { frame, sourceSize, spriteSourceSize } = atlas.frames[key];
      assert.deepEqual(sourceSize, { w: 192, h: 128 });
      assert.equal(frame.w, spriteSourceSize.w);
      assert.equal(frame.h, spriteSourceSize.h);
      assert.ok(frame.x >= 0 && frame.x + frame.w <= width! && frame.y >= 0 && frame.y + frame.h <= height!);
    }
  }));
});

test('remastered attacks are finite and movement and sustained charge repeat', () => {
  const atlas = JSON.parse(readFileSync(new URL('cyberninja.json', assetDir), 'utf8'));
  const textures = new Map([
    ['cyberninja', { key: 'cyberninja', has: (frame: string) => /^\d+$/.test(frame) }],
    ['fighter-motion:cyberninja', { key: 'fighter-motion:cyberninja', has: (frame: string) => frame in atlas.frames }],
  ]);
  const animations = new Map<string, Phaser.Types.Animations.Animation>();
  registerFighterAnimations({
    textures: { exists: (key: string) => textures.has(key), get: (key: string) => textures.get(key) },
    anims: {
      exists: (key: string) => animations.has(key),
      remove: (key: string) => animations.delete(key),
      create: (animation: Phaser.Types.Animations.Animation) => animations.set(animation.key!, animation),
    },
  } as unknown as Parameters<typeof registerFighterAnimations>[0], 'cyberninja');
  for (const action of ['walk', 'punch', 'kick', 'charge']) {
    const animation = animations.get('cyberninja_' + action)!;
    assert.equal(animation.frames?.length, action === 'walk' ? WALK_FRAME_COUNT : 6);
    assert.equal(animation.repeat, action === 'walk' || action === 'charge' ? -1 : 0);
  }
  assert.equal(animations.get('cyberninja_special')!.repeat, 0);
  assert.equal(animations.get('cyberninja_castrecovery')!.frames?.length, 2);
});

test('the special socket moves from the windup to the release and mirrors with the fighter', () => {
  const texture = { key: 'fighter-motion:cyberninja', motionSockets: {
    punch: [119, 81], windup: [91, 93], special: [122, 84],
  } } as const;
  const sprite = {
    x: 100, y: 100, width: 192, height: 128, originX: 0.5, originY: 0.5,
    scaleX: 2, scaleY: 2, flipX: false, flipY: false, rotation: 0, texture,
  };
  assert.deepEqual(getAttackSocket({ ...sprite, frame: { name: 'special-1' } }), { x: 90, y: 158 });
  assert.deepEqual(getAttackSocket({ ...sprite, frame: { name: 'special-3' } }), { x: 152, y: 140 });
  assert.deepEqual(getAttackSocket({ ...sprite, flipX: true, frame: { name: 'special-3' } }), { x: 48, y: 140 });
});

test('KI has a finite entry and exit, while the sustained loop never returns to preparation', () => {
  const { chargestart, charge, chargerecovery } = FIGHTER_MOTION_CLIPS;
  assert.deepEqual(chargestart.frames.map(([frame]) => frame), ['charge-0', 'charge-1']);
  assert.equal(chargestart.repeat ?? 0, 0);
  assert.equal(charge.repeat, -1);
  assert.ok(!charge.yoyo);
  assert.ok(charge.frames.every(([frame]) => Number(frame.split('-')[1]) >= 2));
  assert.equal(chargerecovery.repeat ?? 0, 0);
  for (let index = 0; index <= 5; index++) {
    assert.equal(chargerecovery.frames[5 - index][0], 'charge-' + index);
  }
  assert.equal(chargerecovery.frames.at(-1)![0], 'charge-0');
});

test('KI phase IDs are appended without changing existing online animation IDs', () => {
  assert.equal(animKeyToId('goku_charge'), 9);
  assert.equal(animKeyToId('goku_genkirelease'), 17);
  assert.equal(animKeyToId('goku_ssj_chargestart'), 18);
  assert.equal(animKeyToId('goku_ui_chargerecovery'), 19);
  assert.equal(animIdToSuffix(18), 'chargestart');
  assert.equal(animIdToSuffix(19), 'chargerecovery');
});

test('fighter-specific strikes preserve preparation and total duration while varying impact', () => {
  for (const action of ['punch', 'kick', 'attack']) {
    const original = FIGHTER_MOTION_CLIPS[action];
    const sum = (frames: typeof original.frames) => frames.reduce((n, [, duration]) => n + duration, 0);
    const heavy = fighterMotionClip('madara_ssj', action, original);
    const agile = fighterMotionClip('naruto', action, original);
    for (const clip of [heavy, agile]) {
      assert.equal(sum(clip.frames), sum(original.frames));
      assert.deepEqual(clip.frames.slice(0, 3), original.frames.slice(0, 3));
      assert.ok(clip.frames.every(([, ms]) => ms > 0));
      assert.deepEqual(clip.frames.map(([name]) => name), original.frames.map(([name]) => name));
    }
    assert.ok(heavy.frames[3][1] > agile.frames[3][1]);
  }
});

test('individual frame sockets override shared action anchors and mirror exactly', () => {
  const atlas = JSON.parse(readFileSync(new URL('goku.json', assetDir), 'utf8'));
  const texture = { key: 'fighter-motion:goku', motionSockets: atlas.motions };
  const sprite = {
    x: 100, y: 100, width: 192, height: 128, originX: .5, originY: .5,
    scaleX: 2, scaleY: 2, flipX: false, flipY: false, rotation: 0, texture,
  };
  const first = getAttackSocket({ ...sprite, frame: { name: 'punch-0' } });
  const impact = getAttackSocket({ ...sprite, frame: { name: 'punch-3' } });
  const mirror = getAttackSocket({ ...sprite, flipX: true, frame: { name: 'punch-3' } });
  assert.notDeepEqual(first, impact);
  assert.equal(impact.x + mirror.x, 200);
  assert.equal(impact.y, mirror.y);
  for (const file of ['goku.json', 'gojo.json', 'vegeta_ui.json']) {
    const data = JSON.parse(readFileSync(new URL(file, assetDir), 'utf8'));
    for (const [name, point] of Object.entries(data.motions.frames) as [string, number[]][]) {
      assert.ok(data.frames[name], file + ': ' + name);
      assert.ok(point.length === 2 && point[0] >= 0 && point[0] < 192 && point[1] >= 0 && point[1] < 128);
    }
  }
});

test('airborne and impact clips terminate; new online IDs are appended', () => {
  for (const action of ['jump', 'fall', 'land', 'hit', 'dash']) {
    const clip = FIGHTER_AUXILIARY_CLIPS[action];
    assert.equal(clip.repeat ?? 0, 0);
    assert.ok(clip.frames.every(([, duration]) => duration > 0));
  }
  assert.equal(FIGHTER_AUXILIARY_CLIPS.idle.repeat, -1);
  assert.equal(animKeyToId('goku_fall'), 20);
  assert.equal(animKeyToId('goku_land'), 21);
  assert.equal(animIdToSuffix(21), 'land');
});

test('generated auxiliary atlases include every new phase without changing source frame geometry', async () => {
  const generated = new URL('../assets/fighter-motion-generated/', import.meta.url);
  const keys = [...new Set(Object.values(FIGHTER_AUXILIARY_CLIPS).flatMap(clip => clip.frames.map(([frame]) => frame)))];
  for (const file of atlasFiles) {
    const original = JSON.parse(readFileSync(new URL(file, assetDir), 'utf8'));
    const runtime = /^luffy(?:_ssj|_ui)?\.json$/.test(file) ? assetDir : generated;
    const atlas = JSON.parse(readFileSync(new URL(file, runtime), 'utf8'));
    const png = readFileSync(new URL(atlas.meta.image, runtime));
    const { width, height, hasAlpha } = await sharp(png).metadata();
    assert.ok(hasAlpha && width! <= 2048 && height! <= 2048, file + ': texture size');
    const refined = new Set<string>(atlas.walkRefinement?.frames ?? []);
    const launchKeys = Object.keys(atlas.motions.frames).filter(key => key.startsWith('launch-'));
    assert.equal(launchKeys.length, 9, file);
    for (const key of launchKeys) assert.ok(atlas.frames[key], file + ': ' + key);
    const originalAnchors = { ...atlas.motions };
    if (original.motions.frames) originalAnchors.frames = Object.fromEntries(
      Object.entries(atlas.motions.frames).filter(([key]) => original.motions.frames[key] || !/^(launch-|spirit-|goku-punch-)/.test(key)));
    else delete originalAnchors.frames;
    assert.deepEqual(originalAnchors, original.motions);
    const approved = ['madara_ssj','jotaro_ssj','leonardo','vegeta_ui','gojo','itachi_ssj','goku'].includes(file.slice(0,-5));
    if (atlas.walkRefinement) {
      assert.ok(approved && atlas.walkRefinement.after <= atlas.walkRefinement.before);
    }
    for (const [key, frame] of Object.entries(original.frames)) {
      if (!refined.has(key)) {
        assert.deepEqual(atlas.frames[key], frame, file + ': source frame changed: ' + key);
        if (key.startsWith('walk-')) {
          const i = Number(key.slice(5));
          assert.deepEqual(atlas.walk[i], original.walk[i]);
        }
        continue;
      }
      assert.ok(approved && /^walk-\d+$/.test(key));
      const i = Number(key.slice(5));
      const { frame:r, spriteSourceSize:t } = atlas.frames[key];
      const pixels = await sharp(png).extract({left:r.x,top:r.y,width:r.w,height:r.h})
        .ensureAlpha().extend({left:t.x,top:t.y,right:192-t.x-r.w,bottom:128-t.y-r.h,background:{r:0,g:0,b:0,alpha:0}})
        .raw().toBuffer();
      assert.deepEqual(measureFootContact(pixels,192,128), atlas.walk[i]);
      assert.equal(atlas.walk[i][2], original.walk[i][2]);
      const maxBootShift = atlas.smoothWalk ? 13 : 4;
      assert.ok(Math.abs(atlas.walk[i][0]-original.walk[i][0]) <= maxBootShift);
      assert.ok(Math.abs(atlas.walk[i][1]-original.walk[i][1]) <= maxBootShift);
    }
    const cycle = createAtlasWalkCycle(file.slice(0,-5), atlas.walk, atlas.smoothWalk);
    const [first,second] = cycle.strides;
    let prev = advanceWalkCycle(cycle,0,0);
    let squared = 0, samples = 0;
    for (let d=.02;d<first+second;d+=.02) {
      const q = advanceWalkCycle(cycle,0,d);
      const step = cycle.steps[d >= first ? 1 : 0];
      const support = step.supports[q.index - (d >= first ? cycle.steps[0].centers.length : 0)];
      squared += (support + d - (d >= first ? first : 0) + q.correction - step.plant) ** 2;
      samples++;
      assert.ok(Math.abs(q.correction-prev.correction) < (atlas.smoothWalk ? .25 : 2.75), file + ': generated walk snap');
      prev=q;
    }
    if (file === 'madara_ssj.json' || file === 'goku.json') {
      assert.ok(atlas.smoothWalk);
      assert.ok(Math.sqrt(squared / samples) < 1.4);
      for (const boundary of [first, first + second]) {
        const before = advanceWalkCycle(cycle, 0, boundary - .001);
        const after = advanceWalkCycle(cycle, 0, boundary);
        assert.ok(Math.abs(before.correction - after.correction) < .01, 'walk seam');
      }
    }
    for (const key of keys) {
      const { frame, sourceSize, spriteSourceSize } = atlas.frames[key];
      assert.deepEqual(sourceSize, { w: 192, h: 128 });
      assert.ok(frame.x >= 0 && frame.y >= 0 && frame.x + frame.w <= width! && frame.y + frame.h <= height!);
      assert.ok(spriteSourceSize.x >= 0 && spriteSourceSize.y >= 0 &&
        spriteSourceSize.x + frame.w <= 192 && spriteSourceSize.y + frame.h <= 128);
    }
    const idleStart = atlas.frames['idle-0'].frame;
    const peak = atlas.frames['idle-3'].frame;
    const extract = (r: { x: number; y: number; w: number; h: number }) =>
      sharp(png).extract({ left:r.x, top:r.y, width:r.w, height:r.h }).ensureAlpha().raw().toBuffer();
    assert.notDeepEqual(await extract(idleStart), await extract(peak), file + ': breathing frames identical');
  }
});

test('guardian hand annotations land on opaque artwork in all 28 source cels', async () => {
  for (const [fighter, points] of Object.entries(guardianHands as Record<string, Array<[number, number]>>)) {
    assert.equal(points.length, 28);
    const { data, info } = await sharp(readFileSync(new URL('../assets/roster/' + fighter + '-v1.png', import.meta.url)))
      .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (const [[x, y], index] of points.map((point, index) => [point, index] as const)) {
      assert.ok(x >= 0 && x < 192 && y >= 0 && y < 128);
      const px = index % 12 * 192 + x;
      const py = Math.floor(index / 12) * 128 + y;
      assert.ok(data[(py * info.width + px) * 4 + 3] >= 140, fighter + ' ' + index);
    }
  }
});