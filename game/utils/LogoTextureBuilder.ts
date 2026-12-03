import Phaser from "phaser";

export class LogoTextureBuilder {
  public static readonly LOGO_KEY = "utlw_logo";
  public static readonly WIDTH = 960;
  public static readonly HEIGHT = 432;

  public static ensureLogoTexture(scene: Phaser.Scene): void {
    if (scene.textures.exists(this.LOGO_KEY)) return;
    const texture = scene.textures.createCanvas(this.LOGO_KEY, this.WIDTH, this.HEIGHT);
    if (!texture) return;

    texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    const ctx = texture.getContext();
    ctx.save();
    ctx.scale(2, 2);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    // A single beveled crest: warm metal against a dark, legible base.
    const crest = (inset: number) => {
      const cut = 28;
      const left = inset;
      const right = 480 - inset;
      const top = 10 + inset;
      const bottom = 204 - inset;
      ctx.beginPath();
      ctx.moveTo(left + cut, top);
      ctx.lineTo(right - cut, top);
      ctx.lineTo(right, top + cut);
      ctx.lineTo(right, bottom - cut);
      ctx.lineTo(right - cut, bottom);
      ctx.lineTo(left + cut, bottom);
      ctx.lineTo(left, bottom - cut);
      ctx.lineTo(left, top + cut);
      ctx.closePath();
    };
    const metal = ctx.createLinearGradient(30, 20, 380, 218);
    metal.addColorStop(0, "#ffecad");
    metal.addColorStop(.32, "#d79942");
    metal.addColorStop(.67, "#945020");
    metal.addColorStop(1, "#ffcd73");
    const plate = ctx.createLinearGradient(0, 10, 0, 204);
    plate.addColorStop(0, "#152032");
    plate.addColorStop(.48, "#111525");
    plate.addColorStop(1, "#080a14");

    crest(7);
    ctx.shadowColor = "rgba(4, 8, 15, .78)";
    ctx.shadowBlur = 9;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = plate;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = metal;
    ctx.lineWidth = 3;
    ctx.stroke();
    crest(13);
    const glow = ctx.createRadialGradient(240, 103, 10, 240, 103, 205);
    glow.addColorStop(0, "rgba(225, 100, 44, .30)");
    glow.addColorStop(1, "rgba(225, 100, 44, 0)");
    ctx.fillStyle = glow;
    ctx.fill();
    ctx.strokeStyle = "rgba(247, 198, 104, .24)";
    ctx.lineWidth = 1;
    ctx.stroke();

    const rule = (y: number, edge: number, length: number) => {
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(240 + side * edge, y);
        ctx.lineTo(240 + side * (edge + length), y);
        ctx.stroke();
      }
    };
    ctx.strokeStyle = "#d69842";
    ctx.lineWidth = 1.5;
    rule(59, 124, 50);
    rule(162, 106, 40);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "900 23px 'Arial Black', Arial, sans-serif";
    ctx.fillStyle = "#ffdf9b";
    ctx.fillText("U N T I L   T H E   L A S T", 240, 59, 238);

    ctx.font = "italic 900 72px 'Arial Black', 'Segoe UI', Arial, sans-serif";
    ctx.strokeStyle = "#080a13";
    ctx.lineWidth = 11;
    ctx.strokeText("WARRIOR", 237, 117, 398);
    ctx.strokeStyle = "#8d351b";
    ctx.lineWidth = 4;
    ctx.strokeText("WARRIOR", 237, 114, 398);
    const lettering = ctx.createLinearGradient(0, 82, 0, 144);
    lettering.addColorStop(0, "#fff7d8");
    lettering.addColorStop(.30, "#ffc761");
    lettering.addColorStop(.63, "#f99b35");
    lettering.addColorStop(1, "#ec6339");
    ctx.fillStyle = lettering;
    ctx.fillText("WARRIOR", 237, 112, 398);

    ctx.font = "700 12px Arial, sans-serif";
    ctx.fillStyle = "#f5e3c7";
    ctx.fillText("U L T I M A T E   A N I M E   F I G H T E R", 240, 162, 204);
    ctx.restore();
    texture.refresh();
  }
}
