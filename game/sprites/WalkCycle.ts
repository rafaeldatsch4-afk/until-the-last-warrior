export type FootContact = readonly [back: number, front: number, ground: number];

export interface WalkCycle {
  contacts: readonly FootContact[];
  strides: readonly [number, number];
  wheeled: boolean;
}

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
  const [backA, frontA] = contacts[0];
  const [backB, frontB] = contacts[contacts.length / 2];
  const stride = (length: number) => Math.max(12, Math.min(30, length));
  return { contacts, strides: [stride(frontA - backB), stride(frontB - backA)], wheeled };
}

export function advanceWalkCycle(cycle: WalkCycle, previous: number, distance: number) {
  const [first, second] = cycle.strides;
  const position = (previous + distance) % (first + second);
  const otherFoot = position >= first;
  const withinStep = otherFoot ? position - first : position;
  const stride = otherFoot ? second : first;
  const progress = withinStep / stride;
  const half = cycle.contacts.length / 2;
  const start = otherFoot ? half : 0;
  const index = start + Math.min(half - 1, Math.floor(progress * half));
  const [back, front, ground] = cycle.contacts[index];
  const expected = cycle.contacts[start][1] - withinStep;
  const foot = Math.abs(front - expected) <= Math.abs(back - expected) ? front : back;
  // Let the feet exchange support at the boundary without a visible body jump.
  const blend = Math.min(1, progress * 7, (1 - progress) * 7);
  const correction = cycle.wheeled ? 0 : Math.max(-5, Math.min(5, expected - foot)) * blend;
  return {
    position, index, ground, correction,
  };
}
