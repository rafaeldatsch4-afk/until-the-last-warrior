"""Exercise the real Phaser loader, projectile tweens and rematches in a local build."""
import os
import re

from playwright.sync_api import sync_playwright


def attack(page, action, stage=1, *, invulnerable=False):
    before = page.evaluate("""([action, stage, invulnerable]) => {
      const b = battle;
      b.player.x = 600;
      b.enemy.x = action === 'melee' ? 710 : 950;
      b.p2InvulnerableUntil = invulnerable ? b.time.now + 5000 : 0;
      b.p1ComboCount = stage - 1;
      b.p1LastAttackTime = b.time.now;
      const start = [b.playerKi, b.enemyHp];
      b.performAttack(true, action);
      return start;
    }""", [action, stage, invulnerable])
    page.wait_for_function("!battle.p1ActionActive")
    ki, hp = page.evaluate("[battle.playerKi, battle.enemyHp]")
    if invulnerable:
        assert [ki, hp] == before
    else:
        assert hp < before[1]
        assert ki - before[0] == [4, 5, 8][stage - 1]


def distant_discharge(page, *, should_hit):
    hp = page.evaluate("""() => {
      battle.player.x = 500;
      battle.enemy.x = 1400;
      battle.playerKi = 50;
      battle.p2InvulnerableUntil = 0;
      battle.performSpecial(true, false);
      return battle.enemyHp;
    }""")
    page.wait_for_function("!battle.p1ActionActive")
    assert (page.evaluate("battle.enemyHp") < hp) == should_hit


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=os.getenv("CHROME_CHANNEL", "chrome"),
                                 executable_path=os.getenv("CHROME_PATH"),
                                 args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width": 844, "height": 390})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(os.getenv("GAME_URL", "http://127.0.0.1:4173"))
    page.wait_for_function("window.gameInstance?.scene.isActive('MenuScene')", timeout=90000)

    # Keep both forms in flight until the selection scene is gone.
    pending = []
    page.route(re.compile(r"/fighter-motion[^/]*/kashimo[^/]*\.png"), lambda route: pending.append(route))
    page.evaluate("""() => {
      const state = gameInstance.registry.get('gameState');
      state.gameMode = 'local_pvp';
      state.p1CharacterId = state.characters.find(c => c.key === 'kashimo').id;
      state.p2CharacterId = state.characters.find(c => c.key === 'goku').id;
      gameInstance.scene.getScene('MenuScene').scene.start('CharacterSelectScene');
    }""")
    page.wait_for_function("""() => gameInstance.scene.isActive('CharacterSelectScene')
      && gameInstance.scene.getScene('CharacterSelectScene').charContainer?.length""")
    page.evaluate("""() => {
      window.battle = gameInstance.scene.getScene('BattleScene');
      gameInstance.scene.getScene('CharacterSelectScene').scene.start('BattleScene');
    }""")
    page.wait_for_function("battle.player?.active")
    assert len(pending) == 2
    for route in pending:
        route.continue_()
    page.wait_for_function("""battle.anims.exists('kashimo_rush')
      && battle.anims.exists('kashimo_ssj_rush')""")
    page.evaluate("() => { battle.regenTimer.remove(); }")

    for action in ["melee", "ki", "ki"]:
        attack(page, action, invulnerable=True)
    distant_discharge(page, should_hit=False)
    for level in [0, 1]:
        page.evaluate("level => { battle.playerTransformLevel = level; }", level)
        for stage in [1, 2, 3]:
            attack(page, "ki", stage)
        if level == 0:
            distant_discharge(page, should_hit=True)
            distant_discharge(page, should_hit=False)

    page.evaluate("() => { window.previous = battle.player; battle.scene.restart(); }")
    page.wait_for_function("battle.player?.active && battle.player !== previous")
    distant_discharge(page, should_hit=False)
    assert not errors, errors
    browser.close()
