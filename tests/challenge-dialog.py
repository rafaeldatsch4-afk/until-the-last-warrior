"""Exercise the challenge posters by clicking the normal game menus."""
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
    page.mouse.click(*xy)


def state(page):
    return page.evaluate("""() => {
      const s = gameInstance.registry.get('gameState');
      return [s.gameMode, s.p1CharacterId, s.p2CharacterId ?? null, s.difficulty];
    }""")


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=os.getenv("CHROME_CHANNEL", "chrome"),
                                 executable_path=os.getenv("CHROME_PATH"),
                                 args=["--enable-unsafe-swiftshader"])
    for width, height in [(1363, 936), (844, 390)]:
        cases = [("1 VS 1 (CPU)", "single", level) for level in range(3)]
        if width == 1363:
            cases += [("ARCADE", "arcade", 1), ("TORNEIO", "tournament", 2)]
        for menu, mode, level in cases:
            page = browser.new_page(viewport={"width": width, "height": height})
            page.goto(os.environ.get("GAME_URL", "http://127.0.0.1:4173"))
            click(page, "MenuScene", "COMEÇAR")
            click(page, "ModeSelectScene", menu)
            click(page, selector, "fighter")
            original = state(page)
            assert original[0] == mode
            click(page, selector, "fight")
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
