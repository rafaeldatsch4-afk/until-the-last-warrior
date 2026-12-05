import Phaser from "phaser";
import { ResponsiveUtils } from "../utils/ResponsiveUtils";

const tiers = [
  { value: 0, rank: "I", name: "FÁCIL", stage: "DOJO", ink: 0x86f4d8, sky: 0x1d5658, text: "O rival demora mais\npara reagir." },
  { value: 1, rank: "II", name: "NORMAL", stage: "ARENA", ink: 0xffd680, sky: 0x65452d, text: "O rival alterna ataques\ne defesa." },
  { value: 2, rank: "III", name: "DIFÍCIL", stage: "ÚLTIMO GUERREIRO", ink: 0xff9587, sky: 0x66323c, text: "O rival reage rápido\ne encadeia golpes." },
] as const;

// Each poster has a 244 × 147 illustration, drawn once in card-local coordinates.
function illustrate(g: Phaser.GameObjects.Graphics, tier: typeof tiers[number]) {
  const { ink, sky, value } = tier;
  const dark = 0x151a21;
  const shape = (color: number, coords: number[][]) => {
    g.fillStyle(color).fillPoints(coords.map(([x,y]) => new Phaser.Geom.Point(x,y)), true);
  };
  g.fillStyle(sky).fillRect(0, 0, 244, 147);
  if (value === 0) {
    g.fillStyle(0xa9e7cf).fillCircle(176, 41, 23);
    shape(0x477e78, [[0,93],[50,57],[86,82],[126,43],[212,99],[244,71],[244,147],[0,147]]);
    shape(0x284f50, [[0,106],[61,81],[117,102],[172,74],[244,108],[244,147],[0,147]]);
    // Gate and circular straw target on a low training platform.
    g.fillStyle(dark).fillRect(47,59,8,75).fillRect(187,59,8,75).fillRect(37,66,168,5);
    shape(dark, [[27,45],[72,50],[171,50],[215,45],[203,58],[43,58]]);
    g.fillStyle(dark).fillRect(115,87,12,54).fillRect(32,135,180,6);
    g.fillStyle(ink).fillCircle(121,91,27);
    g.fillStyle(0x2a5050).fillCircle(121,91,21);
    g.fillStyle(ink).fillCircle(121,91,14);
    g.fillStyle(dark).fillCircle(121,91,7);
  } else if (value === 1) {
    g.lineStyle(9,0xa77b49).beginPath().arc(122,132,99,Math.PI,2*Math.PI).strokePath();
    g.lineStyle(3,ink).beginPath().arc(122,132,87,Math.PI,2*Math.PI).strokePath();
    for (const x of [18,45,190,217]) g.fillStyle(dark).fillRect(x,85,9,62);
    g.fillStyle(dark).fillRect(0,131,244,16);
    // Two opposed blades: long bevel, crossguard and wrapped grip.
    for (const mirror of [false,true]) {
      const blade = (color: number, pts: number[][]) =>
        shape(color, pts.map(([x,y]) => [mirror ? 244-x : x,y]));
      blade(0xffe6ac, [[74,38],[86,44],[151,109],[143,115],[77,50]]);
      blade(0xc58f51, [[74,38],[151,109],[147,112],[77,47]]);
      blade(dark, [[133,114],[151,96],[156,101],[138,119]]);
      blade(ink, [[144,115],[150,109],[165,124],[159,130]]);
    }
  } else {
    shape(0xa44b46, [[0,135],[36,97],[25,114],[93,53],[66,99],[126,61],[83,138],[0,147]]);
    shape(0x923d40, [[166,147],[219,67],[208,99],[244,69],[244,147]]);
    // Broken helm, swept horns and a narrow illuminated visor.
    shape(dark, [[58,146],[69,132],[96,121],[92,97],[80,83],[66,40],[100,66],[115,55],[130,54],[146,65],[180,34],[167,79],[152,97],[148,120],[178,132],[188,147]]);
    shape(0x663940, [[117,68],[127,62],[143,73],[151,85],[138,110],[124,122],[119,101]]);
    shape(ink, [[94,85],[117,90],[116,96],[103,94]]);
    shape(ink, [[129,91],[151,80],[143,92],[129,97]]);
    for (const [x,y] of [[30,79],[46,58],[194,74],[202,38],[172,112],[63,105]]) {
      shape(ink, [[x,y],[x+8,y-9],[x+4,y],[x-2,y+5]]);
    }
  }
}

export function openChallenge(scene: Phaser.Scene, choose: (level: number) => void, closed: () => void) {
  const backdrop = scene.add.rectangle(0,0,scene.cameras.main.width,scene.cameras.main.height,0x080b10,0.97).setOrigin(0).setDepth(600).setInteractive();
  const board = scene.add.container(0,0).setDepth(601).setName("challenge");
  const label = (x: number, y: number, str: string, size: number, color = "#f8f4e9", bold = true) =>
    scene.add.text(x,y,str,{ fontFamily: "Arial, sans-serif", fontSize: size, color,
      fontStyle: bold ? "bold" : "normal", resolution: 2 });
  board.add(label(0,0,"ESCOLHA O DESAFIO",40));
  let settled = false;
  const cleanup = () => {
    scene.scale.off(Phaser.Scale.Events.RESIZE, layout);
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    scene.input.keyboard?.off("keydown-ESC", cancel);
    board.destroy();
    backdrop.destroy();
    closed();
  };
  const cancel = () => {
    if (settled) return;
    settled = true;
    cleanup();
  };
  const back = scene.add.rectangle(707,24,86,44,0x262c35).setInteractive({useHandCursor:true}).setName("back");
  board.add([back,label(677,15,"VOLTAR",16)]);
  let backPointer: number | undefined;
  back.on("pointerdown", (p: Phaser.Input.Pointer) => {
        backPointer = p.id;
        back.setFillStyle(0x657080);
      })
      .on("pointerover", () => back.setFillStyle(0x484f59))
      .on("pointerout", () => { backPointer = undefined; back.setFillStyle(0x262c35); })
      .on("pointerup", (p: Phaser.Input.Pointer) => { if (p.id === backPointer) cancel(); });

  tiers.forEach((tier, i) => {
    const card = scene.add.container(i*253,68);
    board.add(card);
    const g = scene.add.graphics();
    illustrate(g,tier);
    g.fillStyle(0x1c2027).fillRect(0,147,244,129);
    g.fillStyle(tier.ink).fillRect(0,147,244,3);
    g.fillStyle(0x10151b).fillRect(10,10,43,29);
    const accent = "#" + tier.ink.toString(16);
    card.add([g,label(18,15,tier.rank,17,accent),label(16,160,tier.stage,14,accent),
      label(14,178,tier.name,37),label(16,225,tier.text,18,"#e3e2dd",false)]);
    const hit = scene.add.rectangle(0,0,244,276,0xffffff,0).setOrigin(0)
      .setName("level-" + tier.value).setInteractive({useHandCursor:true});
    hit.setStrokeStyle(1,tier.ink,0.55);
    card.add(hit);
    let pressedPointer: number | undefined;
    hit.on("pointerover", () => hit.setStrokeStyle(3,tier.ink))
       .on("pointerout", () => {
         pressedPointer = undefined;
         hit.setFillStyle(0xffffff,0).setStrokeStyle(1,tier.ink,0.55);
       })
       .on("pointerdown", (p: Phaser.Input.Pointer) => {
         if (settled) return;
         pressedPointer = p.id;
         hit.setFillStyle(tier.ink,0.16).setStrokeStyle(3,tier.ink);
       })
       .on("pointerup", (p: Phaser.Input.Pointer) => {
         if (p.id !== pressedPointer || settled) return;
         settled = true;
         // Keep the shield over the selector until the battle transition completes.
         choose(tier.value);
       });
  });
  function layout() {
    const b = ResponsiveUtils.getSafeBounds(scene);
    const scale = Math.min((b.width-16)/750,(b.height-16)/344,1.16);
    board.setScale(scale).setPosition(b.centerX-375*scale,b.centerY-172*scale);
    // Back shares the poster scale visually, but needs a finger-sized target
    // even when Phaser crops or scales its logical canvas to a small viewport.
    const cssPerUnit = scene.game.canvas.getBoundingClientRect().height / scene.cameras.main.height;
    back.setScale(1, Math.max(1, 49 / (44 * scale * cssPerUnit)));
    backdrop.setSize(scene.cameras.main.width,scene.cameras.main.height);
  }
  layout();
  scene.scale.on(Phaser.Scale.Events.RESIZE,layout);
  scene.input.keyboard?.on("keydown-ESC",cancel);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN,cleanup);
  scene.tweens.add({targets: board, alpha: {from: 0.65,to: 1}, duration: 130});
}
