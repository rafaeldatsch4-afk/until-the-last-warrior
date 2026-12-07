import test from "node:test";
import assert from "node:assert/strict";
import { BattleAI } from "../battle/BattleAI";
import { maxTransformLevel, specialKiCost } from "./FighterRules";

function fight(difficulty: number) {
  const calls: string[] = [];
  const events: {delay: number; callback: () => void; removed: boolean; remove(): void}[] = [];
  function timer(delay: number, callback: () => void) {
    const event = { delay, callback, removed: false, remove() { this.removed = true; } };
    events.push(event);
    return event;
  }
  const aura = { setVisible() {return this;}, setScale() {return this;}, setAlpha() {return this;} };
  const scene = {
    frozen: false,
    isDioActionLocked() { return this.frozen; },
    gameState: {difficulty, gameMode: "single"}, scene: {isActive: () => true},
    time: {now: 700, addEvent: (e: {delay: number; callback: () => void}) => timer(e.delay,e.callback), delayedCall: timer},
    player: {x: 0}, enemy: {x: 100, anims: {}, play() {}}, p2Aura: aura, getAnimKey: () => "guard",
    playerHp: 100, enemyHp: 100, playerKi: 0, playerData: {maxHp: 100},
    enemyData: {maxHp: 100, key: "gohan", transformAvailable: false},
    p1StunnedUntil: 0, enemyKi: 0, enemyTransformLevel: 1, p1ActionActive: false, enemyDefending: false,
    performSpecial: (_p: boolean, superMove: boolean) => calls.push(superMove ? "super" : "special"),
    performAttack: (_p: boolean, type: string) => calls.push(type),
    performTransform: () => calls.push("transform"),
  };
  return {ai: new BattleAI(scene), scene, calls, events};
}

for (const difficulty of [0,1,2]) {
  test(`KI, guard expiry and transformations at difficulty ${difficulty}`, t => {
    let roll = 0.30;
    t.mock.method(Math,"random",() => roll);
    const {ai,scene:s,calls,events} = fight(difficulty);
    ai.startAILoop();
    assert.deepEqual(events.map(e=>e.delay),[[2000,1200,700][difficulty],300]);
    for (const state of ["standard","punish","lowPlayer","lowCPU","highPlayerKi"]) {
      s.p1StunnedUntil = state === "punish" ? 900 : 0;
      s.playerHp = state === "lowPlayer" ? 10 : 100;
      s.enemyHp = state === "lowCPU" ? 10 : 100;
      s.playerKi = state === "highPlayerKi" ? 85 : 0;
      for (const [ki, expected] of [[49,"basic"],[50,"special"],[99,"basic"],[100,"super"]] as const) {
        for (const distance of [90,120,390]) {
          // High player KI normally chooses a regular special on the [0.4,0.6) roll.
          roll = state === "highPlayerKi" ? 0.5 : 0.3;
          s.enemyKi=ki; s.enemy.x=distance; calls.length=0;
          ai.enemyDecide();
          const intended = state === "highPlayerKi" && ki >= 50 ? "special" : expected;
          assert.deepEqual(calls,[intended === "basic" ? (distance <= 105 ? "melee" : "ki") : intended],state);
        }
      }
    }
    s.playerHp=100; s.enemyHp=100; s.playerKi=0; s.enemy.x=100;
    s.enemyKi=100; s.enemyData.transformAvailable=true; calls.length=0;
    ai.enemyDecide();
    assert.deepEqual(calls,["transform"]);
    s.enemyTransformLevel=2; calls.length=0; ai.enemyDecide();
    assert.ok(!calls.includes("transform"));

    s.p1ActionActive=true; ai.enemyDecide();
    const prior=events.at(-1)!;
    s.time.now+=700; ai.enemyDecide();
    const renewal=events.at(-1)!;
    assert.equal(prior.delay,800); assert.equal(prior.removed,true);
    assert.notEqual(prior,renewal); assert.equal(renewal.removed,false);
    assert.equal(s.enemyDefending,true);
    renewal.callback(); assert.equal(s.enemyDefending,false);
    ai.enemyDecide(); ai.destroy(); assert.equal(events.at(-1)!.removed,true);
  });
}

test("combat costs and existing transformation caps", () => {
  assert.deepEqual([specialKiCost(false),specialKiCost(true)],[50,100]);
  for (const key of ["goku","vegeta","gohan","naruto"]) assert.equal(maxTransformLevel({key}),2);
  assert.equal(maxTransformLevel({key:"batman"}),1);
  assert.equal(maxTransformLevel({key:"custom_999",baseKey:"batman"}),1);
  assert.equal(maxTransformLevel({key:"custom_999",baseKey:"gohan"}),2);
});

test("an opponent under DIO's time stop cannot decide or start a new move", () => {
  const { ai, scene, calls, events } = fight(2);
  scene.frozen = true;
  scene.enemyKi = 100;
  ai.startAILoop();
  events[0].callback();
  events[1].callback();
  assert.deepEqual(calls, []);
});
