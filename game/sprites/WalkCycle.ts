export type FootContact = readonly [back: number, front: number, ground: number];

export interface WalkCycle {
  contacts: readonly FootContact[];
  strides: readonly [number, number];
  wheeled: boolean;
  frameOffset: number;
  steps: readonly [WalkStep, WalkStep];
}

interface WalkStep {
  plant: number;
  supports: number[];
  centers: number[];
  trackingOnly: boolean;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const soleMidpoint = ([back, front]: FootContact) => (back + front) / 2;

export const WALK_FRAME_COUNT = 18;
export const WALK_GROUND_Y = 126;

export function measureFootContact(
  pixels: Uint8Array | Uint8ClampedArray, width: number, height: number,
): FootContact {
  for (let y = height - 1; y >= height * .55; y--) {
    const supports: number[] = [];
    for (let x = 1; x < width - 1; x++) {
      const index = (y * width + x) * 4 + 3;
      // Ignore isolated fringe pixels when choosing the line of the sole.
      if (pixels[index] >= 140 && pixels[index - 4] + pixels[index + 4] >= 180) supports.push(x);
    }
    if (supports.length < 3) continue;
    const sole: number[] = [];
    const soleRows = [y, y - 1, y - 2, y - 3];
    for (let x = 0; x < width; x++) {
      if (soleRows.some(row => pixels[(row * width + x) * 4 + 3] >= 140)) sole.push(x);
    }
    let split = 0;
    let gap = 3;
    for (let i = 1; i < sole.length; i++) {
      if (sole[i] - sole[i - 1] > gap) {
        gap = sole[i] - sole[i - 1];
        split = i;
      }
    }
    const midpoint = (first: number, last: number) => (sole[first] + sole[last]) / 2;
    const back = split ? midpoint(0, split - 1) : midpoint(0, sole.length - 1);
    const front = split ? midpoint(split, sole.length - 1) : back;
    return [back, front, y];
  }
  return [width / 2, width / 2, WALK_GROUND_Y];
}

// These atlas-specific touchdown offsets were selected from the measured
// sole trajectories. A rotation preserves every drawing and its cyclic order.
const ATLAS_TOUCHDOWN: Readonly<Record<string, number>> = {
  frieren_ssj: 2, gojo: 9, gojo_ssj: 3, goku_ui: 17,
  itachi_ssj: 9, jotaro_ssj: 3, leonardo: 7, madara: 5,
  madara_ssj: 17, thukuna: 6,
  naruto_ssj: 2, naruto_ui: 17, static_ssj: 3,
};

// A drawing sequence does not have to put its second touchdown at cel 9.
const ATLAS_STEP_SPLIT: Readonly<Record<string, number>> = {
  frieren_ssj: 10, gojo: 11, itachi_ssj: 8, leonardo: 11,
  thukuna: 11,
};

export function createAtlasWalkCycle(fighter: string, contacts: readonly FootContact[], smooth = false): WalkCycle {
  return createWalkCycle(contacts, fighter === 'optimus_ssj',
    ATLAS_TOUCHDOWN[fighter] ?? 0, ATLAS_STEP_SPLIT[fighter] ?? contacts.length / 2, smooth);
}

export function createWalkCycle(source: readonly FootContact[], wheeled = false, startFrame = 0, split = source.length / 2, trackingOnly = false): WalkCycle {
  const frameOffset = ((startFrame % source.length) + source.length) % source.length;
  const contacts = frameOffset ? [...source.slice(frameOffset), ...source.slice(0, frameOffset)] : source;
  const buildStep = (start: number, next: number, half: number) => {
    const plant = contacts[start][1];
    const nominalStride = clamp(plant - contacts[next][0], 12, 30);
    const candidate = (stride: number, timingWindow: number) => {
      const spacing = stride / half;
      const supports: number[] = [];
      const centers: number[] = [];
      for (let i = 0; i < half; i++) {
        const [back, front] = contacts[start + i];
        const nominal = i * spacing;
        const expected = plant - nominal;
        const support = Math.abs(front - expected) <= Math.abs(back - expected) ? front : back;
        supports.push(support);
        const adjustment = wheeled || i === 0 ? 0
          : clamp(plant - support - nominal, -spacing * timingWindow, spacing * timingWindow);
        centers.push(nominal + adjustment);
      }
      return { stride, step: { plant, supports, centers, trackingOnly } };
    };

    const baseline = candidate(nominalStride, .3);
    if (wheeled) return baseline;
    // The artwork determines stride length, not a single guessed touchdown pair.
    // Keep already-good cycles unchanged and only accept a lower residual with
    // modest stride changes. Never increase the maximum torso correction.
    const originalError = stepDrift(baseline.step, baseline.stride);
    if (originalError < 1.4) return baseline;
    let best = baseline;
    let bestCost = originalError;
    for (let stride = Math.max(12, nominalStride * .65);
      stride <= Math.min(34, nominalStride * 1.15); stride += .5) {
      for (const window of [.3, .42]) {
        const option = candidate(stride, window);
        const error = stepDrift(option.step, stride);
        const cost = error + .045 * Math.abs(stride - nominalStride);
        if (cost < bestCost) {
          best = option;
          bestCost = cost;
        }
      }
    }
    return best;
  };
  const first = buildStep(0, split, split);
  const second = buildStep(split, 0, contacts.length - split);
  return { contacts, strides: [first.stride, second.stride], steps: [first.step, second.step], wheeled, frameOffset };
}

function stepCorrection(step: WalkStep, index: number, travel: number, stride: number) {
  const lock = clamp(step.plant - travel - step.supports[index], -8, 8);
  // On the last drawing the rear boot releases while the next one takes weight.
  // Ease the residual to zero only there, instead of letting the support slide
  // through the first and last several drawings of every step.
  const width = stride / step.centers.length;
  const t = index === step.centers.length - 1 ? clamp((stride - travel) / width, 0, 1) : 1;
  return lock * t * t * (3 - 2 * t);
}

function sampleWalkStep(step: WalkStep, travel: number, stride: number) {
  const half = step.centers.length;
  let left = 0;
  while (left + 1 < half && travel >= step.centers[left + 1]) left++;
  const right = left + 1;
  const atTransfer = right === half;
  const rightCenter = atTransfer ? stride : step.centers[right];
  const blend = (travel - step.centers[left]) / (rightCenter - step.centers[left]);
  // Save the touchdown drawing of the next step for the actual transfer.
  const phase = !atTransfer && blend >= .5 ? right : left;
  const leftCorrection = stepCorrection(step, left, step.centers[left], stride);
  const rightCorrection = atTransfer ? 0 : stepCorrection(step, right, rightCenter, stride);
  const tracking = leftCorrection + (rightCorrection - leftCorrection) * blend;
  // Keep the sub-frame foot lock where the art agrees; regularize noisy sole
  // measurements so that the whole torso doesn't snap at a drawing change.
  const lock = stepCorrection(step, phase, travel, stride);
  const correction = step.trackingOnly ? tracking : tracking + clamp(lock - tracking, -1.25, 1.25);

  return { left, right, blend, phase, correction, leftCorrection, rightCorrection };
}

function stepDrift(step: WalkStep, stride: number): number {
  let squared = 0;
  let count = 0;
  // Fixed distance samples are independent of render frame rate.
  for (let travel = 0; travel < stride; travel += .1) {
    const sample = sampleWalkStep(step, travel, stride);
    const error = step.supports[sample.phase] + travel + sample.correction - step.plant;
    squared += error * error;
    count++;
  }
  return Math.sqrt(squared / count);
}

export function advanceWalkCycle(cycle: WalkCycle, previous: number, distance: number) {
  const [first, second] = cycle.strides;
  const position = (previous + distance) % (first + second);
  const stepIndex = position >= first ? 1 : 0;
  const travel = stepIndex ? position - first : position;
  const stride = cycle.strides[stepIndex];
  const step = cycle.steps[stepIndex];
  const half = step.centers.length;
  const start = stepIndex ? cycle.steps[0].centers.length : 0;

  if (cycle.wheeled) {
    const index = start + Math.min(half - 1, Math.floor(travel / stride * half));
    return { position, index, frameIndex: (index + cycle.frameOffset) % cycle.contacts.length,
      ground: cycle.contacts[index][2], correction: 0, shadow: soleMidpoint(cycle.contacts[index]) };
  }

  const { left, right, blend, phase, correction, leftCorrection, rightCorrection } =
    sampleWalkStep(step, travel, stride);
  const index = start + phase;

  // Move the shadow on a continuous track, independent of the discrete cel swap.
  const shadowLeft = soleMidpoint(cycle.contacts[start + left]) + leftCorrection;
  const shadowRight = soleMidpoint(cycle.contacts[(start + right) % cycle.contacts.length]) + rightCorrection;

  return {
    position, index, frameIndex: (index + cycle.frameOffset) % cycle.contacts.length,
    ground: cycle.contacts[index][2], correction,
    shadow: shadowLeft + (shadowRight - shadowLeft) * blend,
  };
}

/** Stop/release is measured after collision, not from the pressed direction. */
export const WALK_STOP_MS = 76;
export function settleWalkProgress(elapsed: number): number {
  return clamp(elapsed / WALK_STOP_MS, 0, 1);
}
export function shouldSettleWalk(movingIntent: boolean, actualForward: number): boolean {
  return !movingIntent || actualForward < .001;
}
