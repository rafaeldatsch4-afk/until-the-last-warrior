import type Phaser from "phaser";
import type { CharacterData } from "../types";
import { StoryBoard, STORY_INK, STORY_MUTED } from "./StoryBoard";

const COLUMNS = 4;
const PAGE_SIZE = COLUMNS * 2;

export function openStoryPicker(
  scene: Phaser.Scene,
  roster: CharacterData[],
  initialId: number | undefined,
  arena: string,
  select: (id: number) => void,
  confirm: () => void,
  back: () => void,
) {
  let candidate = roster.find(fighter => fighter.id === initialId);
  let page = Math.floor(Math.max(0, roster.findIndex(fighter => fighter.id === initialId)) / PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(roster.length / PAGE_SIZE));
  const board = new StoryBoard(scene, render, back);

  function turn(step: number) {
    page += step;
    board.focusOn("story-fighter-" + roster[page * PAGE_SIZE].id);
    board.redraw();
  }

  function render() {
    const { x, y, w, h, target } = board.size();
    const bottom = y + h;
    const top = y + target + 15;
    const mainW = Math.round(w * 0.65);
    const sideX = x + mainW + 12;
    const sideW = w - mainW - 12;
    const footer = bottom - target;
    const gap = 8;
    const cardW = (mainW - gap * (COLUMNS - 1)) / COLUMNS;
    const cardH = (footer - top - 20) / 2;
    board.backdrop(arena);
    board.action({ x, y, w: 132, h: target }, "story-back", "← VOLTAR", back);
    board.text(x + w / 2 + 22, y + target / 2, "ESCOLHA SEU LUTADOR", 29, {
      tracking: 1.2, align: 0.5, max: w - 324,
    });
    board.text(x + w - 4, y + target / 2, "HISTÓRIA", 14, {
      color: STORY_INK, tracking: 1.6, align: 1,
    });
    board.line(x, y + target + 5, w, 0xe49a63, 0.55);

    roster.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).forEach((fighter, index) => {
      const left = x + (index % COLUMNS) * (cardW + gap);
      const rowY = top + Math.floor(index / COLUMNS) * (cardH + gap);
      const selected = fighter.id === candidate?.id;
      board.hit({ x: left, y: rowY, w: cardW, h: cardH }, "story-fighter-" + fighter.id, () => {
        candidate = fighter;
        select(fighter.id);
        board.redraw();
      }, selected ? "selected" : "quiet");
      board.fighter(fighter.key, left + cardW / 2, rowY + cardH - 29, cardW - 14, cardH - 48);
      board.text(left + cardW / 2, rowY + cardH - 14, fighter.name, 16, {
        align: 0.5, max: cardW - 12, color: selected ? STORY_INK : "#f8f3e8",
      });
      if (selected) board.text(left + 9, rowY + 13, "✓", 19, { color: STORY_INK });
    });

    const pageButtonW = Math.min(115, mainW * 0.25);
    board.action({ x, y: footer, w: pageButtonW, h: target }, "story-page-back",
      "‹ ANTERIOR", page > 0 ? () => turn(-1) : undefined);
    board.text(x + mainW / 2, footer + target / 2, (page + 1) + " / " + pages, 18, {
      color: STORY_MUTED, align: 0.5, tracking: 1,
    });
    board.action({ x: x + mainW - pageButtonW, y: footer, w: pageButtonW, h: target }, "story-page-next",
      "PRÓXIMA ›", page < pages - 1 ? () => turn(1) : undefined);

    const sideH = footer - top - 12;
    board.card({ x: sideX, y: top, w: sideW, h: sideH }, 0x231e32, 0xbd7c55, 0.9);
    const middle = sideX + sideW / 2;
    board.text(middle, top + 20, candidate ? "✓ SELECIONADO" : "LUTADOR DA CAMPANHA", 13, {
      color: STORY_INK, align: 0.5, max: sideW - 20, tracking: 1,
    });
    if (candidate) {
      board.fighter(candidate.key, middle, top + sideH - 70, sideW - 45, sideH - 106, true);
      board.text(middle, top + sideH - 45, candidate.name.toUpperCase(), 24, {
        align: 0.5, max: sideW - 22,
      });
      board.text(middle, top + sideH - 19, candidate.specialName, 15, {
        color: STORY_MUTED, align: 0.5, max: sideW - 22,
      });
    } else {
      board.text(middle, top + sideH / 2, "Escolha um lutador", 20, { align: 0.5, max: sideW - 20 });
    }

    board.action({ x: sideX, y: footer, w: sideW, h: target }, "story-confirm",
      "CONFIRMAR", candidate ? confirm : undefined, "primary");
  }

  board.redraw();
}
