/**
 * Four-stage mobile fan-fighter step locomotion inspired by Power Warriors & Z Legends 4.
 *
 * Instead of playing one flat constant-speed walk loop forever while holding Left/Right,
 * ground movement flows organically through:
 *   1. IMPULSE (0..90ms): explosive push-off / pivot from stance into movement (short taps = tactical footsies).
 *   2. STRIDE  (90..310ms): grounded alternating R/L steps locked to actual arena displacement.
 *   3. RUSH    (>310ms): smooth acceleration into a forward-leaning combat sprint / glide (_rush) driven strictly by distance.
 *   4. BRAKE   (0..85ms): planted deceleration settle when releasing direction after moving.
 */

export type StepPhase = "idle" | "impulse" | "stride" | "rush" | "brake";

export const MOBILE_STEP = {
  IMPULSE_MS: 90,
  RUSH_THRESHOLD_MS: 310,
  RUSH_RAMP_MS: 140,
  BRAKE_MS: 85,
  IMPULSE_MIN_SPEED: 0.66,
  RUSH_MAX_SPEED: 1.22,
  RUSH_CYCLE_ART_PX: 64,
  STEP_DUST_COOLDOWN_MS: 230,
  STICK_MIN_SCALE: 0.68,
} as const;

export interface MobileStepState {
  phase: StepPhase;
  dir: -1 | 0 | 1;
  holdMs: number;
  brakeMs: number;
  brakeDir: -1 | 0 | 1;
  /** True only for the first 55ms after launch/direction-reversal (drives turn/stepin pose). */
  impulseWindow: boolean;
  /** True on the exact tick movement started or reversed (drives launch dust puff). */
  justStartedOrPivoted: boolean;
  /** True if the brake started coming directly out of a RUSH sprint. */
  brakeFromRush: boolean;
  /** 0..1 ramp progress through rush acceleration. */
  rushProgress: number;
  /** Multiplier applied to base moveSpeed (1.0 in stride; 1.0 in online modes). */
  speedMultiplier: number;
  /** Distance-tracked art-pixel position inside the active rush cycle. */
  rushArtPos: number;
  /** Last supporting leg half (0 or 1) used for throttled footfall dust. */
  lastFootSide: 0 | 1 | -1;
  lastDustAt: number;
}

export function createMobileStepState(): MobileStepState {
  return {
    phase: "idle",
    dir: 0,
    holdMs: 0,
    brakeMs: 0,
    brakeDir: 0,
    impulseWindow: false,
    justStartedOrPivoted: false,
    brakeFromRush: false,
    rushProgress: 0,
    speedMultiplier: 1,
    rushArtPos: 0,
    lastFootSide: -1,
    lastDustAt: -1000,
  };
}

export interface LocomotionIntentInput {
  prev: MobileStepState;
  dir: -1 | 0 | 1;
  /** Normalized analog stick magnitude (0 = digital keyboard/AI = full 1.0). */
  stickMagnitude?: number;
  deltaMs: number;
  nowMs: number;
  /** False in online_pvp/ranked_pvp so network physics stay 1.0x deterministic. */
  canAccelerate?: boolean;
  /** True for wheeled forms like Optimus truck mode (skips footstep rush ramp). */
  wheeled?: boolean;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function updateLocomotionIntent(input: LocomotionIntentInput): MobileStepState {
  const { prev, dir, deltaMs, canAccelerate = true, wheeled = false } = input;
  const dt = Math.max(0, Math.min(100, deltaMs));
  const rawMag = input.stickMagnitude ?? 0;
  const analogScale =
    rawMag > 0
      ? MOBILE_STEP.STICK_MIN_SCALE + (1 - MOBILE_STEP.STICK_MIN_SCALE) * clamp((rawMag - 0.22) / 0.78, 0, 1)
      : 1;

  if (dir === 0) {
    // Release direction -> enter planted brake if we were actively moving
    const wasMoving = prev.phase === "impulse" || prev.phase === "stride" || prev.phase === "rush";
    const continuingBrake = prev.phase === "brake" && prev.brakeMs < MOBILE_STEP.BRAKE_MS;

    if (wasMoving || continuingBrake) {
      const nextBrakeMs = wasMoving ? dt : prev.brakeMs + dt;
      if (nextBrakeMs < MOBILE_STEP.BRAKE_MS) {
        const t = clamp(nextBrakeMs / MOBILE_STEP.BRAKE_MS, 0, 1);
        const easeOut = 1 - t * t;
        const fromRush = wasMoving ? prev.phase === "rush" : prev.brakeFromRush;
        const brakeSpeed = canAccelerate && !wheeled ? (fromRush ? 0.42 : 0.22) * easeOut : 0;
        return {
          ...prev,
          phase: "brake",
          dir: 0,
          holdMs: 0,
          brakeMs: nextBrakeMs,
          brakeDir: wasMoving ? prev.dir : prev.brakeDir,
          brakeFromRush: fromRush,
          impulseWindow: false,
          justStartedOrPivoted: false,
          rushProgress: 0,
          speedMultiplier: brakeSpeed,
        };
      }
    }

    return {
      ...prev,
      phase: "idle",
      dir: 0,
      holdMs: 0,
      brakeMs: 0,
      brakeDir: 0,
      brakeFromRush: false,
      impulseWindow: false,
      justStartedOrPivoted: false,
      rushProgress: 0,
      speedMultiplier: 0,
      rushArtPos: 0,
      lastFootSide: -1,
    };
  }

  // Pressing a movement direction
  const reversed = prev.dir !== 0 && prev.dir !== dir;
  const freshStart = prev.phase === "idle" || prev.phase === "brake" || reversed;
  const holdMs = freshStart ? 0 : prev.holdMs + dt;

  let phase: StepPhase;
  let rushProgress = 0;
  let rawMult = 1;

  if (holdMs < MOBILE_STEP.IMPULSE_MS) {
    phase = "impulse";
    const t = clamp(holdMs / MOBILE_STEP.IMPULSE_MS, 0, 1);
    const smooth = t * t * (3 - 2 * t);
    rawMult = MOBILE_STEP.IMPULSE_MIN_SPEED + (1 - MOBILE_STEP.IMPULSE_MIN_SPEED) * smooth;
  } else if (wheeled || holdMs < MOBILE_STEP.RUSH_THRESHOLD_MS) {
    phase = "stride";
    rawMult = 1;
  } else {
    phase = "rush";
    rushProgress = clamp((holdMs - MOBILE_STEP.RUSH_THRESHOLD_MS) / MOBILE_STEP.RUSH_RAMP_MS, 0, 1);
    const ease = rushProgress * rushProgress * (3 - 2 * rushProgress);
    rawMult = 1 + (MOBILE_STEP.RUSH_MAX_SPEED - 1) * ease;
  }

  // On online modes, keep speedMultiplier strictly 1.0 so wire physics never diverge.
  // The visual phase (impulse / stride / rush / brake) still evolves cleanly.
  const speedMultiplier = canAccelerate ? rawMult * analogScale : 1;

  return {
    phase,
    dir,
    holdMs,
    brakeMs: 0,
    brakeDir: 0,
    brakeFromRush: false,
    impulseWindow: holdMs < 55 && !wheeled,
    justStartedOrPivoted: freshStart && !wheeled,
    rushProgress,
    speedMultiplier,
    rushArtPos: freshStart ? 0 : prev.rushArtPos,
    lastFootSide: freshStart ? -1 : prev.lastFootSide,
    lastDustAt: prev.lastDustAt,
  };
}

/**
 * Distance-driven rush animation sampler (prevents moonwalking against walls or rivals).
 * Advances frameIndex strictly by actual displaced art pixels.
 */
export function sampleDistanceRushFrame(
  previousArtPos: number,
  movedArtPx: number,
  frameCount = 6,
  cycleArtPx: number = MOBILE_STEP.RUSH_CYCLE_ART_PX,
): { artPos: number; frameIndex: number } {
  const safeMoved = Math.max(0, movedArtPx);
  const safeCycle = Math.max(1, cycleArtPx);
  const count = Math.max(1, frameCount);
  const artPos = (previousArtPos + safeMoved) % safeCycle;
  const frameIndex = Math.min(count - 1, Math.floor((artPos / safeCycle) * count));
  return { artPos, frameIndex };
}

/**
 * Detects a genuine right/left supporting leg transfer for subtle footfall dust puffs.
 */
export function detectFootfallTransfer(
  prevSide: 0 | 1 | -1,
  currentFrameIndex: number,
  halfCels: number,
  nowMs: number,
  lastDustAt: number,
): { side: 0 | 1; emitDust: boolean; nextDustAt: number } {
  const side: 0 | 1 = currentFrameIndex >= Math.max(1, halfCels) ? 1 : 0;
  const switched = prevSide !== -1 && prevSide !== side;
  const cooled = nowMs - lastDustAt >= MOBILE_STEP.STEP_DUST_COOLDOWN_MS;
  const emitDust = switched && cooled;
  return { side, emitDust, nextDustAt: emitDust ? nowMs : lastDustAt };
}
