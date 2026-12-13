import Phaser from "phaser";
import { transitionTo } from "../utils/sceneTransition";
import { syncCloudSaveImmediate } from "../systems/CloudSave";
import type { CharacterData, GameState } from "../types";
import { createStoryProgress, findStoryFighter, getStoryOpponent, type StoryState } from "../systems/StoryCampaign";
import { StoryStatsMath } from "../systems/StoryStatsMath";
import { StoryBoard, STORY_INK, STORY_MUTED } from "../ui/StoryBoard";

const ATTRIBUTES = [
  ["attack", "Ataque"], ["defense", "Defesa"], ["ki", "Ki"],
  ["speed", "Velocidade"], ["health", "Vitalidade"],
] as const;

export default class StoryHubScene extends Phaser.Scene {
  private gameState!: GameState;
  private board!: StoryBoard;
  private optionsOpen = false;
  private leaving = false;

  constructor() {
    super("StoryHubScene");
  }

  create() {
    this.cameras.main.fadeIn(210, 0, 0, 0);
    this.gameState = this.registry.get("gameState");
    const story = this.gameState.storyState;
    const fighter = findStoryFighter(this.gameState.characters, story?.fighterId);
    if (!story || !fighter) {
      transitionTo(this, "CharacterSelectScene", { storySelection: "mode" });
      return;
    }
    this.leaving = false;
    this.optionsOpen = false;
    this.board = new StoryBoard(this, () => this.render(story, fighter), () => this.back());
    this.board.redraw();
  }

  private playSelect() {
    if (this.cache.audio.exists("sfx_select")) this.sound.play("sfx_select");
  }

  private leave(action: () => void) {
    if (this.leaving) return;
    this.leaving = true;
    this.playSelect();
    action();
  }

  private chooseFighter() {
    this.leave(() => transitionTo(this, "CharacterSelectScene", { storySelection: "hub" }));
  }

  private back() {
    if (this.optionsOpen) {
      this.optionsOpen = false;
      this.board.focusOn("story-options");
      this.board.redraw();
      return;
    }
    this.leave(() => {
      syncCloudSaveImmediate();
      transitionTo(this, "ModeSelectScene");
    });
  }

  private render(story: StoryState, fighter: CharacterData) {
    const board = this.board;
    const { x, y, w, h, target } = board.size();
    const stage = story.stage || 1;
    const current = StoryStatsMath.getStageInfo(stage);
    board.backdrop(current.arenaKey);
    if (this.optionsOpen) {
      this.renderOptions();
      return;
    }

    board.action({ x, y, w: 132, h: target }, "story-back", "← VOLTAR", () => this.back());
    board.text(x + w / 2, y + target / 2, "MODO HISTÓRIA", 29, {
      align: 0.5, tracking: 1.8, max: w - 300,
    });
    board.action({ x: x + w - 132, y, w: 132, h: target }, "story-options", "OPÇÕES", () => {
      this.playSelect();
      this.optionsOpen = true;
      board.focusOn("story-close-options");
      board.redraw();
    });
    board.line(x, y + target + 5, w, 0xe49a63, 0.55);

    const top = y + target + 15;
    const bottom = y + h;
    const leftW = Math.round(w * 0.57);
    const rightX = x + leftW + 12;
    const rightW = w - leftW - 12;
    const trailH = 84;
    const trailY = bottom - target - trailH - 10;
    const stageH = trailY - top - 10;
    const inset = 20;

    board.card({ x, y: top, w: leftW, h: stageH }, 0x201c30, 0xbd7c55, 0.84);
    board.line(x + inset, top + 22, 25, 0xffb96e, 1, 3);
    board.text(x + inset + 34, top + 23, "CAPÍTULO " + current.chapterNumber, 15, {
      color: STORY_INK, tracking: 2, max: leftW - 74,
    });
    const opponent = getStoryOpponent(this.gameState.characters, stage);
    board.fighter(opponent.key, x + leftW * 0.81, top + stageH - 22, leftW * 0.30, stageH * 0.73)
      ?.setAlpha(0.28);
    board.text(x + inset, top + stageH * 0.34, current.chapterTitle, 27, { max: leftW - inset * 2 });
    board.text(x + inset, top + stageH * 0.59, "FASE " + stage, Math.min(41, stageH * 0.24), {
      max: leftW - inset * 2, tracking: 0.8,
    });
    const enemyLevel = StoryStatsMath.getEnemyLevel(stage, story.level);
    const threat = current.isBoss ? current.bossTitle : current.threatLevel;
    board.text(x + inset, top + stageH - 33, (current.isBoss ? "◆ " : "") + (threat ?? ""), 15, {
      color: STORY_INK, tracking: 1, max: leftW - inset * 2,
    });
    board.text(x + inset, top + stageH - 14, opponent.name + "  /  NÍVEL " + enemyLevel, 14, {
      color: STORY_MUTED, max: leftW - inset * 2,
    });

    board.card({ x, y: trailY, w: leftW, h: trailH });
    board.text(x + 12, trailY + 15, "TRILHA DE FASES", 13, { color: STORY_INK, tracking: 1 });
    const first = Math.max(1, stage - 2);
    const stepW = (leftW - 18) / 5;
    board.line(x + 9 + stepW / 2, trailY + 43, stepW * 4, 0x55556d, 1, 2);
    for (let index = 0; index < 5; index++) {
      const number = first + index;
      const state = number < stage ? "Concluída" : number === stage ? "Atual" : "Bloqueada";
      const symbol = number < stage ? "✓" : number === stage ? "▸" : "×";
      const color = number < stage ? "#a9e0ca" : number === stage ? STORY_INK : STORY_MUTED;
      const mid = x + 9 + stepW * (index + 0.5);
      board.card({ x: mid - (stepW - 5) / 2, y: trailY + 29, w: stepW - 5, h: 25 },
        number === stage ? 0x533b34 : 0x262638, number === stage ? 0xfdb579 : 0x50536b);
      board.text(mid, trailY + 41, symbol + " " + number, 15, {
        color, align: 0.5, max: stepW - 13,
      });
      board.text(mid, trailY + 68, state, 13, { color, align: 0.5, max: stepW - 8 });
    }

    const portraitH = target + 63;
    board.card({ x: rightX, y: top, w: rightW, h: portraitH });
    const faceX = rightX + 53;
    board.card({ x: rightX + 10, y: top + 10, w: 86, h: portraitH - 20 }, 0x292238, 0x584569);
    board.fighter(fighter.key, faceX, top + portraitH - 15, 72, portraitH - 33, true)?.setName("story-fighter");
    board.text(rightX + 108, top + 16, "LUTADOR", 12, { color: STORY_INK, tracking: 1.3 });
    board.text(rightX + 108, top + 35, fighter.name.toUpperCase(), 23, { max: rightW - 121 });
    board.action({ x: rightX + 109, y: top + portraitH - target - 5, w: rightW - 122, h: target },
      "story-change", "TROCAR LUTADOR", () => this.chooseFighter());

    const statsY = top + portraitH + 10;
    board.card({ x: rightX, y: statsY, w: rightW, h: bottom - statsY });
    const expNeeded = StoryStatsMath.getExpNeededForLevel(story.level);
    board.text(rightX + 12, statsY + 16, "NÍVEL " + story.level, 17, { color: STORY_INK, max: rightW * 0.39 });
    board.text(rightX + rightW - 12, statsY + 16, "EXP " + story.exp + " / " + expNeeded, 15, {
      align: 1, max: rightW * 0.53,
    });
    board.line(rightX + 12, statsY + 32, rightW - 24, 0x444558, 1, 7);
    board.line(rightX + 12, statsY + 32, (rightW - 24) * Phaser.Math.Clamp(story.exp / expNeeded, 0, 1),
      0xf7ad6d, 1, 7);

    board.text(rightX + 12, statsY + 59, "ATRIBUTOS", 14, { tracking: 1 });
    board.text(rightX + rightW - 12, statsY + 59, story.statPoints + " PONTOS", 14, {
      color: story.statPoints ? STORY_INK : STORY_MUTED, align: 1, max: rightW * 0.47,
    });
    const tileW = (rightW - 40) / 3;
    const tileH = Math.min(target + 10, (bottom - statsY - 101) / 2);
    ATTRIBUTES.forEach(([key, label], index) => {
      const tileX = rightX + 12 + (index % 3) * (tileW + 8);
      const tileY = statsY + 72 + Math.floor(index / 3) * (tileH + 8);
      board.hit({ x: tileX, y: tileY, w: tileW, h: tileH }, "story-stat-" + key,
        story.statPoints > 0 ? () => {
          if (this.leaving || story.statPoints <= 0) return;
          story.statPoints--;
          story.stats[key]++;
          this.registry.set("gameState", this.gameState);
          window.UTLW?.save();
          syncCloudSaveImmediate();
          this.playSelect();
          this.events.emit("update-stat-buttons");
          board.redraw();
        } : undefined);
      board.text(tileX + 7, tileY + tileH * 0.27, label, 14, { color: STORY_MUTED, max: tileW - 13 });
      board.text(tileX + 7, tileY + tileH * 0.69, String(story.stats[key]), 22, { max: tileW - 29 });
      if (story.statPoints > 0) {
        board.text(tileX + tileW - 8, tileY + tileH * 0.69, "+", 21, { color: STORY_INK, align: 1 });
      }
    });
    const wins = story.totalStoryWins || 0;
    const bosses = story.bossesDefeated || 0;
    board.text(rightX + 12, bottom - 13,
      wins + (wins === 1 ? " VITÓRIA" : " VITÓRIAS") + "  /  " + bosses + (bosses === 1 ? " CHEFE" : " CHEFES"),
      12, { color: STORY_MUTED, max: rightW - 24 });

    board.action({ x, y: bottom - target, w: leftW, h: target }, "story-fight",
      current.isBoss ? "DESAFIAR CHEFE  ›" : stage === 1 ? "INICIAR LUTA  ›" : "CONTINUAR  ›",
      () => this.leave(() => this.startNextBattle()), "primary");
  }

  private renderOptions() {
    const board = this.board;
    const { x, y, w, h, target } = board.size();
    const panelW = Math.min(440, w - 30);
    const panelH = 83 + target * 3;
    const left = x + (w - panelW) / 2;
    const top = y + (h - panelH) / 2;
    board.card({ x: left, y: top, w: panelW, h: panelH }, 0x1a1a2a, 0xd28f64);
    board.text(left + panelW / 2, top + 23, "OPÇÕES DA HISTÓRIA", 24, { align: 0.5 });
    const row = (index: number) => ({ x: left + 16, y: top + 48 + index * (target + 8), w: panelW - 32, h: target });
    board.action(row(0), "story-change-options", "TROCAR LUTADOR", () => this.chooseFighter());
    board.action(row(1), "story-reset", "REINICIAR MODO HISTÓRIA", () => this.leave(() => {
      this.gameState.storyState = {
        ...createStoryProgress(), highestStageReached: 1, totalStoryWins: 0, bossesDefeated: 0,
        fighterId: null, fighterSelectedAt: Date.now(),
      };
      this.registry.set("gameState", this.gameState);
      window.UTLW?.save();
      syncCloudSaveImmediate();
      transitionTo(this, "ModeSelectScene");
    }), "danger");
    board.action(row(2), "story-close-options", "FECHAR", () => this.back());
  }

  startNextBattle() {
     const storyState = this.gameState.storyState;
     if (!storyState || !findStoryFighter(this.gameState.characters, storyState.fighterId)) {
       transitionTo(this, "CharacterSelectScene", { storySelection: "mode" });
       return;
     }
     this.gameState.gameMode = "story";

     const stage = storyState.stage || 1;
     const playerLevel = storyState.level || 1;
     const stageInfo = StoryStatsMath.getStageInfo(stage);
     const enemyLevel = StoryStatsMath.getEnemyLevel(stage, playerLevel);
     const enemyScaling = StoryStatsMath.getEnemyScaling(playerLevel, enemyLevel, stageInfo.isBoss);

     this.gameState.storyEnemyState = {
       enemyLevel,
       isBoss: stageInfo.isBoss,
       bossTitle: stageInfo.bossTitle,
       stats: enemyScaling.stats,
       hpBonus: enemyScaling.hpBonus,
       attackMultiplier: enemyScaling.attackMultiplier,
       defenseReduction: enemyScaling.defenseReduction,
       kiChargeBonus: enemyScaling.kiChargeBonus,
       speedBonus: enemyScaling.speedBonus,
     };

     // Set difficulty and arena from the current stage.
     this.gameState.difficulty = Math.min(2, Math.floor(stage / 4));
     
     // 6. Set thematic battle arena for the infinite stage
     this.gameState.selectedArena = stageInfo.arenaKey;
     
     this.registry.set("gameState", this.gameState);
     if (window.UTLW) window.UTLW.save();
     syncCloudSaveImmediate();
     
     transitionTo(this, "BattleScene");
  }
}
