import os
from playwright.sync_api import sync_playwright
def click(page, scene, target):
    # Only locate Phaser objects here. All actions go through the visible canvas.
    locate = """([key, query]) => {
      if (!window.gameInstance?.scene.isActive(key)) return false;
      const s = gameInstance.scene.getScene(key);
      function find(objects) {
        for (const o of objects) {
          if (o.name === query || o.text === query) return o;
          if (o.list) { const child = find(o.list); if (child) return child; }
        }
      }
      const obj = query === 'fighter' ? s.charContainer?.list[1]?.list.at(-1)
        : query === 'fight' ? s.fightBtn?.list.at(-1) : find(s.children.list);
      if (!obj) return false;
      let parent = obj.parentContainer;
      while (parent) {
        if (parent.alpha < .99 || !parent.visible) return false;
        parent = parent.parentContainer;
      }
      const b = obj.getBounds(), c = gameInstance.canvas.getBoundingClientRect();
      const x = c.left + b.centerX*c.width/s.cameras.main.width;
      const y = c.top + b.centerY*c.height/s.cameras.main.height;
      return document.elementFromPoint(x,y) === gameInstance.canvas && [x,y];
    }"""
    xy = page.wait_for_function(locate, arg=[scene, target], timeout=90000).json_value()
    if page.evaluate("navigator.maxTouchPoints > 0"):
        page.touchscreen.tap(*xy)
    else:
        page.mouse.click(*xy)



def setup(p, who, level=0, near=False):
 p.evaluate("""([who,level])=>{
 const game=gameInstance, st=game.registry.get('gameState'); window.beamLaunched=false;
 st.gameMode='local_pvp';st.p1CharacterId=st.characters.find(x=>x.key===who).id;
 st.p2CharacterId=st.characters.find(x=>x.key==='cell').id;
 game.scene.stop('CharacterSelectScene');
 if(game.scene.isActive('BattleScene'))game.scene.stop('BattleScene');
 game.scene.start('BattleScene');
 }""",[who,level])
 p.wait_for_function("""who=>{ const s=gameInstance.scene.getScene('BattleScene');return gameInstance.scene.isActive('BattleScene')&&s.regenTimer?.delay&&s.playerData?.key===who}""",arg=who)
 p.evaluate("""([level,near])=>{
 window.s=gameInstance.scene.getScene('BattleScene');s.playerTransformLevel=level;
 s.player.x=240;s.enemy.x=near?395:800;s.regenTimer.paused=true;
 window.events=[];const fn=s.playSignatureGuardImpact;
 if(s._guardOriginal)s.playSignatureGuardImpact=s._guardOriginal;else s._guardOriginal=fn;
 s.playSignatureGuardImpact=function(player,r){events.push(r);return s._guardOriginal.call(this,player,r)};
 }""",[level,near])
 p.wait_for_timeout(120)

with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-webgl'])
 p=b.new_page(viewport={'width':960,'height':540},service_workers='block')
 errors=[]
 p.on('pageerror',lambda x:errors.append(str(x)))
 base=os.environ.get('GAME_URL','http://127.0.0.1:4186').rstrip('/')
 css=os.environ.get('TAILWIND_JS')
 if css:
  p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else (r.fulfill(path=css,content_type='application/javascript') if r.request.url.startswith('https://cdn.tailwindcss.com') else r.abort()))
 p.goto(base+'/',wait_until='domcontentloaded')
 click(p,'MenuScene','COMEÇAR');click(p,'ModeSelectScene','1 VS 1 (LOCAL)')
 for who,level,near,expected in [
   ('frieren',0,False,'staff-break'),('leonardo',0,False,'blade-break'),
   ('goku',2,True,'dodge'),('gohan',2,False,'dodge'),
   ('vegeta',2,False,'absorb'),('optimus',0,False,'shield'),
   ('gohan',1,False,None),('frieren',0,True,None),('leonardo',0,True,None)]:
  setup(p,who,level,near)
  p.keyboard.down('q')
  p.wait_for_function("s.playerDefending")
  if who=='optimus':
   p.keyboard.down('d');p.wait_for_timeout(250);p.keyboard.up('d')
   assert p.evaluate('s.player.x')==240
  if expected in ('absorb','shield'):p.wait_for_timeout(230)
  v=p.evaluate("""()=>{
  const hp=s.playerHp,ki=s.playerKi, def=s.playerDefending;
  const cancelled=s.takeRangedDamage(true,40);return {hpLost:hp-s.playerHp,ki:s.playerKi-ki,cancelled,events,def,
  pose:!!s.signatureInk[0]?.commandBuffer.length}}""")
  p.keyboard.up('q')
  print(who,level,near,v,flush=True)
  assert v['def']
  assert v['events']==([] if expected is None else [expected]),v
  if expected in ('staff-break','blade-break','dodge'):assert v['cancelled'] and v['hpLost']==0
  if expected=='absorb':assert v['ki']==10 and v['hpLost']==15
  if expected=='shield':assert v['hpLost']==6 and v['pose']
  if who in ('frieren','leonardo') and near:assert v['pose'] and v['hpLost']==12
 # One real cast through the shared renderer, with Q timed near the beam's arrival.
 setup(p,'frieren')
 p.evaluate("""()=>{s.enemyKi=100; const original=s.effects.runManagedTween;
 s.effects.runManagedTween=function(cfg){ if(cfg.width>=100)window.beamLaunched=true; return original.call(this,cfg);};
 s.performSpecial(false,false);}""")
 p.wait_for_function("window.beamLaunched",timeout=6000)
 p.keyboard.down('q')
 p.wait_for_function("events.includes('staff-break')",timeout=6000)
 p.keyboard.up('q')
 print('Cell special intercepted through real beam renderer',flush=True)
 print('pageErrors',errors,flush=True)
 assert not errors,errors
 b.close()
