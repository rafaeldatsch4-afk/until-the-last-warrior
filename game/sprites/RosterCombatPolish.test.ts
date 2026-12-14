import { test } from "node:test";
import assert from "node:assert/strict";
import { attackSide, hasRosterCombatPolish, ROSTER_LANDMARKS } from "./RosterCombatPolish";
import { getAttackSocket } from "./CombatPoses";

test("review applies to the eleven approved roster entries without changing Mini P.E.K.K.A. or Goku", () => {
  for (const key of ["batman","spiderman","leonardo","frieren","chapolim","optimus","saitama","dio","itachi","obito","jotaro"]) {
    assert.ok(hasRosterCombatPolish(key));
  }
  for (const key of ["minipekka","goku","gojo","custom_999"]) assert.ok(!hasRosterCombatPolish(key));
  assert.equal(attackSide(2,1,1),-1);
  assert.equal(attackSide(2,3,-1),1);
  assert.equal(attackSide(2,2,-1),-1);
});

test("reviewed power origin follows the painted staff, truck grille and Stand when mirrored", () => {
  for (const [form, frame] of [["frieren","launch-5"],["frieren_ssj","launch-5"],["optimus_ssj","punch-3"],["dio_ssj","punch-3"]]) {
    const [x,y] = ROSTER_LANDMARKS[form][frame];
    const sprite = {
      x:900,y:500,width:192,height:128,scaleX:3,scaleY:3,originX:.5,originY:.5,
      flipX:false,flipY:false,rotation:0,frame:{name:frame},
      texture:{key:"fighter-motion:"+form,motionSockets:{punch:[145,98] as const,windup:[1,1] as const,special:[4,4] as const}},
    };
    assert.deepEqual(getAttackSocket(sprite),{x:900+(x-96)*3,y:500+(y-64)*3});
    assert.deepEqual(getAttackSocket({...sprite,flipX:true}),{x:900-(x-96)*3,y:500+(y-64)*3});
  }
});
