import Phaser from "phaser";
import { arenaFighterEnvelope } from "../battle/FighterFootprint";
import { ResponsiveUtils } from "../utils/ResponsiveUtils";

type Box = { x: number; y: number; w: number; h: number };
type Control = { id: string; activate: () => void; paint: () => void };
type Tone = "quiet" | "primary" | "danger" | "selected";

export const STORY_INK = "#ffce85";
export const STORY_MUTED = "#b8bccf";

export class StoryBoard {
  readonly root: Phaser.GameObjects.Container;
  private controls: Control[] = [];
  private focus?: string;
  private render: () => void;
  private back: () => void;

  constructor(readonly scene: Phaser.Scene, render: () => void, back: () => void) {
    this.root = scene.add.container();
    this.render = render;
    this.back = back;
    scene.scale.on(Phaser.Scale.Events.RESIZE, this.redraw);
    // Run before browser Tab navigation. Phaser dispatches queued keys on the next frame.
    window.addEventListener("keydown", this.onKey, true);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.scale.off(Phaser.Scale.Events.RESIZE, this.redraw);
      window.removeEventListener("keydown", this.onKey, true);
    });
  }

  redraw = () => {
    this.root.removeAll(true);
    this.controls = [];
    this.render();
  };

  focusOn(id?: string) {
    const previous = this.focus;
    this.focus = id;
    this.controls.find(c => c.id === previous)?.paint();
    this.controls.find(c => c.id === id)?.paint();
  }

  private onKey = (event: KeyboardEvent) => {
    if (!this.scene.sys.isActive() || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target !== document.body && target !== this.scene.game.canvas) return;
    const current = this.controls.findIndex(c => c.id === this.focus);
    switch (event.key) {
      case "Escape":
        event.preventDefault();
        this.back();
        return;
      case "Tab":
        event.preventDefault();
        if (this.controls.length) {
          const step = event.shiftKey ? -1 : 1;
          const from = current < 0 && step < 0 ? 0 : current;
          this.focusOn(this.controls[(from + step + this.controls.length) % this.controls.length].id);
        }
        return;
      case "Enter":
      case " ":
        event.preventDefault();
        this.controls[current]?.activate();
    }
  };

  size() {
    const safe = ResponsiveUtils.getSafeBounds(this.scene);
    const canvas = this.scene.game.canvas.getBoundingClientRect();
    const touch = Math.ceil(44 * this.scene.cameras.main.height / (canvas.height || 540));
    return {
      x: safe.left + 3, y: safe.top + 3, w: safe.width - 6, h: safe.height - 6,
      target: Phaser.Math.Clamp(touch, 48, 78),
    };
  }

  text(x: number, y: number, value: string, size: number, options: {
    color?: string; align?: number; max?: number; bold?: boolean; tracking?: number;
  } = {}) {
    const text = this.scene.add.text(x, y, value, {
      fontFamily: "Arial, sans-serif", fontSize: size, color: options.color ?? "#f8f3e8",
      fontStyle: options.bold === false ? "normal" : "bold", resolution: 2,
      letterSpacing: options.tracking ?? 0,
    }).setOrigin(options.align ?? 0, 0.5);
    if (options.max && text.width > options.max) text.setScale(options.max / text.width);
    this.root.add(text);
    return text;
  }

  card({ x, y, w, h }: Box, paint = 0x141725, stroke = 0x42465a, opacity = 0.98) {
    const g = this.scene.add.graphics();
    const points = [{ x, y }, { x: x + w - 10, y }, { x: x + w, y: y + 10 },
      { x: x + w, y: y + h }, { x, y: y + h }];
    g.fillStyle(paint, opacity).fillPoints(points, true);
    g.lineStyle(1, stroke, 0.95).strokePoints(points, true);
    this.root.add(g);
    return g;
  }

  line(x: number, y: number, w: number, color: number, alpha = 1, h = 1) {
    const bar = this.scene.add.rectangle(x, y, w, h, color, alpha).setOrigin(0);
    this.root.add(bar);
    return bar;
  }

  backdrop(arena: string) {
    const { width, height } = this.scene.cameras.main;
    this.line(0, 0, width, 0x090b13, 1, height);
    if (this.scene.textures.exists(arena)) {
      this.root.add(this.scene.add.image(0, 0, arena).setOrigin(0).setDisplaySize(width, height).setAlpha(0.5));
    }
    const shade = this.scene.add.graphics();
    shade.fillGradientStyle(0x101323, 0x181525, 0x0b0d17, 0x0b0d17, 0.90, 0.60, 0.99, 0.97);
    shade.fillRect(0, 0, width, height);
    this.root.add(shade);
  }

  fighter(key: string, x: number, bottom: number, width: number, height: number, animated = false) {
    if (!this.scene.textures.exists(key)) return;
    const fighter = this.scene.add.sprite(x, bottom, key, "0").setOrigin(0.5, 0.92);
    const idle = this.scene.anims.get(key + "_idle");
    if (animated && idle) fighter.play(idle.key);
    const silhouette = arenaFighterEnvelope(fighter);
    const scale = Math.min(4.4, width / Math.max(1, silhouette.right - silhouette.left),
      height / Math.max(1, silhouette.bottom - silhouette.top));
    fighter.setScale(scale).setPosition(x + (x - (silhouette.left + silhouette.right) / 2) * scale,
      bottom + (bottom - silhouette.bottom) * scale);
    this.root.add(fighter);
    return fighter;
  }

  action(box: Box, id: string, label: string, activate?: () => void, tone: Tone = "quiet") {
    this.hit(box, id, activate, tone);
    this.text(box.x + box.w / 2, box.y + box.h / 2, label, tone === "primary" ? 22 : 17, {
      align: 0.5, max: box.w - 18, tracking: 0.5, color: activate ? (tone === "primary" ? "#261908" : "#fff5e9") : "#a3a5b6",
    });
  }

  hit({ x, y, w, h }: Box, id: string, activate?: () => void, tone: Tone = "quiet") {
    const g = this.scene.add.graphics();
    this.root.add(g);
    let hover = false;
    let pressed: number | undefined;
    const paint = () => {
      const focused = this.focus === id;
      g.setName(focused ? "focus-" + id : "");
      const primary = tone === "primary";
      const danger = tone === "danger";
      const selected = tone === "selected";
      const surface = !activate ? 0x221f29 : primary ? (pressed !== undefined ? 0xdd9450 : hover ? 0xffd39c : 0xffb96e)
        : danger ? 0x5a2934 : (hover || pressed !== undefined) ? 0x373047 : selected ? 0x34283a : 0x212436;
      const edge = focused ? 0xffffff : selected || primary ? 0xffbd77 : danger ? 0xf28a8e : 0x50536f;
      g.clear().fillStyle(surface, 1).fillRoundedRect(x, y, w, h, 6)
        .lineStyle(focused ? 3 : selected ? 2 : 1, edge, activate ? 1 : 0.65)
        .strokeRoundedRect(x + 1.5, y + 1.5, w - 3, h - 3, 5);
    };
    paint();
    if (!activate) return;
    this.controls.push({ id, activate, paint });
    const hit = this.scene.add.rectangle(x, y, w, h, 0, 0).setOrigin(0).setName(id)
      .setInteractive({ useHandCursor: true });
    this.root.add(hit);
    hit.on("pointerover", () => { hover = true; paint(); });
    hit.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      pressed = pointer.id;
      this.focusOn(undefined);
      paint();
    });
    hit.on("pointerout", () => { hover = false; pressed = undefined; paint(); });
    hit.on("pointerup", (pointer: Phaser.Input.Pointer) => {
      if (pressed !== pointer.id) return;
      pressed = undefined;
      paint();
      activate();
    });
  }
}
