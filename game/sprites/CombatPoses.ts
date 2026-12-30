import { ROSTER_LANDMARKS } from "./RosterCombatPolish";
import guardianHands from "./guardian-hands.json";
import poses from "./combat-poses.json";
import type { MotionSocketMap } from "./FighterMotionClips";
import { getGokuAerialSocket } from "../utils/GokuAerialArt";
/** Reviewed pixel coordinates in the 192 × 128, untrimmed runtime frames.
 * These sockets belong to the art, not the physics body's empty upper half.
 * 8 = extended hand/weapon, 11 = casting or aura pose, depending on the sheet.
 */
type Point = readonly [number, number];
interface CombatPose { special: number; charge: number; hand: Point; cast: Point; animations?: Partial<Record<"transform" | "charge" | "defend" | "dash", readonly [number, number]>> }
export const COMBAT_POSES = poses as unknown as Record<string, CombatPose>;

interface TextureLike { key: string; motionSockets?: MotionSocketMap; customWardrobeArt?: boolean; customSockets?: { hand: Point; cast: Point }; customRosterKey?: string; customFrameHands?: readonly Point[]; source?: { isCanvas?: boolean; isRenderTexture?: boolean }[] }
/** Generated Canvas/WebGL fallbacks have different artwork; never apply PNG sockets to them. */
export function getCombatPose(texture: TextureLike): CombatPose | undefined {
  if (texture.customRosterKey) return COMBAT_POSES[texture.customRosterKey];
  if (texture.customWardrobeArt) return { special: 8, charge: 11, hand: texture.customSockets?.hand ?? [133, 73], cast: texture.customSockets?.cast ?? [114, 99], animations: { dash: [13, 15] } };
  const source = texture.source?.[0];
  return source && !source.isCanvas && !source.isRenderTexture ? COMBAT_POSES[texture.key] : undefined;
}

export interface CombatSprite {
  x: number; y: number; width: number; height: number;
  originX: number; originY: number; scaleX: number; scaleY: number;
  flipX: boolean; flipY: boolean; rotation: number;
  texture: TextureLike; frame: { name: string | number };
}

export function getAttackSocket(sprite: CombatSprite, override?: Point): { x: number; y: number } {
  const profile = getCombatPose(sprite.texture);
  const frame = Number(sprite.frame.name);
  // Legacy procedural hands use the drawing grid (32px x shift, 32px y shift, scale 2).
  const motions = sprite.texture.motionSockets;
  const [action, index] = String(sprite.frame.name).split("-");
  const body = sprite.texture.key.replace(/^fighter-motion:/, "");
  const aerialGokuPoint = getGokuAerialSocket(sprite.texture.key, sprite.frame.name);
  const motionPoint = (motions ? ROSTER_LANDMARKS[body]?.[String(sprite.frame.name)] : undefined)
    ?? motions?.frames?.[String(sprite.frame.name)] ?? (action === "special"
    ? (Number(index) < 3 ? motions?.windup : motions?.special)
    : motions?.punch);
  const sourceHands = sprite.texture.customFrameHands
    ?? (guardianHands as unknown as Record<string, readonly Point[]>)[sprite.texture.key];
  const genkiPosePoint: Point | undefined =
    sprite.texture.key === "goku_genki" ? [95, 58]
    : sprite.texture.key === "goku_ssj_genki" ? [95, 57]
    : sprite.texture.key === "goku_ui_genki" ? [95, 57]
    : (frame === 12 && (sprite.texture.key === "goku" || sprite.texture.key === "goku_ssj" || sprite.texture.key === "goku_ui")) ? [95, 58]
    : undefined;
  const point: Point = override ?? aerialGokuPoint ?? genkiPosePoint ?? motionPoint ?? (profile ? sourceHands?.[frame] : undefined) ?? (profile
    ? (frame === 11 ? profile.cast : profile.hand)
    : sprite.texture.key.startsWith("spiderman") ? [138, 86]
    : sprite.texture.key.startsWith("batman") ? [134, 90]
    : [132, 94]);
  // Phaser mirrors around the frame centre before applying its display origin.
  const px = sprite.flipX ? sprite.width - point[0] : point[0];
  const py = sprite.flipY ? sprite.height - point[1] : point[1];
  const dx = (px - sprite.width * sprite.originX) * sprite.scaleX;
  const dy = (py - sprite.height * sprite.originY) * sprite.scaleY;
  const cos = Math.cos(sprite.rotation), sin = Math.sin(sprite.rotation);
  return { x: sprite.x + dx * cos - dy * sin, y: sprite.y + dx * sin + dy * cos };
}

/** Attachment points for powers that do not exit a hand or staff. */
export function getPowerOrigin(sprite: CombatSprite, fighter: string, isSuper: boolean) {
  const body = sprite.texture.key.replace(/^fighter-motion:/, "");
  if (fighter === "optimus" && isSuper) {
    // Chest plate in robot form, front grille in truck form.
    if (body === "optimus") return getAttackSocket(sprite, [100, 82]);
    if (body === "optimus_ssj") return getAttackSocket(sprite, [119, 104]);
  }
  return getAttackSocket(sprite);
}

export function getAttackDirection(sprite: Pick<CombatSprite, 'flipX' | 'scaleX'>): 1 | -1 {
  return (sprite.flipX ? -1 : 1) * Math.sign(sprite.scaleX || 1) as 1 | -1;
}
