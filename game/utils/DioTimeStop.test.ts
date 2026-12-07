import { test } from "node:test";
import assert from "node:assert/strict";
import { DioTimeStop, DIO_TIME_STOP_MS } from "./DioTimeStop";
import { maxTransformLevel, specialKiCost } from "./FighterRules";

test("DIO can transform once, and the two specials cost 50 and 100 Ki", () => {
  assert.equal(maxTransformLevel({ key: "dio" }), 1);
  assert.equal(specialKiCost(false), 50);
  assert.equal(specialKiCost(true), 100);
});

for (const owner of [true, false]) {
  test(`time stop freezes only the opponent of side ${owner ? 1 : 2}, and halves damage once`, () => {
    const stop = new DioTimeStop();
    assert.equal(stop.outgoingDamage(owner, 42), 42);
    assert.equal(stop.begin(owner), true);
    assert.equal(stop.begin(!owner), false);
    assert.equal(stop.begin(owner), false);
    assert.equal(stop.isFrozen(owner), false);
    assert.equal(stop.isFrozen(!owner), true);
    assert.equal(stop.outgoingDamage(owner, 42), 21);
    assert.equal(stop.outgoingDamage(!owner, 42), 0);
    assert.equal(stop.step(DIO_TIME_STOP_MS - 1), false);
    assert.equal(stop.isFrozen(!owner), true);
    assert.equal(stop.step(1), true);
    assert.equal(stop.isFrozen(!owner), false);
    assert.equal(stop.outgoingDamage(owner, 42), 42);
    assert.equal(stop.outgoingDamage(!owner, 42), 42);
  });
}

test("a stopped match doesn't advance the clock, and scene reset clears all state", () => {
  const stop = new DioTimeStop();
  stop.begin(false);
  stop.step(0);
  assert.equal(stop.remaining, 1500);
  stop.reset();
  assert.equal(stop.owner, null);
  assert.equal(stop.remaining, 0);
});

for(const owner of [true,false]){
  test(`DIO ${owner?1:2} can use one follow-up even just before thaw, without extending the stop`,()=>{
    const stop=new DioTimeStop();
    assert.equal(stop.tryFollowup(owner),false);
    stop.begin(owner);
    assert.equal(stop.tryFollowup(!owner),false);
    stop.step(DIO_TIME_STOP_MS-1);
    assert.equal(stop.tryFollowup(owner),true);
    assert.equal(stop.remaining,1);
    assert.equal(stop.tryFollowup(owner),false);
    assert.equal(stop.step(1),true);
    assert.equal(stop.tryFollowup(owner),false);
    stop.begin(owner);
    assert.equal(stop.tryFollowup(owner),true);
  });
}
