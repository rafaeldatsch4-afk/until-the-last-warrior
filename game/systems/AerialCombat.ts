import type { AerialSpecialMode, AerialSpecialProfile } from "../utils/AerialSpecialCatalog";

export type AerialState =
  | "grounded"
  | "jumping"
  | "falling"
  | "aerial_prep"
  | "aerial_suspend"
  | "aerial_execute"
  | "aerial_recovery"
  | "landing"
  | "aerial_hit";

export type AerialStepEvent =
  | "entered_fall"
  | "suspend_timeout"
  | "landed"
  | "grounded"
  | "hit_recovered";

export type AirComboPhase =
  | "none"
  | "launched"
  | "pursuing"
  | "juggling"
  | "smashing";

export interface AirComboConfig {
  readonly maxAirHits: number;
  readonly damageDecay: readonly number[];
  readonly escapeAfterHits: number;
}

export interface AirComboTrack {
  phase: AirComboPhase;
  hits: number;
  canEscape: boolean;
}

export const DEFAULT_AIR_COMBO_CONFIG: AirComboConfig = {
  maxAirHits: 4,
  damageDecay: [1.0, 0.85, 0.72, 0.6],
  escapeAfterHits: 3,
};

export function createAirComboTrack(): AirComboTrack {
  return { phase: "none", hits: 0, canEscape: false };
}

export function canExtendAirCombo(
  track: AirComboTrack,
  config: AirComboConfig = DEFAULT_AIR_COMBO_CONFIG,
): boolean {
  return track.hits < config.maxAirHits && !track.canEscape;
}

export function computeAirComboDamageScale(
  hitIndex: number,
  config: AirComboConfig = DEFAULT_AIR_COMBO_CONFIG,
): number {
  if (hitIndex <= 0) return config.damageDecay[0] ?? 1;
  const clamped = Math.min(hitIndex, config.damageDecay.length - 1);
  return config.damageDecay[clamped] ?? 0.6;
}

// Calibrado para arco ágil fiel ao UTLW (~250 px de altura, ~0.68s total no ar).
export const AERIAL_MIN_Y = 20;
export const JUMP_APEX_PX = 250;
export const JUMP_INITIAL_VY = -1390;
export const JUMP_UP_GRAVITY = 3860;
export const FALL_GRAVITY = 4880;
export const MAX_FALL_SPEED = 1350;
export const LANDING_LOCK_MS = 95;
export const AIR_HIT_POP_VY = -140;
export const AIR_HIT_STUN_MS = 220;
export const MAX_STEP_DELTA_MS = 50;
export const APEX_VY_BAND = 220;
export const AIR_HORIZONTAL_CONTROL = 0.72;

export interface AerialFighterState {
  state: AerialState;
  y: number;
  groundY: number;
  vy: number;
  vx: number;
  airSpecialUsed: boolean;
  activeMode: AerialSpecialMode | null;
  activeGravityScale: number;
  activeMaxFallSpeed: number;
  activeRecoveryMs: number;
  activeDriftScale: number;
  suspendElapsedMs: number;
  maxSuspendMs: number;
  recoveryRemainingMs: number;
  landingRemainingMs: number;
  hitStunRemainingMs: number;
  actionToken: number;
  startedAirborne: boolean;
  combo: AirComboTrack;
}

export function createAerialState(groundY: number): AerialFighterState {
  return {
    state: "grounded",
    y: groundY,
    groundY,
    vy: 0,
    vx: 0,
    airSpecialUsed: false,
    activeMode: null,
    activeGravityScale: 1,
    activeMaxFallSpeed: MAX_FALL_SPEED,
    activeRecoveryMs: 0,
    activeDriftScale: 0,
    suspendElapsedMs: 0,
    maxSuspendMs: 0,
    recoveryRemainingMs: 0,
    landingRemainingMs: 0,
    hitStunRemainingMs: 0,
    actionToken: 0,
    startedAirborne: false,
    combo: createAirComboTrack(),
  };
}

export function isAirborneState(s: AerialFighterState): boolean {
  return s.state !== "grounded" || s.y < s.groundY - 1;
}

export function isAerialSuspended(s: AerialFighterState): boolean {
  return (
    s.state === "aerial_prep" ||
    s.state === "aerial_suspend" ||
    s.state === "aerial_execute"
  );
}

export function canStartJump(s: AerialFighterState): boolean {
  return s.state === "grounded";
}

export function isInApexBand(s: AerialFighterState): boolean {
  return (s.state === "jumping" || s.state === "falling") && Math.abs(s.vy) <= APEX_VY_BAND;
}

export function canStartAerialSpecial(
  s: AerialFighterState,
  profile: AerialSpecialProfile,
): boolean {
  if (profile.mode === "ground_only") return false;
  if (s.airSpecialUsed) return false;
  if (s.state !== "jumping" && s.state !== "falling") return false;

  if (isInApexBand(s)) return profile.allowDuringApex;
  if (s.state === "jumping") return profile.allowDuringAscent;
  return profile.allowDuringDescent;
}

export function startJump(s: AerialFighterState): AerialFighterState {
  return {
    ...s,
    state: "jumping",
    vy: JUMP_INITIAL_VY,
    vx: 0,
    airSpecialUsed: false,
    activeMode: null,
    activeGravityScale: 1,
    activeMaxFallSpeed: MAX_FALL_SPEED,
    activeRecoveryMs: 0,
    activeDriftScale: AIR_HORIZONTAL_CONTROL,
    suspendElapsedMs: 0,
    maxSuspendMs: 0,
    recoveryRemainingMs: 0,
    landingRemainingMs: 0,
    hitStunRemainingMs: 0,
    actionToken: 0,
    startedAirborne: false,
  };
}

export function beginAerialSpecial(
  s: AerialFighterState,
  profile: AerialSpecialProfile,
  actionToken: number,
): AerialFighterState {
  const vy =
    profile.mode === "suspend"
      ? 0
      : Math.min(Math.max(s.vy * 0.15, 0), profile.maxFallSpeed);
  return {
    ...s,
    state: "aerial_prep",
    vy,
    vx: 0,
    airSpecialUsed: true,
    activeMode: profile.mode,
    activeGravityScale: profile.gravityScale,
    activeMaxFallSpeed: profile.maxFallSpeed,
    activeRecoveryMs: profile.recoveryMs,
    activeDriftScale: profile.horizontalDriftScale,
    suspendElapsedMs: 0,
    maxSuspendMs: Math.max(250, profile.maxSuspendMs),
    recoveryRemainingMs: 0,
    actionToken,
    startedAirborne: true,
  };
}

export function enterAerialSuspend(
  s: AerialFighterState,
  actionToken: number,
): AerialFighterState {
  if (s.actionToken !== actionToken || s.state !== "aerial_prep") return s;
  return { ...s, state: "aerial_suspend" };
}

export function enterAerialExecute(
  s: AerialFighterState,
  actionToken: number,
): AerialFighterState {
  if (
    s.actionToken !== actionToken ||
    (s.state !== "aerial_prep" && s.state !== "aerial_suspend")
  ) {
    return s;
  }
  return { ...s, state: "aerial_execute" };
}

export function finishAerialSpecial(
  s: AerialFighterState,
  actionToken?: number,
): AerialFighterState {
  if (actionToken !== undefined && s.actionToken !== 0 && s.actionToken !== actionToken) {
    return s;
  }
  if (!isAerialSuspended(s) && s.state !== "aerial_recovery") {
    return s;
  }
  if (s.y >= s.groundY - 1) {
    return {
      ...s,
      y: s.groundY,
      vy: 0,
      vx: 0,
      state: "landing",
      landingRemainingMs: LANDING_LOCK_MS,
      airSpecialUsed: false,
      activeMode: null,
      activeGravityScale: 1,
      activeMaxFallSpeed: MAX_FALL_SPEED,
      recoveryRemainingMs: 0,
      suspendElapsedMs: 0,
      maxSuspendMs: 0,
      actionToken: 0,
      startedAirborne: false,
    };
  }
  const recoveryMs = Math.max(60, s.activeRecoveryMs || 180);
  return {
    ...s,
    state: "aerial_recovery",
    vy: Math.max(0, s.vy),
    activeMode: null,
    activeGravityScale: 1,
    activeMaxFallSpeed: MAX_FALL_SPEED,
    recoveryRemainingMs: recoveryMs,
    actionToken: 0,
  };
}

export function interruptAerialOnDamage(
  s: AerialFighterState,
  knockbackDir: -1 | 1 = 1,
): AerialFighterState {
  if (!isAirborneState(s)) return s;
  return {
    ...s,
    state: "aerial_hit",
    vy: Math.min(s.vy, AIR_HIT_POP_VY),
    vx: knockbackDir * 110,
    activeMode: null,
    activeGravityScale: 1,
    activeMaxFallSpeed: MAX_FALL_SPEED,
    suspendElapsedMs: 0,
    maxSuspendMs: 0,
    recoveryRemainingMs: 0,
    hitStunRemainingMs: AIR_HIT_STUN_MS,
    actionToken: 0,
    startedAirborne: false,
  };
}

export function resetAerialToGround(
  s: AerialFighterState,
  groundY = s.groundY,
): AerialFighterState {
  return createAerialState(groundY);
}

export function stepAerialPhysics(
  s: AerialFighterState,
  deltaMs: number,
  inputDir: -1 | 0 | 1,
  horizontalSpeedPxPerSec: number,
): { next: AerialFighterState; events: AerialStepEvent[]; dx: number } {
  const clampedMs = Math.max(0, Math.min(MAX_STEP_DELTA_MS, deltaMs));
  const dt = clampedMs / 1000;
  const events: AerialStepEvent[] = [];
  let next: AerialFighterState = { ...s };
  let dx = 0;

  if (next.state === "grounded") {
    if (next.y < next.groundY - 1) {
      next.state = "falling";
    } else {
      next.y = next.groundY;
      next.vy = 0;
      next.vx = 0;
      next.airSpecialUsed = false;
      next.startedAirborne = false;
      return { next, events, dx: 0 };
    }
  }

  if (next.state === "landing") {
    next.y = next.groundY;
    next.vy = 0;
    next.vx = 0;
    next.landingRemainingMs -= clampedMs;
    if (next.landingRemainingMs <= 0) {
      next.state = "grounded";
      next.landingRemainingMs = 0;
      next.airSpecialUsed = false;
      next.startedAirborne = false;
      next.combo = createAirComboTrack();
      events.push("grounded");
    }
    return { next, events, dx: 0 };
  }

  if (next.state === "jumping") {
    dx = inputDir * horizontalSpeedPxPerSec * AIR_HORIZONTAL_CONTROL * dt;
    next.vy += JUMP_UP_GRAVITY * dt;
    next.y += next.vy * dt;
    if (next.y < AERIAL_MIN_Y) {
      next.y = AERIAL_MIN_Y;
      if (next.vy < 0) next.vy = 0;
    }
    if (next.vy >= 0) {
      next.state = "falling";
      events.push("entered_fall");
    }
    return { next, events, dx };
  }

  if (isAerialSuspended(next)) {
    next.suspendElapsedMs += clampedMs;
    dx = inputDir * horizontalSpeedPxPerSec * next.activeDriftScale * dt;
    if (next.activeGravityScale > 0) {
      next.vy = Math.min(
        next.activeMaxFallSpeed,
        next.vy + FALL_GRAVITY * next.activeGravityScale * dt,
      );
      next.y += next.vy * dt;
    }
    if (next.y < AERIAL_MIN_Y) {
      next.y = AERIAL_MIN_Y;
      if (next.vy < 0) next.vy = 0;
    }
    if (next.suspendElapsedMs >= next.maxSuspendMs) {
      events.push("suspend_timeout");
      next = finishAerialSpecial(next);
      return { next, events, dx };
    }
    if (next.activeGravityScale > 0 && next.y >= next.groundY) {
      next.y = next.groundY;
      next.vy = 0;
    }
    return { next, events, dx };
  }

  if (next.state === "aerial_recovery") {
    next.recoveryRemainingMs -= clampedMs;
    if (next.y < next.groundY - 1) {
      // Leve retomada da gravidade já no fim da recuperação para transição suave.
      next.vy = Math.min(260, next.vy + FALL_GRAVITY * 0.18 * dt);
      next.y = Math.min(next.groundY, next.y + next.vy * dt);
    }
    if (next.recoveryRemainingMs <= 0) {
      next.recoveryRemainingMs = 0;
      next.startedAirborne = false;
      if (next.y >= next.groundY - 1) {
        next.y = next.groundY;
        next.vy = 0;
        next.state = "landing";
        next.landingRemainingMs = LANDING_LOCK_MS;
        next.airSpecialUsed = false;
        events.push("landed");
      } else {
        next.state = "falling";
        events.push("entered_fall");
      }
    }
    return { next, events, dx: 0 };
  }

  if (next.state === "aerial_hit") {
    next.hitStunRemainingMs -= clampedMs;
    dx = next.vx * dt;
    next.vx *= Math.pow(0.25, dt);
    next.vy = Math.min(MAX_FALL_SPEED, next.vy + FALL_GRAVITY * dt);
    next.y += next.vy * dt;
    if (next.y < AERIAL_MIN_Y) {
      next.y = AERIAL_MIN_Y;
      if (next.vy < 0) next.vy = 0;
    }
    if (next.y >= next.groundY) {
      next.y = next.groundY;
      next.vy = 0;
      next.vx = 0;
      next.state = "landing";
      next.landingRemainingMs = LANDING_LOCK_MS;
      next.hitStunRemainingMs = 0;
      next.airSpecialUsed = false;
      next.startedAirborne = false;
      events.push("landed");
    } else if (next.hitStunRemainingMs <= 0) {
      next.hitStunRemainingMs = 0;
      next.state = "falling";
      events.push("hit_recovered");
    }
    return { next, events, dx };
  }

  // falling
  dx = inputDir * horizontalSpeedPxPerSec * AIR_HORIZONTAL_CONTROL * dt;
  next.vy = Math.min(MAX_FALL_SPEED, next.vy + FALL_GRAVITY * dt);
  next.y += next.vy * dt;
  if (next.y >= next.groundY) {
    next.y = next.groundY;
    next.vy = 0;
    next.vx = 0;
    next.state = "landing";
    next.landingRemainingMs = LANDING_LOCK_MS;
    next.airSpecialUsed = false;
    next.startedAirborne = false;
    events.push("landed");
  }
  return { next, events, dx };
}
