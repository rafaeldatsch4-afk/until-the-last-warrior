"""Visual sandbox regression: Mini P.E.K.K.A. in combat, before and after a real transform."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

base=os.environ.get('GAME_URL','http://127.0.0.1:4276')
out=Path(os.environ.get('ART_CHECK_DIR','/tmp/utlw-mini-hero'))
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/ui-settings/chrome'),args=['--no-sandbox','--disable-webgl'])
 for mobile in (False,True):
  size=(920,420) if mobile else (1066,600)
  cfg=dict(viewport=dict(width=size[0],height=size[1]),service_workers='block')
  if mobile: cfg.update(is_mobile=True,has_touch=True,device_scale_factor=1,user_agent='Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36')
  p=b.new_page(**cfg);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  css=os.environ.get('TAILWIND_JS','/tmp/ui-settings/tailwind.js')
  p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else (
      r.fulfill(path=css,content_type='application/javascript') if r.request.url.startswith('https://cdn.tailwindcss.com') else r.abort()))
  p.goto(base+'/',wait_until='domcontentloaded')
  p.wait_for_function("window.gameInstance?.scene.isActive('MenuScene')",timeout=30000)
  p.evaluate("""mobile=>{const g=gameInstance,st=g.registry.get('gameState');
    st.gameMode=mobile?'training':'local_pvp';st.p1CharacterId=st.characters.find(x=>x.key==='minipekka').id;
    st.p2CharacterId=st.characters.find(x=>x.key==='gojo').id; st.selectedArena='arena_tournament';
    g.scene.stop('MenuScene');g.scene.start('BattleScene');}""",mobile)
  p.wait_for_function("window.gameInstance?.scene.getScene('BattleScene')?.player?.active",timeout=30000)
  p.evaluate("""()=>{window.s=gameInstance.scene.getScene('BattleScene');s.regenTimer.paused=true;
    s.player.x=290;s.enemy.x=590;s.playerKi=100;
    window.frames=[];s.player.on('animationupdate',(a,f)=>frames.push(f.frame.name));}""")
  p.wait_for_function("s.player.texture.key==='fighter-motion:minipekka' && s.player.frame.name.startsWith('idle-')")
  p.wait_for_timeout(4800)
  geom="""()=>{const a=s.player, f=a.frame;
    return {key:a.texture.key,frame:f.name,x:a.x,y:a.y,ground:s.p1StartPos.y,
      feet:a.y+(f.y+f.height-a.displayOriginY)*a.scaleY,
      height:f.height,scale:a.scaleY, level:s.playerTransformLevel};
  }"""
  first=p.evaluate(geom)
  assert first['key']=='fighter-motion:minipekka' and 40<=first['height']<=45,first
  if mobile:
   p.screenshot(path=str(out/'base.png'))
   spot=p.evaluate("""()=>{const g=gameInstance,c=g.canvas.getBoundingClientRect();
     const btn=s.battleInput.mobileControls.find(o=>o.name==='touch-TRN');
     const world=btn.getWorldTransformMatrix().transformPoint(0,0);
     const q=s.cameras.main.matrix.transformPoint(world.x,world.y);
     return [c.left+q.x*c.width/960,c.top+q.y*c.height/540];
   }""")
   p.touchscreen.tap(*spot)
  else:
   p.keyboard.down('q');p.wait_for_function("s.player.anims.currentAnim?.key.endsWith('_defend')");p.keyboard.up('q')
   p.keyboard.down('d');p.wait_for_function("s.player.anims.currentAnim?.key.endsWith('_walk')");p.keyboard.up('d')
   p.wait_for_function("s.player.anims.currentAnim?.key.endsWith('_idle')")
   p.wait_for_timeout(150)
   p.evaluate("s.playerKi=100")
   p.keyboard.press('x',delay=100)
  try:
   p.wait_for_function("s.player.texture.key==='fighter-motion:minipekka_ssj' && !s.p1ActionActive && Math.abs(s.player.y-s.p1StartPos.y)<1",timeout=9000)
  except Exception:
   print('transform diagnostics',mobile,p.evaluate(geom),p.evaluate("({ki:s.playerKi,active:s.p1ActionActive,available:s.playerData.transformAvailable,anim:s.player.anims.currentAnim?.key,over:s.isBattleOver})"),errors,flush=True)
   raise
  hero=p.evaluate(geom)
  assert abs(first['feet']-hero['feet'])<=2 and abs(first['height']-hero['height'])<=2 and first['scale']==hero['scale'],(first,hero)
  assert hero['level']==1 and p.evaluate("s.playerKi")==0,hero
  if mobile:
   p.screenshot(path=str(out/'hero.png'))
  else:
   p.keyboard.down('r');p.wait_for_function("s.player.anims.currentAnim?.key==='minipekka_ssj_charge'&&s.kiChargeEffects.states[0].gfx.visible");p.keyboard.up('r')
   p.wait_for_function("s.player.anims.currentAnim?.key.endsWith('_idle')")
   p.evaluate("s.playerKi=65;window.frames.length=0")
   p.keyboard.press('v',delay=150)
   p.wait_for_function("frames.includes('launch-5')",timeout=7000)
   assert not p.evaluate("s.player.texture.key.includes('goku')")
  print('click/touch' if mobile else 'keyboard',first,hero,flush=True)
  assert not errors,errors
  p.close()
 b.close()
