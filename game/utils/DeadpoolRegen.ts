/**
 * Deadpool (UTLW V7.43 WIP) — Balanced Healing Factor state machine.
 *
 * Calibrated specifically lower than close-range-only brawlers because
 * Deadpool has agile mobility and a stylized ranged pistol KI option:
 * - Delay after last confirmed damage: 5.0 s (5000 ms) — 0 heal at 4.9 s.
 * - Rate: 0.5% of maxHp per second (e.g. 1.15 HP/s at maxHp 230).
 * - Hard round cap: 10% of maxHp per round (e.g. 23 HP at maxHp 230).
 * - Blocked during: hitstun, knockdown, guard under pressure, KI charge,
 *   active specials, cinematics, intro, pause, KO (never revives), or hp >= maxHp.
 * - Instant delay reset on any confirmed damage.
 * - Round budget resets ONLY on a new round (never on pause, flip, attack, or reconnect).
 * - Host-authoritative snapshot helpers for isolated online_pvp convergence
 *   with zero duplicate guest ticks.
 *
 * Pure deterministic module (zero Phaser / DOM / Firebase dependencies).
 */

export const DEADPOOL_REGEN_DELAY_MS = 5000;
export const DEADPOOL_REGEN_RATE_PER_SEC = 0.005; // 0.5% maxHp / s
export const DEADPOOL_REGEN_ROUND_CAP_RATIO = 0.10; // 10% maxHp / round
export const DEADPOOL_REGEN_MAX_STEP_MS = 250; // Guard against timer spikes

export interface DeadpoolRegenState {
  maxHp: number;
  roundCapHp: number;
  timeSinceDamageMs: number;
  healedThisRound: number;
  fractionalBuffer: number;
  active: boolean;
  lastEmittedSeq: number;
}

export interface DeadpoolRegenGates {
  isDeadpool: boolean;
  hp: number;
  maxHp: number;
  isKo?: boolean;
  isPaused?: boolean;
  isIntro?: boolean;
  isCinematic?: boolean;
  isHitstun?: boolean;
  isKnockdown?: boolean;
  isGuardUnderPressure?: boolean;
  isChargingKi?: boolean;
  isSpecialActive?: boolean;
  isHost?: boolean; // Defaults to true for offline/single-player; false suppresses Guest local ticks
}

export interface DeadpoolRegenTickResult {
  hp: number;
  healed: number;
  active: boolean;
  capReached: boolean;
  shouldEmitSnapshot: boolean;
}

export interface DeadpoolRegenSnapshot {
  type: "regen";
  isPlayer: boolean;
  seq: number;
  hp: number;
  healed: number;
  totalHealed: number;
  cap: number;
  active: boolean;
}

/**
 * Computes the strict integer HP healing budget for a round.
 * At maxHp = 230 and ratio = 0.10 -> 23 HP/round.
 */
export function computeDeadpoolRoundCap(maxHp: number): number {
  if (!Number.isFinite(maxHp) || maxHp <= 0) return 0;
  return Math.max(0, Math.floor(maxHp * DEADPOOL_REGEN_ROUND_CAP_RATIO));
}

export function createDeadpoolRegenState(maxHp: number): DeadpoolRegenState {
  const safeMax = Number.isFinite(maxHp) && maxHp > 0 ? Math.floor(maxHp) : 0;
  return {
    maxHp: safeMax,
    roundCapHp: computeDeadpoolRoundCap(safeMax),
    timeSinceDamageMs: 0,
    healedThisRound: 0,
    fractionalBuffer: 0,
    active: false,
    lastEmittedSeq: 0,
  };
}

/**
 * Reset ONLY at the start of a new round (never on pause, flip, attack, or reconnect).
 */
export function resetDeadpoolRegenForNewRound(
  state: DeadpoolRegenState,
  maxHp?: number,
): void {
  const safeMax =
    maxHp !== undefined && Number.isFinite(maxHp) && maxHp > 0
      ? Math.floor(maxHp)
      : state.maxHp;
  state.maxHp = safeMax;
  state.roundCapHp = computeDeadpoolRoundCap(safeMax);
  state.timeSinceDamageMs = 0;
  state.healedThisRound = 0;
  state.fractionalBuffer = 0;
  state.active = false;
  // Keep lastEmittedSeq monotonic across rounds so stale online snapshots stay rejected.
}

/**
 * Call immediately on any confirmed HP damage dealt to Deadpool.
 * Resets the 5.0 s delay and drops fractional heal progress without resetting round budget.
 */
export function notifyDeadpoolDamaged(state: DeadpoolRegenState, damageAmount: number): void {
  if (!Number.isFinite(damageAmount) || damageAmount <= 0) return;
  state.timeSinceDamageMs = 0;
  state.fractionalBuffer = 0;
  state.active = false;
}

export function isDeadpoolRegenBlocked(gates: DeadpoolRegenGates): boolean {
  if (!gates.isDeadpool) return true;
  if (gates.isHost === false) return true;
  if (!Number.isFinite(gates.hp) || !Number.isFinite(gates.maxHp)) return true;
  if (gates.maxHp <= 0 || gates.hp <= 0 || gates.hp >= gates.maxHp) return true;
  return Boolean(
    gates.isKo ||
      gates.isPaused ||
      gates.isIntro ||
      gates.isCinematic ||
      gates.isHitstun ||
      gates.isKnockdown ||
      gates.isGuardUnderPressure ||
      gates.isChargingKi ||
      gates.isSpecialActive,
  );
}

/**
 * Advances Deadpool's healing factor using real elapsed game time (FPS-independent).
 * Accumulates fractional HP so 120 / 60 / 30 / 20 FPS converge identically.
 */
export function stepDeadpoolRegen(
  state: DeadpoolRegenState,
  deltaMs: number,
  gates: DeadpoolRegenGates,
): DeadpoolRegenTickResult {
  const currentHp = Math.max(0, Math.min(gates.maxHp, gates.hp));
  const capReached = state.healedThisRound >= state.roundCapHp;

  if (!Number.isFinite(deltaMs) || deltaMs <= 0) {
    return {
      hp: currentHp,
      healed: 0,
      active: state.active,
      capReached,
      shouldEmitSnapshot: false,
    };
  }

  if (gates.isPaused || gates.isIntro || gates.isKo || currentHp <= 0 || !gates.isDeadpool) {
    const wasActive = state.active;
    state.active = false;
    return {
      hp: currentHp,
      healed: 0,
      active: false,
      capReached,
      shouldEmitSnapshot: wasActive,
    };
  }

  // Guest never executes authoritative local healing ticks.
  if (gates.isHost === false) {
    return {
      hp: currentHp,
      healed: 0,
      active: state.active,
      capReached,
      shouldEmitSnapshot: false,
    };
  }

  // Hard guard: sync maxHp/cap safely only upward/valid without resetting healedThisRound.
  if (state.maxHp <= 0 && gates.maxHp > 0) {
    state.maxHp = Math.floor(gates.maxHp);
    state.roundCapHp = computeDeadpoolRoundCap(state.maxHp);
  }

  if (isDeadpoolRegenBlocked(gates) || capReached) {
    const wasActive = state.active;
    state.active = false;
    // While actively blocked by combat states (hitstun, knockdown, guard pressure,
    // charge, special, cinematic), do not accrue the quiet-delay clock or heal buffer.
    if (
      gates.isHitstun ||
      gates.isKnockdown ||
      gates.isGuardUnderPressure ||
      gates.isChargingKi ||
      gates.isSpecialActive ||
      gates.isCinematic
    ) {
      state.fractionalBuffer = 0;
    }
    return {
      hp: currentHp,
      healed: 0,
      active: false,
      capReached: state.healedThisRound >= state.roundCapHp,
      shouldEmitSnapshot: wasActive,
    };
  }

  // Process in bounded substeps to prevent timer-spike exploits while staying FPS-independent.
  const safeDeltaMs = Math.min(deltaMs, DEADPOOL_REGEN_MAX_STEP_MS);
  const wasActive = state.active;
  let totalHealedThisStep = 0;
  let nextHp = currentHp;
  let remainingMs = safeDeltaMs;

  if (state.timeSinceDamageMs < DEADPOOL_REGEN_DELAY_MS) {
    const needed = DEADPOOL_REGEN_DELAY_MS - state.timeSinceDamageMs;
    if (remainingMs <= needed) {
      state.timeSinceDamageMs += remainingMs;
      state.active = false;
      return {
        hp: nextHp,
        healed: 0,
        active: false,
        capReached: false,
        shouldEmitSnapshot: wasActive,
      };
    }
    state.timeSinceDamageMs = DEADPOOL_REGEN_DELAY_MS;
    remainingMs -= needed;
  }

  const remainingBudget = Math.max(0, state.roundCapHp - state.healedThisRound);
  const maxMissing = Math.max(0, gates.maxHp - nextHp);
  const maxAllowed = Math.min(remainingBudget, maxMissing);

  if (maxAllowed <= 0) {
    state.active = false;
    return {
      hp: nextHp,
      healed: 0,
      active: false,
      capReached: state.healedThisRound >= state.roundCapHp,
      shouldEmitSnapshot: wasActive,
    };
  }

  state.active = true;
  const hpPerMs = (gates.maxHp * DEADPOOL_REGEN_RATE_PER_SEC) / 1000;
  state.fractionalBuffer += remainingMs * hpPerMs;

  const wholeHeal = Math.floor(state.fractionalBuffer);
  if (wholeHeal > 0) {
    const applied = Math.min(wholeHeal, maxAllowed);
    state.fractionalBuffer = Math.max(0, state.fractionalBuffer - wholeHeal);
    nextHp = Math.min(gates.maxHp, nextHp + applied);
    state.healedThisRound += applied;
    totalHealedThisStep = applied;
    if (state.healedThisRound >= state.roundCapHp || nextHp >= gates.maxHp) {
      state.active = false;
      state.fractionalBuffer = 0;
    }
  }

  return {
    hp: nextHp,
    healed: totalHealedThisStep,
    active: state.active,
    capReached: state.healedThisRound >= state.roundCapHp,
    shouldEmitSnapshot: totalHealedThisStep > 0 || wasActive !== state.active,
  };
}

/**
 * Creates a monotonic host-authoritative regen snapshot for online_pvp sync.
 */
export function createDeadpoolRegenSnapshot(
  state: DeadpoolRegenState,
  isPlayer: boolean,
  hp: number,
  healed: number,
): DeadpoolRegenSnapshot {
  state.lastEmittedSeq += 1;
  return {
    type: "regen",
    isPlayer,
    seq: state.lastEmittedSeq,
    hp: Math.max(0, Math.min(state.maxHp > 0 ? state.maxHp : hp, hp)),
    healed: Math.max(0, healed),
    totalHealed: state.healedThisRound,
    cap: state.roundCapHp,
    active: state.active,
  };
}

/**
 * Applies a host-authoritative regen snapshot on the Guest idempotently.
 * Rejects stale/duplicate sequence numbers and never revives a KO'd fighter.
 */
export function applyAuthoritativeDeadpoolRegenSnapshot(
  state: DeadpoolRegenState,
  currentHp: number,
  snapshot: DeadpoolRegenSnapshot,
): { applied: boolean; hp: number; active: boolean } {
  if (snapshot.type !== "regen") {
    return { applied: false, hp: currentHp, active: state.active };
  }
  if (!Number.isFinite(snapshot.seq) || snapshot.seq <= state.lastEmittedSeq) {
    return { applied: false, hp: currentHp, active: state.active };
  }
  if (currentHp <= 0) {
    // Never revive a knocked-out fighter via a late packet.
    state.lastEmittedSeq = snapshot.seq;
    state.active = false;
    return { applied: false, hp: 0, active: false };
  }
  const safeCap = snapshot.cap >= 0 ? Math.min(state.roundCapHp, snapshot.cap) : state.roundCapHp;
  const clampedTotal = Math.max(state.healedThisRound, Math.min(safeCap, snapshot.totalHealed));
  const maxHp = state.maxHp > 0 ? state.maxHp : Math.max(currentHp, snapshot.hp);
  const clampedHp = Math.max(0, Math.min(maxHp, snapshot.hp));

  state.lastEmittedSeq = snapshot.seq;
  state.healedThisRound = clampedTotal;
  state.active = Boolean(snapshot.active) && clampedHp > 0 && clampedHp < maxHp && clampedTotal < safeCap;
  return { applied: true, hp: clampedHp, active: state.active };
}
