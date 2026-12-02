export type FootContact = readonly [back: number, front: number, ground: number];

export interface WalkCycle {
  contacts: readonly FootContact[];
  strides: readonly [number, number];
  wheeled: boolean;
  steps: readonly [WalkStep, WalkStep];
}

interface WalkStep {
  plant: number;
  supports: number[];
  centers: number[];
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

export function createWalkCycle(contacts: readonly FootContact[], wheeled = false): WalkCycle {
  const half = contacts.length / 2;
  const buildStep = (start: number, next: number) => {
    const plant = contacts[start][1];
    const stride = clamp(plant - contacts[next][0], 12, 30);
    const spacing = stride / half;
    const supports: number[] = [];
    const centers: number[] = [];

    for (let i = 0; i < half; i++) {
      const [back, front] = contacts[start + i];
      const nominal = i * spacing;
      const expected = plant - nominal;
      // Resolve which sole is carrying weight once per drawing, not once per tick.
      const support = Math.abs(front - expected) <= Math.abs(back - expected) ? front : back;
      supports.push(support);
      // Let art with early/late contacts lead/lag slightly, without reordering drawings.
      const adjustment = wheeled || i === 0 ? 0 : clamp(plant - support - nominal, -spacing * .3, spacing * .3);
      centers.push(nominal + adjustment);
    }
    return { stride, step: { plant, supports, centers } };
  };
  const first = buildStep(0, half);
  const second = buildStep(half, 0);
  return { contacts, strides: [first.stride, second.stride], steps: [first.step, second.step], wheeled };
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

export function advanceWalkCycle(cycle: WalkCycle, previous: number, distance: number) {
  const [first, second] = cycle.strides;
  const position = (previous + distance) % (first + second);
  const stepIndex = position >= first ? 1 : 0;
  const travel = stepIndex ? position - first : position;
  const stride = cycle.strides[stepIndex];
  const step = cycle.steps[stepIndex];
  const half = step.centers.length;
  const start = stepIndex * half;

  if (cycle.wheeled) {
    const index = start + Math.min(half - 1, Math.floor(travel / stride * half));
    return { position, index, ground: cycle.contacts[index][2], correction: 0, shadow: soleMidpoint(cycle.contacts[index]) };
  }

  let left = 0;
  while (left + 1 < half && travel >= step.centers[left + 1]) left++;
  const right = left + 1;
  const atTransfer = right === half;
  const rightCenter = atTransfer ? stride : step.centers[right];
  const blend = (travel - step.centers[left]) / (rightCenter - step.centers[left]);
  // Save the touchdown drawing of the next step for the actual transfer.
  const phase = !atTransfer && blend >= .5 ? right : left;
  const index = start + phase;
  const leftCorrection = stepCorrection(step, left, step.centers[left], stride);
  const rightCorrection = atTransfer ? 0 : stepCorrection(step, right, rightCenter, stride);
  const tracking = leftCorrection + (rightCorrection - leftCorrection) * blend;
  // Keep the sub-frame foot lock where the art agrees; regularize noisy sole
  // measurements so that the whole torso doesn't snap at a drawing change.
  const lock = stepCorrection(step, phase, travel, stride);
  const correction = tracking + clamp(lock - tracking, -1.25, 1.25);

  // Move the shadow on a continuous track, independent of the discrete cel swap.
  const shadowLeft = soleMidpoint(cycle.contacts[start + left]) + leftCorrection;
  const shadowRight = soleMidpoint(cycle.contacts[(start + right) % cycle.contacts.length]) + rightCorrection;

  return {
    position, index, ground: cycle.contacts[index][2], correction,
    shadow: shadowLeft + (shadowRight - shadowLeft) * blend,
  };
}
