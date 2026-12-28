import { test } from "node:test";
import assert from "node:assert/strict";
import { arenaBackdrop, arenaSurface, fitArenaView, placeArenaStep } from "../battle/ArenaPlacement";

test("grounded moves retain their side and world limits, high jumps can switch sides",()=>{
  assert.equal(placeArenaStep(250,550,400,0),360);
  assert.equal(placeArenaStep(500,250,400,0),440);
  assert.equal(placeArenaStep(250,550,400,120),550);
  assert.equal(placeArenaStep(250,-400,730,0),50);
  assert.equal(placeArenaStep(1800,4000,500,0),1950);
  assert.equal(placeArenaStep(100,25,50,0),90);
  assert.equal(placeArenaStep(1900,4000,1950,0),1910);
});

test("wide splits and large aerial poses both fit without waiting for pan",()=>{
  const p={left:5,right:178,top:114,bottom:468},q={left:1822,right:2000,top:-70,bottom:335};
  const x=fitArenaView(p,q,466,960,428,{x:480,y:270,zoom:1},16.6);
  assert.ok(x.zoom<.49);
  assert.ok(x.x+(960/2-36)/x.zoom>=q.right-1e-8);
  assert.ok(x.x-(960/2-36)/x.zoom<=p.left+1e-8);
  assert.ok(x.y-(428/2-28)/x.zoom<=q.top+1e-8);
  assert.ok(x.y+(428/2-28)/x.zoom>=484-1e-8);
  const touch=fitArenaView(p,q,466,960,428,x,16,true);
  assert.ok(touch.y-(428/2-72)/touch.zoom<=q.top+1e-8);
  const close=fitArenaView({left:710,right:840,top:250,bottom:466},{left:885,right:1002,top:245,bottom:466},466,960,428,x,16);
  assert.ok(close.zoom>x.zoom&&close.zoom<.7);
});

test("all arena backdrops keep the walk plane attached and cover the scrolling camera",()=>{
  for(const id of ["arena","arena_namek","arena_city","arena_tournament","arena_ice","arena_lava","arena_desert","arena_dark"])
    for(const view of [{x:480,y:270,zoom:1},{x:1010,y:183,zoom:.43},{x:1865,y:200,zoom:.91}]){
      const {walkBand}=arenaSurface(id),floor=466,px=.22,py=.22;
      const stage=arenaBackdrop(view,960,540,floor,walkBand,px,py);
      assert.ok(Math.abs(stage.width/stage.height-16/9)<.0001);
      const scrollX=view.x-480,scrollY=view.y-270;
      const bx=stage.x-scrollX*px,by=stage.y-scrollY*py;
      assert.ok(bx-stage.width/2<=480-480/view.zoom);
      assert.ok(bx+stage.width/2>=480+480/view.zoom);
      assert.ok(by-stage.height/2<=270-270/view.zoom);
      assert.ok(by+stage.height/2>=270+270/view.zoom);
      assert.ok(Math.abs(by+(walkBand-.5)*stage.height-(floor-scrollY))<.0001);
    }
  assert.equal(arenaSurface("arena_lava").kind,"ember");
  assert.equal(arenaSurface("arena_ice").kind,"ice");
});

test("Spirit Bomb framing fits the energy, both fighters and floor, then settles back", () => {
  const a = { left: 480, right: 568, top: 264, bottom: 462 };
  const b = { left: 725, right: 807, top: 250, bottom: 462 };
  const floor = 466;
  for (const [height, touch] of [[540, false], [540, true], [443, true]] as const) {
    const initial = fitArenaView(a, b, floor, 960, height, { x: 643, y: 270, zoom: 1 }, 16, touch);
    let view = initial;
    for (let i = 0; i <= 90; i++) {
      const p = i / 90;
      const radius = 198 * (.41 + .79 * p * p * (3 - 2 * p));
      const orb = { left: 537 - radius, right: 537 + radius, top: 330 - 2 * radius - (i < 5 ? 0 : 63), bottom: 330, rise: i < 5 ? 72 : 0 };
      const next = fitArenaView(a, b, floor, 960, height, view, 1000 / 60, touch, orb);
      assert.ok(Math.abs(view.zoom - next.zoom) < .08);
      view = next;
      assert.ok(view.y - (height / 2 - 72) / view.zoom <= orb.top + 1e-8);
      assert.ok(view.y + (height / 2 - 28) / view.zoom >= floor + 18 - 1e-8);
      assert.ok(view.x - (960 / 2 - 36) / view.zoom <= orb.left + 1e-8);
      assert.ok(view.x + (960 / 2 - 36) / view.zoom >= b.right - 1e-8);
    }
    const settling = fitArenaView(a, b, floor, 960, height, view, 1000 / 60, touch);
    assert.ok(settling.zoom > view.zoom && settling.zoom < initial.zoom);
  }
});

test("aerialFocus reserves HUD headroom for apex fighters and settles back when landed", () => {
  const apex = { left: 370, right: 470, top: 20, bottom: 250 };
  const grounded = { left: 810, right: 910, top: 274, bottom: 466 };
  const floor = 466;
  const base = fitArenaView(apex, grounded, floor, 960, 540, { x: 640, y: 270, zoom: 1 }, 16, false, undefined, false);
  let framed = base;
  for (let i = 0; i < 40; i++) {
    framed = fitArenaView(apex, grounded, floor, 960, 540, framed, 16.6, false, undefined, true);
  }
  const topPad = 122;
  const headRoom = 540 / 2 - topPad;
  assert.ok(framed.y - headRoom / framed.zoom <= apex.top + 1e-6);
  assert.ok(framed.zoom < 1);
  const screenTop = 540 / 2 + (apex.top - framed.y) * framed.zoom;
  assert.ok(screenTop >= topPad - 1e-6);

  const landed = { left: 370, right: 470, top: 274, bottom: 466 };
  const returnStep = fitArenaView(landed, grounded, floor, 960, 540, framed, 16.6, false, undefined, false);
  assert.ok(returnStep.zoom > framed.zoom);
});

