import test from "node:test";
import assert from "node:assert/strict";
import type Phaser from "phaser";
import { audioOutput, hudEditorLayout, pcControlsLayout, readAudioPreferences, routeSoundEffects, settingsLayout } from "./SettingsPreferences";

test("legacy saves and zero volume are preserved; mute doesn't erase either gain", () => {
  assert.deepEqual(audioOutput(readAudioPreferences()), {music:.5,effects:1});
  assert.deepEqual(audioOutput(readAudioPreferences({bgmEnabled:false})), {music:0,effects:1});
  const p = readAudioPreferences({bgmVolume:0,sfxVolume:.37,audioMuted:true});
  assert.deepEqual(audioOutput(p), {music:0,effects:0});
  assert.deepEqual(audioOutput({...p,audioMuted:false}), {music:0,effects:.37});
});

test("UI and combat effects share one gain while music remains separate", () => {
  const calls: unknown[] = [];
  const mock = {mute:false,play:(key:string,config:unknown)=>{calls.push([key,config]);return true;}};
  let level=.25;
  const manager=mock as unknown as Phaser.Sound.BaseSoundManager;
  routeSoundEffects(manager,()=>level);
  routeSoundEffects(manager,()=>level);
  mock.play("sfx_select",undefined);
  mock.play("sfx_punch",{volume:.8});
  mock.play("bgm_menu",{volume:.7});
  assert.deepEqual(calls,[
    ["sfx_select",{volume:.25}],["sfx_punch",{volume:.2}],["bgm_menu",{volume:.7}],
  ]);
  level=0;
  assert.equal(mock.play("sfx_select",undefined),false);
  assert.equal(calls.length,3);
});

test("normal layout is retained and the final action stays within short-screen safe bounds", () => {
  assert.equal(settingsLayout({top:16,bottom:524},421).y(200),200);
  for (const safe of [{top:72,bottom:468},{top:100,bottom:440}]) {
    for (const last of [421,470]) {
      const l=settingsLayout(safe,last);
      assert.ok(l.y(90)-l.header>=39);
      assert.ok(l.y(last)+22*l.factor+8<=l.feedback+.001);
      assert.ok(l.y(200)>l.y(165));
    }
    const hud=hudEditorLayout(safe);
    assert.ok(hud.save+20<=safe.bottom);
    assert.ok(hud.scale<hud.save && hud.opacity<hud.scale);
  }
});

test("PC controls guide and close button fit inside the viewport, including asymmetric margins", () => {
  for (const safe of [
    {left:16,right:944,top:16,bottom:524},
    {left:56,right:928,top:118,bottom:410},
  ]) {
    const l = pcControlsLayout(safe);
    assert.ok(l.y - 202*l.scale >= safe.top + 7);
    assert.ok(l.y + 202*l.scale <= safe.bottom - 7);
    assert.ok(l.x - 352*l.scale >= safe.left + 7);
    assert.ok(l.x + 352*l.scale <= safe.right - 7);
  }
});
