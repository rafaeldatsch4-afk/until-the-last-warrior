from playwright.sync_api import sync_playwright
import os
u=os.environ.get('GAME_URL','http://127.0.0.1:4269')
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/ui-settings/chrome'),args=['--no-sandbox']+(['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] if os.environ.get('TOUCH_TEST_WEBGL')=='1' else ['--disable-webgl']))
 p=b.new_page(viewport={'width':900,'height':360},is_mobile=True,has_touch=True,service_workers='block',
  user_agent='Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36')
 p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(u+'/') else (r.fulfill(path=os.environ.get('TAILWIND_JS','/tmp/ui-settings/tailwind.js'),content_type='application/javascript') if r.request.url.startswith('https://cdn.tailwindcss.com') else r.abort()))
 p.goto(u+'/',wait_until='domcontentloaded')
 p.wait_for_function("window.gameInstance?.scene.isActive('MenuScene')",timeout=15000)
 p.evaluate("""()=>{const g=gameInstance,st=g.registry.get('gameState');
   st.gameMode='training';st.p1CharacterId=st.characters.find(x=>x.key==='goku').id;
   st.p2CharacterId=st.characters.find(x=>x.key==='cell').id;
   st.settings.hudConfig={positions:{ATK:{x:.12,y:.6},KI:{x:.45,y:.3},JOYSTICK:{x:.7,y:.05}}};
   g.scene.stop('MenuScene');g.scene.start('BattleScene');}""")
 p.wait_for_function("gameInstance.scene.getScene('BattleScene').battleInput?.mobileControls.length>5",timeout=15000)
 print('loaded combat fixture',flush=True)
 p.evaluate("()=>{const s=gameInstance.scene.getScene('BattleScene');s.player.x=200;s.enemy.x=950;s.cameras.main.shake(25000,.04,true)}")
 p.wait_for_timeout(250)
 for _ in range(5):
  result=p.evaluate("""()=>{
   const g=gameInstance,s=g.scene.getScene('BattleScene'),cam=s.cameras.main;
   const buttons=s.battleInput.mobileControls.filter(o=>o.name?.startsWith('touch-')&&o.input?.enabled);
   const origin=cam.matrix.transformPoint(s.battleUI.uiContainer.x,s.battleUI.uiContainer.y);
   const checks=buttons.flatMap(o=>[-3,3].map(d=>{
     const w=o.getWorldTransformMatrix().transformPoint(o.input.hitArea.radius+d,0);
     const q=cam.matrix.transformPoint(w.x,w.y);
     const names=g.input.hitTest({x:q.x,y:q.y},buttons,cam,[]).map(x=>x.name);
     return JSON.stringify(names)===JSON.stringify(d<0?[o.name]:[]);
   }));
   return {origin,checks,shake:cam.shakeEffect.isRunning,zoom:cam.zoom};
  }""")
  assert result['shake'] and abs(result['origin']['x'])<.01 and abs(result['origin']['y'])<.01 and all(result['checks']),result
  print(result,flush=True)
  p.wait_for_timeout(70)
 c=p.context.new_cdp_session(p)
 for width,height in [(900,360),(960,420)]:
  p.set_viewport_size({'width':width,'height':height})
  p.wait_for_timeout(400)
  p.evaluate("""()=>{const s=gameInstance.scene.getScene('BattleScene');window.taps=[];
   for(const o of s.battleInput.mobileControls) if(o.name?.startsWith('touch-')&&!o._checked){
    o._checked=true;o.on('pointerdown',()=>taps.push(o.name));
   }
  }""")
  for name in ['touch-ATK','touch-KI']:
   for offset in [-3,3]:
    q=p.evaluate("""([name,d])=>{const g=gameInstance,s=g.scene.getScene('BattleScene'),
     o=s.battleInput.mobileControls.find(x=>x.name===name),m=o.getWorldTransformMatrix();
     const w=m.transformPoint(0,-(o.input.hitArea.radius+d)),pt=s.cameras.main.matrix.transformPoint(w.x,w.y);
     const r=g.canvas.getBoundingClientRect();taps.length=0;
     return {x:r.left+pt.x*r.width/960,y:r.top+pt.y*r.height/540};
    }""",[name,offset])
    c.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[q]})
    c.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    p.wait_for_timeout(125)
    hits=p.evaluate("taps")
    assert hits==([name] if offset<0 else []),(width,name,offset,q,hits)
  assert p.evaluate("gameInstance.scene.getScene('BattleScene').cameras.main.shakeEffect.isRunning")
  print(width,height,'browser touch inside/outside and resize passed',p.evaluate("gameInstance.renderer.type"),flush=True)
 b.close()
