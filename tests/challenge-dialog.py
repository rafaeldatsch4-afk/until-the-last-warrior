"""Exercise the challenge posters by clicking the normal game menus."""
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

out = Path(os.getenv("EVIDENCE_DIR", "test-results/challenge"))
out.mkdir(parents=True, exist_ok=True)
selector = "CharacterSelectScene"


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


def state(page):
    return page.evaluate("""() => {
      const s = gameInstance.registry.get('gameState');
      return [s.gameMode, s.p1CharacterId, s.p2CharacterId ?? null, s.difficulty];
    }""")



def wait_board(page):
    page.wait_for_function("""() => gameInstance.scene.getScene('CharacterSelectScene')
        .children.getByName('challenge')?.alpha === 1""")


def verify_touch(page, width, height, original):
    wait_board(page)
    # Measure the actual input shape (including the world transform) in CSS pixels.
    page.evaluate("""() => {
      const game = gameInstance, scene = game.scene.getScene('CharacterSelectScene');
      window.touchMetrics = () => {
        const b = scene.children.getByName('challenge');
        const c = game.canvas.getBoundingClientRect();
        const sx = c.width/scene.cameras.main.width, sy = c.height/scene.cameras.main.height;
        function box(o) {
          const area = o.input.hitArea, m = o.getWorldTransformMatrix();
          const a = m.transformPoint(area.x-o.displayOriginX,area.y-o.displayOriginY);
          const z = m.transformPoint(area.right-o.displayOriginX,area.bottom-o.displayOriginY);
          return [c.left+a.x*sx,c.top+a.y*sy,c.left+z.x*sx,c.top+z.y*sy];
        }
        const t = b.list[0].getBounds();
        return {cards:b.list.filter(o=>o.type==='Container').map(o=>box(o.list.at(-1))),
          back:box(b.getByName('back')), titleRight:c.left+t.right*sx};
      };
      window.leaked = [];
      scene.input.on('gameobjectdown', (_pointer,object) => {
        const board = scene.children.getByName('challenge');
        if (!board || object.depth === 600) return;
        for (let parent = object; parent; parent = parent.parentContainer) {
          if (parent === board) return;
        }
        window.leaked.push(object.name || object.type);
      });
      window.transitions = 0;
      const proceed = scene.proceedToBattle;
      scene.proceedToBattle = function() { ++window.transitions; return proceed.call(this); };
      // Observe genuine pointer-down events after the poster has drawn its press state.
      window.observePress = () => {
        window.pressed = null;
        scene.input.once('gameobjectdown', (p,o) => {
          window.pressed = {target:o.name, fill:o.fillAlpha, bounds:touchMetrics().cards};
        });
      };
    }""")
    tap = page.touchscreen.tap
    for w,h in [(height,width),(width,height)]:
        page.evaluate("""() => {
          window.challengeResized = false;
          gameInstance.scale.once('resize', () => { window.challengeResized = true; });
        }""")
        page.set_viewport_size({"width":w,"height":h})
        page.get_by_role("heading", name="GIRE O CELULAR").wait_for(
            state="visible" if w<h else "hidden")
        page.wait_for_function("challengeResized")
    page.wait_for_function("""([w,h]) => gameInstance.scale.parentSize.width===w &&
        gameInstance.scale.parentSize.height===h""",arg=[width,height])
    # GameCanvas debounces refresh by 100 ms. Read final CSS coordinates after
    # the canvas and the poster transform have both stopped changing.
    page.wait_for_function("""() => {
      const key = JSON.stringify(touchMetrics());
      if (key !== window.lastPosterLayout) {
        window.lastPosterLayout = key;
        window.layoutSince = performance.now();
      }
      return performance.now()-window.layoutSince > 200;
    }""")
    m = page.evaluate("touchMetrics()")
    cards, back = m["cards"], m["back"]
    assert len(cards) == 3
    for l,t,r,b in [*cards,back]:
        assert 0 < l < r < width and 0 < t < b < height, (width,m)
    assert min(back[2]-back[0],back[3]-back[1]) >= 48, m
    assert m["titleRight"] < back[0] and back[3] < cards[0][1], m
    gaps = [cards[i+1][0]-cards[i][2] for i in range(2)]
    assert min(gaps) > 2, m
    print(f"{width}x{height}: {json.dumps(m)}, gaps={gaps}", flush=True)
    (out / f"touch-{width}x{height}.json").write_text(json.dumps(dict(m,gaps=gaps),indent=2))
    page.screenshot(path=out / f"challenge-{width}x{height}.png")
    for i in range(2):
        tap(round((cards[i][2]+cards[i+1][0])/2), round((cards[i][1]+cards[i][3])/2))
    tap(3,round(height/2))
    under = page.evaluate("""() => {
      const s=gameInstance.scene.getScene('CharacterSelectScene');
      window.selectorDowns=0;
      const hit=s.fightBtn.list.at(-1), b=hit.getBounds(), c=gameInstance.canvas.getBoundingClientRect();
      hit.once('pointerdown',()=>++window.selectorDowns);
      return [c.left+b.centerX*c.width/s.cameras.main.width,c.top+b.centerY*c.height/s.cameras.main.height];
    }""")
    if under[1] > cards[0][3]:
        tap(*under)
    assert page.evaluate("selectorDowns") == 0 and page.evaluate("leaked") == []
    # Tap the selector's Fight button through the shield where exposed.
    # Its own handler must never receive the event.
    assert page.evaluate("transitions") == 0 and state(page) == original
    tap(round(back[0]+2),round(back[1]+2))
    page.wait_for_function("""() => !gameInstance.scene.getScene('CharacterSelectScene')
        .children.getByName('challenge')""")
    assert state(page) == original and page.evaluate("transitions") == 0
    click(page,selector,"fight")
    wait_board(page)
    assert state(page) == original
    rounds = 0
    for level,(l,t,r,b) in enumerate(cards):
        mid_x, mid_y = (l+r)/2,(t+b)/2
        points = [(l+2,t+2),(r-2,t+2),(r-2,b-2),(l+2,b-2),(mid_x,mid_y),
                  (l+28*(r-l)/244,t+25*(b-t)/276),(mid_x,t+.86*(b-t))]
        for x,y in points:
            if rounds:
                # Return to the selector only after the previous real battle started.
                page.evaluate("""() => {
                  gameInstance.scene.getScene('BattleScene').scene.start('CharacterSelectScene');
                }""")
                click(page,selector,"fight")
                wait_board(page)
            before = page.evaluate("touchMetrics().cards")
            page.evaluate("observePress()")
            tap(round(x),round(y))
            if (x,y) == (mid_x,mid_y):
                tap(round(x),round(y))
            page.wait_for_function("gameInstance.scene.isActive('BattleScene')")
            press = page.evaluate("pressed")
            assert press["target"] == f"level-{level}" and press["fill"] > 0, press
            assert press["bounds"] == before, (press,before)
            rounds += 1
            assert page.evaluate("transitions") == rounds
            result = state(page)
            assert result[:2] == original[:2] and result[3] == level, result


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=os.getenv("CHROME_CHANNEL", "chrome"),
                                 executable_path=os.getenv("CHROME_PATH"),
                                 args=["--enable-unsafe-swiftshader"])
    for width, height in [(1363, 936), (844, 390), (667, 375), (640, 360)]:
        cases = [("1 VS 1 (CPU)", "single", level) for level in range(3)]
        if width == 1363:
            cases += [("ARCADE", "arcade", 1), ("TORNEIO", "tournament", 2)]
        if width < 1363:
            cases = [("1 VS 1 (CPU)", "single", 0)]
        for menu, mode, level in cases:
            page = browser.new_page(has_touch=width < 1363, is_mobile=width < 1363, viewport={"width": width, "height": height})
            page.goto(os.environ.get("GAME_URL", "http://127.0.0.1:4173"))
            click(page, "MenuScene", "COMEÇAR")
            click(page, "ModeSelectScene", menu)
            click(page, selector, "fighter")
            original = state(page)
            assert original[0] == mode
            click(page, selector, "fight")
            if width < 1363:
                verify_touch(page, width, height, original)
                page.close()
                continue
            if mode == "single" and level == 0:
                for w,h in [(width,height), (844,390), (1363,936), (width,height)]:
                    page.set_viewport_size({"width":w, "height":h})
                    page.wait_for_function("""([w,h]) => gameInstance.scale.parentSize.width === w &&
                        gameInstance.scale.parentSize.height === h""", arg=[w,h])
                    page.wait_for_function("""() => gameInstance.scene.getScene('CharacterSelectScene')
                        .children.getByName('challenge')?.alpha === 1""")
                    page.screenshot(path=out / f"challenge-{w}x{h}.png")
                click(page, selector, "back")
                assert state(page) == original
                click(page, selector, "fight")
                page.keyboard.press("Escape")
                page.wait_for_function("""() => !gameInstance.scene.getScene('CharacterSelectScene')
                    .children.getByName('challenge')""")
                assert state(page) == original
                click(page, selector, "fight")
            click(page, selector, f"level-{level}")
            destination = "TournamentScene" if mode == "tournament" else "BattleScene"
            page.wait_for_function("s => gameInstance.scene.isActive(s)", arg=destination)
            result = state(page)
            assert result[0:2] == original[0:2] and result[3] == level, (result, original)
            page.close()
    browser.close()
