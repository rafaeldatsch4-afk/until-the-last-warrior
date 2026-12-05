"""Click the visible edge cards and confirmation controls in the built game."""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

out = Path(os.environ.get("EVIDENCE_DIR", "test-results/selector"))
out.mkdir(parents=True, exist_ok=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=os.getenv("CHROME_CHANNEL", "chrome"),
                                 executable_path=os.getenv("CHROME_PATH"),
                                 args=["--enable-unsafe-swiftshader"])
    for initial_width, initial_height in [(1363, 936), (844, 390)]:
        for mode in ["training", "local_pvp"]:
            width, height = initial_width, initial_height
            page = browser.new_page(viewport={"width": width, "height": height})
            page.goto(os.environ.get("GAME_URL", "http://127.0.0.1:4173"))
            page.wait_for_function("window.gameInstance?.scene.isActive('MenuScene')", timeout=90000)
            page.evaluate("""mode => {
              const m = gameInstance.scene.getScene('MenuScene');
              m.registry.get('gameState').gameMode = mode;
              m.scene.start('CharacterSelectScene');
            }""", mode)
            page.wait_for_function("gameInstance.scene.getScene('CharacterSelectScene').charContainer?.length")
            back_at_width = {}
            for step in range(2 if mode == "local_pvp" else 1):
                previous = page.evaluate("""() => {
                  const s = gameInstance.scene.getScene('CharacterSelectScene');
                  window.resizeSelectionContainer = s.fightBtn;
                  return [s.state.p1CharacterId, s.state.p2CharacterId];
                }""")
                start_width = width
                sizes = [(width, height)]
                if start_width == 1363 and (mode == "training" or step == 1):
                    sizes += [(844, 390), (390, 844), (844, 390), (1363, 936)]
                for phase, (width, height) in enumerate(sizes):
                    page.set_viewport_size({"width":width, "height":height})
                    rotate = page.get_by_role("heading", name="GIRE O CELULAR")
                    if width < height:
                        rotate.wait_for(state="visible")
                        page.screenshot(path=out / f"portrait-{mode}-p{step+1}.png")
                        continue
                    rotate.wait_for(state="hidden")
                    page.wait_for_function("""([w,h]) => gameInstance.scale.parentSize.width === w &&
                        gameInstance.scale.parentSize.height === h""", arg=[width,height])
                    assert page.evaluate("""([step, ids]) => {
                      const s = gameInstance.scene.getScene('CharacterSelectScene');
                      return s.scene.isActive() && s.fightBtn === window.resizeSelectionContainer &&
                        s.selectionStep === step && s.state.p1CharacterId === ids[0] &&
                        (s.state.p2CharacterId ?? null) === ids[1];
                    }""", [step,previous])
                    layout = page.evaluate("""() => {
                      const s = gameInstance.scene.getScene('CharacterSelectScene');
                      const canvas = gameInstance.canvas.getBoundingClientRect();
                      const sx = canvas.width / s.cameras.main.width, sy = canvas.height / s.cameras.main.height;
                      function box(obj) {
                        const b = obj.getBounds();
                        return [canvas.left + b.left*sx, canvas.top + b.top*sy,
                                canvas.left + b.right*sx, canvas.top + b.bottom*sy];
                      }
                      return { cards:s.charContainer.list.map(c=>box(c.list.at(-1))),
                        ids:s.state.characters.filter(c=>c.unlocked).map(c=>c.id),
                        confirm:box(s.fightBtn.list.at(-1)), label:s.fightBtn.list[1].text,
                        badgeBounds:s.charContainer.list.flatMap(c=>c.list.filter(o=>o.text==="P1"||o.text==="P2").map(box)),
                        markers:s.charContainer.list.flatMap(c=>c.list.map(o=>o.text)).filter(t=>t==='P1'||t==='P2'),
                        back:box(s.children.list.find(o=>o.list?.some(t=>t.text==='← VOLTAR')).list.at(-1)) };
                    }""")
                    assert len(layout["cards"]) == len(layout["ids"]) > 1
                    for x1, y1, x2, y2 in [*layout["cards"], *layout["badgeBounds"], layout["confirm"]]:
                        assert 0 <= x1 < x2 <= width and 0 <= y1 < y2 <= height, (width, step, x1,y1,x2,y2)
                    back_at_width[width] = layout["back"]
                    x1,y1,x2,y2 = layout["back"]
                    assert 0 < (x1+x2)/2 < width and 0 < (y1+y2)/2 < height
                    assert "P1" in layout["markers"]
                    if step:
                        assert "P2" in layout["markers"]
                    assert layout["label"] == ("LUTAR!" if mode == "training" else f"CONFIRMAR P{step+1}")
                    def click_box(box):
                        x1,y1,x2,y2 = box
                        x, y = (x1+x2)/2, (y1+y2)/2
                        # An achievement toast can briefly cover the first card on a fresh save.
                        page.wait_for_function("([x,y]) => document.elementFromPoint(x,y) === gameInstance.canvas",
                                               arg=[x,y])
                        page.mouse.click(x, y)
                    # Click both horizontal extremes. A partially clipped card may still have a clickable centre.
                    for rank in ([max, min] if step else [min, max]):
                        i = rank(range(len(layout["cards"])), key=lambda i:layout["cards"][i][0])
                        click_box(layout["cards"][i])
                        page.wait_for_function("""([step,id]) => gameInstance.scene.getScene('CharacterSelectScene')
                            .state[step ? 'p2CharacterId' : 'p1CharacterId'] === id""", arg=[step,layout["ids"][i]])
                    page.mouse.move(0,0)
                    page.screenshot(path=out / f"{start_width}-{phase}-{mode}-p{step+1}.png")
                    previous = page.evaluate("""() => {
                      const s = gameInstance.scene.getScene('CharacterSelectScene');
                      return [s.state.p1CharacterId,s.state.p2CharacterId];
                    }""")
                click_box(layout["confirm"])
                if mode == "local_pvp" and step == 0:
                    page.wait_for_function("gameInstance.scene.getScene('CharacterSelectScene').selectionStep === 1")
            page.wait_for_function("gameInstance.scene.isActive('BattleScene')")
            assert page.evaluate("""([p1,p2,mode]) => {
              const b = gameInstance.scene.getScene('BattleScene');
              return b.playerData.id === p1 && (mode !== 'local_pvp' || b.enemyData.id === p2);
            }""", [*previous, mode])
            # Check the other exit using the same back control as a player.
            page.evaluate("""() => { gameInstance.scene.getScene('BattleScene').scene.start('CharacterSelectScene'); }""")
            page.wait_for_function("gameInstance.scene.isActive('CharacterSelectScene')")
            if mode == "local_pvp":
                click_box(layout["confirm"])
                page.wait_for_function("gameInstance.scene.getScene('CharacterSelectScene').selectionStep === 1")
            page.set_viewport_size({"width":844, "height":390})
            page.wait_for_function("gameInstance.scale.parentSize.width === 844")
            click_box(back_at_width[844])
            page.wait_for_function("gameInstance.scene.isActive('MenuScene')")
            page.close()
    browser.close()
