import assert from "node:assert/strict";
import test from "node:test";
import { guardReaction, guardStyle, splitAbsorption, CLOSE_GUARD_RANGE } from "../battle/SignatureGuard";

const fresh = {distance: 600, ranged: true, grounded: true, guardAge: 120, sinceUse: Infinity, alreadyUsed: false};
test("Frieren and Leonardo break well-timed distant energy but guard normally up close", () => {
  for (const [key, result] of [["frieren","staff-break"],["leonardo","blade-break"]] as const) {
    const style = guardStyle(key, 0);
    assert.equal(guardReaction({...fresh,style}), result);
    assert.equal(guardReaction({...fresh,style,distance:CLOSE_GUARD_RANGE}),"standard");
    assert.equal(guardReaction({...fresh,style,ranged:false}),"standard");
    assert.equal(guardReaction({...fresh,style,guardAge:250}),"standard");
    assert.equal(guardReaction({...fresh,style,alreadyUsed:true}),"standard");
    assert.equal(guardReaction({...fresh,style,sinceUse:499}),"standard");
    assert.equal(guardReaction({...fresh,style,grounded:false}),"standard");
  }
});
test("only Ultra Instinct and Beast dodge ranged powers on timing without a weapon", () => {
  for (const key of ["goku","gohan"]) {
    for (const level of [0,1,2]) {
      assert.equal(guardReaction({...fresh,style:guardStyle(key,level),distance:80}),level===2?"dodge":"standard");
    }
  }
});
test("Ultra Ego converts one quarter of ranged guard damage to Ki; Optimus guards on the ground", () => {
  assert.deepEqual(splitAbsorption(40),{damage:15,ki:10});
  assert.deepEqual(splitAbsorption(35),{damage:13.125,ki:8.75});
  assert.equal(guardReaction({...fresh,style:guardStyle("vegeta",2),guardAge:900}),"absorb");
  assert.equal(guardReaction({...fresh,style:guardStyle("vegeta",1)}),"standard");
  assert.equal(guardReaction({...fresh,style:guardStyle("vegeta",2),ranged:false}),"standard");
  assert.equal(guardReaction({...fresh,style:guardStyle("optimus",0),ranged:false}),"shield");
  assert.equal(guardReaction({...fresh,style:guardStyle("optimus",0),grounded:false}),"standard");
});
test("weapon guard profiles extend to other existing equipment without changing unarmed forms", () => {
  assert.equal(guardStyle("chapolim",0),"staff");
  assert.equal(guardStyle("minipekka",0),"blade");
  assert.equal(guardStyle("madara",0),"standard");
  assert.equal(guardStyle("madara",1),"blade");
  assert.equal(guardStyle("custom_999",0,"headband"),"standard");
  assert.equal(guardStyle("custom_999",0,"sword"),"blade");
});
