"""Release regression for the archived Workshop and its legacy entry points."""
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

OUT = Path(os.getenv("EVIDENCE_DIR", "test-results/retirement"))
OUT.mkdir(parents=True, exist_ok=True)
URL = os.getenv("GAME_URL", "http://127.0.0.1:4173").rstrip("/")
version = json.loads((Path(__file__).resolve().parents[1] / "game" / "version.json").read_text())
VERSION = os.getenv("EXPECTED_VERSION", f"V{version['major']}.{version['minor']}")
STORY_RETIRED = os.getenv("EXPECT_STORY_RETIRED", "1") == "1"
legacy = {"id": 999, "key": "custom_999", "name": "Fixture arquivada", "unlocked": True,
          "customData": {"gi1": 1193046, "part_torso": "jotaro"}}
story = {"level": 3, "exp": 40, "statPoints": 0, "stage": 5, "customCharacter": legacy,
         "stats": {"attack": 10, "defense": 10, "ki": 10, "speed": 10, "health": 100}}
original = {"gameMode": "story", "coins": 789, "p1CharacterId": 999, "p2CharacterId": 999,
            "characters": [{"id": 0, "unlocked": True}, {"id": 1, "unlocked": True}, legacy],
            "storyState": story, "unlockedTitles": ["Colecionador"], "settings": {"lowPerformanceMode": True}}
record = json.dumps(original, ensure_ascii=False)

def snapshot(page, scene):
    return page.evaluate("""key=>{const s=gameInstance.scene.keys[key];
      const all=[];const visit=nodes=>nodes.forEach(n=>{if(n.visible&&typeof n.text==='string')all.push(n.text);if(n.list)visit(n.list)});
      visit(s.children.list);return all;}""", scene)

def click(page, scene, label, mobile):
    xy = page.wait_for_function("""([key,label])=>{
      const s=gameInstance.scene.keys[key],c=gameInstance.canvas.getBoundingClientRect();
      if (!s?.scene.isActive()) return null;
      const find=a=>{for(const n of a){if(n.visible&&n.text===label)return n;
        const q=n.list&&find(n.list);if(q)return q;}};
      const r=label==='fight' ? s.fightBtn?.list.at(-1) : find(s.children.list);
      if(!r||r.parentContainer?.alpha<.95)return null;
      const q=r.getBounds(),x=c.x+q.centerX*c.width/s.cameras.main.width,y=c.y+q.centerY*c.height/s.cameras.main.height;
      return document.elementFromPoint(x,y)===gameInstance.canvas ? [x,y] : null;
    }""", arg=[scene,label], timeout=12000).json_value()
    (page.touchscreen.tap if mobile else page.mouse.click)(*xy)

def active(page, scene):
    page.wait_for_function("name=>window.gameInstance?.scene.isActive(name)", arg=scene, timeout=90000)

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=os.getenv("CHROME_CHANNEL", "chrome"),
                                 executable_path=os.getenv("CHROME_PATH"),
                                 args=["--disable-webgl"])
    for mobile in (False, True):
        kind = "mobile" if mobile else "desktop"
        opts = {"viewport": {"width": 844, "height": 390} if mobile else {"width": 1363, "height": 936}}
        if mobile:
            opts.update(is_mobile=True, has_touch=True, user_agent="Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36")
        page = browser.new_page(**opts)
        page.add_init_script("if(!localStorage.getItem('utlw_save_v1'))localStorage.setItem('utlw_save_v1'," + json.dumps(record) + ");")
        tailwind = os.getenv("TAILWIND")
        if tailwind:
            page.route("https://cdn.tailwindcss.com/**",lambda route:route.fulfill(path=tailwind,content_type="application/javascript"))
        # No sign-in, multiplayer request or production write is part of this test.
        page.route("https://**/*firebase*/**",lambda route:route.abort())
        old_url = URL + ("/mod-storage" if mobile else "/oficina")
        if os.getenv("EXPECT_REMOTE_REWRITES") != "1":
            # The CI static host lacks the production SPA rewrite.
            page.route(old_url, lambda route: route.fulfill(response=page.request.get(URL + "/")))
        page.goto(old_url)
        active(page, "MenuScene")
        page.evaluate("()=>window.UTLW.save()")
        assert page.evaluate("localStorage.getItem('utlw_save_v1')") == record
        assert page.evaluate("""story=>{const g=gameInstance,s=window.UTLW.state;
          return !g.scene.keys.CharacterCreatorScene && (!story || !g.scene.keys.StoryHubScene)
            && !s.characters.some(c=>c.id===999) && !s.storyState?.customCharacter
            && s.p1CharacterId===0 && s.p2CharacterId===1 && (!story || s.gameMode==='single');
        }""",STORY_RETIRED)
        # An old Phaser entry cannot activate an unregistered scene.
        page.evaluate("""story=>{const g=gameInstance;g.scene.start('CharacterCreatorScene');
          if(story)g.scene.start('StoryHubScene');}""",STORY_RETIRED)
        assert page.evaluate("gameInstance.scene.isActive('MenuScene')")
        menu = snapshot(page,"MenuScene")
        assert "CRIAR PERSONAGEM" not in menu and VERSION in menu and "CONFIGURAÇÕES" in menu, menu
        assert page.evaluate("""v=>{const s=gameInstance.scene.keys.MenuScene;
          const label=s.children.list.find(n=>n.text===v);
          return label.x < s.cameras.main.width*.25 && label.y > s.cameras.main.height*.7;
        }""",VERSION)
        page.screenshot(path=OUT / f"{kind}-menu.png")
        click(page,"MenuScene","COMEÇAR",mobile)
        active(page,"ModeSelectScene")
        modes=snapshot(page,"ModeSelectScene")
        assert {"TREINAMENTO","1 VS 1 (CPU)","ARCADE","TORNEIO"}.issubset(modes),modes
        assert ("HISTÓRIA" in modes) != STORY_RETIRED, modes
        assert ("1 VS 1 (LOCAL)" in modes) != mobile, modes
        assert any("ONLINE" in mode for mode in modes), modes
        page.screenshot(path=OUT / f"{kind}-modos.png")
        click(page,"ModeSelectScene","TREINAMENTO",mobile)
        active(page,"CharacterSelectScene")
        assert "Fixture arquivada" not in snapshot(page,"CharacterSelectScene")
        page.screenshot(path=OUT / f"{kind}-seletor.png")
        click(page,"CharacterSelectScene","fight",mobile)
        active(page,"BattleScene")
        assert page.evaluate("""()=>{const b=gameInstance.scene.keys.BattleScene;
          return b.playerData.id!==999 && b.enemyData.id!==999 && b.gameState.gameMode==='training';}""")
        attack_time = page.evaluate("gameInstance.scene.keys.BattleScene.p1LastAttackTime")
        if mobile:
            x, y = page.evaluate("""()=>{const g=gameInstance,b=g.scene.keys.BattleScene;
              const c=g.canvas.getBoundingClientRect(),button=b.battleInput.mobileControls.find(o=>o.name==='touch-ATK');
              return [c.left+button.x*c.width/b.cameras.main.width,c.top+button.y*c.height/b.cameras.main.height];}""")
            page.touchscreen.tap(x,y)
        else:
            page.keyboard.press("e",delay=65)
        page.wait_for_function("time=>gameInstance.scene.keys.BattleScene.p1LastAttackTime>time",arg=attack_time)
        page.evaluate("()=>{window.UTLW.state.coins+=1;window.UTLW.save();}")
        saved=page.evaluate("JSON.parse(localStorage.getItem('utlw_save_v1'))")
        assert saved["coins"] == 790 and saved["storyState"] == story
        assert [c for c in saved["characters"] if c["id"]==999] == [legacy]
        (OUT/f"{kind}-resultado.json").write_text(json.dumps({"menu":menu,"modes":modes,
            "ataquePorEntradaReal":True,"saveIntactoNaEntrada":True,"registroPreservadoNoSaveNormal":True}, ensure_ascii=False,indent=2))
        page.close()
        print(f"PASS {kind}: menu, rota antiga, Treino, save intacto e registro preservado",flush=True)
    browser.close()
