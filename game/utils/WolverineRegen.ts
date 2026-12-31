/**
 * Wolverine (UTLW V7.43) — Balanced Healing Factor (pure, standalone, opt-in).
 *
 * Design parameters (conservative, zero power creep):
 * - Passive exclusive to `fighterKey === "wolverine"`.
 * - Delay: 4.0 s (`4000 ms`) consecutive without taking confirmed damage.
 * - Rate: 0.7% of `maxHp` per second (`~1.645 HP/s` at `235 maxHp`).
 * - Hard round cap: 12% of `maxHp` per round (`Math.floor(235 * 0.12) = 28 HP`).
 * - Instant interrupt on any confirmed damage (`damage > 0`), resetting delay to 0.
 * - Pauses (zero clock advance / zero heal) during hitstun, knockdown, grab/freeze,
 *   extended guard under pressure, active special/charge/cinematic, intro, pause, or KO.
 * - Never exceeds `maxHp`, never revives from `hp <= 0`, never multiplies with transform.
 * - Online authoritative: only Host computes ticks; Guest applies snapshots idempotently.
 * - Resets ONLY via `createWolverineRegenState(maxHp)` at the start of a new round.
 */

export const WOLVERINE_REGEN_CONFIG = {
  delayMs: 4000,
  ratePerSec: 0.007,
  roundCapFraction: 0.12,
  tickStepHp: 1,
  maxDeltaClampMs: 250,
} as const;

export interface WolverineRegenState {
  /** Consecutive eligible milliseconds elapsed since last confirmed damage. */
  timeSinceDamageMs: number;
  /** Fractional HP accumulated after crossing `delayMs`. */
  healAccumulator: number;
  /** Total integer HP already restored during the current round. */
  healedThisRound: number;
  /** Hard maximum HP allowed to regenerate in this round (`floor(maxHp * 0.12)`). */
  roundCapHp: number;
  /** True only while eligible, past delay, under cap, and below `maxHp`. */
  isHealing: boolean;
  /** Integer HP restored on the most recent step (`0` when idle or blocked). */
  lastTickHp: number;
}

export interface WolverineRegenContext {
  fighterKey: string | undefined | null;
  hp: number;
  maxHp: number;
  isPaused: boolean;
  isBattleOver: boolean;
  isIntroActive: boolean;
  inHitstun: boolean;
  inKnockdown: boolean;
  inGrabOrFrozen: boolean;
  defendingUnderPressure: boolean;
  inSpecialOrChargeOrCinematic: boolean;
}

export interface WolverineRegenStepResult {
  state: WolverineRegenState;
  healDelta: number;
}

export interface WolverineRegenSnapshot {
  hp: number;
  healedThisRound: number;
  roundCapHp: number;
  isHealing: boolean;
  tickHp: number;
}

/** Allocate fresh healing-factor state strictly at the start of a new round. */
export function createWolverineRegenState(maxHp: number): WolverineRegenState {
  const safeMax = Math.max(1, Math.floor(Number.isFinite(maxHp) ? maxHp : 1));
  return {
    timeSinceDamageMs: 0,
    healAccumulator: 0,
    healedThisRound: 0,
    roundCapHp: Math.floor(safeMax * WOLVERINE_REGEN_CONFIG.roundCapFraction),
    isHealing: false,
    lastTickHp: 0,
  };
}

/** Immediately interrupt regen and restart the 4.0 s delay on any confirmed damage. */
export function onWolverineDamage(
  state: WolverineRegenState,
  damage: number,
): WolverineRegenState {
  if (!Number.isFinite(damage) || damage <= 0) return state;
  return {
    ...state,
    timeSinceDamageMs: 0,
    healAccumulator: 0,
    isHealing: false,
    lastTickHp: 0,
  };
}

/**
 * Advance Wolverine's healing factor by real frame delta (`deltaMs`), clamped to
 * avoid giant resume spikes while staying FPS-independent across 20–120 FPS.
 */
export function stepWolverineRegen(
  state: WolverineRegenState,
  deltaMs: number,
  ctx: WolverineRegenContext,
): WolverineRegenStepResult {
  const key = (ctx.fighterKey || "").toLowerCase();
  const safeMax = Math.max(1, Math.floor(ctx.maxHp));
  const safeHp = Math.max(0, Math.min(safeMax, ctx.hp));
  const remainingCap = Math.max(0, state.roundCapHp - state.healedThisRound);

  // Hard off-conditions: wrong fighter, KO, battle end, intro, full HP, or exhausted cap
  if (
    key !== "wolverine" ||
    safeHp <= 0 ||
    ctx.isBattleOver ||
    ctx.isIntroActive ||
    safeHp >= safeMax ||
    remainingCap <= 0
  ) {
    return {
      state: {
        ...state,
        healAccumulator: 0,
        isHealing: false,
        lastTickHp: 0,
      },
      healDelta: 0,
    };
  }

  // Pause freezes the healing clock completely (no progress, no healing)
  if (ctx.isPaused) {
    return {
      state: {
        ...state,
        isHealing: false,
        lastTickHp: 0,
      },
      healDelta: 0,
    };
  }

  // Blocked combat states pause eligibility and clear fractional accumulator
  if (
    ctx.inHitstun ||
    ctx.inKnockdown ||
    ctx.inGrabOrFrozen ||
    ctx.defendingUnderPressure ||
    ctx.inSpecialOrChargeOrCinematic
  ) {
    return {
      state: {
        ...state,
        healAccumulator: 0,
        isHealing: false,
        lastTickHp: 0,
      },
      healDelta: 0,
    };
  }

  const dt = Math.max(
    0,
    Math.min(
      WOLVERINE_REGEN_CONFIG.maxDeltaClampMs,
      Number.isFinite(deltaMs) ? deltaMs : 0,
    ),
  );
  if (dt <= 0) {
    return {
      state: {
        ...state,
        isHealing: false,
        lastTickHp: 0,
      },
      healDelta: 0,
    };
  }

  const prevElapsed = state.timeSinceDamageMs;
  const nextElapsed = prevElapsed + dt;

  // Delay gate: zero healing before crossing delayMs (e.g. 3.9 s -> 0 heal)
  if (nextElapsed <= WOLVERINE_REGEN_CONFIG.delayMs) {
    return {
      state: {
        ...state,
        timeSinceDamageMs: nextElapsed,
        healAccumulator: 0,
        isHealing: false,
        lastTickHp: 0,
      },
      healDelta: 0,
    };
  }

  // Only the portion of this frame past `delayMs` contributes to healing
  const activeStart = Math.max(prevElapsed, WOLVERINE_REGEN_CONFIG.delayMs);
  const healMs = Math.max(0, nextElapsed - activeStart);
  const nextAcc =
    state.healAccumulator +
    safeMax * WOLVERINE_REGEN_CONFIG.ratePerSec * (healMs / 1000);

  const stepUnit = WOLVERINE_REGEN_CONFIG.tickStepHp;
  const rawUnits = Math.floor(nextAcc / stepUnit) * stepUnit;
  const missingHp = Math.max(0, safeMax - safeHp);
  const healDelta = Math.max(0, Math.min(rawUnits, missingHp, remainingCap));
  const healedThisRound = state.healedThisRound + healDelta;
  const remAcc = healDelta > 0 ? Math.max(0, nextAcc - healDelta) : nextAcc;
  const nextHp = safeHp + healDelta;
  const stillCanHeal = nextHp < safeMax && healedThisRound < state.roundCapHp;

  return {
    state: {
      timeSinceDamageMs: nextElapsed,
      healAccumulator: stillCanHeal ? remAcc : 0,
      healedThisRound,
      roundCapHp: state.roundCapHp,
      isHealing: healDelta > 0 || stillCanHeal,
      lastTickHp: healDelta,
    },
    healDelta,
  };
}

/**
 * Guest-side idempotent application of an authoritative Host regen snapshot.
 * Prevents duplicate ticks, over-healing past `maxHp`, or exceeding `roundCapHp`.
 */
export function applyAuthoritativeRegenSnapshot(
  currentState: WolverineRegenState,
  currentHp: number,
  snapshot: WolverineRegenSnapshot,
  maxHp: number,
): { state: WolverineRegenState; hp: number; appliedDelta: number } {
  const safeMax = Math.max(1, Math.floor(maxHp));
  if (currentHp <= 0 || currentState.healedThisRound >= currentState.roundCapHp) {
    return {
      state: { ...currentState, isHealing: false, lastTickHp: 0 },
      hp: Math.max(0, Math.min(safeMax, currentHp)),
      appliedDelta: 0,
    };
  }

  const nextHealed = Math.max(
    currentState.healedThisRound,
    Math.min(currentState.roundCapHp, Math.floor(snapshot.healedThisRound)),
  );
  const allowedByCap = Math.max(0, nextHealed - currentState.healedThisRound);
  const targetHp = Math.max(0, Math.min(safeMax, Math.floor(snapshot.hp)));
  const appliedDelta = Math.max(
    0,
    Math.min(allowedByCap, Math.max(0, targetHp - currentHp)),
  );
  const nextHp = Math.min(safeMax, currentHp + appliedDelta);
  const stillCanHeal = nextHp < safeMax && nextHealed < currentState.roundCapHp;

  return {
    state: {
      ...currentState,
      healedThisRound: nextHealed,
      isHealing: Boolean(snapshot.isHealing) && (appliedDelta > 0 || stillCanHeal),
      lastTickHp: appliedDelta,
    },
    hp: nextHp,
    appliedDelta,
  };
}
