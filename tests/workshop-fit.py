"""Exercise the playable workshop and export comparable crops from its real preview atlas."""
import base64
import io
import json
import os
from pathlib import Path

from PIL import Image, ImageChops, ImageFilter
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
assets = root / "game/assets/custom-v2"
anchors = json.loads((assets / "anchors.json").read_text())
out = Path(os.environ.get("EVIDENCE_DIR", "test-results/workshop"))
out.mkdir(parents=True, exist_ok=True)
frames = [0, 4, 5, 6, 7, 10, 9]


def cell(image, frame):
    w, h = image.width // 4, image.height // 4
    x, y = frame % 4 * w, frame // 4 * h
    return image.crop((x, y, x + w, y + h)).resize((384, 256), Image.Resampling.LANCZOS)


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=os.getenv("CHROME_CHANNEL", "chrome"),
                                 executable_path=os.getenv("CHROME_PATH"),
                                 args=["--disable-webgl"])
    page = browser.new_page(viewport={"width": 1363, "height": 936})
    page.goto(os.environ.get("GAME_URL", "http://127.0.0.1:4173"))
    page.wait_for_function("window.gameInstance?.scene.isActive('MenuScene')", timeout=90000)
    page.evaluate("""() => { gameInstance.scene.getScene('MenuScene').scene.start('CharacterCreatorScene'); }""")
    page.wait_for_function("gameInstance.scene.getScene('CharacterCreatorScene').preview?.previewSprite")

    defaults = page.evaluate("""() => {
      const state = gameInstance.scene.getScene('CharacterCreatorScene').state;
      return state.toCustomData('goku','goku');
    }""")

    def render(head, accessory, primary=0xff8800, secondary=0x1849dc):
        png = page.evaluate("""([defaults, head, accessory, primary, secondary]) => {
          const scene = gameInstance.scene.getScene('CharacterCreatorScene');
          const state = scene.state;
          state.loadCustomData({...defaults, part_head:head,
            part_torso:'spiderman', part_legs:'goku', part_feet:'saitama',
            part_accessory:accessory, color_legs_1:primary, color_legs_2:secondary});
          scene.preview.updatePreviewImmediate(state, 0, 0, 'goku', 'goku');
          const tex = scene.preview.previewSprite.texture;
          if (tex.key !== 'custom_preview' || !tex.customWardrobeArt) throw Error('missing posed preview');
          return tex.getSourceImage().toDataURL();
        }""", [defaults, head, accessory, primary, secondary])
        return Image.open(io.BytesIO(base64.b64decode(png.split(",")[1]))).convert("RGBA")

    original = None
    for head, accessory in [("jotaro", "none"), ("jotaro", "scarf"), ("jotaro", "sword"),
                            ("chapolim", "scarf"), ("goku", "headband"), ("chapolim", "straw_hat")]:
        atlas = render(head, accessory)
        row = Image.new("RGBA", (len(frames) * 384, 256))
        for i, frame in enumerate(frames):
            row.paste(cell(atlas, frame), (i * 384, 0))
        row.save(out / f"{head}-{accessory}.png")
        if head == "jotaro" and accessory == "none":
            original = atlas

    assert original is not None
    secondary = render("jotaro", "none", secondary=0x00ff41)
    primary = render("jotaro", "none", primary=0xd415ff)
    boots = Image.open(assets / "feet-saitama.png")
    instep = Image.open(assets / "instep-saitama.png")
    diff_count = 0
    for frame in frames:
        base = cell(original, frame).convert("RGB")
        recolored = cell(secondary, frame).convert("RGB")
        diff_count += sum(max(px) > 12 for px in ImageChops.difference(base, recolored).getdata())
        shaft = ImageChops.lighter(cell(boots, frame).getchannel("A"), cell(instep, frame).getchannel("A"))
        shaft = shaft.filter(ImageFilter.MaxFilter(7))
        pixels = ImageChops.difference(base, cell(primary, frame).convert("RGB"))
        top = (anchors[frame]["ankleY"] - 7) * 2
        spill = sum(max(pixels.getpixel((x,y))) > 48 and shaft.getpixel((x,y)) < 8
                    for y in range(int(top + 2), 256) for x in range(384))
        print(f"frame {frame}: {spill} trouser pixels beyond shaft")
        assert spill == 0, (frame, spill)
    assert diff_count > 20, "secondary colour must affect visible Dogi pixels with Hero boots"
    # Isolate the collar by toggling only the accessory. The central strip
    # crosses the chin and the front of the neck, excluding the flying tails.
    for head in ["chapolim", "jotaro"]:
        def default_render(accessory):
            return render(head, accessory, defaults["color_legs_1"], defaults["color_legs_2"])
        bare = default_render("none")
        wrapped = default_render("scarf")
        detail = Image.new("RGBA", (len(frames) * 96, 160))
        for column, frame in enumerate(frames):
            x,y = (round(v*2) for v in anchors[frame]["neck"])
            clean, scarf = cell(bare, frame), cell(wrapped, frame)
            crop = (x-52,y-42,x+44,y+38)
            detail.paste(clean.crop(crop), (column*96,0))
            detail.paste(scarf.crop(crop), (column*96,80))
            delta = ImageChops.difference(clean.convert("RGB"), scarf.convert("RGB"))
            rows = [dy for dy in range(-22,28) for dx in range(-3,7)
                    if max(delta.getpixel((x+dx,y+dy))) > 40]
            assert rows, (head, frame, "collar missing")
            # Units are double-resolution pixels relative to this pose's neck.
            # Jotaro's painted chin reaches below the anchor; the hood sits higher.
            low, high = (3, 15) if head == "jotaro" else (-3, 13)
            assert low <= min(rows) <= low+6 and 3 <= max(rows) <= high, (head, frame, min(rows), max(rows))
            print(head, frame, "collar rows", min(rows), max(rows))
        detail.resize((detail.width*2,detail.height*2), Image.Resampling.NEAREST).save(out / f"collar-{head}.png")

    # Refresh the piece labels after loading the representative outfit.
    page.evaluate("""() => { gameInstance.scene.getScene('CharacterCreatorScene').ui.refresh(); }""")
    # Jotaro with the scarf is the outfit currently displayed in the editor.
    for pose in ["Parado","Andar","Soco","Chute","Defesa"]:
        if pose != "Parado":
            x,y = page.evaluate("""() => {
              const s = gameInstance.scene.getScene('CharacterCreatorScene');
              const b = s.poseButtonLabel.getBounds(), c = gameInstance.canvas.getBoundingClientRect();
              return [c.left+b.centerX*c.width/s.cameras.main.width, c.top+b.centerY*c.height/s.cameras.main.height];
            }""")
            page.mouse.click(x,y)
        page.wait_for_function("""pose => gameInstance.scene.getScene('CharacterCreatorScene').preview.poseLabel === pose""", arg=pose)
        if pose != "Soco":
            page.screenshot(path=out / f"editor-jotaro-{pose}.png")
    browser.close()
