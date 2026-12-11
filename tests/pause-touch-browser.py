"""Check the training match's Pause target with actual Chromium touch events."""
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



def geometry(page):
    return page.evaluate("""() => {
      const b=gameInstance.scene.getScene('BattleScene');
      const base=gameInstance.canvas.getBoundingClientRect();
      const sx=base.width/b.cameras.main.width, sy=base.height/b.cameras.main.height;
      const css=(x,y,w,h)=>[(x-w/2)*sx+base.left,(y-h/2)*sy+base.top,w*sx,h*sy];
      const controls=b.battleInput.mobileControls;
      const top=controls.filter(o=>o.list?.[2]?.type==='Zone');
      const boxes=top.map(o=>{const z=o.list[2];return css(o.x+z.x,o.y+z.y,z.width,z.height)});
      const combat=controls.filter(o=>o.name?.startsWith('touch-')).map(o=>{
        const r=o.input?.hitArea?.radius ?? 0;
        return css(o.x,o.y,2*r,2*r);
      });
      return {pause:boxes[0],neighbors:boxes.slice(1),combat};
    }""")


def outside(a, b):
    x,y,w,h=a
    u,v,w2,h2=b
    return x+w <= u or u+w2 <= x or y+h <= v or v+h2 <= y


def resume(page):
    click(page, "PauseScene", "VOLTAR À LUTA")
    page.wait_for_function("gameInstance.scene.isActive('BattleScene') && !gameInstance.scene.isActive('PauseScene')")


with sync_playwright() as pw:
    browser=pw.chromium.launch(channel=os.getenv("CHROME_CHANNEL","chrome"),
        executable_path=os.getenv("CHROME_PATH"),args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(viewport={"width":844,"height":390},has_touch=True,is_mobile=True)
    page.goto(os.getenv("GAME_URL","http://127.0.0.1:4173"))
    click(page,"MenuScene","COMEÇAR")
    click(page,"ModeSelectScene","TREINAMENTO")
    click(page,"CharacterSelectScene","fight")
    page.wait_for_function("gameInstance.scene.getScene('BattleScene').battleInput?.mobileControls.length")
    for width,height in [(844,390),(667,375),(640,360)]:
        if width == 640:
            # Put customized controls at the top edge of the permitted combat
            # area, under the same horizontal region as the Pause button.
            page.evaluate("""() => {
              const state=gameInstance.registry.get('gameState');
              state.settings ??= {};
              state.settings.hudConfig={positions:{ATK:{x:.4,y:0},DEF:{x:.59,y:0}}};
            }""")
        page.set_viewport_size({"width":width,"height":height})
        page.wait_for_timeout(450) # GameCanvas queues its final scale refresh.
        for far in (False,True):
            page.evaluate("""far=>{const b=gameInstance.scene.getScene('BattleScene');
              b.player.x=far?60:600;b.enemy.x=far?1940:735;
            }""",far)
            page.wait_for_function("""far=>{
              const z=gameInstance.scene.getScene('BattleScene').cameras.main.zoom;
              return far?z<.65:z>.89;
            }""",arg=far)
            g=geometry(page)
            x,y,w,h=g["pause"]
            assert 0<x<x+w<width and 0<y<y+h<height and h>=44,(width,g)
            assert all(outside(g["pause"],a) for a in g["neighbors"]+g["combat"]),g
            print(width,height,"far" if far else "near","Pause",g["pause"],flush=True)
            for target in [(x+w/2,y+h/2),(x+w/2,y+2),(x+w/2,y+h-2)]:
                page.touchscreen.tap(*target)
                page.wait_for_function("gameInstance.scene.isActive('PauseScene') && gameInstance.scene.isPaused('BattleScene')")
                assert page.evaluate("gameInstance.scene.getScene('BattleScene').battleInput.mobileControls.every(o=>!o.visible)")
                resume(page)
            # Adjacent visibility control still owns its center.
            a,b,c,d=g["neighbors"][-1]
            page.touchscreen.tap(a+c/2,b+d/2)
            page.wait_for_function("!gameInstance.scene.getScene('BattleScene').battleUI.p1HudContainer.visible")
            assert not page.evaluate("gameInstance.scene.isActive('PauseScene')")
            page.touchscreen.tap(a+c/2,b+d/2)
            page.wait_for_function("gameInstance.scene.getScene('BattleScene').battleUI.p1HudContainer.visible")
    x,y,w,h=geometry(page)["pause"]
    page.touchscreen.tap(x+w/2,y+h/2)
    page.wait_for_function("gameInstance.scene.isActive('PauseScene')")
    page.set_viewport_size({"width":360,"height":640})
    rotate=page.get_by_role("heading",name="GIRE O CELULAR")
    rotate.wait_for(state="visible")
    page.set_viewport_size({"width":844,"height":390})
    rotate.wait_for(state="hidden")
    page.wait_for_timeout(450)
    resume(page)
    browser.close()
