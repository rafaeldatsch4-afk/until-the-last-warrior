import Phaser from "phaser";
import { ResponsiveUtils } from "../utils/ResponsiveUtils";
import { transitionTo } from "../utils/sceneTransition";
import type BattleScene from "./BattleScene";

const FONT = "'Plus Jakarta Sans', system-ui, sans-serif";
const GOLD = 0xf9c876;

type Glyph = "pause" | "play" | "settings" | "exit";

function cutCorners(x: number, y: number, w: number, h: number, cut: number) {
  return [
    { x: x + cut, y }, { x: x + w, y },
    { x: x + w, y: y + h - cut }, { x: x + w - cut, y: y + h },
    { x, y: y + h }, { x, y: y + cut },
  ];
}

function drawGlyph(g: Phaser.GameObjects.Graphics, glyph: Glyph, x: number, y: number, color: number) {
  g.fillStyle(color).lineStyle(1.8, color);
  if (glyph === "pause") {
    g.fillRect(x - 5, y - 7, 3.5, 14).fillRect(x + 1.5, y - 7, 3.5, 14);
  } else if (glyph === "play") {
    g.fillTriangle(x - 4, y - 6, x + 6, y, x - 4, y + 6);
  } else if (glyph === "settings") {
    [-5, 0, 5].forEach((dy, i) => {
      g.lineBetween(x - 7, y + dy, x + 7, y + dy);
      g.fillCircle(x + (i === 1 ? 3 : -3), y + dy, 2.2);
    });
  } else {
    g.strokeRect(x - 7, y - 6, 7, 12);
    g.lineBetween(x - 3, y, x + 7, y);
    g.lineBetween(x + 3, y - 4, x + 7, y);
    g.lineBetween(x + 3, y + 4, x + 7, y);
  }
}

export default class PauseScene extends Phaser.Scene {
  isOnline = false;

  constructor() {
    super("PauseScene");
  }

  init(data: { online?: boolean }) {
    this.isOnline = data?.online || false;
  }

  create() {
    const battle = this.scene.get("BattleScene") as BattleScene | undefined;
    const battleInput = battle?.battleInput;
    battleInput?.setTouchControlsSuspended(true);
    // Keep controls hidden when this scene sleeps underneath Settings.
    // Only restore when exiting the complete pause flow, including via ESC.
    this.events.once("shutdown", () => battleInput?.setTouchControlsSuspended(false));

    const { width, height } = this.cameras.main;
    const bounds = ResponsiveUtils.getSafeBounds(this);
    const panelW = 260;
    const centerY = Math.round((bounds.top + bounds.bottom) / 2);
    const railX = bounds.right - panelW - 11;
    const top = -143;
    const isTraining = this.registry.get("gameState")?.gameMode === "training";

    // Dim the arena gently; reserve the heavy backdrop for the side rail.
    this.add.rectangle(width / 2, height / 2, width, height, 0x070b19, 0.23).setInteractive();
    const shade = this.add.graphics();
    const fadeEdge = railX - 54;
    for (let i = 0; i < 26; i++) {
      const x = fadeEdge + 4 * i;
      shade.fillStyle(0x070a14, 0.76 * (i / 26) ** 1.6).fillRect(x, 0, 4, height);
    }
    shade.fillStyle(0x070a14, 0.76).fillRect(fadeEdge + 104, 0, width - fadeEdge - 104, height);

    const card = this.add.container(railX, centerY);
    const chrome = this.add.graphics();
    chrome.lineStyle(1, 0xffffee, 0.27).lineBetween(0, top - 13, panelW, top - 13);
    chrome.lineStyle(2, GOLD).lineBetween(0, top - 13, 34, top - 13);
    chrome.lineStyle(1.5, 0xf9c876, 0.28).lineBetween(0, top + 136, panelW, top + 136);
    for (let i = 0; i < 5; i++) {
      const x = panelW - 61 + i * 12;
      chrome.lineStyle(2, GOLD, 0.25 + i * 0.1).lineBetween(x, top + 19, x + 6, top + 7);
    }
    card.add(chrome);

    const text = (x: number, y: number, label: string, size: number, color: string, italics = false) =>
      this.add.text(x, y, label, {
        fontFamily: FONT, fontSize: `${size}px`, fontStyle: italics ? "bold italic" : "bold",
        color, resolution: 2,
      }).setOrigin(0, 0.5);

    card.add([
      text(1, top + 14, this.isOnline ? "UTLW  /  ONLINE" : isTraining ? "UTLW  /  TREINAMENTO" : "UTLW  /  BATALHA", 11, "#ffc974").setLetterSpacing(1.7),
      text(0, top + 61, this.isOnline ? "MENU DA" : "EM", 33, "#fff5e6", true),
      text(-2, top + 105, this.isOnline ? "LUTA" : "PAUSA", 56, "#fff5e6", true).setLetterSpacing(-0.8),
    ]);

    let busy = false;
    let armed: { pointerId: number; row: number } | undefined;
    const resume = () => {
      if (!this.isOnline) this.scene.resume("BattleScene");
      this.scene.stop();
    };
    const run = (action: () => void, playSound = true) => {
      if (busy) return;
      busy = true;
      armed = undefined;
      if (playSound) this.sound.play("sfx_select");
      action();
    };

    const rows = [
      { label: "VOLTAR À LUTA", glyph: "play", x: 0, y: top + 153, w: panelW, h: 66,
        fill: 0xffbd58, hover: 0xffd080, edge: 0xc47b36, ink: 0x24152b, color: "#24152b", action: resume },
      { label: "AJUSTES", glyph: "settings", x: 0, y: top + 234, w: 125, h: 54,
        fill: 0x171b2c, hover: 0x26364f, edge: 0x6e88aa, ink: 0xaecbff, color: "#f2f5ff", action: () => {
          this.scene.launch("SettingsScene", { fromScene: "PauseScene" });
          this.scene.sleep();
        } },
      { label: "SAIR", glyph: "exit", x: 135, y: top + 234, w: 125, h: 54,
        fill: 0x251b29, hover: 0x42273a, edge: 0x8b5366, ink: 0xffb2b7, color: "#ffe2df", action: () => {
          this.scene.stop("BattleScene");
          transitionTo(this, "MenuScene");
        } },
    ] as const;

    rows.forEach((row, index) => {
      const { x, y, w, h } = row;
      const face = this.add.graphics();
      const main = index === 0;
      const paint = (highlight: boolean) => {
        face.clear();
        face.fillStyle(main ? 0xa3502e : 0x060914, main ? 1 : 0.8);
        face.fillPoints(cutCorners(x, y + (main ? 4 : 2), w, h, main ? 14 : 8), true);
        face.fillStyle(highlight ? row.hover : row.fill);
        face.fillPoints(cutCorners(x, y, w, h, main ? 14 : 8), true);
        face.lineStyle(1.25, row.edge, 0.95).strokePoints(cutCorners(x, y, w, h, main ? 14 : 8), true);
        if (main) {
          face.fillStyle(0x311d30, 0.14);
          face.fillTriangle(x + w - 81, y + h, x + w - 26, y, x + w - 27, y + h);
          face.lineStyle(2.3, row.ink, 0.85);
          for (let i = 0; i < 2; i++) {
            const endX = x + w - 25 + 8 * i;
            face.lineBetween(endX - 6, y + h / 2 - 6, endX, y + h / 2);
            face.lineBetween(endX, y + h / 2, endX - 6, y + h / 2 + 6);
          }
        }
        drawGlyph(face, row.glyph, x + (main ? 26 : 20), y + h / 2, row.ink);
      };
      paint(false);
      const hit = this.add.zone(x + w / 2, y + h / 2, w, h).setInteractive({ useHandCursor: true });
      card.add([face, text(x + (main ? 49 : 36), y + h / 2, row.label, main ? 19 : 13, row.color).setLetterSpacing(0.9), hit]);
      hit.on("pointerover", () => paint(true));
      hit.on("pointerout", (pointer: Phaser.Input.Pointer) => {
        if (armed?.pointerId === pointer.id && armed.row === index) armed = undefined;
        paint(false);
      });
      hit.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
        if (!busy && !armed) armed = { pointerId: pointer.id, row: index };
      });
      hit.on("pointerup", (pointer: Phaser.Input.Pointer) => {
        if (armed?.pointerId === pointer.id && armed.row === index) run(row.action);
      });
    });

    if (this.isOnline) {
      card.add(text(0, top + 310, "A luta online continua com o menu aberto.", 11, "#ffd58d"));
    }
    const clearPointer = (pointer: Phaser.Input.Pointer) => {
      if (armed?.pointerId === pointer.id) armed = undefined;
    };
    const escListener = (event: KeyboardEvent) => { if (!event.repeat) run(resume, false); };
    this.input.on("pointerup", clearPointer).on("pointerupoutside", clearPointer);
    this.input.keyboard?.on("keydown-ESC", escListener);
    const resetBusy = () => { busy = false; };
    this.events.on("wake", resetBusy);
    this.events.once("shutdown", () => {
      this.events.off("wake", resetBusy);
      this.input.off("pointerup", clearPointer).off("pointerupoutside", clearPointer);
      this.input.keyboard?.off("keydown-ESC", escListener);
    });
  }
}
