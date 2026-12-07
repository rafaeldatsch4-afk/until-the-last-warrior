"""Real mobile touch through Phaser: settings, save, fight, and the in-fight editor."""
import math
import os
from playwright.sync_api import sync_playwright

base=os.environ.get('GAME_URL','http://127.0.0.1:4264')
chrome=os.environ.get('CHROMIUM_PATH','/tmp/ui-settings/chrome')
tailwind=os.environ.get('TAILWIND_JS','/tmp/ui-settings/tailwind.js')
webgl=os.environ.get('TOUCH_TEST_WEBGL')=='1'
args=['--no-sandbox']+(['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] if webgl else ['--disable-webgl'])
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=chrome,args=args)
 for width,height in ([(900,360)] if webgl else [(920,420),(900,360)]):
  p=b.new_page(viewport={'width':width,'height':height},is_mobile=True,has_touch=True,
   service_workers='block',device_scale_factor=1,user_agent='Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36')
  errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else (
    r.fulfill(path=tailwind,content_type='application/javascript') if r.request.url.startswith('https://cdn.tailwindcss.com') else r.abort()))
  p.goto(base+'/',wait_until='domcontentloaded')
  cdp=p.context.new_cdp_session(p)
  locate="""([key,name,delta])=>{
    const game=window.gameInstance,s=game?.scene.getScene(key);
    if(!s||!s.scene.isActive())return false;
    const find=(a)=>{for(const o of a){
      if(o.name===name||o.text===name)return o;
      if(o.list){const child=find(o.list);if(child)return child}
    }};
    const o=find(s.children.list);if(!o)return false;
    let x=o.x,y=o.y,sx=1,sy=1,parent=o.parentContainer;
    while(parent){x=x*parent.scaleX+parent.x;y=y*parent.scaleY+parent.y;sx*=parent.scaleX;sy*=parent.scaleY;parent=parent.parentContainer}
    if(delta){x+=delta[0]*sx;y+=delta[1]*sy}
    const pt=s.cameras.main.matrix.transformPoint(x,y);
    const r=game.canvas.getBoundingClientRect();
    return [r.left+pt.x*r.width/960,r.top+pt.y*r.height/540,o.x,o.y];
  }"""
  def point(s,k,delta=None):
   return p.wait_for_function(locate,arg=[s,k,delta],timeout=25000).json_value()
  def tap(s,k):
   p.touchscreen.tap(*point(s,k)[:2]);p.wait_for_timeout(170)
  def touches(kind,points):
   cdp.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[
      {'x':q[0],'y':q[1],'id':i} for i,q in enumerate(points)]})
  def drag(s,k,dx,dy):
   a=point(s,k);z=point(s,k,[dx,dy]);touches('touchStart',[a])
   for t in (.15,.4,.7,1):
    touches('touchMove',[(a[0]+t*(z[0]-a[0]),a[1]+t*(z[1]-a[1]))])
    p.wait_for_timeout(50)
   touches('touchEnd',[]);p.wait_for_timeout(100)
   return point(s,k)
  tap('MenuScene','CONFIGURAÇÕES')
  if webgl: assert p.evaluate("gameInstance.renderer.gl instanceof WebGLRenderingContext")
  settings='SettingsScene'
  tap(settings,'AJUSTAR CONTROLES DE TOQUE')
  old_atk=point(settings,'edit-ATK')[2:]
  for key,delta in [('ATK',[-660,-36]),('KI',[-340,-8]),('DEF',[-293,0]),('JOYSTICK',[690,-124])]:
   start=point(settings,'edit-'+key)
   end=drag(settings,'edit-'+key,*delta)
   assert math.dist(start[2:],end[2:])>65,(width,key,start,end,errors)
  pos={key:point(settings,'edit-'+key)[2:] for key in ['ATK','KI','DEF','JOYSTICK']}
  before_reject=point(settings,'edit-ATK')[2:]
  drag(settings,'edit-ATK',pos['DEF'][0]-pos['ATK'][0],pos['DEF'][1]-pos['ATK'][1])
  assert math.dist(before_reject,point(settings,'edit-ATK')[2:])<1
  p.wait_for_timeout(5000)
  p.screenshot(path=f'/tmp/ui-settings/hud-editor-{width}.png')
  tap(settings,'hud-save')
  saved=p.evaluate("()=>JSON.parse(localStorage.getItem('utlw_save_v1')).settings.hudConfig.positions")
  assert all(k in saved for k in pos),saved
  tap(settings,'← VOLTAR')
  tap('MenuScene','COMEÇAR')
  tap('ModeSelectScene','TREINAMENTO')
  # Select the fixture from the roster using the same saved state as the battle.
  p.evaluate("""()=>{const g=gameInstance,s=g.registry.get('gameState');
   s.p1CharacterId=s.characters.find(x=>x.key==='goku').id;
   s.p2CharacterId=s.characters.find(x=>x.key==='cell').id;
   g.scene.stop('CharacterSelectScene');g.scene.start('BattleScene');}""")
  battle='BattleScene'
  p.wait_for_function("gameInstance.scene.getScene('BattleScene')?.player?.active",timeout=25000)
  p.wait_for_timeout(1100)
  p.evaluate("""()=>{const s=gameInstance.scene.getScene('BattleScene');
   s.player.x=200;s.enemy.x=940;window.taps=[];
   for (const o of s.battleInput.mobileControls) if(o.name?.startsWith('touch-')) o.on('pointerdown',()=>taps.push(o.name));
  }""")
  p.wait_for_timeout(550)
  for k in pos:
   assert math.dist(point(battle,'touch-'+k)[2:],pos[k])<2,(width,k,pos[k],point(battle,'touch-'+k))
  atk=point(battle,'touch-ATK')
  p.touchscreen.tap(*atk[:2])
  p.wait_for_function("taps.includes('touch-ATK')")
  assert not p.evaluate("taps.includes('touch-KI')")
  ki=point(battle,'touch-KI')
  p.touchscreen.tap(*ki[:2])
  p.wait_for_function("taps.includes('touch-KI')")
  # Old ATK position must not retain an invisible trigger.
  p.evaluate("taps.length=0")
  p.touchscreen.tap(*point(battle,'touch-ATK',[old_atk[0]-atk[2],old_atk[1]-atk[3]])[:2])
  p.wait_for_timeout(60)
  assert not p.evaluate("taps.includes('touch-ATK')")
  joy=point(battle,'touch-JOYSTICK');defend=point(battle,'touch-DEF')
  touches('touchStart',[joy,defend]);p.wait_for_timeout(120)
  assert p.evaluate("""()=>{const i=gameInstance.scene.getScene('BattleScene').battleInput;
   return i.mobileJoystickPointerId!==null && i.mobileP1Defend}""")
  touches('touchEnd',[]);p.wait_for_timeout(150)
  assert not p.evaluate("gameInstance.scene.getScene('BattleScene').battleInput.mobileP1Defend")
  p.screenshot(path=f'/tmp/ui-settings/hud-battle-{width}.png')
  tap(battle,'🛠 HUD')
  moved=drag(battle,'touch-ATK',105,0)
  assert math.dist(atk[2:],moved[2:])>60,(atk,moved,errors)
  tap(battle,'💾 SALVAR')
  p.wait_for_timeout(250)
  assert math.dist(moved[2:],point(battle,'touch-ATK')[2:])<2,(width,moved,point(battle,'touch-ATK'),p.evaluate("UTLW.state.settings.hudConfig"),p.evaluate("gameInstance.scene.getScene('BattleScene').battleInput.isEditingHUD"),errors)
  tap(battle,'⏸ PAUSA')
  tap('PauseScene','CONFIGURAÇÕES')
  tap(settings,'AJUSTAR CONTROLES DE TOQUE')
  via_pause=drag(settings,'edit-DEF',0,-110)
  tap(settings,'hud-save')
  tap(settings,'← VOLTAR')
  tap('PauseScene','CONTINUAR COMBATE')
  assert math.dist(via_pause[2:],point(battle,'touch-DEF')[2:])<2
  p.reload(wait_until='domcontentloaded')
  tap('MenuScene','CONFIGURAÇÕES')
  tap(settings,'AJUSTAR CONTROLES DE TOQUE')
  assert math.dist(via_pause[2:],point(settings,'edit-DEF')[2:])<2
  assert math.dist(moved[2:],point(settings,'edit-ATK')[2:])<2
  assert not errors,errors
  print(width,'real touches: saved positions, old coordinates, multitouch, pause and persistence',flush=True)
  p.close()
 b.close()
