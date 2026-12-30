import Phaser from "phaser";
import type BattleScene from "../../scenes/BattleScene";
import { arenaFighterEnvelope } from "../FighterFootprint";
import { getAttackDirection, getAttackSocket } from "../../sprites/CombatPoses";
import {
  computeSpiritBombTargetPoint,
  flySpiritBomb,
  gatherSpiritBomb,
  normalizeSpiritBombBodyHeight,
  SPIRIT_ART_BOTTOM,
  SPIRIT_FLIGHT_MS,
  SPIRIT_GATHER_MS,
  SPIRIT_IMPACT_MS,
  spiritBombOverlapsTarget,
} from "./SpiritBombPath";

type Point = { x: number; y: number };
const texture = "goku-spirit-bomb";

export function playSpiritBomb(scene: BattleScene, attacker: Phaser.GameObjects.Sprite,
  target: Phaser.GameObjects.Sprite, isPlayer: boolean, level: number, damage: number) {
  scene.playFighterAnimation(attacker, level, "genki");
  const standing = attacker.texture.has("idle-0") ? attacker.texture.get("idle-0") : attacker.frame;
  const body = arenaFighterEnvelope(attacker, standing);
  const bodyHeight = normalizeSpiritBombBodyHeight(body.bottom - body.top + Math.abs(attacker.scaleY), attacker.scaleY);
  let direction = getAttackDirection(attacker);
  const orb = scene.add.image(0, 0, texture).setName("genkidama-orb").setDepth(.5);
  const stopFraming = scene.battleCamera.trackSpiritBomb(orb,
    () => attacker.frame.name === 'spirit-0' ? bodyHeight * .36 : 0);
  const ink = scene.add.graphics().setName("genkidama-flow").setDepth(.5);
  const phase = { progress: 0 };
  const compact = !!scene.gameState.settings?.lowPerformanceMode;
  const samples: Point[] = [];
  let radius = 0;
  let transferred = false;
  let aborted = false;
  let impactPoint: Point = { x: target.x, y: target.y + 120 };
  let impactCenter: Point = { x: target.x, y: target.y };
  const activeTweens: Phaser.Tweens.Tween[] = [];
  const trackTween = (cfg: Phaser.Types.Tweens.TweenBuilderConfig) => {
    const tw = scene.tweens.add(cfg);
    activeTweens.push(tw);
    return tw;
  };
  const syncFacing = () => {
    if (target.active && Math.abs(target.x - attacker.x) > 4) {
      attacker.setFlipX(target.x < attacker.x);
      direction = getAttackDirection(attacker);
    }
  };
  const drawOrb = (point: Point, scale = 1, alpha = 1) => {
    if (!orb.active) return;
    orb.setPosition(point.x, point.y).setDisplaySize(radius * 2 * scale, radius * 2 * scale).setAlpha(alpha);
  };
  const dispose = () => {
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, dispose);
    scene.registerSpecialAbort?.(isPlayer, null);
    stopFraming();
    for (const tw of activeTweens) {
      try { if (tw.isPlaying()) tw.stop(); } catch {}
    }
    activeTweens.length = 0;
    if (orb.active) orb.destroy();
    if (ink.active) ink.destroy();
  };
  const abort = () => {
    if (aborted) return;
    aborted = true;
    dispose();
  };
  scene.registerSpecialAbort?.(isPlayer, abort);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, dispose);

  const updateGather = () => {
    if (aborted || !attacker.active) return;
    if (!transferred && phase.progress >= .88) {
      syncFacing();
      if (attacker.texture.has("spirit-3")) {
        transferred = true;
        attacker.setFrame("spirit-3");
      }
    }
    const socket = getAttackSocket(attacker);
    const point = gatherSpiritBomb(socket, phase.progress, direction, bodyHeight);
    radius = point.radius;
    drawOrb(point, 1, Math.min(1, .85 + phase.progress));
    ink.clear();
    for (let i = 0; i < (compact ? 8 : 14); i++) {
      const u = (phase.progress * (2 + i % 3 * .4) + i * .61803) % 1;
      const angle = i * 2.399 + u * .55;
      const outer = radius + 135 * (1 - u) ** 1.35;
      const x = orb.x + Math.cos(angle) * outer;
      const y = orb.y + Math.sin(angle) * outer * .72;
      const tail = (1 - u) * 12 + 2;
      ink.lineStyle(i % 3 ? 1.5 : 2.5, i % 3 ? 0x64cff7 : 0xe6fbff, Math.sin(Math.PI * u) * .88);
      ink.lineBetween(x + Math.cos(angle - .3) * tail, y + Math.sin(angle - .3) * tail, x, y);
    }
  };

  const impact = () => {
    if (aborted || !scene.scene.isActive()) return;
    scene.createImpactEffect(impactPoint.x, impactPoint.y, 0x78dbff, "beam");
    const currentTargetEnv = target.active ? arenaFighterEnvelope(target) : undefined;
    if (currentTargetEnv && spiritBombOverlapsTarget(impactCenter, radius, currentTargetEnv)) {
      scene.takeRangedDamage(!isPlayer, damage);
    }
    ink.clear();
    trackTween({
      targets: phase, progress: 0, duration: SPIRIT_IMPACT_MS,
      onUpdate: () => { if (!aborted) drawOrb(orb, 1 + .1 * (1 - phase.progress), phase.progress); },
      onComplete: () => {
        if (aborted) return;
        dispose();
        if (scene.scene.isActive()) {
          const airborne = isPlayer ? scene.isP1Jumping : scene.isP2Jumping;
          if (!airborne) {
            scene.playFighterAnimation(attacker, level, "idle");
          }
          scene.onSpecialComplete(isPlayer);
        }
      },
    });
  };

  const launch = () => {
    if (aborted || !scene.scene.isActive()) return;
    syncFacing();
    const release = scene.getSpriteAnimKey(attacker, level, "genkirelease");
    if (scene.anims.exists(release)) attacker.play(release);
    else scene.playFighterAnimation(attacker, level, "punch");
    const start = { x: orb.x, y: orb.y };
    const releasePalms = getAttackSocket(attacker);
    const push = {
      x: releasePalms.x + direction * 30,
      y: Math.min(start.y, releasePalms.y - radius * SPIRIT_ART_BOTTOM - 7),
    };
    const targetEnv = arenaFighterEnvelope(target);
    const end = computeSpiritBombTargetPoint(targetEnv, scene.arenaGroundY(), radius);
    impactCenter = end;
    impactPoint = { x: end.x, y: Math.min(end.y + radius * .28, scene.arenaGroundY() - 24) };
    scene.soundManager?.playBeamFire();
    phase.progress = 0;
    trackTween({
      targets: phase, progress: 1, duration: SPIRIT_FLIGHT_MS,
      onUpdate: () => {
        if (aborted) return;
        const point = flySpiritBomb(start, push, end, phase.progress);
        drawOrb(point);
        samples.push(point);
        if (samples.length > (compact ? 5 : 9)) samples.shift();
        ink.clear();
        for (const [i, sample] of samples.entries()) {
          const age = (samples.length - i) / samples.length;
          const next = samples[i + 1] ?? point;
          for (const side of [-1, 1]) {
            const edge = side * radius * (.35 - age * .24);
            ink.lineStyle(1 + 3 * (1 - age), side === 1 ? 0x70cfff : 0xc4f6ff, .56 * (1 - age));
            ink.lineBetween(sample.x, sample.y + edge, next.x, next.y + edge);
          }
        }
      },
      onComplete: impact,
    });
  };

  updateGather();
  trackTween({
    targets: phase, progress: 1, duration: SPIRIT_GATHER_MS, onUpdate: updateGather, onComplete: launch,
  });
}
