import test from "node:test";
import assert from "node:assert/strict";
import { buttonsOverlap, containsButton } from "./MobileButtonInput";
import { HUD_KEYS, normalizeHudPoint, resolveTouchHud, touchHudBounds, loadLegacyTouchHud } from "./TouchHudLayout";
import type { HudPositions } from "./TouchHudLayout";
const wide={left:38,right:922,top:65,bottom:475};
const short={left:38,right:922,top:130,bottom:410};
test("individual centers may be swapped, including both sides of the screen",()=>{
  const b=touchHudBounds(wide);
  const start=resolveTouchHud(wide);
  const data:HudPositions={ATK:normalizeHudPoint(start.DEF,start.ATK.radius,b),
    DEF:normalizeHudPoint(start.ATK,start.DEF.radius,b),
    JOYSTICK:normalizeHudPoint({x:860,y:260},start.JOYSTICK.radius,b)};
  const end=resolveTouchHud(wide,{positions:data});
  for(const [a,o] of [[end.ATK,start.DEF],[end.DEF,start.ATK],[end.JOYSTICK,{x:860,y:260}]]) {
    assert.ok(Math.hypot(a.x-o.x,a.y-o.y)<.001);
  }
});
test("custom centers survive size changes with non-overlapping touch circles",()=>{
  for(const safe of [wide,short]) {
    const b=touchHudBounds(safe);
    const end=resolveTouchHud(safe,{dpadScale:1.35,buttonsScale:1.35,positions:{
      ATK:{x:.15,y:.12},JOYSTICK:{x:.61,y:.76},KI:{x:.15,y:.12},
    }});
    for(const [i,k] of HUD_KEYS.entries()) {
      assert.ok(containsButton(b,end[k]),k);
      for(const j of HUD_KEYS.slice(i+1)) assert.equal(buttonsOverlap(end[k],end[j]),false,`${k} overlaps ${j}`);
    }
  }
});
test("legacy touch placements are kept until a new layout is saved",()=>{
  const legacy=loadLegacyTouchHud({getItem:key=>key==="hudPos_ATK"?'{"x":180,"y":260}':'bad'});
  assert.equal(resolveTouchHud(wide,undefined,legacy).ATK.x,180);
  assert.equal(resolveTouchHud(wide,{positions:{}},legacy).ATK.x,resolveTouchHud(wide).ATK.x);
});
