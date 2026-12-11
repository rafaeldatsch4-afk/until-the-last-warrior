import test from "node:test";
import assert from "node:assert/strict";
import { freshGear5Ribbon,isGear5RibbonForm,stepGear5Ribbon } from "./Gear5RibbonMotion";

test("only the visible Gear 5 drawing gets a persistent ribbon",()=>{
  assert.ok(isGear5RibbonForm("fighter-motion:luffy_ui"));
  assert.ok(isGear5RibbonForm("luffy_ui"));
  for(const wrong of ["luffy","luffy_ssj","fighter-motion:luffy_ssj","goku_ui","custom_999_ui"]) {
    assert.ok(!isGear5RibbonForm(wrong));
  }
});
test("the ribbon unfurls on transformation, sways at rest and drifts behind movement in both directions",()=>{
  const run=(dx:number, facing:1|-1) => {
    const cels=new Set<number>(); let s=stepGear5Ribbon(freshGear5Ribbon(),0,0,facing,false);
    assert.equal(s.alpha,0);
    for(let i=0;i<90;i++){s=stepGear5Ribbon(s,16,dx,facing,dx!==0);cels.add(s.cel);}
    assert.equal(s.alpha,.86);
    assert.equal(cels.size,8);
    return s;
  };
  assert.equal(run(0,1).lag,0);
  assert.ok(run(6,1).lag<-5);
  assert.ok(run(-6,-1).lag>5);
  const cold=freshGear5Ribbon();
  assert.equal(stepGear5Ribbon(cold,16,400,1,true).lag,0);
});
