import test from "node:test";
import assert from "node:assert/strict";
import {
  DEADPOOL_REGEN_DELAY_MS,
  DEADPOOL_REGEN_RATE_PER_SEC,
  DEADPOOL_REGEN_ROUND_CAP_RATIO,
  applyAuthoritativeDeadpoolRegenSnapshot,
  computeDeadpoolRoundCap,
  createDeadpoolRegenSnapshot,
  createDeadpoolRegenState,
  notifyDeadpoolDamaged,
  resetDeadpoolRegenForNewRound,
  stepDeadpoolRegen,
} from "./DeadpoolRegen.ts";

const MAX_HP = 230;

function baseGates(hp: number) {
  return { isDeadpool: true, hp, maxHp: MAX_HP };
}

function advanceMs(
  state: ReturnType<typeof createDeadpoolRegenState>,
  totalMs: number,
  stepMs: number,
  initialHp: number,
  gateOverrides: Partial<ReturnType<typeof baseGates> & Record<string, boolean>> = {},
) {
  let hp = initialHp;
  let totalHealed = 0;
  let elapsed = 0;
  while (elapsed < totalMs - 1e-9) {
    const dt = Math.min(stepMs, totalMs - elapsed);
    const res = stepDeadpoolRegen(state, dt, { ...baseGates(hp), ...gateOverrides });
    hp = res.hp;
    totalHealed += res.healed;
    elapsed += dt;
  }
  return { hp, totalHealed };
}

test("constants match calibrated Deadpool Healing Factor spec", () => {
  assert.equal(DEADPOOL_REGEN_DELAY_MS, 5000);
  assert.equal(DEADPOOL_REGEN_RATE_PER_SEC, 0.005);
  assert.equal(DEADPOOL_REGEN_ROUND_CAP_RATIO, 0.1);
  assert.equal(computeDeadpoolRoundCap(MAX_HP), 23);
});

test("zero healing occurs at 4.9 s; begins strictly at >= 5.0 s", () => {
  const state = createDeadpoolRegenState(MAX_HP);
  const at4900 = advanceMs(state, 4900, 100, 150);
  assert.equal(at4900.hp, 150);
  assert.equal(at4900.totalHealed, 0);
  assert.equal(state.active, false);

  // Advance 1000 ms more -> 100 ms completes delay, 900 ms heals at 1.15 HP/s = 1.035 -> 1 HP
  const afterDelay = advanceMs(state, 1000, 100, at4900.hp);
  assert.equal(afterDelay.totalHealed, 1);
  assert.equal(afterDelay.hp, 151);
  assert.equal(state.active, true);
});

test("healing rate matches 0.5% maxHp/s (1.15 HP/s at 230 maxHp)", () => {
  const state = createDeadpoolRegenState(MAX_HP);
  // Complete 5.0 s delay
  advanceMs(state, 5000, 50, 120);
  // Over 10 s: 10 * 1.15 = 11.5 -> 11 whole HP healed
  const result = advanceMs(state, 10000, 50, 120);
  assert.equal(result.totalHealed, 11);
  assert.equal(result.hp, 131);
});

test("enforces strict 10% round cap (23 HP at 230 maxHp) and only resets on new round", () => {
  const state = createDeadpoolRegenState(MAX_HP);
  const longRun = advanceMs(state, 45000, 50, 100);
  assert.equal(longRun.totalHealed, 23);
  assert.equal(longRun.hp, 123);
  assert.equal(state.healedThisRound, 23);
  assert.equal(state.active, false);

  // Even after taking new damage and waiting again in the same round, cap holds.
  notifyDeadpoolDamaged(state, 20);
  const afterMoreDamage = advanceMs(state, 15000, 50, 103);
  assert.equal(afterMoreDamage.totalHealed, 0);
  assert.equal(afterMoreDamage.hp, 103);

  // New round resets budget cleanly.
  resetDeadpoolRegenForNewRound(state, MAX_HP);
  assert.equal(state.healedThisRound, 0);
  const nextRound = advanceMs(state, 8000, 50, 103);
  assert.ok(nextRound.totalHealed > 0);
});

test("confirmed damage resets the 5.0 s delay immediately", () => {
  const state = createDeadpoolRegenState(MAX_HP);
  advanceMs(state, 4800, 100, 160);
  notifyDeadpoolDamaged(state, 10);
  const res = advanceMs(state, 4900, 100, 150);
  assert.equal(res.totalHealed, 0);
  assert.equal(res.hp, 150);
  assert.equal(state.active, false);
});

test("blocked during hitstun, knockdown, guard pressure, charge, special, cinematic, pause, intro, KO, and non-Deadpool", () => {
  const blockedStates = [
    { isHitstun: true },
    { isKnockdown: true },
    { isGuardUnderPressure: true },
    { isChargingKi: true },
    { isSpecialActive: true },
    { isCinematic: true },
    { isPaused: true },
    { isIntro: true },
    { isKo: true },
  ] as const;

  for (const override of blockedStates) {
    const state = createDeadpoolRegenState(MAX_HP);
    advanceMs(state, 5000, 100, 140);
    const out = advanceMs(state, 4000, 100, 140, override);
    assert.equal(out.totalHealed, 0, `must not heal when ${JSON.stringify(override)}`);
    assert.equal(out.hp, 140);
    assert.equal(state.active, false);
  }

  // Never revives from 0 HP and never exceeds maxHp
  const koState = createDeadpoolRegenState(MAX_HP);
  assert.equal(stepDeadpoolRegen(koState, 200, { ...baseGates(0), isKo: true }).hp, 0);
  const fullState = createDeadpoolRegenState(MAX_HP);
  advanceMs(fullState, 5000, 100, 229);
  const capped = advanceMs(fullState, 5000, 100, 229);
  assert.equal(capped.hp, MAX_HP);
  assert.equal(capped.totalHealed, 1);

  // Never heals non-Deadpool fighters
  const otherState = createDeadpoolRegenState(MAX_HP);
  const otherRes = advanceMs(otherState, 10000, 100, 100, { isDeadpool: false });
  assert.equal(otherRes.totalHealed, 0);
});

test("FPS-independent convergence across 120, 60, 30, and 20 FPS", () => {
  const fpsList = [120, 60, 30, 20];
  const healedTotals = fpsList.map((fps) => {
    const state = createDeadpoolRegenState(MAX_HP);
    const stepMs = 1000 / fps;
    // 5s delay + 10s healing = 15s total
    const out = advanceMs(state, 15000, stepMs, 100);
    return out.totalHealed;
  });

  // All frame rates should heal exactly 11 HP (floor(10 * 1.15))
  assert.deepEqual(healedTotals, [11, 11, 11, 11]);
});

test("host-authoritative snapshots converge on guest with zero duplicate ticks and reject stale packets", () => {
  const host = createDeadpoolRegenState(MAX_HP);
  const guest = createDeadpoolRegenState(MAX_HP);

  // Guest local tick is strictly suppressed
  const guestLocal = stepDeadpoolRegen(guest, 200, { ...baseGates(150), isHost: false });
  assert.equal(guestLocal.healed, 0);
  assert.equal(guestLocal.shouldEmitSnapshot, false);

  advanceMs(host, 5000, 100, 150);
  const tick = stepDeadpoolRegen(host, 200, { ...baseGates(150), isHost: true });
  const tick2 = stepDeadpoolRegen(host, 200, { ...baseGates(tick.hp), isHost: true });
  const tick3 = stepDeadpoolRegen(host, 200, { ...baseGates(tick2.hp), isHost: true });
  const tick4 = stepDeadpoolRegen(host, 200, { ...baseGates(tick3.hp), isHost: true });
  const tick5 = stepDeadpoolRegen(host, 200, { ...baseGates(tick4.hp), isHost: true });

  const snap = createDeadpoolRegenSnapshot(host, true, tick5.hp, tick5.healed);
  assert.equal(snap.hp, 151);

  const firstApply = applyAuthoritativeDeadpoolRegenSnapshot(guest, 150, snap);
  assert.equal(firstApply.applied, true);
  assert.equal(firstApply.hp, 151);
  assert.equal(guest.healedThisRound, host.healedThisRound);

  // Replaying same seq is ignored idempotently
  const dupApply = applyAuthoritativeDeadpoolRegenSnapshot(guest, 151, snap);
  assert.equal(dupApply.applied, false);
  assert.equal(dupApply.hp, 151);

  // Never revives KO'd fighter via late snapshot
  const lateSnap = createDeadpoolRegenSnapshot(host, true, 152, 1);
  const koApply = applyAuthoritativeDeadpoolRegenSnapshot(guest, 0, lateSnap);
  assert.equal(koApply.applied, false);
  assert.equal(koApply.hp, 0);
});
