import { prefersIntactWalk } from "./IntactGait";
import type Phaser from "phaser";
import { GAIT_CELS, rebuildAlternatingGait } from "./AlternatingGait";
import { getCombatPose } from "./CombatPoses";
import { kiChargeProfile } from "./KiChargeProfiles";
import { motionTextureKey } from "./FighterMotionClips";
import { createWalkCycle, measureFootContact, WALK_FRAME_COUNT, type FootContact } from "./WalkCycle";
import guardianHands from "./guardian-hands.json";
import custom from "./motion-guides/custom.json";
import batman from "./motion-guides/batman.json";
import batmanSsj from "./motion-guides/batman_ssj.json";
import spiderman from "./motion-guides/spiderman.json";
import spidermanSsj from "./motion-guides/spiderman_ssj.json";

const width = 192;
const height = 128;
const columns = 6;
const gridWidth = 33;
const gridHeight = 28;

type SourceTexture = Phaser.Textures.Texture & {
  customArtResolution?: number;
  customPosedWardrobe?: boolean;
  customMotionSword?: boolean;
  customFrameHands?: readonly (readonly [number, number])[];
};
type Pose = {
  frame: number;
  toward?: number;
  progress?: number;
  stretch?: number;
  lean?: number;
  stride?: number;
};
type Guide = Readonly<Record<string, string>>;
const guides: Record<string, Guide> = {
  custom, batman, batman_ssj: batmanSsj, spiderman, spiderman_ssj: spidermanSsj,
};

const fields = new Map<string, Int8Array>();

function displacement(guide: Guide | undefined, from: number, to: number) {
  const encoded = guide?.[from + ":" + to];
  if (!encoded) return;
  const existing = fields.get(encoded);
  if (existing) return existing;
  const bytes = atob(encoded);
  const field = new Int8Array(gridWidth * gridHeight * 2);
  let input = 0;
  let output = 0;
  while (input < bytes.length) {
    const run = bytes.charCodeAt(input++);
    const count = (run & 127) + 1;
    if (run & 128) {
      field.fill(bytes.charCodeAt(input++), output, output + count);
      output += count;
    } else {
      for (let i = 0; i < count; i++) field[output++] = bytes.charCodeAt(input++);
    }
  }
  if (output !== field.length) return;
  fields.set(encoded, field);
  return field;
}

function pixelOffset(x: number, y: number, density: number, frameW: number, frameH: number) {
  const a = Math.round(x * density);
  const b = Math.round(y * density);
  return a >= 0 && a < frameW && b >= 0 && b < frameH ? (b * frameW + a) * 4 : -4;
}

function sampleFlow(field: Int8Array, gx: number, gy: number, channel: number) {
  const x = Math.floor(gx);
  const y = Math.floor(gy);
  const x2 = Math.min(x + 1, gridWidth - 1);
  const y2 = Math.min(y + 1, gridHeight - 1);
  const dx = gx - x;
  const dy = gy - y;
  const get = (a: number, b: number) => field[(b * gridWidth + a) * 2 + channel];
  const a = get(x, y) + (get(x2, y) - get(x, y)) * dx;
  const b = get(x, y2) + (get(x2, y2) - get(x, y2)) * dx;
  return a + (b - a) * dy;
}

type Hand = readonly [number, number];
const guardianHandTracks = guardianHands as unknown as Record<string, readonly Hand[]>;

function poseHand(
  point: Hand, pose: Pose, field: Int8Array | undefined, progress: number,
): Hand {
  // Forward-track the marked glove through the same displacement used to draw
  // the cel. Flow is sampled at the output position, so refine the inverse twice.
  let [x, y] = point;
  const t = Math.min(progress, 1 - progress) / 4;
  if (field && t) {
    for (let pass = 0; pass < 3; pass++) {
      const gx = Math.max(0, Math.min(gridWidth - 1, (x - 32) / 4));
      const gy = Math.max(0, Math.min(gridHeight - 1, (y - 16) / 4));
      x = point[0] + sampleFlow(field, gx, gy, 0) * t;
      y = point[1] + sampleFlow(field, gx, gy, 1) * t;
    }
  }
  const side = Math.max(-1, Math.min(1, (x - 98) / 6));
  const stride = (pose.stride ?? 0) * Math.max(0, y - 82) / 46;
  const outY = height - 1 + (y - Math.max(0, stride * side) * .66 - height + 1) * (pose.stretch ?? 1);
  return [x + stride * side + (pose.lean ?? 0) * (height - outY) / 64, outY];
}

function renderPose(
  output: Uint8ClampedArray, first: Uint8ClampedArray, last: Uint8ClampedArray,
  pose: Pose, density: number, forward?: Int8Array, backward?: Int8Array,
) {
  const progress = pose.progress ?? 0;
  const latter = progress >= .5;
  const artwork = latter ? last : first;
  const field = latter ? backward : forward;
  const t = (latter ? 1 - progress : progress) / 4;
  if ((!field || !t) && !pose.lean && !pose.stride && pose.stretch === undefined) {
    output.set(artwork);
    return;
  }
  const frameW = width * density, frameH = height * density;
  for (let py = 0; py < frameH; py++) {
    const y = py / density;
    const sy = height - 1 + (y - height + 1) / (pose.stretch ?? 1);
    const lean = (pose.lean ?? 0) * (height - y) / 64;
    const leg = Math.max(0, y - 82) / 46;
    const gy = Math.max(0, Math.min(gridHeight - 1, (sy - 16) / 4));
    for (let px = 0; px < frameW; px++) {
      const x = px / density;
      const side = Math.max(-1, Math.min(1, (x - 98) / 6));
      const stride = (pose.stride ?? 0) * leg;
      const sx = x - lean - stride * side;
      const heel = Math.max(0, stride * side) * .66;
      const gx = Math.max(0, Math.min(gridWidth - 1, (sx - 32) / 4));
      const origin = pixelOffset(sx - (field ? sampleFlow(field, gx, gy, 0) * t : 0),
        sy + heel - (field ? sampleFlow(field, gx, gy, 1) * t : 0), density, frameW, frameH);
      if (!artwork[origin + 3]) continue;
      const pixel = (py * frameW + px) * 4;
      for (let channel = 0; channel < 4; channel++) output[pixel + channel] = artwork[origin + channel];
    }
  }
}

const still = (frame: number): Pose => ({ frame });
const between = (frame: number, toward: number, progress: number, lean = 0): Pose => ({ frame, toward, progress, lean });

function posePlan(texture: SourceTexture, special: number, charge: number): Record<string, Pose[]> {
  const extended = texture.has("27");
  const custom = !!texture.customArtResolution;
  const guardian = extended && !!guardianHandTracks[texture.key];
  const guard = extended ? 21 : 10;
  const strike = (impact: number, lean: number) => [
    still(0), between(0, 10, .45, -lean), between(10, impact, .6, -lean / 2),
    still(impact), between(impact, 0, .55), still(0),
  ];
  const plan: Record<string, Pose[]> = {
    idle: [0, 1, 2, 3, 2, 1].map((frame, i) => ({
      frame: texture.has(String(frame)) ? frame : 0,
      stretch: [1, .995, .985, .98, .985, .995][i],
    })),
    jump: [still(0), { frame: 4, lean: 2 }, { frame: 9, lean: 1 }, { frame: 9 }],
    fall: [{ frame: 9 }, { frame: 6, lean: -1 }, still(0)],
    land: [{ frame: guard, stretch: .94 }, { frame: guard, stretch: .98 }, still(0)],
    hit: [{ frame: 0, lean: -5 }, { frame: 10, lean: -3 }, still(0)],
    walk: Array.from({ length: WALK_FRAME_COUNT }, (_, index) => {
      const phase = index / WALK_FRAME_COUNT;
      const frame = 4 + Math.floor(phase * 4);
      const next = frame === 7 ? 4 : frame + 1;
      const t = phase * 4 % 1;
      if (!custom) return between(frame, next, t);
      // The wardrobe's feet and accessories travel with its composed poses.
      // Opposite passing phases raise opposite heels without moving the torso off the ground.
      return {
        frame: t < .5 ? frame : next,
        stride: Math.sin(phase * Math.PI * 2) * 6,
        lean: .8 + .8 * Math.sin(phase * Math.PI * 4),
      };
    }),
    punch: strike(8, 4),
    kick: strike(9, 2),
    charge: extended
      ? [still(16), between(16, 17, .5), still(17), between(17, 18, .65), still(18), still(19)]
      : [1, .97, .93, .94, .97, .98].map((stretch, i) => ({ frame: charge, stretch, lean: i > 0 && i < 5 ? 1 : 0 })),
    special: [still(0), between(0, 10, .65, -3), between(10, special, .55), still(special), between(special, 0, .6), still(0)],
    defend: [still(guard), { frame: guard, stretch: .99 }, { frame: guard, stretch: .97 }, still(guard)],
    dash: extended
      ? [still(24), still(25), still(26), still(27)]
      : custom && texture.has("15")
        ? [still(13), between(13, 14, .52), still(14), still(15)]
        : [{ frame: 4, lean: 7 }, { frame: 5, lean: 9 }, { frame: 6, lean: 8 }, { frame: 7, lean: 4 }],
  };
  if (guardian) {
    const spider = texture.key.startsWith("spiderman");
    // Dedicated drawings keep Batman's cape and the Iron Spider arms attached.
    // Returning to stance never loops back through a fully charged drawing.
    plan.transform = [still(12), still(13), between(13, 14, .5), still(14), still(15)];
    plan.jump = [still(12), { frame: spider ? 4 : 24, lean: 1 }, still(spider ? 6 : 25), still(spider ? 6 : 25)];
    plan.fall = [still(spider ? 7 : 26), still(27), still(12)];
    plan.land = [still(12), { frame: 12, stretch: 1.025 }, still(0)];
    plan.defend = [still(20), still(21), still(22), still(23)];
  }
  if (guardian || custom) {
    // Guardians act through the wrist on the authored firing cel (11);
    // custom characters keep their fully composed color, sword and clothing.
    const cock = guardian && texture.key.startsWith("spiderman") ? 10 : guard;
    const prep = guardian ? 19 : (texture.has("11") ? 11 : guard);
    plan.launch = [
      still(0), between(0, cock, .52, -1), { frame: cock, lean: -2, stretch: .98 },
      between(cock, prep, .68), between(prep, special, .75, 2), still(special),
      between(special, cock, .35, 1), between(cock, 0, .64, -1), still(0),
    ];
  }
  const spec = kiChargeProfile(texture.key);
  const nativeKi = texture.key.startsWith("spiderman") ? [0,16,17,18,19,17]
    : texture.key.startsWith("batman") ? [0,16,18,19,18,19]
    : [0, texture.has("10") ? 10 : 0, charge, charge, charge, charge];
  plan.ki = nativeKi.map((frame, i) => ({
    frame: texture.has(String(frame)) ? frame : charge,
    stretch: i < 2 ? undefined : spec.elevation[i - 2],
    lean: i < 2 ? undefined : spec.sway[i - 2],
  }));
  if (custom && texture.has("12")) {
    plan.genki = [still(0), between(0, 12, .42), between(0, 12, .74), still(12), between(12, 8, .84), still(0)];
  }
  return plan;
}

/** Interpolate the fully composed fighter so equipment and color layers stay together. */
export function createRasterMotionAtlas(scene: Pick<Phaser.Scene, "textures">, source: SourceTexture, density = 1) {
  if (typeof document === "undefined" || !source.has("11")) return;
  const profile = getCombatPose(source);
  const oldSpecial = profile?.special ?? 8;
  const special = source.has(String(oldSpecial)) ? oldSpecial : 8;
  const originalCharge = source.customArtResolution ? 11 : profile?.charge ?? 11;
  const charge = originalCharge === 0 && special !== 11 ? 11 : originalCharge;
  const plan = posePlan(source, special, charge);
  const guideKey = source.customPosedWardrobe ? "custom" : source.key;
  // A drawn sword and its sheathed counterpart must never share an inbetween.
  const guide = source.customMotionSword ? undefined : guides[guideKey];
  const frameW = width * density, frameH = height * density;
  const canvas = document.createElement("canvas");
  canvas.width = frameW * columns;
  canvas.height = frameH * Object.values(plan).reduce((rows, poses) =>
    rows + Math.ceil(poses.length / columns), 0);
  const context = canvas.getContext("2d");
  const sample = document.createElement("canvas");
  sample.width = frameW;
  sample.height = frameH;
  const sampleContext = sample.getContext("2d", { willReadFrequently: true });
  if (!context || !sampleContext) return;
  if (density === 1) {
    context.imageSmoothingEnabled = false;
    sampleContext.imageSmoothingEnabled = false;
  }
  // Use a separate logical-size sample for foot measurements. Pose guides and
  // pedestal offsets must not change just because display art has more pixels.
  const contactCanvas = density > 1 ? document.createElement("canvas") : null;
  if (contactCanvas) { contactCanvas.width = width; contactCanvas.height = height; }
  const contactContext = contactCanvas?.getContext("2d", { willReadFrequently: true });

  const sourceImage = source.getSourceImage();
  if (!(sourceImage instanceof HTMLImageElement || sourceImage instanceof HTMLCanvasElement)) return;
  const drawable = sourceImage;
  const resolution = source.customArtResolution ?? 1;
  const frames = new Map<number, Uint8ClampedArray>();
  const readFrame = (index: number) => {
    const cached = frames.get(index);
    if (cached) return cached;
    const frame = source.get(String(index));
    sampleContext.clearRect(0, 0, frameW, frameH);
    sampleContext.drawImage(drawable, frame.cutX, frame.cutY,
      width * resolution, height * resolution, 0, 0, frameW, frameH);
    const pixels = sampleContext.getImageData(0, 0, frameW, frameH).data;
    frames.set(index, pixels);
    return pixels;
  };

  const names: { key: string; x: number; y: number }[] = [];
  const contacts: FootContact[] = [];
  const gaitKeys: Uint8ClampedArray[] = [];
  const hands = source.customFrameHands ?? guardianHandTracks[source.key];
  const frameHands: Record<string, Hand> = {};
  let row = 0;
  for (const [action, poses] of Object.entries(plan)) {
    for (const [column, pose] of poses.entries()) {
      const x = column % columns * frameW;
      const y = (row + Math.floor(column / columns)) * frameH;
      const next = pose.toward ?? pose.frame;
      const forward = displacement(guide, pose.frame, next);
      const backward = displacement(guide, next, pose.frame);
      const t = pose.progress ?? 0;
      const adjusted = forward && backward ? pose : { ...pose, progress: t >= .5 ? 1 : 0 };
      const image = context.createImageData(frameW, frameH);
      renderPose(image.data, readFrame(pose.frame), readFrame(next), adjusted, density, forward, backward);
      context.putImageData(image, x, y);
      if (action === "walk") {
        let pixels = image.data;
        if (contactContext) {
          contactContext.clearRect(0, 0, width, height);
          contactContext.drawImage(canvas, x, y, frameW, frameH, 0, 0, width, height);
          pixels = contactContext.getImageData(0, 0, width, height).data;
        }
        contacts.push(measureFootContact(pixels, width, height));
        gaitKeys.push(image.data);
      }
      const key = action + "-" + column;
      const progress = adjusted.progress ?? 0;
      const latter = progress >= .5;
      const hand = hands?.[latter ? next : pose.frame];
      if (hand) frameHands[key] = poseHand(hand, adjusted, latter ? backward : forward, progress);
      else if (action === "launch") {
        const rest = profile?.cast ?? [110, 92] as const;
        const extended = profile?.hand ?? [128, 84] as const;
        frameHands[key] = poseHand((latter ? next : pose.frame) === special ? extended : rest,
          adjusted, latter ? backward : forward, progress);
      }
      names.push({ key, x, y });
    }
    row += Math.ceil(poses.length / columns);
  }
  const atlas = scene.textures.addCanvas(motionTextureKey(source.key), canvas);
  if (!atlas) return;
  for (const frame of names) atlas.add(frame.key, 0, frame.x, frame.y, frameW, frameH);
  let gaitTexture: Phaser.Textures.Texture | undefined;
  if (gaitKeys.length === WALK_FRAME_COUNT) {
    const gaitSource = guardianHandTracks[source.key] && prefersIntactWalk(source.key)
      ? [4,5,6,7].map(readFrame) : gaitKeys;
    const gait = rebuildAlternatingGait(source.key, gaitSource, frameW, frameH);
    const walkCanvas = document.createElement("canvas");
    walkCanvas.width = frameW * columns;
    walkCanvas.height = frameH * Math.ceil(GAIT_CELS / columns);
    const draw = walkCanvas.getContext("2d");
    if (draw) {
      gait.cels.forEach((pixels,i) => {
        const im=draw.createImageData(frameW,frameH);
        im.data.set(pixels);
        draw.putImageData(im,(i%columns)*frameW,Math.floor(i/columns)*frameH);
      });
      const gaitKey=motionTextureKey(source.key)+":stride";
      if (scene.textures.exists(gaitKey)) scene.textures.remove(gaitKey);
      const tex=scene.textures.addCanvas(gaitKey,walkCanvas);
      if (tex) {
        gait.cels.forEach((_,i)=>tex.add("stride-"+i,0,(i%columns)*frameW,Math.floor(i/columns)*frameH,frameW,frameH));
        Object.assign(tex,{contactGait:gait.cycle, ...(density > 1 ? { previewResolution: density } : {})});
        gaitTexture=tex;
      }
    }
  }
  const hand = profile?.hand ?? [128, 84];
  const cast = profile?.cast ?? [110, 92];
  Object.assign(atlas, {
    ...(density > 1 ? { previewResolution: density } : {}),
    gaitTexture,
    walkCycle: createWalkCycle(contacts, source.key === "optimus_ssj", 0, contacts.length / 2, true),
    motionSockets: { punch: hand, special: special === 8 ? hand : cast, windup: cast, frames: frameHands },
  });
  return atlas;
}
