import assert from "node:assert/strict";
import { test } from "node:test";
import {
  WOLVERINE_REGEN_CONFIG,
  applyAuthoritativeRegenSnapshot,
  createWolverineRegenState,
  onWolverineDamage,
  stepWolverineRegen,
  type WolverineRegenContext,
} from "./WolverineRegen";

const MAX_HP = 235;

function baseCtx(overrides: Partial<WolverineRegenContext> = {}): WolverineRegenContext {
  return {
    fighterKey: "wolverine",
    hp: 150,
    maxHp: MAX_HP,
    isPaused: false,
    isBattleOver: false,
    isIntroActive: false,
    inHitstun: false,
    inKnockdown: false,
    inGrabOrFrozen: false,
    defendingUnderPressure: false,
    inSpecialOrChargeOrCinematic: false,
    ...overrides,
  };
}

function advance(
  startState: ReturnType<typeof createWolverineRegenState>,
  startHp: number,
  totalMs: number,
  stepMs: number,
  ctxOverrides: Partial<WolverineRegenContext> = {},
) {
  let state = startState;
  let hp = startHp;
  let totalHealed = 0;
  let elapsed = 0;
  while (elapsed < totalMs - 1e-6) {
    const dt = Math.min(stepMs, totalMs - elapsed);
    const res = stepWolverineRegen(state, dt, baseCtx({ ...ctxOverrides, hp }));
    state = res.state;
    hp += res.healDelta;
    totalHealed += res.healDelta;
    elapsed += dt;
  }
  return { state, hp, totalHealed };
}

test("healing factor config stays within conservative bounds (4s delay, 0.6-0.8%/s, 10-12% cap)", () => {
  assert.equal(WOLVERINE_REGEN_CONFIG.delayMs, 4000);
  assert.ok(WOLVERINE_REGEN_CONFIG.ratePerSec >= 0.006 && WOLVERINE_REGEN_CONFIG.ratePerSec <= 0.008);
  assert.ok(WOLVERINE_REGEN_CONFIG.roundCapFraction >= 0.1 && WOLVERINE_REGEN_CONFIG.roundCapFraction <= 0.12);
  const s = createWolverineRegenState(MAX_HP);
  assert.equal(s.roundCapHp, 28); // floor(235 * 0.12) = 28
});

test("zero healing at 3.9s and accurate 0.7%/s healing after 4.0s", () => {
  const s0 = createWolverineRegenState(MAX_HP);
  const at39 = advance(s0, 150, 3900, 50);
  assert.equal(at39.totalHealed, 0);
  assert.equal(at39.hp, 150);
  assert.equal(at39.state.isHealing, false);

  // Advance 10s more after crossing 4.0s -> expected ~235 * 0.007 * 10 = 16.45 HP -> 16 integer HP
  const at140 = advance(at39.state, at39.hp, 10100, 50);
  assert.equal(at140.totalHealed, 16);
  assert.equal(at140.hp, 166);
  assert.equal(at140.state.isHealing, true);
});

test("any confirmed damage interrupts regen immediately and restarts full 4.0s delay", () => {
  const s0 = createWolverineRegenState(MAX_HP);
  const healing = advance(s0, 150, 6500, 50);
  assert.ok(healing.totalHealed > 0);
  assert.equal(healing.state.isHealing, true);

  const interrupted = onWolverineDamage(healing.state, 1);
  assert.equal(interrupted.timeSinceDamageMs, 0);
  assert.equal(interrupted.healAccumulator, 0);
  assert.equal(interrupted.isHealing, false);
  // Round cap MUST persist across interrupts!
  assert.equal(interrupted.healedThisRound, healing.state.healedThisRound);

  const wait39 = advance(interrupted, healing.hp - 1, 3900, 50);
  assert.equal(wait39.totalHealed, 0);
});

test("regen never heals or advances during pause, hitstun, knockdown, grab, guard pressure, special, intro, or KO", () => {
  const baseReady = advance(createWolverineRegenState(MAX_HP), 150, 3800, 50).state;
  const blockedModes: readonly Partial<WolverineRegenContext>[] = [
    { isPaused: true },
    { inHitstun: true },
    { inKnockdown: true },
    { inGrabOrFrozen: true },
    { defendingUnderPressure: true },
    { inSpecialOrChargeOrCinematic: true },
    { isIntroActive: true },
    { isBattleOver: true },
    { hp: 0 }, // Never revives!
  ];
  for (const mode of blockedModes) {
    const res = advance(baseReady, mode.hp ?? 150, 5000, 50, mode);
    assert.equal(res.totalHealed, 0, `expected 0 heal in mode ${JSON.stringify(mode)}`);
    assert.equal(res.state.isHealing, false, `expected isHealing=false in mode ${JSON.stringify(mode)}`);
  }
});

test("hard 12% round cap (28 HP) and maxHp ceiling are strictly enforced and persist until new round", () => {
  // Heavy damage: plenty of room to heal, must stop cleanly at 28 HP even after 60s
  const capped = advance(createWolverineRegenState(MAX_HP), 60, 60000, 50);
  assert.equal(capped.totalHealed, 28);
  assert.equal(capped.hp, 88);
  assert.equal(capped.state.isHealing, false);

  // Even after taking more damage mid-round, round cap does NOT reset
  const afterDmg = onWolverineDamage(capped.state, 20);
  const tryAgain = advance(afterDmg, 68, 20000, 50);
  assert.equal(tryAgain.totalHealed, 0);

  // Only new round resets cap
  const newRound = createWolverineRegenState(MAX_HP);
  assert.equal(newRound.healedThisRound, 0);
  assert.equal(newRound.roundCapHp, 28);

  // Never heals above maxHp
  const nearFull = advance(createWolverineRegenState(MAX_HP), MAX_HP - 3, 20000, 50);
  assert.equal(nearFull.hp, MAX_HP);
  assert.equal(nearFull.totalHealed, 3);
  assert.equal(nearFull.state.isHealing, false);
});

test("healing factor is strictly FPS-independent across 120, 60, 30, and 20 FPS", () => {
  const results = [8.3333, 16.6667, 33.3333, 50].map((dt) => {
    const r = advance(createWolverineRegenState(MAX_HP), 120, 12000, dt);
    return r.totalHealed;
  });
  // Expected: 8s of healing at 235 * 0.007 = 1.645/s -> 13.16 -> 13 HP across every tick rate
  for (const healed of results) {
    assert.equal(healed, 13, `FPS variance detected: ${JSON.stringify(results)}`);
  }
});

test("non-wolverine fighters never inherit healing factor", () => {
  for (const key of ["batman", "goku", "doom", "ghostrider", "minipekka"]) {
    const res = advance(createWolverineRegenState(MAX_HP), 100, 20000, 50, { fighterKey: key });
    assert.equal(res.totalHealed, 0, `${key} should never heal`);
    assert.equal(res.state.isHealing, false);
  }
});

test("guest applyAuthoritativeRegenSnapshot is idempotent and respects round cap & maxHp", () => {
  const s0 = createWolverineRegenState(MAX_HP);
  const snap = { hp: 155, healedThisRound: 5, roundCapHp: 28, isHealing: true, tickHp: 1 };
  const first = applyAuthoritativeRegenSnapshot(s0, 150, snap, MAX_HP);
  assert.equal(first.appliedDelta, 5);
  assert.equal(first.hp, 155);
  assert.equal(first.state.healedThisRound, 5);

  // Replaying same packet must be a strict no-op (zero duplicate heal)
  const dup = applyAuthoritativeRegenSnapshot(first.state, first.hp, snap, MAX_HP);
  assert.equal(dup.appliedDelta, 0);
  assert.equal(dup.hp, 155);
  assert.equal(dup.state.healedThisRound, 5);

  // Malicious/stale packet claiming > roundCapHp or > maxHp is clamped strictly
  const exploit = applyAuthoritativeRegenSnapshot(
    dup.state,
    dup.hp,
    { hp: 999, healedThisRound: 999, roundCapHp: 28, isHealing: true, tickHp: 200 },
    MAX_HP,
  );
  assert.equal(exploit.state.healedThisRound, 28);
  assert.equal(exploit.hp, 155 + 23); // only 23 remaining in cap
});
