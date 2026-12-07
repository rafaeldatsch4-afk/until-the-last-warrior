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



roster=['goku','vegeta','gohan','piccolo','madara','cell','leonardo','frieren','optimus','minipekka',
        'cyberninja','chapolim','naruto','batman','thukuna','gojo','obito','itachi','jotaro','spiderman','saitama','static']

def setup(p,who,level=0,mode='local_pvp'):
 p.evaluate("""([who,mode])=>{
 const game=gameInstance, st=game.registry.get('gameState');
 st.gameMode=mode;st.p1CharacterId=st.characters.find(x=>x.key===who).id;
 st.p2CharacterId=st.characters.find(x=>x.key==='cell').id;
 game.scene.stop('CharacterSelectScene');
 if(game.scene.isActive('BattleScene'))game.scene.stop('BattleScene');
 game.scene.start('BattleScene');
 }""",[who,mode])
 p.wait_for_function("""who=>{ const s=gameInstance.scene.getScene('BattleScene');return gameInstance.scene.isActive('BattleScene')&&s.regenTimer?.delay&&s.playerData?.key===who}""",arg=who)
 p.evaluate("""level=>{
 window.s=gameInstance.scene.getScene('BattleScene');s.playerTransformLevel=level;s.regenTimer.paused=true;
 window.seen=[];s.player.on('animationstart', a=>seen.push(a.key));
 }""",level)

def check(p,who,level):
 setup(p,who,level)
 p.keyboard.down('r')
 p.wait_for_function("""()=>s.player.anims.currentAnim?.key.endsWith('_charge')&&s.playerKi>1""",timeout=3000)
 p.wait_for_timeout(150)
 result=p.evaluate("""()=>({x:s.player.x,y:s.player.y,ki:s.playerKi,aura:s.p1Aura.visible,
   shape:s.kiChargeEffects.states[0].gfx.commandBuffer.length,key:s.player.anims.currentAnim.key,
   cel:s.player.frame.name,entry:seen.at(0),color:s.kiChargeEffects.states[0].gfx.commandBuffer})""")
 p.keyboard.up('r')
 p.wait_for_function("""()=>seen.some(a=>a.endsWith('_chargerecovery')) &&
   s.player.anims.currentAnim?.key.endsWith('_idle')&&!s.kiChargeEffects.states[0].gfx.visible""",timeout=4000)
 assert result['shape']>10 and result['ki']>1 and not result['aura'] and result['cel'].startswith('ki-'),result
 assert result['entry'].endswith('_chargestart') and p.evaluate("s.player.x")==result['x'],result
 assert abs(p.evaluate("s.playerKi")-result['ki'])<3
 print(who,level,result['key'],result['cel'],result['shape'],flush=True)

with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-webgl'])
 base=os.environ.get('GAME_URL','http://127.0.0.1:4193').rstrip('/')
 errors=[]
 def init(p):
  p.on('pageerror',lambda error:errors.append(str(error)))
  css=os.environ.get('TAILWIND_JS')
  if css:
   p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else (r.fulfill(path=css,content_type='application/javascript') if r.request.url.startswith('https://cdn.tailwindcss.com') else r.abort()))
  p.goto(base+'/',wait_until='domcontentloaded')
  click(p,'MenuScene','COMEÇAR')
 p=b.new_page(viewport={'width':960,'height':540},service_workers='block')
 init(p);click(p,'ModeSelectScene','1 VS 1 (LOCAL)')
 for who in roster:check(p,who,0)
 for who in ['goku','gohan','vegeta','naruto']:check(p,who,2)
 for who in ['batman','spiderman','optimus']:check(p,who,1)
 setup(p,'goku')
 p.evaluate("s.performCharge(false)")
 p.wait_for_function("""()=>s.enemy.anims.currentAnim?.key.endsWith('_charge')&&!s.p2Aura.visible
   && s.kiChargeEffects.states[1]?.gfx.visible""")
 assert p.evaluate("s.enemyKi")==25
 p.wait_for_function("!s.p2ActionActive&&!s.kiChargeEffects.states[1].gfx.visible")
 print("CPU: pose, visible effect through the same pipeline, and unchanged 25 Ki",flush=True)
 q=b.new_page(viewport={'width':844,'height':390},is_mobile=True,has_touch=True,device_scale_factor=1,
    user_agent='Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',service_workers='block')
 init(q);click(q,'ModeSelectScene','TREINAMENTO');setup(q,'goku',mode='training')
 spot=q.wait_for_function("""()=>{const controls=s.battleInput.mobileControls||[];
 const ctl=controls.find(o=>o.list?.some(c=>c.text==='CHG')); if(!ctl)return false;
 const c=gameInstance.canvas.getBoundingClientRect(), cam=s.cameras.main;
 const v=ctl.getWorldTransformMatrix();
 return {x:c.left+(v.tx-cam.scrollX)*(c.width/cam.width)*cam.zoom,y:c.top+(v.ty-cam.scrollY)*(c.height/cam.height)*cam.zoom};
 }""",timeout=3500).json_value()
 session=q.context.new_cdp_session(q)
 session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[spot]})
 q.wait_for_function("s.battleInput.mobileP1Charge&&s.playerKi>1&&s.kiChargeEffects.states[0]?.gfx.visible",timeout=4500)
 session.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
 q.wait_for_function("!s.battleInput.mobileP1Charge&&!s.kiChargeEffects.states[0].gfx.visible",timeout=4500)
 print('Mobile: CHG touch starts the designated Ki effect and releasing clears it.',flush=True)
 assert not errors,errors
 b.close()
