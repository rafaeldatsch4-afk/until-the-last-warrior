"""Smoke test against a running local UTLW build. Requires Playwright and a Chrome binary."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import os
import sys

ROOT = Path.cwd() / 'luffy-preview'
ROOT.mkdir(exist_ok=True)
URL = sys.argv[1]
START = """()=>{const g=window.gameInstance;const s=g.registry.get('gameState');
s.gameMode=window.mobilePreview?'training':'local_pvp';s.selectedArena='arena_city';
s.p1CharacterId=s.characters.find(c=>c.key==='luffy').id;
s.p2CharacterId=s.characters.find(c=>c.key==='goku').id;
g.scene.stop('MenuScene');g.scene.start('BattleScene');}"""
PREFILL = "b.player.x=690;b.enemy.x=1040;b.player.setFlipX(false);b.enemy.setFlipX(true);b.p2InvulnerableUntil=0;"

def battle(page, js):
    return page.evaluate("()=>{const b=window.gameInstance.scene.getScene('BattleScene');"+js+"}")

def wait(page, expression, timeout=10000):
    page.wait_for_function("()=>{const b=window.gameInstance.scene.getScene('BattleScene');return "+expression+"}",timeout=timeout)

def prep(browser, mobile=False):
    cfg={'viewport': {'width':960, 'height':540},'has_touch':mobile,'is_mobile':mobile}
    if mobile: cfg['user_agent']="Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36"
    ctx=browser.new_context(**cfg)
    tab=ctx.new_page()
    if mobile: tab.add_init_script("window.mobilePreview=true")
    tab.route('https://**/*',lambda route:
        route.fulfill(path=os.environ['TAILWIND'],content_type='application/javascript')
        if 'cdn.tailwindcss.com' in route.request.url and os.getenv('TAILWIND') else route.abort())
    errors=[]; tab.on('pageerror',lambda e: errors.append(str(e)))
    tab.goto(URL,wait_until='domcontentloaded')
    tab.wait_for_function("window.gameInstance?.scene.isActive('MenuScene')",timeout=37000)
    assert tab.evaluate("""()=>{const g=window.gameInstance;
        return ['luffy','luffy_ssj','luffy_ui'].every(k=>
        g.textures.exists(k) && g.anims.exists(k+'_idle') && g.anims.exists(k+'_castrelease')
          && g.anims.get(k+'_walk')?.frames.length===48);
        }"""), errors
    tab.evaluate(START)
    wait(tab,"b.scene.isActive() && b.playerData?.key==='luffy' && b.player.active && !b.isIntroPlaying")
    tab.wait_for_timeout(3300)
    battle(tab,PREFILL)
    return tab,errors

def controls(page,key,ms=100):
    page.keyboard.down(key);page.wait_for_timeout(ms);page.keyboard.up(key)

def frame(page,name):
    page.locator('canvas').first.screenshot(path=str(ROOT/(name+'.png')),scale='css')

def transform(page,level,method):
    battle(page,"b.playerKi=100;")
    method()
    if level == 1:
        wait(page,"b.children.list.some(x=>x.name==='luffy-gear2-steam')")
        if not page.evaluate("()=>window.mobilePreview"):
            page.wait_for_timeout(180)
            frame(page,'03a-luffy-steam-reveal')
    expected=['luffy','luffy_ssj','luffy_ui'][level]
    wait(page,f"b.playerTransformLevel==={level} && !b.p1ActionActive && b.player.anims.currentAnim?.key==='{expected}_idle'")
    assert battle(page,"return b.playerKi<15 && !b.children.list.some(x=>x.name==='luffy-gear2-steam');")

def use(page,cost,hold):
    battle(page,PREFILL+f"b.playerKi={cost};")
    controls(page,'v',hold)

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ['CHROME_PATH'],
      args=['--no-sandbox','--disable-dev-shm-usage','--disable-webgl'])
    page,errors=prep(browser)
    frame(page,'01-luffy-base')
    use(page,49,125)
    assert battle(page,"return b.playerKi===49 && !b.p1ActionActive")
    start=battle(page,"return b.enemyHp")
    use(page,50,125)
    wait(page,"b.children.list.some(x=>x.name==='luffy-elastic-special')")
    frame(page,'02-luffy-elastic')
    wait(page,"!b.p1ActionActive")
    assert start-battle(page,"return b.enemyHp")==32
    assert battle(page,"return b.playerKi<5 && b.player.x===690;")
    hp=battle(page,"return b.enemyHp")
    use(page,50,125)
    battle(page,"b.enemy.x=1760")
    wait(page,"!b.p1ActionActive")
    assert battle(page,"return b.enemyHp")==hp
    battle(page,PREFILL)
    transform(page,1,lambda: controls(page,'x'))
    frame(page,'03-luffy-gear2')
    old=battle(page,"return b.player.x")
    page.keyboard.down('d')
    wait(page,"b.player.anims.currentAnim?.key==='luffy_ssj_walk'")
    page.keyboard.up('d')
    wait(page,"b.player.anims.currentAnim?.key==='luffy_ssj_idle'")
    assert battle(page,"return b.player.x")>old
    hp=battle(page,"return b.enemyHp")
    use(page,50,125);wait(page,"b.playerKi<5");wait(page,"!b.p1ActionActive")
    actual=hp-battle(page,"return b.enemyHp")
    print("Gear 2 damage",actual,flush=True)
    assert actual==38,(actual,errors)
    transform(page,2,lambda: controls(page,'x'))
    frame(page,'04-luffy-gear5')
    hp=battle(page,"return b.enemyHp")
    use(page,100,1050)
    wait(page,"b.children.list.some(x=>x.name==='luffy-elastic-super')")
    page.wait_for_timeout(145)
    frame(page,'05-luffy-bajrang')
    wait(page,"!b.p1ActionActive")
    actual=hp-battle(page,"return b.enemyHp"); print("Bajrang damage",actual,flush=True); assert actual==82,(actual,errors)
    assert not battle(page,"return b.children.list.some(x=>x.name?.startsWith('luffy-elastic'))")
    battle(page,"b.playerKi=100;")
    controls(page,'x')
    assert battle(page,"return b.playerTransformLevel===2&&b.playerKi===100")
    assert not errors,errors
    print("Desktop: sprites, keyboard, both transitions, Ki, hit/miss, stationary root, movement, Bajrang and cleanup passed.",flush=True)
    phone,errors=prep(browser,True)
    def touch():
        point=battle(phone,"""const e=b.trnBtnGroup;const c=b.cameras.main;
            const m=e.getWorldTransformMatrix();const canvas=b.game.canvas;
            const r=canvas.getBoundingClientRect();
            return [r.x+(m.tx-c.scrollX*(e.scrollFactorX??1))*r.width/b.scale.gameSize.width,
                    r.y+(m.ty-c.scrollY*(e.scrollFactorY??1))*r.height/b.scale.gameSize.height];""")
        phone.touchscreen.tap(*point)
    transform(phone,1,touch);transform(phone,2,touch)
    assert not errors,errors
    print("Mobile emulation: both transformations via actual TRN touchscreen taps passed.",flush=True)
    browser.close()
