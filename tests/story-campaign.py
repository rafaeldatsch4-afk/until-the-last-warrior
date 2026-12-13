"""Exercise the roster campaign in desktop and touch Chromium with isolated saves."""
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

URL = os.getenv("GAME_URL", "http://127.0.0.1:4173")
OUT = Path(os.getenv("EVIDENCE_DIR", "test-results/story"))
OUT.mkdir(parents=True, exist_ok=True)
LEGACY_FIGHTER = {"id": 999, "key": "custom_999", "name": "Legado de teste",
                  "unlocked": True, "customData": {"gi1": 0x123456}}
LEGACY_STORY = {"fighterId": 999, "stage": 5, "level": 3, "exp": 50, "statPoints": 2,
                "totalStoryWins": 4, "highestStageReached": 5,
                "stats": {"attack": 11, "defense": 12, "ki": 10, "speed": 10, "health": 100},
                "customCharacter": LEGACY_FIGHTER}
MOBILE_UA = ("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 "
             "(KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36")

FIND_TEXT = """([key, label, match]) => {
  const scene = window.gameInstance?.scene.keys[key];
  if (!scene?.scene.isActive()) return null;
  if ((key === "StoryHubScene" || scene.storySelection) && scene.cameras.main.fadeEffect.isRunning) return null;
  const all = [];
  const walk = (items) => items.forEach(item => {
    if (!item.visible || item.alpha < 0.99) return;
    if (typeof item.text === 'string' || item.name === label) all.push(item);
    if (item.list) walk(item.list);
  });
  walk(scene.children.list);
  const item = all.find(item => match === 'contains' ? item.text?.includes(label) : item.text === label || item.name === label);
  if (!item) return null;
  const bounds = item.getBounds(), camera = scene.cameras.main;
  const canvas = gameInstance.canvas.getBoundingClientRect();
  const x = canvas.left + bounds.centerX * canvas.width / camera.width;
  const y = canvas.top + bounds.centerY * canvas.height / camera.height;
  return document.elementFromPoint(x, y) === gameInstance.canvas ? [x, y] : null;
}"""


def active(page, name):
    try:
        page.wait_for_function("name => window.gameInstance?.scene.isActive(name)", arg=name,
                               timeout=90000 if name == "MenuScene" else 20000)
    except Exception:
        print("Cena esperada:", name, "ativas:", page.evaluate(
            "window.gameInstance?.scene.getScenes(true).map(s => [s.sys.settings.key, s.storySelection])"), flush=True)
        raise


def tap_label(page, mobile, scene, label, match="exact"):
    x, y = page.wait_for_function(FIND_TEXT, arg=[scene, label, match], timeout=15000).json_value()
    if mobile:
        page.touchscreen.tap(x, y)
    else:
        page.mouse.click(x, y, delay=35)


def pick_story_fighter(page, mobile, name):
    tap_label(page, mobile, "CharacterSelectScene", name)
    page.wait_for_function("""name => {
      const s = gameInstance.scene.keys.CharacterSelectScene;
      return s.state.characters.find(c => c.name === name)?.id === s.storyCandidate;
    }""", arg=name, timeout=5000)


def keyboard_focus(page, scene):
    return page.evaluate("""name => {
      const s = gameInstance.scene.keys[name];
      return s.children.list.flatMap(o => o.list ?? []).find(o => o.name.startsWith('focus-story-'))?.name;
    }""", scene)


def touch_layout(page, scene, viewport):
    boxes = page.evaluate("""key => {
      const s = gameInstance.scene.keys[key], c = gameInstance.canvas.getBoundingClientRect();
      const w = c.width / s.cameras.main.width, h = c.height / s.cameras.main.height;
      const found = {};
      function scan(items) {
        for (const obj of items) {
          if (obj.name.startsWith('story-') && obj.input?.enabled) {
            const b = obj.getBounds();
            found[obj.name] = [c.x + b.x*w, c.y + b.y*h, b.width*w, b.height*h];
          }
          if (obj.list) scan(obj.list);
        }
      }
      scan(s.children.list);
      return found;
    }""", scene)
    measured = list(boxes.items())
    assert measured, scene
    for index, (name, (x, y, w, h)) in enumerate(measured):
        assert w >= 43.95 and h >= 43.95, (viewport, name, w, h)
        assert x >= -0.1 and y >= -0.1 and x+w <= viewport["width"]+0.1 and y+h <= viewport["height"]+0.1, (name, x, y, w, h)
        for other, (bx, by, bw, bh) in measured[index+1:]:
            assert min(x+w, bx+bw) <= max(x, bx)+0.1 or min(y+h, by+bh) <= max(y, by)+0.1, (name, other)
    return boxes


def trail(page, stage):
    labels = page.evaluate("""() => gameInstance.scene.keys.StoryHubScene.board.root.list
      .filter(o => typeof o.text === 'string').map(o => o.text)""")
    first = max(1, stage - 2)
    for number in range(first, first+5):
        assert ("✓ " if number < stage else "▸ " if number == stage else "× ") + str(number) in labels, labels
    assert {"Atual", "Bloqueada"}.issubset(labels)
    if stage > 1:
        assert "Concluída" in labels


def verify_all_pages(page, mobile, viewport):
    expected = page.evaluate("window.UTLW.state.characters.filter(c => c.unlocked).map(c => 'story-fighter-' + c.id)")
    pages = (len(expected) + 7) // 8

    def available(index):
        page.wait_for_function(FIND_TEXT, arg=["CharacterSelectScene", f"{index} / {pages}", "exact"])
        return touch_layout(page, "CharacterSelectScene", viewport)

    def visible(controls):
        return {name for name in controls if name.startswith("story-fighter-")}

    controls = available(1)
    seen = visible(controls)
    for index in range(2, pages + 1):
        assert "story-page-next" in controls, controls
        tap_label(page, mobile, "CharacterSelectScene", "story-page-next")
        controls = available(index)
        fighters = visible(controls)
        assert fighters and fighters.isdisjoint(seen), (fighters, seen)
        seen.update(fighters)
    assert seen == set(expected) and "story-page-next" not in controls, (seen, expected)
    for index in range(pages - 1, 0, -1):
        assert "story-page-back" in controls
        tap_label(page, mobile, "CharacterSelectScene", "story-page-back")
        controls = available(index)
    assert "story-page-back" not in controls


def stored(page):
    return page.evaluate("JSON.parse(localStorage.getItem('utlw_save_v1'))")


def campaign(page):
    return page.evaluate("window.UTLW.state.storyState")


def enter_modes(page, mobile):
    active(page, "MenuScene")
    tap_label(page, mobile, "MenuScene", "COMEÇAR")
    active(page, "ModeSelectScene")


def cast(page, mobile, action, key):
    if not mobile:
        page.keyboard.press(key, delay=150)
        return
    x, y = page.wait_for_function("""action => {
      const game = gameInstance, s = game.scene.keys.BattleScene;
      const c = game.canvas.getBoundingClientRect();
      const button = s.battleInput?.mobileControls.find(item => item.name === 'touch-' + action);
      if (!button) return null;
      return [c.left + button.x * c.width/s.cameras.main.width, c.top + button.y * c.height/s.cameras.main.height];
    }""", arg=action, timeout=10000).json_value()
    if action == "TRN":
        page.touchscreen.tap(x, y)
    else:
        session = page.context.new_cdp_session(page)
        session.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
        page.wait_for_timeout(150)
        session.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        session.detach()


def complete_bout(page, mobile, fighter, initial_stage, evidence):
    tap_label(page, mobile, "StoryHubScene", "story-fight")
    active(page, "BattleScene")
    info = page.evaluate("""() => {
      const b = gameInstance.scene.keys.BattleScene;
      return [b.gameState.gameMode, b.playerData.id, b.playerData.specialName, b.playerData.superName,
        b.playerData.transformAvailable, b.enemyData.key, b.gameState.storyEnemyState.isBoss];
    }""")
    expected = ["story", 6, "KATANA SLASH", "NINJA BARRAGE", False] if fighter == "Leonardo" else [
        "story", 0, "KAMEHAMEHA", "GENKIDAMA", True]
    assert info[:5] == expected, info
    assert info[6] == (initial_stage == 5), info
    page.wait_for_function("""() => {
      const b = gameInstance.scene.keys.BattleScene;
      return b.player?.active && b.enemy?.active && !b.p1ActionActive;
    }""", timeout=20000)
    page.wait_for_timeout(350)  # Let the battle fade-in finish before capturing the normal HUD.
    page.screenshot(path=OUT / f"{evidence}-entrada.png")
    # Set up a repeatable combat fixture. The inputs, native abilities, actual hit/KO and reward screen are real.
    page.evaluate("""() => {
      const b = gameInstance.scene.keys.BattleScene;
      b.battleAI.destroy();
      b.battleAI.startAILoop = () => {};
      b.aiMoveDir = 0;
      b.enemyDefending = false;
      b.enemyHp = 1;
      b.playerKi = 100;
    }""")
    if fighter == "Goku":
        cast(page, mobile, "TRN", "x")
        page.wait_for_function("""() => {
          const b = gameInstance.scene.keys.BattleScene;
          return b.playerTransformLevel === 1 && !b.p1ActionActive;
        }""", timeout=14000)
    page.evaluate("""() => {
      const b = gameInstance.scene.keys.BattleScene;
      b.enemy.setPosition(b.player.x + 70, b.player.y);
      b.playerKi = 100;
    }""")
    page.screenshot(path=OUT / f"{evidence}-luta.png")
    cast(page, mobile, "SPC", "v")
    page.wait_for_function("() => gameInstance.scene.keys.BattleScene.playerKi < 100", timeout=12000)
    page.wait_for_function("stage => window.UTLW.state.storyState.stage === stage", arg=initial_stage + 1, timeout=20000)
    page.wait_for_function(FIND_TEXT, arg=["BattleScene", "CONTINUE", "exact"], timeout=15000)
    reward_bounds = page.evaluate("""() => {
      const text = gameInstance.scene.keys.BattleScene.children.list.filter(o => typeof o.text === 'string');
      const coins = text.find(o => o.text.startsWith('REWARD:'));
      const exp = text.find(o => o.text.includes('EXP GANHO:'));
      return [coins?.getBounds().bottom, exp?.getBounds().top];
    }""")
    assert None not in reward_bounds and reward_bounds[1] - reward_bounds[0] >= 2, reward_bounds
    page.screenshot(path=OUT / f"{evidence}-vitoria.png")
    tap_label(page, mobile, "BattleScene", "CONTINUE")
    active(page, "StoryHubScene")
    assert campaign(page)["stage"] == initial_stage + 1
    return info


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=os.getenv("CHROME_CHANNEL", "chrome"),
                                 executable_path=os.getenv("CHROME_PATH"), args=["--disable-webgl"])
    for width, height in ((1363, 936), (640, 360), (844, 390)):
        mobile = width < 1000
        kind = f"{width}x{height}"
        viewport = {"width": width, "height": height}
        for legacy in (False, True):
            fighter = "Leonardo" if legacy else "Goku"
            other = "Goku" if legacy else "Vegeta"
            evidence = f"{kind}-{fighter.lower()}"
            seed = {"coins": 789, "gameMode": "single", "p1CharacterId": 2, "p2CharacterId": 1,
                    "characters": [LEGACY_FIGHTER, {"id": 6, "unlocked": legacy}],
                    "unlockedTitles": ["Colecionador"], "settings": {"lowPerformanceMode": True}}
            if legacy:
                seed["storyState"] = LEGACY_STORY
            options = {"viewport": viewport}
            if mobile:
                options.update(is_mobile=True, has_touch=True, user_agent=MOBILE_UA)
            page = browser.new_page(**options)
            page.add_init_script("if(!localStorage.getItem('utlw_save_v1')) localStorage.setItem('utlw_save_v1',"
                                 + json.dumps(json.dumps(seed)) + ");")
            if (tailwind := os.getenv("TAILWIND")):
                page.route("https://cdn.tailwindcss.com/**",
                           lambda route: route.fulfill(path=tailwind, content_type="application/javascript"))
            page.route("https://**/*firebase*/**", lambda route: route.abort())
            page.goto(URL)
            enter_modes(page, mobile)
            tap_label(page, mobile, "ModeSelectScene", "HISTÓRIA")
            active(page, "CharacterSelectScene")
            assert page.evaluate("!gameInstance.scene.keys.CharacterCreatorScene && !gameInstance.textures.exists('custom_999')")
            assert page.evaluate(FIND_TEXT, ["CharacterSelectScene", "Legado de teste", "exact"]) is None
            if not legacy:
                assert page.evaluate(FIND_TEXT, ["CharacterSelectScene", "Leonardo", "exact"]) is None
            before = stored(page)
            if not legacy:
                verify_all_pages(page, mobile, viewport)
            pick_story_fighter(page, mobile, other)
            if mobile:
                tap_label(page, mobile, "CharacterSelectScene", "story-back")
            else:
                page.keyboard.press("Escape")
            active(page, "ModeSelectScene")
            assert stored(page) == before
            tap_label(page, mobile, "ModeSelectScene", "HISTÓRIA")
            active(page, "CharacterSelectScene")
            if not mobile and not legacy:
                page.keyboard.press("Tab")
                page.keyboard.press("Tab")
                assert keyboard_focus(page, "CharacterSelectScene") == "focus-story-fighter-0"
                page.keyboard.press("Enter")
            else:
                pick_story_fighter(page, mobile, fighter)
            touch_layout(page, "CharacterSelectScene", viewport)
            page.wait_for_timeout(350)
            page.screenshot(path=OUT / f"{evidence}-escolha.png")
            if not mobile and not legacy:
                page.keyboard.press("Shift+Tab")
                page.keyboard.press("Shift+Tab")
                assert keyboard_focus(page, "CharacterSelectScene") == "focus-story-confirm"
                page.keyboard.press("Enter")
            else:
                tap_label(page, mobile, "CharacterSelectScene", "story-confirm")
            active(page, "StoryHubScene")
            trail(page, 5 if legacy else 1)
            layout = touch_layout(page, "StoryHubScene", viewport)
            assert page.evaluate("""name => {
              const items = gameInstance.scene.keys.StoryHubScene.board.root.list;
              return items.find(o => o.text === name).getBounds().bottom
                <= items.find(o => o.name === 'story-change').getBounds().top;
            }""", fighter.upper())
            print(kind, fighter, "alvos principais CSS:",
                  {i: [round(layout[i][2], 1), round(layout[i][3], 1)] for i in ("story-back", "story-change", "story-fight")}, flush=True)
            tap_label(page, mobile, "StoryHubScene", "story-options")
            page.wait_for_function(FIND_TEXT, arg=["StoryHubScene", "story-close-options", "exact"])
            touch_layout(page, "StoryHubScene", viewport)
            if mobile:
                tap_label(page, mobile, "StoryHubScene", "story-close-options")
            else:
                page.keyboard.press("Escape")
            page.wait_for_function(FIND_TEXT, arg=["StoryHubScene", "story-fight", "exact"])
            assert stored(page)["storyState"]["fighterId"] == (6 if legacy else 0)
            assert page.evaluate("""fighter => gameInstance.scene.keys.StoryHubScene.board.root
              .getByName('story-fighter')?.anims.currentAnim?.key === fighter.toLowerCase() + '_idle'""", fighter)
            first = stored(page)
            assert first["p1CharacterId"] == seed["p1CharacterId"]
            assert LEGACY_FIGHTER in first["characters"]
            if legacy:
                assert {**LEGACY_STORY, "fighterId": 6} == {
                    k: v for k, v in first["storyState"].items() if k != "fighterSelectedAt"}
                assert "customCharacter" not in campaign(page)
            stage = 5 if legacy else 1
            info = complete_bout(page, mobile, fighter, stage, evidence)
            tap_label(page, mobile, "StoryHubScene", "← VOLTAR")
            tap_label(page, mobile, "ModeSelectScene", "← VOLTAR")
            active(page, "MenuScene")
            page.reload()
            enter_modes(page, mobile)
            tap_label(page, mobile, "ModeSelectScene", "HISTÓRIA")
            active(page, "StoryHubScene")
            previous = campaign(page)
            assert previous["stage"] == stage + 1 and previous["fighterId"] == info[1]
            trail(page, stage+1)
            if legacy:
                attack = previous["stats"]["attack"]
                points = previous["statPoints"]
                tap_label(page, mobile, "StoryHubScene", "story-stat-attack")
                page.wait_for_function("x => window.UTLW.state.storyState.stats.attack === x", arg=attack + 1)
                previous = campaign(page)
                assert previous["stats"]["attack"] == attack + 1 and previous["statPoints"] == points - 1
                assert stored(page)["storyState"]["customCharacter"] == LEGACY_FIGHTER
            tap_label(page, mobile, "StoryHubScene", "TROCAR LUTADOR")
            pick_story_fighter(page, mobile, other)
            tap_label(page, mobile, "CharacterSelectScene", "story-back")
            active(page, "StoryHubScene")
            assert campaign(page) == previous
            tap_label(page, mobile, "StoryHubScene", "TROCAR LUTADOR")
            pick_story_fighter(page, mobile, other)
            tap_label(page, mobile, "CharacterSelectScene", "story-confirm")
            active(page, "StoryHubScene")
            following = campaign(page)
            assert following["fighterId"] != previous["fighterId"]
            assert {k: v for k, v in following.items() if not k.startswith("fighter")} == {
                k: v for k, v in previous.items() if not k.startswith("fighter")}
            page.wait_for_function(FIND_TEXT, arg=["StoryHubScene", other.upper(), "exact"])
            page.wait_for_timeout(350)
            page.screenshot(path=OUT / f"{evidence}-retomada.png")
            if legacy:
                tap_label(page, mobile, "StoryHubScene", "story-fight")
                active(page, "BattleScene")
                actual = page.evaluate("""() => {
                  const b = gameInstance.scene.keys.BattleScene;
                  return [b.playerData.id, b.gameState.storyState.stage, b.gameState.gameMode];
                }""")
                assert actual == [following["fighterId"], stage + 1, "story"], actual
            else:
                for menu, mode in (("TREINAMENTO", "training"), ("1 VS 1 (CPU)", "single")):
                    if mode == "training":
                        tap_label(page, mobile, "StoryHubScene", "← VOLTAR")
                    tap_label(page, mobile, "ModeSelectScene", menu)
                    active(page, "CharacterSelectScene")
                    assert page.evaluate("gameInstance.scene.keys.CharacterSelectScene.storySelection === undefined")
                    tap_label(page, mobile, "CharacterSelectScene", "LUTAR!")
                    if mode == "single":
                        tap_label(page, mobile, "CharacterSelectScene", "level-0")
                    active(page, "BattleScene")
                    assert page.evaluate("gameInstance.scene.keys.BattleScene.gameState.gameMode") == mode
                    if mode == "training":
                        page.reload()
                        enter_modes(page, mobile)
                    else:
                        assert page.evaluate("gameInstance.scene.keys.BattleScene.gameState.difficulty") == 0
            print(f"PASS {kind}: {fighter}, {info[2]}, fase {stage}→{stage + 1}, volta e troca sem perda", flush=True)
            page.close()
    browser.close()
