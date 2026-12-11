"""Record the complete in-game transformation chain, with unmodified Ki."""
from pathlib import Path
import os
import sys
import json
from playwright.sync_api import sync_playwright

URL=sys.argv[1]
OUT=Path('luffy-full-preview')
OUT.mkdir(exist_ok=True)
START="""()=>{const g=window.gameInstance;const s=g.registry.get('gameState');
 s.gameMode='local_pvp';s.selectedArena='arena_city';
 s.p1CharacterId=s.characters.find(c=>c.key==='luffy').id;
 s.p2CharacterId=s.characters.find(c=>c.key==='goku').id;
 g.scene.stop('MenuScene');g.scene.start('BattleScene');}"""
def battle(p,js):
    return p.evaluate("()=>{const b=window.gameInstance.scene.getScene('BattleScene');"+js+"}")
def wait(p,expression,timeout=14000):
    p.wait_for_function("()=>{const b=window.gameInstance.scene.getScene('BattleScene');return "+expression+"}",timeout=timeout)
def press(p,key,time=115):
    p.keyboard.down(key);p.wait_for_timeout(time);p.keyboard.up(key)
def shot(p,name):
    p.locator('canvas').first.screenshot(path=OUT/(name+'.png'))
def mark(p):
    return p.evaluate("()=>Math.round(performance.now()-window.luffyVideo.t)")
def effects(name):
    return "b.children.list.some(x=>x.name==='"+name+"')"

with sync_playwright() as runtime:
    browser=runtime.chromium.launch(executable_path=os.environ['CHROME_PATH'],
      args=['--no-sandbox','--disable-dev-shm-usage','--disable-webgl'])
    p=browser.new_page(viewport={'width':960,'height':540},accept_downloads=True)
    p.route('https://**/*',lambda route:route.fulfill(path=os.environ['TAILWIND'],content_type='application/javascript')
      if 'cdn.tailwindcss.com' in route.request.url and os.getenv('TAILWIND') else route.abort())
    errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(URL,wait_until='domcontentloaded')
    p.wait_for_function("window.gameInstance?.scene.isActive('MenuScene')",timeout=36000)
    p.evaluate(START)
    wait(p,"b.scene.isActive() && b.playerData?.key==='luffy' && b.player.active")
    p.wait_for_timeout(3400)
    battle(p,"b.player.x=690;b.enemy.x=1130")
    assert battle(p,"return b.playerTransformLevel===0 && b.playerKi<20")
    press(p,'x')
    assert battle(p,"return b.playerTransformLevel===0 && !b.p1ActionActive")
    floor=battle(p,"return b.player.y")
    p.evaluate("""()=>{const c=document.querySelector('canvas');
      const m=new MediaRecorder(c.captureStream(30),{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:4200000});
      window.luffyVideo={m,pieces:[],t:performance.now()};
      m.ondataavailable=e=>e.data.size&&window.luffyVideo.pieces.push(e.data);
      m.start(100);
    }""")
    marks={"base":mark(p)}
    p.wait_for_timeout(650)
    marks['charge1']=mark(p)
    p.keyboard.down('r')
    wait(p,"b.player.anims.currentAnim?.key==='luffy_charge'")
    wait(p,"b.playerKi>=100")
    p.keyboard.up('r')
    assert battle(p,"return b.playerKi===100")
    p.wait_for_timeout(115)
    marks['gear2']=mark(p)
    press(p,'x')
    wait(p,"b.player.anims.currentAnim?.key==='luffy_transform'")
    assert not battle(p,"return "+effects('luffy-gear2-steam'))
    wait(p,effects('luffy-gear2-steam'))
    marks['contact']=mark(p)
    info=battle(p,"return [b.player.x,b.player.y,b.player.frame.name,b.player.texture.key,b.playerKi]")
    assert abs(info[1]-floor)<.7 and info[2] in [3,'3'] and info[3]=='luffy-gear2-poses' and info[4]<4,info
    assert not battle(p,"return "+effects('luffy-gear5-ribbon'))
    shot(p,'gear2-mao-no-chao')
    p.wait_for_timeout(235)
    shot(p,'gear2-vapor')
    wait(p,"b.playerTransformLevel===1 && !b.p1ActionActive && b.player.anims.currentAnim?.key==='luffy_ssj_idle'")
    assert not battle(p,"return "+effects('luffy-gear2-steam'))
    assert battle(p,"return b.player.y") == floor
    marks['gear2idle']=mark(p)
    shot(p,'gear2-postura')
    p.wait_for_timeout(420)
    marks['charge2']=mark(p)
    p.keyboard.down('r')
    wait(p,"b.player.anims.currentAnim?.key==='luffy_ssj_charge'")
    wait(p,"b.playerKi>=100")
    p.keyboard.up('r')
    assert battle(p,"return b.playerKi===100")
    p.wait_for_timeout(115)
    marks['gear5']=mark(p)
    press(p,'x')
    wait(p,"b.playerTransformLevel===2 && b.children.list.some(x=>x.name==='luffy-gear5-ribbon')")
    marks['gear5reveal']=mark(p)
    shot(p,'gear5-nuvens')
    wait(p,"!b.p1ActionActive && b.player.anims.currentAnim?.key==='luffy_ui_idle'")
    hold_tab=p.keyboard
    hold_tab.down('d');p.wait_for_timeout(440);hold_tab.up('d')
    p.wait_for_timeout(420)
    assert battle(p,"return b.playerKi<10 && "+effects('luffy-gear5-ribbon'))
    assert not battle(p,"return "+effects('luffy-gear2-steam'))
    assert not errors,errors
    with p.expect_download(timeout=15000) as d:
        p.evaluate("""()=>{const {m,pieces}=window.luffyVideo;
          m.onstop=()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob(pieces,{type:'video/webm'}));
            a.download='luffy-base-gear5.webm';a.click();};m.stop();}""")
    d.value.save_as(OUT/'luffy-base-gear5.webm')
    (OUT/'marks.json').write_text(json.dumps(marks,indent=2))
    print("Base→Gear 2→Gear 5: both 100 Ki charges through keyboard; planted palm pose, timed steam, recovery and ribbon verified.",marks,flush=True)
    browser.close()
