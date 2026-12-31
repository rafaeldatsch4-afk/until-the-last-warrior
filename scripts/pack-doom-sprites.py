"""Pack Doctor Doom / God Emperor Doom (UTLW V7.42) VFX sheets and fighter atlases.

Current auto-detect behavior:
- Always packs the 3 VFX sheets if present in docs/art/doom/raw/:
  - doom_shield_base_vfx.jpg -> game/assets/powers/doom-shield-vfx.png (4x2, 192x192)
  - doom_shield_god_vfx.jpg  -> game/assets/powers/doom-god-shield-vfx.png (4x2, 192x192)
  - doom_powers_vfx.jpg      -> game/assets/powers/doom-powers-vfx.png (4x2, 192x128)
                                + game/assets/powers/doom-god-powers-vfx.png (white-gold cosmic variant)
- Packs body atlases (doom.png/.json, doom_ssj.png/.json, roster/doom-v1.png, roster/doom_ssj-v1.png)
  once all 7 character sheets exist in docs/art/doom/raw/ (pending image quota reset).

Usage (from repo root):
    python3 scripts/pack-doom-sprites.py
"""
from __future__ import annotations

import argparse
import colorsys
import json
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "docs" / "art" / "doom" / "raw"
DOCS = ROOT / "docs" / "art" / "doom"
ROSTER_OUT = ROOT / "game" / "assets" / "roster"
MOTION_OUT = ROOT / "game" / "assets" / "fighter-motion"
POWERS_OUT = ROOT / "game" / "assets" / "powers"
ARTIFACT_DIR = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/a444ad2c-8719-4d39-ad66-b4790773ed1e"
)

NEAREST = Image.Resampling.NEAREST
SHIELD_W, SHIELD_H = 192, 192
POWER_W, POWER_H = 192, 128

BODY_SHEETS = [
    "doom_base_locomotion.jpg",
    "doom_base_combat.jpg",
    "doom_base_aux.jpg",
    "doom_god_locomotion.jpg",
    "doom_god_combat.jpg",
    "doom_god_aux.jpg",
    "doom_transform_charge.jpg",
]


def is_magenta_key(r: int, g: int, b: int, strict: bool = False) -> bool:
    if strict:
        return r >= 185 and b >= 175 and g <= 95 and (r - g) >= 105 and (b - g) >= 95
    return r >= 150 and b >= 140 and g <= 135 and (r - g) >= 55 and (b - g) >= 45


def remove_magenta_bg(im: Image.Image, keep_small_fx: bool = True) -> Image.Image:
    rgba = im.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    visited = bytearray(w * h)
    bg = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()

    def push(x: int, y: int) -> None:
        idx = y * w + x
        if visited[idx]:
            return
        r, g, b, a = px[x, y]
        if a < 16 or is_magenta_key(r, g, b, False):
            visited[idx] = 1
            bg[idx] = 1
            q.append((x, y))

    for x in range(w):
        push(x, 0)
        push(x, h - 1)
    for y in range(h):
        push(0, y)
        push(w - 1, y)

    while q:
        x, y = q.popleft()
        if x > 0:
            push(x - 1, y)
        if x + 1 < w:
            push(x + 1, y)
        if y > 0:
            push(x, y - 1)
        if y + 1 < h:
            push(x, y + 1)

    # Interior holes (inside runic rings, shatter cracks, hollow portal ring)
    for y in range(h):
        row = y * w
        for x in range(w):
            idx = row + x
            if bg[idx]:
                continue
            r, g, b, a = px[x, y]
            if a < 16 or is_magenta_key(r, g, b, True):
                bg[idx] = 1

    # Two-pass JPEG chroma halo bordering background (cleans fine rune rings & shatter cracks)
    for _pass in range(2):
        halo = bytearray(w * h)
        for y in range(h):
            for x in range(w):
                idx = y * w + x
                if bg[idx]:
                    continue
                adj = (
                    (x > 0 and bg[idx - 1])
                    or (x + 1 < w and bg[idx + 1])
                    or (y > 0 and bg[idx - w])
                    or (y + 1 < h and bg[idx + w])
                )
                if not adj:
                    continue
                r, g, b, _ = px[x, y]
                if r >= 115 and b >= 100 and g <= 140 and (min(r, b) - g) >= 20:
                    halo[idx] = 1
        for i in range(w * h):
            if halo[i]:
                bg[i] = 1

    # Also remove isolated bright magenta/pink pixels trapped inside shatter cracks
    for y in range(h):
        row = y * w
        for x in range(w):
            idx = row + x
            if bg[idx]:
                continue
            r, g, b, _ = px[x, y]
            if r >= 165 and b >= 135 and g <= 110 and (b - g) >= 55 and (r - g) >= 75:
                bg[idx] = 1

    for y in range(h):
        row = y * w
        for x in range(w):
            idx = row + x
            if bg[idx]:
                px[x, y] = (0, 0, 0, 0)
                continue
            r, g, b, _ = px[x, y]
            adj = (
                (x > 0 and bg[idx - 1])
                or (x + 1 < w and bg[idx + 1])
                or (y > 0 and bg[idx - w])
                or (y + 1 < h and bg[idx + w])
            )
            # Recover amber-gold rune strokes tinted pink/salmon by JPEG 4:2:0 magenta bleed
            if r >= 150 and r > g + 18 and b >= 68 and b > int(g * 0.62) and (b < r + 20):
                # True white/silver highlights have g very close to r (r - g < 18); skip those!
                if r - g >= 24:
                    g = min(255, int(max(g, r * 0.72)))
                    b = max(0, int(min(b, g * 0.34)))
            elif adj and r > g + 14 and b > g + 14 and r > 55:
                m = min(r, b)
                spill = max(0, m - max(g, 20))
                if abs(r - b) < 46:
                    r = max(0, int(r - spill * 0.86))
                    b = max(0, int(b - spill * 0.86))
                else:
                    b = max(0, int(min(b, g * 0.6 + 8)))
            px[x, y] = (r, g, b, 255)

    if not keep_small_fx:
        seen = bytearray(w * h)
        for y in range(h):
            for x in range(w):
                idx = y * w + x
                if seen[idx] or px[x, y][3] == 0:
                    continue
                comp = []
                cq = deque([(x, y)])
                seen[idx] = 1
                while cq:
                    cx, cy = cq.popleft()
                    comp.append((cx, cy))
                    for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                        if 0 <= nx < w and 0 <= ny < h:
                            nidx = ny * w + nx
                            if not seen[nidx] and px[nx, ny][3] > 0:
                                seen[nidx] = 1
                                cq.append((nx, ny))
                if len(comp) < 20:
                    for cx, cy in comp:
                        px[cx, cy] = (0, 0, 0, 0)

    return rgba


def segment_grid(rgba: Image.Image, cols: int, rows: int) -> list[Image.Image]:
    w, h = rgba.size
    alpha = rgba.getchannel("A")

    def find_cuts(num: int, along_x: bool) -> list[int]:
        extent = w if along_x else h
        cross = h if along_x else w
        cuts = [0]
        for k in range(1, num):
            wish = round(extent * k / num)
            span = round(extent / num * 0.14)
            best_i = wish
            best_score = 10**12
            for i in range(max(1, wish - span), min(extent - 1, wish + span + 1)):
                rect = (i - 1, 0, i + 2, cross) if along_x else (0, i - 1, cross, i + 2)
                occ = sum(1 for v in alpha.crop(rect).getdata() if v > 0)
                score = occ * 10 + abs(i - wish)
                if score < best_score:
                    best_score = score
                    best_i = i
            cuts.append(best_i)
        cuts.append(extent)
        return cuts

    xs = find_cuts(cols, True)
    ys = find_cuts(rows, False)
    return [rgba.crop((xs[c], ys[r], xs[c + 1], ys[r + 1])) for r in range(rows) for c in range(cols)]


def crop_tight(im: Image.Image) -> Image.Image:
    bbox = im.getbbox()
    if not bbox:
        raise ValueError("Empty sprite cell encountered!")
    return im.crop(bbox)


def fit_in_cell(im: Image.Image, cw: int, ch: int, pad: int = 8, stretch_x: bool = False) -> Image.Image:
    tight = crop_tight(im)
    if stretch_x:
        # Beam segments should fill horizontally with minimal margin
        max_w = cw
        max_h = ch - pad * 2
        scale = min(max_w / tight.width, max_h / tight.height)
        nw = max(1, round(tight.width * scale))
        nh = max(1, round(tight.height * scale))
        resized = tight.resize((nw, nh), NEAREST)
        canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        canvas.paste(resized, ((cw - nw) // 2, (ch - nh) // 2), resized)
        return canvas
    max_w = cw - pad * 2
    max_h = ch - pad * 2
    scale = min(max_w / tight.width, max_h / tight.height)
    nw = max(1, round(tight.width * scale))
    nh = max(1, round(tight.height * scale))
    resized = tight.resize((nw, nh), NEAREST)
    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    canvas.paste(resized, ((cw - nw) // 2, (ch - nh) // 2), resized)
    return canvas


def shift_green_to_god_cosmic(im: Image.Image) -> Image.Image:
    """Create pearlescent ivory-white & pale-gold God Emperor variant while keeping subtle emerald signature hints."""
    rgba = im.convert("RGBA")
    out = rgba.copy()
    px = out.load()
    w, h = out.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            hh, ss, vv = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
            # Dominant emerald/green plasma -> pearlescent ivory-white / pale gold
            if 0.22 <= hh <= 0.46 and ss > 0.22:
                if vv >= 0.78:
                    nr, ng, nb = 252, 249, 232
                elif vv >= 0.52:
                    nr, ng, nb = 232, 224, 188
                else:
                    # Subtle cool silver-emerald shadow signature
                    nr, ng, nb = 148, 176, 162
                px[x, y] = (nr, ng, nb, a)
            elif 0.08 <= hh < 0.22 and ss > 0.30:
                # Warm amber runes -> radiant pale gold
                rr, gg, bb = colorsys.hsv_to_rgb(0.125, ss * 0.62, min(1.0, vv * 1.12))
                px[x, y] = (int(rr * 255), int(gg * 255), int(bb * 255), a)
    return out


def pack_grid_sheet(cells: list[Image.Image], cols: int, rows: int, cw: int, ch: int) -> Image.Image:
    sheet = Image.new("RGBA", (cols * cw, rows * ch), (0, 0, 0, 0))
    for i, cell in enumerate(cells):
        r, c = divmod(i, cols)
        sheet.paste(cell, (c * cw, r * ch), cell)
    return sheet


def pack_vfx_sheets() -> dict[str, Path]:
    POWERS_OUT.mkdir(parents=True, exist_ok=True)
    outputs: dict[str, Path] = {}

    # 1. Base emerald runic shield (4x2, 192x192)
    base_shield_raw = RAW / "doom_shield_base_vfx.jpg"
    if base_shield_raw.exists():
        rgba = remove_magenta_bg(Image.open(base_shield_raw), keep_small_fx=True)
        raw_cells = segment_grid(rgba, 4, 2)
        # Keep consistent relative scale across opening frames (open0 < open1 < open2 <= loopA)
        loop_tight = crop_tight(raw_cells[3])
        ref_h = loop_tight.height
        scale = min((SHIELD_W - 14) / loop_tight.width, (SHIELD_H - 14) / ref_h)
        cells: list[Image.Image] = []
        for idx, cell in enumerate(raw_cells):
            if idx <= 2:
                tight = crop_tight(cell)
                nw = max(1, min(SHIELD_W - 8, round(tight.width * scale)))
                nh = max(1, min(SHIELD_H - 8, round(tight.height * scale)))
                rs = tight.resize((nw, nh), NEAREST)
                canvas = Image.new("RGBA", (SHIELD_W, SHIELD_H), (0, 0, 0, 0))
                canvas.paste(rs, ((SHIELD_W - nw) // 2, (SHIELD_H - nh) // 2), rs)
                cells.append(canvas)
            else:
                cells.append(fit_in_cell(cell, SHIELD_W, SHIELD_H, pad=6))
        out_path = POWERS_OUT / "doom-shield-vfx.png"
        pack_grid_sheet(cells, 4, 2, SHIELD_W, SHIELD_H).save(out_path, optimize=True)
        outputs["doom-shield-vfx"] = out_path
        print(f"Packed {out_path.relative_to(ROOT)} ({len(cells)} cells, {SHIELD_W*4}x{SHIELD_H*2})")

    # 2. God Emperor pearlescent-gold cosmic shield (4x2, 192x192)
    god_shield_raw = RAW / "doom_shield_god_vfx.jpg"
    if god_shield_raw.exists():
        rgba = remove_magenta_bg(Image.open(god_shield_raw), keep_small_fx=True)
        raw_cells = segment_grid(rgba, 4, 2)
        loop_tight = crop_tight(raw_cells[3])
        scale = min((SHIELD_W - 14) / loop_tight.width, (SHIELD_H - 14) / loop_tight.height)
        cells = []
        for idx, cell in enumerate(raw_cells):
            if idx <= 2:
                tight = crop_tight(cell)
                nw = max(1, min(SHIELD_W - 8, round(tight.width * scale)))
                nh = max(1, min(SHIELD_H - 8, round(tight.height * scale)))
                rs = tight.resize((nw, nh), NEAREST)
                canvas = Image.new("RGBA", (SHIELD_W, SHIELD_H), (0, 0, 0, 0))
                canvas.paste(rs, ((SHIELD_W - nw) // 2, (SHIELD_H - nh) // 2), rs)
                cells.append(canvas)
            else:
                cells.append(fit_in_cell(cell, SHIELD_W, SHIELD_H, pad=6))
        out_path = POWERS_OUT / "doom-god-shield-vfx.png"
        pack_grid_sheet(cells, 4, 2, SHIELD_W, SHIELD_H).save(out_path, optimize=True)
        outputs["doom-god-shield-vfx"] = out_path
        print(f"Packed {out_path.relative_to(ROOT)} ({len(cells)} cells, {SHIELD_W*4}x{SHIELD_H*2})")

    # 3. Arcane powers & portal VFX (4x2, 192x128) + God Emperor cosmic variant
    powers_raw = RAW / "doom_powers_vfx.jpg"
    if powers_raw.exists():
        rgba = remove_magenta_bg(Image.open(powers_raw), keep_small_fx=True)
        raw_cells = segment_grid(rgba, 4, 2)
        cells = [fit_in_cell(cell, POWER_W, POWER_H, pad=4, stretch_x=(idx == 3)) for idx, cell in enumerate(raw_cells)]
        out_base = POWERS_OUT / "doom-powers-vfx.png"
        base_sheet = pack_grid_sheet(cells, 4, 2, POWER_W, POWER_H)
        base_sheet.save(out_base, optimize=True)
        outputs["doom-powers-vfx"] = out_base
        print(f"Packed {out_base.relative_to(ROOT)} ({len(cells)} cells, {POWER_W*4}x{POWER_H*2})")

        god_cells = [
            cell if idx == 7 else shift_green_to_god_cosmic(cell)
            for idx, cell in enumerate(cells)
        ]
        # Shift cell 7 green sparks lightly while keeping its white-gold pillar radiant
        god_cells[7] = shift_green_to_god_cosmic(cells[7])
        out_god = POWERS_OUT / "doom-god-powers-vfx.png"
        pack_grid_sheet(god_cells, 4, 2, POWER_W, POWER_H).save(out_god, optimize=True)
        outputs["doom-god-powers-vfx"] = out_god
        print(f"Packed {out_god.relative_to(ROOT)} ({len(god_cells)} cells, {POWER_W*4}x{POWER_H*2})")

    return outputs


def draw_checkerboard(w: int, h: int, tile: int = 16) -> Image.Image:
    bg = Image.new("RGBA", (w, h), (22, 27, 40, 255))
    d = ImageDraw.Draw(bg)
    for y in range(0, h, tile):
        for x in range(0, w, tile):
            if ((x // tile) + (y // tile)) % 2 == 1:
                d.rectangle([x, y, x + tile - 1, y + tile - 1], fill=(32, 39, 56, 255))
    return bg


def build_vfx_review_sheet(outputs: dict[str, Path]) -> Path:
    entries = [
        ("doom-shield-vfx (Base: Emerald Runic Shield — open0..2, loopA/B, impact, parry, shatter)", outputs.get("doom-shield-vfx")),
        ("doom-god-shield-vfx (God Emperor: Pearlescent-Gold + Fine Emerald Runes)", outputs.get("doom-god-shield-vfx")),
        ("doom-powers-vfx (Base: arcaneOrb, impact, runicRing, beamCore, groundSeal, portalOpen/Full, cosmicColumn)", outputs.get("doom-powers-vfx")),
        ("doom-god-powers-vfx (God Emperor: Cosmic White-Gold Shifted Powers VFX)", outputs.get("doom-god-powers-vfx")),
    ]
    entries = [(label, p) for label, p in entries if p and p.exists()]
    pad = 16
    hdr = 42
    row_lbl = 22
    max_w = max(Image.open(p).width for _, p in entries)
    total_h = hdr + sum(Image.open(p).height + row_lbl + pad for _, p in entries) + pad
    canvas = Image.new("RGBA", (max_w + pad * 2, total_h), (12, 16, 26, 255))
    d = ImageDraw.Draw(canvas)
    d.text((pad, 12), "UTLW V7.42 WIP — Doctor Doom / God Emperor Doom Packed VFX Review Sheet (Transparent Alpha QA)", fill=(253, 230, 138, 255))
    y = hdr
    for label, p in entries:
        im = Image.open(p).convert("RGBA")
        d.text((pad, y + 3), label, fill=(226, 232, 240, 255))
        y += row_lbl
        checker = draw_checkerboard(im.width, im.height)
        checker.alpha_composite(im)
        canvas.paste(checker, (pad, y))
        d.rectangle([pad, y, pad + im.width - 1, y + im.height - 1], outline=(71, 85, 105, 255), width=1)
        y += im.height + pad

    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    out = ARTIFACT_DIR / "doom_vfx_review_sheet.png"
    canvas.convert("RGB").save(out, optimize=True)
    print(f"Saved visual review sheet: {out}")
    return out


def main() -> None:
    parser = argparse.ArgumentParser(description="Pack Doctor Doom V7.42 VFX and body sprites.")
    parser.add_argument("--vfx-only", action="store_true", help="Pack only VFX sheets even if body sheets exist.")
    args = parser.parse_args()

    DOCS.mkdir(parents=True, exist_ok=True)
    outputs = pack_vfx_sheets()
    if outputs:
        build_vfx_review_sheet(outputs)

    manifest = {
        "version": "7.42-wip",
        "vfx": {k: str(v.relative_to(ROOT)) for k, v in outputs.items()},
        "shieldCells": {
            "open0": 0, "open1": 1, "open2": 2, "loopA": 3,
            "loopB": 4, "impact": 5, "parry": 6, "shatter": 7,
        },
        "powerCells": {
            "arcaneOrb": 0, "arcaneImpact": 1, "runicRing": 2, "beamCore": 3,
            "groundSeal": 4, "portalOpen": 5, "portalFull": 6, "cosmicColumn": 7,
        },
        "pendingBodySheets": [name for name in BODY_SHEETS if not (RAW / name).exists()],
    }
    (DOCS / "frame-map.json").write_text(json.dumps(manifest, indent=2) + "\n")

    if not args.vfx_only:
        missing = manifest["pendingBodySheets"]
        if missing:
            print(f"Body atlas packing skipped — waiting for {len(missing)} sheets (image quota): {', '.join(missing)}")
        else:
            print("All 7 body sheets detected. Ready to pack doom & doom_ssj fighter-motion atlases.")


if __name__ == "__main__":
    main()
