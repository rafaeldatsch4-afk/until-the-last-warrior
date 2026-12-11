"""Verify Gear 5 graphics at rest, in both directions and after reset, with real controls."""
from pathlib import Path
import os
import sys
from playwright.sync_api import sync_playwright

OUT = Path('gear5-preview')
OUT.mkdir(exist_ok=True)
URL = sys.argv[1]
START = """()=>{const g=window.gameInstance;const s=g.registry.get('gameState');
 s.gameMode='local_pvp';s.selectedArena='arena_city';
 s.p1CharacterId=s.characters.find(c=>c.key==='luffy').id;
 s.p2CharacterId=s.characters.find(c=>c.key==='goku').id;
 g.scene.stop('MenuScene');g.scene.start('BattleScene');}"""
def battle(p, js):
    return p.evaluate("()=>{const b=window.gameInstance.scene.getScene('BattleScene');"+js+"}")
def wait(p, expr, ms=12000):
    p.wait_for_function("()=>{const b=window.gameInstance.scene.getScene('BattleScene');return "+expr+"}",timeout=ms)
def hold(page,key,ms=110):
    page.keyboard.down(key);page.wait_for_timeout(ms);page.keyboard.up(key)
def charge(page):
    battle(page,"b.playerKi=100")
def transform(page,level):
    charge(page);hold(page,'x')
    wait(page,f"b.playerTransformLevel==={level} && !b.p1ActionActive")
def fx(page):
    return battle(page,"""const e=b.children.list.filter(x=>x.name==='luffy-gear5-ribbon');
        return e.map(f=>({xy:[f.x,f.y],p:[b.player.x,b.player.y],flip:f.flipX,frame:f.frame.name,
        alpha:f.alpha,layer:f.depth,bodyLayer:b.player.depth,angle:f.angle}));""")

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ['CHROME_PATH'],args=['--no-sandbox','--disable-dev-shm-usage','--disable-webgl'])
    p=b.new_page(viewport={'width':960,'height':540},accept_downloads=True)
    p.route('https://**/*',lambda route:route.fulfill(path=os.environ['TAILWIND'],content_type='application/javascript')
      if 'cdn.tailwindcss.com' in route.request.url and os.getenv('TAILWIND') else route.abort())
    errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(URL,wait_until='domcontentloaded')
    p.wait_for_function("window.gameInstance?.scene.isActive('MenuScene')",timeout=37000)
    p.evaluate(START)
    wait(p,"b.scene.isActive() && b.playerData?.key==='luffy' && b.player.active")
    p.wait_for_timeout(3500)
    assert not fx(p)
    charge(p);hold(p,'x')
    wait(p,"b.children.list.some(x=>x.name==='luffy-gear2-steam')")
    assert not fx(p)
    wait(p,"b.playerTransformLevel===1 && !b.p1ActionActive")
    assert not battle(p,"return b.children.list.some(x=>x.name==='luffy-gear2-steam')")
    battle(p,"b.player.x=650;b.enemy.x=1150")
    p.evaluate("""()=>{const canvas=document.querySelector('canvas');
       const m=new MediaRecorder(canvas.captureStream(30),{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:3500000});
       window.ribbonClip={m,parts:[]};m.ondataavailable=e=>e.data.size&&window.ribbonClip.parts.push(e.data);m.start(100);}""")
    charge(p);hold(p,'x')
    assert not fx(p), 'ribbon appeared before the Gear 5 pose'
    wait(p,"b.children.list.some(x=>x.name==='luffy-gear5-ribbon' && x.alpha>.48)")
    assert not battle(p,"return b.children.list.some(x=>x.name==='luffy-gear2-steam')")
    wait(p,"b.playerTransformLevel===2 && !b.p1ActionActive")
    x=fx(p)[0]
    p.locator('canvas').first.screenshot(path=OUT/'gear5-idle.png')
    p.wait_for_timeout(170)
    y=fx(p)[0]
    assert x['frame']!=y['frame']
    assert x['layer']<x['bodyLayer'] and .7<x['alpha']<1
    right0=battle(p,"return b.player.x")
    p.keyboard.down('d')
    wait(p,"b.player.anims.currentAnim?.key==='luffy_ui_walk'")
    p.wait_for_timeout(340);right=fx(p)[0]
    p.locator('canvas').first.screenshot(path=OUT/'gear5-walk.png')
    p.keyboard.up('d')
    assert not right['flip'] and right['p'][0]>right0+50
    p.wait_for_timeout(160)
    p.keyboard.down('a')
    wait(p,"b.player.anims.currentAnim?.key==='luffy_ui_walk' && b.player.flipX")
    p.wait_for_timeout(420);left=fx(p)[0]
    p.keyboard.up('a')
    assert left['flip'] and left['p'][0]<right['p'][0]-35
    for q in [left,right]: assert abs(q['xy'][0]-q['p'][0])<60
    assert len(fx(p))==1
    p.wait_for_timeout(380)
    with p.expect_download(timeout=15000) as download:
        p.evaluate("""()=>{const {m,parts}=window.ribbonClip;m.onstop=()=>{
          const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(parts,{type:'video/webm'}));
          a.download='gear5.webm';a.click();};m.stop();}""")
    download.value.save_as(OUT/'gear5.webm')
    battle(p,"b.scene.restart()")
    wait(p,"b.playerTransformLevel===0 && b.player.active")
    assert not fx(p)
    assert not errors,errors
    print("Desktop canvas: Gear 2 vapor remains temporary; Gear 5 ribbon appears at reveal, sways in idle, follows left/right, layers behind body, and is cleared on restart.")
    b.close()
