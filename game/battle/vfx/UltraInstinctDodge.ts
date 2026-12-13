import { drawGokuUltraInstinctHD, setGokuUltraInstinctDodgeCel } from "../../sprites/GokuUltraInstinctHD";
import Phaser from "phaser";
import { canShowUltraInstinctDodge, ULTRA_INSTINCT_DODGE_FRAMES, ultraInstinctContactFrame, type UltraInstinctContact } from "./UltraInstinctDodgeFrames";

const activeDodges = new WeakMap<Phaser.GameObjects.Sprite, () => void>();

export function playUltraInstinctDodge(scene: Phaser.Scene, fighter: Phaser.GameObjects.Sprite,
  direction: number, isFreeToDodgeVisually: () => boolean, contact: UltraInstinctContact = "power"): boolean {
  const texture = fighter.texture;
  if (!ULTRA_INSTINCT_DODGE_FRAMES.every(frame => texture.has(frame))) return false;

  activeDodges.get(fighter)?.();
  const started = scene.time.now;
  const trail = scene.add.sprite(fighter.x, fighter.y, texture.key, fighter.frame.name)
    .setOrigin(fighter.originX, fighter.originY).setScale(fighter.scaleX, fighter.scaleY)
    .setFlipX(fighter.flipX).setDepth(fighter.depth - .01).setTintFill(0xa9d7ed).setAlpha(.24);
  drawGokuUltraInstinctHD(trail);
  let pose: Phaser.Textures.Frame | undefined;
  const events = Phaser.Scenes.Events;

  const restore = () => {
    setGokuUltraInstinctDodgeCel(fighter);
    if (pose && fighter.active) fighter.setFrame(pose, false, false);
    pose = undefined;
  };
  const stop = () => {
    restore();
    activeDodges.delete(fighter);
    trail.destroy();
    scene.events.off(events.PRE_RENDER, render);
    scene.events.off(events.RENDER, restore);
    scene.events.off(events.SHUTDOWN, stop);
  };
  const render = () => {
    const elapsed = scene.time.now - started;
    const frame = ultraInstinctContactFrame(elapsed, contact);
    if (!frame || !fighter.active || !fighter.visible || fighter.texture !== texture ||
        !isFreeToDodgeVisually() || !canShowUltraInstinctDodge(fighter.anims.currentAnim?.key)) {
      stop();
      return;
    }
    const trailProgress = Math.min(1, elapsed / 112);
    trail.setPosition(fighter.x - direction * 21 * trailProgress, fighter.y)
      .setAlpha(.24 * (1 - trailProgress));
    // Swap only the drawn cel. Scene updates, combat and the guard animation
    // still see the real frame, and higher-priority poses preempt the dodge.
    pose = fighter.frame;
    fighter.setFrame(frame, false, false);
    // Keeps the original dodge windows. Only subdivides the rendered pose
    // during entry and exit, giving the torso time to move under the strike.
    const entry = contact === "kick" ? 25 : contact === "power" ? 36 : 24;
    const recovery = contact === "kick" ? 110 : contact === "power" ? 119 : 72;
    if (elapsed < entry) setGokuUltraInstinctDodgeCel(fighter, "hd-slip-in");
    else if (elapsed >= recovery && elapsed < recovery + 28)
      setGokuUltraInstinctDodgeCel(fighter, "hd-slip-out");
  };
  activeDodges.set(fighter, stop);
  scene.events.on(events.PRE_RENDER, render);
  scene.events.on(events.RENDER, restore);
  scene.events.once(events.SHUTDOWN, stop);
  return true;
}
