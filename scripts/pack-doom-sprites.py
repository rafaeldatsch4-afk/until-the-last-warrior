"""Pack Doctor Doom / God Emperor Doom (UTLW V7.42) VFX sheets, fighter-motion
atlases (doom & doom_ssj), and roster strips.

Usage (from repo root):
    python3 scripts/pack-doom-sprites.py
"""
from __future__ import annotations

import argparse
import colorsys
import json
import math
from collections import deque
from pathlib import Path
from statistics import median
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
W, H = 192, 128
GROUND_Y = 126
CENTER_X = 96
TARGET_BODY_HEIGHT = 68
SHIELD_W, SHIELD_H = 192, 192
POWER_W, POWER_H = 192, 128

BODY_SHEETS = {
    "base_loc": "doom_base_locomotion.jpg",
    "base_cmb": "doom_base_combat.jpg",
    "base_aux": "doom_base_aux.jpg",
    "god_loc": "doom_god_locomotion.jpg",
    "god_cmb": "doom_god_combat.jpg",
    "god_aux": "doom_god_aux.jpg",
    "tr_chg": "doom_transform_charge.png",
}


def is_magenta_key(r: int, g: int, b: int, strict: bool = False) -> bool:
    if strict:
        return r >= 185 and b >= 175 and g <= 95 and (r - g) >= 105 and (b - g) >= 95
    return r >= 150 and b >= 140 and g <= 135 and (r - g) >= 55 and (b - g) >= 45


def remove_magenta_bg(im: Image.Image, keep_small_fx: bool = True, gold_recover: bool = True) -> Image.Image:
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

    # Interior holes (between cloak/legs, inside runic rings, shatter cracks)
    for y in range(h):
        row = y * w
        for x in range(w):
            idx = row + x
            if bg[idx]:
                continue
            r, g, b, a = px[x, y]
            if a < 16 or is_magenta_key(r, g, b, True):
                bg[idx] = 1

    # Two-pass JPEG chroma halo bordering background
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

    # Isolated bright magenta/pink pixels trapped inside shatter cracks or glowing rings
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
            if gold_recover and r >= 150 and r > g + 18 and b >= 68 and b > int(g * 0.62) and (b < r + 20):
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
                if len(comp) < 22:
                    for cx, cy in comp:
                        px[cx, cy] = (0, 0, 0, 0)

    return rgba


def shift_pink_rings_to_pale_gold(im: Image.Image) -> Image.Image:
    """Fix JPEG magenta-bleed tint on floating translucent rings in God Emperor combat casts."""
    out = im.convert("RGBA").copy()
    px = out.load()
    w, h = out.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if r > 170 and b > 140 and (r - g) > 16 and (b - g) > 12:
                # Warm luminous ivory-gold
                nr = min(255, r)
                ng = min(255, int(r * 0.94))
                nb = min(255, int(r * 0.62))
                px[x, y] = (nr, ng, nb, a)
    return out


def strip_soft_white_glow(im: Image.Image) -> Image.Image:
    """Remove wide faint white/pink outer aura halo on PNG transform-4 so sprite matches crisp pixel outlines."""
    out = im.convert("RGBA").copy()
    px = out.load()
    w, h = out.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            # Very bright desaturated pinkish glow bleeding into magenta background
            if b > 195 and r > 220 and g > 180 and (r - g) > 14 and (b - g) > 10:
                px[x, y] = (0, 0, 0, 0)
    return out


def strip_baked_beam_jet(im: Image.Image) -> Image.Image:
    """Remove only the baked horizontal beam jet extending past Doom's outstretched gloved palm
    in cmb[9] (beam-2/3), keeping 100% of body/cape/boots/palm plus a tight palm-charge halo."""
    out = im.convert("RGBA").copy()
    w, h = out.size
    px = out.load()
    y_lo, y_hi = int(h * 0.15), int(h * 0.62)

    hand_max_x = 0
    for x in range(w):
        for y in range(y_lo, y_hi):
            r, g, b, a = px[x, y]
            if a > 128 and r < 95 and g < 95 and b < 95:
                if x > hand_max_x:
                    hand_max_x = x

    palm_ys = [
        y
        for x in range(max(0, hand_max_x - 10), min(w, hand_max_x + 1))
        for y in range(y_lo, y_hi)
        if px[x, y][3] > 128
    ]
    palm_cy = median(palm_ys) if palm_ys else (y_lo + y_hi) * 0.5

    keep_x = hand_max_x + 4
    halo_cx = hand_max_x + 2
    for y in range(h):
        for x in range(keep_x + 1, w):
            if px[x, y][3] == 0:
                continue
            dx = (x - halo_cx) / 12.0
            dy = (y - palm_cy) / 18.0
            if dx * dx + dy * dy > 1.0:
                px[x, y] = (0, 0, 0, 0)

    return crop_tight(out)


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
                occ = sum(1 for v in alpha.crop(rect).get_flattened_data() if v > 0)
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


def load_cells(path: Path, cols: int, rows: int, keep_small_fx: bool = False) -> list[Image.Image]:
    raw = Image.open(path)
    clean = remove_magenta_bg(raw, keep_small_fx=keep_small_fx, gold_recover=keep_small_fx)
    return [crop_tight(c) for c in segment_grid(clean, cols, rows)]


def measure_body(im: Image.Image) -> tuple[int, int, int]:
    w, h = im.size
    px = im.load()
    row_counts = [sum(1 for x in range(w) if px[x, y][3] > 0) for y in range(h)]
    min_row_w = max(5, int(w * 0.08))
    head_y = next((y for y, c in enumerate(row_counts) if c >= min_row_w), 0)
    foot_y = next((y for y in range(h - 1, -1, -1) if row_counts[y] >= 2), h - 1)
    body_h = max(1, foot_y - head_y)
    y0 = max(0, head_y + int(body_h * 0.48))
    y1 = min(h, head_y + int(body_h * 0.72))
    centers = []
    for y in range(y0, y1):
        xs = [x for x in range(w) if px[x, y][3] > 0]
        if xs:
            centers.append(xs[len(xs) // 2])
    hip_x = round(median(centers)) if centers else w // 2
    return hip_x, head_y, foot_y


def detect_socket(im: Image.Image) -> tuple[int, int]:
    w, h = im.size
    px = im.load()
    pts = []
    for y in range(64, min(h - 10, 97)):
        xs = [x for x in range(w) if px[x, y][3] > 0]
        if xs:
            pts.append((xs[-1], y))
    if not pts:
        for y in range(18, h - 10):
            xs = [x for x in range(w) if px[x, y][3] > 0]
            if xs:
                pts.append((xs[-1], y))
    if not pts:
        return (126, 80)
    pts.sort(key=lambda p: p[0], reverse=True)
    top = pts[:8]
    sx = round(median(p[0] for p in top))
    sy = round(median(p[1] for p in top))
    return (max(1, min(W - 2, sx)), max(1, min(H - 2, sy)))


def place(
    im: Image.Image,
    target_scale: float,
    dx: int = 0,
    dy: int = 0,
    airborne: int = 0,
    center_mode: str = "hip",
) -> tuple[Image.Image, tuple[int, int]]:
    nw = max(1, round(im.width * target_scale))
    nh = max(1, round(im.height * target_scale))
    if nh > H - 6:
        s = (H - 6) / im.height
        nw, nh = max(1, round(im.width * s)), H - 6
    if nw > W - 8:
        s = (W - 8) / im.width
        nw, nh = W - 8, max(1, round(im.height * s))
    resized = im.resize((nw, nh), NEAREST)
    hip_x, _head_y, foot_y = measure_body(resized)
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    x = (CENTER_X - resized.width // 2 + dx) if center_mode == "box" else (CENTER_X - hip_x + dx)
    y = (GROUND_Y - resized.height - airborne + dy) if airborne > 0 else (GROUND_Y - foot_y + dy)
    x = max(2, min(W - 2 - resized.width, x))
    y = max(2, min(H - 1 - resized.height, y))
    canvas.paste(resized, (x, y), resized)
    return canvas, detect_socket(canvas)


def fit_in_cell(im: Image.Image, cw: int, ch: int, pad: int = 8, stretch_x: bool = False) -> Image.Image:
    tight = crop_tight(im)
    max_w = cw if stretch_x else cw - pad * 2
    max_h = ch - pad * 2
    scale = min(max_w / tight.width, max_h / tight.height)
    nw = max(1, round(tight.width * scale))
    nh = max(1, round(tight.height * scale))
    resized = tight.resize((nw, nh), NEAREST)
    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    canvas.paste(resized, ((cw - nw) // 2, (ch - nh) // 2), resized)
    return canvas


def shift_green_to_god_cosmic(im: Image.Image) -> Image.Image:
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
            if 0.22 <= hh <= 0.46 and ss > 0.22:
                if vv >= 0.78:
                    nr, ng, nb = 252, 249, 232
                elif vv >= 0.52:
                    nr, ng, nb = 232, 224, 188
                else:
                    nr, ng, nb = 148, 176, 162
                px[x, y] = (nr, ng, nb, a)
            elif 0.08 <= hh < 0.22 and ss > 0.30:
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

    for raw_name, out_name in [
        ("doom_shield_base_vfx.jpg", "doom-shield-vfx.png"),
        ("doom_shield_god_vfx.jpg", "doom-god-shield-vfx.png"),
    ]:
        raw_path = RAW / raw_name
        if not raw_path.exists():
            continue
        rgba = remove_magenta_bg(Image.open(raw_path), keep_small_fx=True, gold_recover=True)
        raw_cells = segment_grid(rgba, 4, 2)
        loop_tight = crop_tight(raw_cells[3])
        scale = min((SHIELD_W - 14) / loop_tight.width, (SHIELD_H - 14) / loop_tight.height)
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
        out_path = POWERS_OUT / out_name
        pack_grid_sheet(cells, 4, 2, SHIELD_W, SHIELD_H).save(out_path, optimize=True)
        outputs[out_name.removesuffix(".png")] = out_path
        print(f"Packed {out_path.relative_to(ROOT)} ({len(cells)} cells, {SHIELD_W*4}x{SHIELD_H*2})")

    powers_raw = RAW / "doom_powers_vfx.jpg"
    if powers_raw.exists():
        rgba = remove_magenta_bg(Image.open(powers_raw), keep_small_fx=True, gold_recover=True)
        raw_cells = segment_grid(rgba, 4, 2)
        cells = [fit_in_cell(cell, POWER_W, POWER_H, pad=4, stretch_x=(idx == 3)) for idx, cell in enumerate(raw_cells)]
        out_base = POWERS_OUT / "doom-powers-vfx.png"
        pack_grid_sheet(cells, 4, 2, POWER_W, POWER_H).save(out_base, optimize=True)
        outputs["doom-powers-vfx"] = out_base
        print(f"Packed {out_base.relative_to(ROOT)} ({len(cells)} cells, {POWER_W*4}x{POWER_H*2})")

        god_cells = [shift_green_to_god_cosmic(cell) for cell in cells]
        out_god = POWERS_OUT / "doom-god-powers-vfx.png"
        pack_grid_sheet(god_cells, 4, 2, POWER_W, POWER_H).save(out_god, optimize=True)
        outputs["doom-god-powers-vfx"] = out_god
        print(f"Packed {out_god.relative_to(ROOT)} ({len(god_cells)} cells, {POWER_W*4}x{POWER_H*2})")

    return outputs


def compute_walk_contacts(walk_frames: list[Image.Image]) -> list[list[float]]:
    lefts, rights = [], []
    for im in walk_frames:
        alpha = im.getchannel("A")
        sole = [x0 for x0 in range(W) if any(alpha.getpixel((x0, u)) > 128 for u in range(GROUND_Y - 3, GROUND_Y + 1))]
        if sole:
            lefts.append(sole[0])
            rights.append(sole[-1])
    mid_l = round(median(lefts)) if lefts else 85
    mid_r = round(median(rights)) if rights else 108
    if mid_r - mid_l < 14:
        cx = (mid_l + mid_r) // 2
        mid_l, mid_r = cx - 9, cx + 9
    contacts = []
    for i in range(len(walk_frames)):
        a = i * math.pi / (len(walk_frames) / 2)
        s = math.sin(a)
        contacts.append([round(mid_l + 3 * s), round(mid_r - 3 * s), GROUND_Y])
    return contacts


def build_crossing_stride(walk4: list[tuple[Image.Image, tuple[int, int]]], step: float = 24.0):
    pose_map = [0] * 12 + [1] * 12 + [2] * 12 + [3] * 12
    stride_items: dict[str, tuple[Image.Image, tuple[int, int]]] = {}
    contacts: list[list[float]] = []
    for i in range(48):
        stride_items[f"stride-{i}"] = walk4[pose_map[i]]
        local_i = i % 24
        t = (local_i + 0.5) / 24.0
        support_x = round(CENTER_X + step * (0.5 - t), 2)
        contacts.append([support_x, GROUND_Y])
    return stride_items, {
        "step": step,
        "center": CENTER_X,
        "wheeled": False,
        "maxOriginCorrection": 3,
        "contacts": contacts,
    }


def put_seq(dst: dict, prefix: str, seq: list[tuple[Image.Image, tuple[int, int]]]) -> None:
    for i, item in enumerate(seq):
        dst[f"{prefix}-{i}"] = item


def shelf_pack(
    key: str,
    grouped: dict[str, tuple[Image.Image, tuple[int, int]]],
    walk_contacts: list[list[float]],
    contact_gait: dict,
    roster_keys: list[str],
) -> dict:
    MOTION_OUT.mkdir(parents=True, exist_ok=True)
    ROSTER_OUT.mkdir(parents=True, exist_ok=True)
    atlas_w = 1280
    frames_meta = {}
    sockets = {}
    placements = []
    x = y = max_h = 0

    for name, (im, hand) in grouped.items():
        bbox = im.getbbox()
        if not bbox:
            raise ValueError(f"{key}: empty frame {name}")
        l, t, r, b = bbox
        fw, fh = r - l, b - t
        if x + fw + 1 > atlas_w:
            x = 0
            y += max_h + 1
            max_h = 0
        cropped = im.crop(bbox)
        placements.append((cropped, (x, y)))
        frames_meta[name] = {
            "frame": {"x": x, "y": y, "w": fw, "h": fh},
            "rotated": False,
            "trimmed": True,
            "spriteSourceSize": {"x": l, "y": t, "w": fw, "h": fh},
            "sourceSize": {"w": W, "h": H},
        }
        sockets[name] = [int(hand[0]), int(hand[1])]
        x += fw + 1
        max_h = max(max_h, fh)

    atlas_h = y + max_h
    if atlas_h > 2048:
        raise ValueError(f"{key}: atlas height {atlas_h} exceeds 2048!")
    sheet = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    for cropped, pos in placements:
        sheet.alpha_composite(cropped, pos)
    sheet.save(MOTION_OUT / f"{key}.png", optimize=True)

    atlas_json = {
        "frames": frames_meta,
        "meta": {"image": f"{key}.png", "size": {"w": atlas_w, "h": atlas_h}},
        "motions": {
            "punch": sockets.get("punch-3", [132, 74]),
            "windup": sockets.get("beam-0", [122, 78]),
            "special": sockets.get("beam-1", [136, 76]),
            "frames": sockets,
        },
        "walk": walk_contacts,
        "smoothWalk": True,
        "contactGait": contact_gait,
    }
    (MOTION_OUT / f"{key}.json").write_text(json.dumps(atlas_json, separators=(",", ":")) + "\n")

    roster = Image.new("RGBA", (W * 12, H), (0, 0, 0, 0))
    for i, rk in enumerate(roster_keys):
        roster.alpha_composite(grouped[rk][0], (i * W, 0))
    roster.save(ROSTER_OUT / f"{key}-v1.png", optimize=True)
    return {
        "atlas": f"game/assets/fighter-motion/{key}.png",
        "size": [atlas_w, atlas_h],
        "frameCount": len(frames_meta),
        "punchSocket": sockets.get("punch-3"),
        "kiSocket": sockets.get("launch-4"),
        "beamSocket": sockets.get("beam-1"),
        "defendSocket": sockets.get("defend-2"),
    }


def build_form(
    loc: list[Image.Image],
    cmb: list[Image.Image],
    aux: list[Image.Image],
    charge_cell: Image.Image,
    scale: float,
    transform_seq: list[tuple[Image.Image, tuple[int, int]]] | None = None,
) -> tuple[dict, list[list[float]], dict]:
    p = lambda im, dx=0, dy=0, airborne=0, cm="hip": place(im, scale, dx=dx, dy=dy, airborne=airborne, center_mode=cm)

    idle4 = [p(loc[0]), p(loc[1]), p(loc[2]), p(loc[3])]
    idle8 = [idle4[0], idle4[1], idle4[2], idle4[3], idle4[2], idle4[1], idle4[0], idle4[3]]

    walk4 = [p(loc[4]), p(loc[5]), p(loc[6]), p(loc[7])]
    walk_idx18 = [0, 0, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 0, 0, 1, 2, 3]
    walk18 = [walk4[i] for i in walk_idx18]
    stride_items, contact_gait = build_crossing_stride(walk4, step=24.0)

    # loc: 8=dash-0, 9=brake-0, 10=jump-0, 11=jump-1
    stepin = [p(loc[8], dx=2), p(loc[9], dx=4)]
    rush = [p(loc[8], dx=4), p(loc[8], dx=5, airborne=2), p(loc[9], dx=4), p(loc[8], dx=5, airborne=1), p(loc[8], dx=4), p(loc[9], dx=4)]
    brake = [p(loc[9], dx=-2), idle4[0]]
    turn = [p(loc[1]), idle4[0]]
    dash = [p(loc[8], dx=4), p(loc[8], dx=8), p(loc[9], dx=4), idle4[0]]
    jump = [p(loc[10]), p(loc[10], airborne=10), p(loc[11], airborne=15), p(loc[11], airborne=10)]

    # aux: 0..3 defend, 4..5 hit, 6..7 knockdown, 8 ko, 9 fall, 10 land, 11 victory
    fall = [p(aux[9], airborne=10), p(aux[9], airborne=4), p(aux[10])]
    land = [p(aux[10]), idle4[1], idle4[0]]
    defend = [p(aux[0]), p(aux[1]), p(aux[2]), p(aux[3])]
    parry = [p(aux[1]), p(aux[2], dx=2)]
    hit = [p(aux[4], dx=-4), p(aux[5], dx=-2), idle4[1]]
    knockdown = [p(aux[5], dx=-4), p(aux[6], dx=-2, cm="box"), p(aux[7], cm="box")]
    ko = [p(aux[8], cm="box"), p(aux[8], cm="box"), p(aux[8], cm="box")]
    getup = [p(aux[8], cm="box"), p(aux[10]), idle4[0]]
    victory = [p(aux[11]), p(aux[11], dy=-1)]
    charge = [idle4[0], p(charge_cell), p(charge_cell, dy=-1), p(charge_cell), p(charge_cell, dy=-1), p(charge_cell)]

    # cmb: 0..1 L-punch, 2..3 R-punch, 4..5 palm finisher, 6..7 KI cast, 8..9 50KI beam, 10..11 100KI domain/judgment
    c1 = [p(cmb[0]), p(cmb[0], dx=2), p(cmb[1], dx=5), p(cmb[0], dx=2), idle4[0]]
    c2 = [p(cmb[2]), p(cmb[2], dx=2), p(cmb[3], dx=5), p(cmb[2], dx=2), idle4[0]]
    c3 = [p(cmb[4]), p(cmb[4], dx=2), p(cmb[5], dx=6), p(cmb[4], dx=2), idle4[0]]

    beam = [p(cmb[8]), p(cmb[8], dx=1), p(cmb[9], dx=3), p(cmb[9], dx=2)]
    domain = [p(cmb[10]), p(cmb[10], dy=-1), p(cmb[11], dx=3), p(cmb[11], dx=1)]
    ki_launch = [idle4[0], p(cmb[6]), p(cmb[6], dx=1), p(cmb[7], dx=3), p(cmb[7], dx=4), p(cmb[7], dx=2), p(cmb[6]), idle4[1], idle4[0]]

    grouped: dict[str, tuple[Image.Image, tuple[int, int]]] = {}
    put_seq(grouped, "idle", idle8)
    put_seq(grouped, "walk", walk18)
    put_seq(grouped, "stepin", stepin)
    put_seq(grouped, "rush", rush)
    put_seq(grouped, "brake", brake)
    put_seq(grouped, "turn", turn)
    put_seq(grouped, "dash", dash)
    put_seq(grouped, "jump", jump)
    put_seq(grouped, "fall", fall)
    put_seq(grouped, "land", land)
    put_seq(grouped, "defend", defend)
    put_seq(grouped, "parry", parry)
    put_seq(grouped, "hit", hit)
    put_seq(grouped, "knockdown", knockdown)
    put_seq(grouped, "ko", ko)
    put_seq(grouped, "getup", getup)
    put_seq(grouped, "victory", victory)
    put_seq(grouped, "charge", charge)
    put_seq(grouped, "punch", [idle4[0], *c1])
    put_seq(grouped, "kick", [idle4[0], *c2])
    put_seq(grouped, "special", [idle4[0], beam[0], beam[1], beam[2], beam[3], idle4[0]])
    put_seq(grouped, "launch", ki_launch)
    put_seq(grouped, "beam", beam)
    put_seq(grouped, "domain", domain)
    if transform_seq:
        put_seq(grouped, "transform", transform_seq)
    for j, seq in enumerate([c1, c2, c3], 1):
        for i, item in enumerate(seq, 1):
            grouped[f"combo-{j}-{i}"] = item
    grouped.update(stride_items)

    walk_contacts = compute_walk_contacts([im for im, _ in walk18])
    return grouped, walk_contacts, contact_gait


def draw_checkerboard(w: int, h: int, tile: int = 16) -> Image.Image:
    bg = Image.new("RGBA", (w, h), (22, 27, 40, 255))
    d = ImageDraw.Draw(bg)
    for y in range(0, h, tile):
        for x in range(0, w, tile):
            if ((x // tile) + (y // tile)) % 2 == 1:
                d.rectangle([x, y, x + tile - 1, y + tile - 1], fill=(32, 39, 56, 255))
    return bg


def make_body_review_sheet(base_g: dict, god_g: dict, out_path: Path) -> None:
    keys_base = [
        ("Base Idle", base_g["idle-0"][0]),
        ("Walk 0", base_g["walk-0"][0]),
        ("Walk 6", base_g["walk-6"][0]),
        ("Dash", base_g["dash-0"][0]),
        ("Jump", base_g["jump-2"][0]),
        ("Punch L", base_g["combo-1-3"][0]),
        ("Punch R", base_g["combo-2-3"][0]),
        ("Palm", base_g["combo-3-3"][0]),
        ("Defend", base_g["defend-2"][0]),
        ("KI", base_g["launch-4"][0]),
        ("50KI Beam", base_g["beam-2"][0]),
        ("100KI Seal", base_g["domain-2"][0]),
        ("Victory", base_g["victory-0"][0]),
    ]
    keys_god = [
        ("God Idle", god_g["idle-0"][0]),
        ("Walk 0", god_g["walk-0"][0]),
        ("Walk 6", god_g["walk-6"][0]),
        ("Dash", god_g["dash-0"][0]),
        ("Jump", god_g["jump-2"][0]),
        ("Palm L", god_g["combo-1-3"][0]),
        ("Palm R", god_g["combo-2-3"][0]),
        ("Finish", god_g["combo-3-3"][0]),
        ("Defend", god_g["defend-2"][0]),
        ("KI", god_g["launch-4"][0]),
        ("50KI Beam", god_g["beam-2"][0]),
        ("100KI Dec", god_g["domain-2"][0]),
        ("Victory", god_g["victory-0"][0]),
    ]
    tr_row = [(f"Tr-{i}", base_g[f"transform-{i}"][0]) for i in range(6)] + [
        ("CHG Base", base_g["charge-1"][0]),
        ("CHG God", god_g["charge-1"][0]),
    ]
    # Add Doom vs Ghost Rider scale comparison using real packed frame!
    gr_path = MOTION_OUT / "ghostrider.png"
    gr_json = MOTION_OUT / "ghostrider.json"
    if gr_path.exists() and gr_json.exists():
        meta = json.loads(gr_json.read_text())
        fr = meta["frames"]["idle-0"]
        f, s = fr["frame"], fr["spriteSourceSize"]
        crop = Image.open(gr_path).convert("RGBA").crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"]))
        gr_cv = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        gr_cv.paste(crop, (s["x"], s["y"]), crop)
        tr_row.append(("GR Ref", gr_cv))

    cols = 13
    cw, ch = 132, 108
    pad, hdr, lbl = 10, 42, 18
    sheet = Image.new("RGBA", (cols * cw + (cols + 1) * pad, hdr + 3 * (ch + lbl + pad) + pad), (12, 16, 26, 255))
    d = ImageDraw.Draw(sheet)
    d.text((pad, 12), "UTLW V7.42 — Doctor Doom & God Emperor Doom Body Atlas QA (Green line = ground, Cyan line = 68px target body height)", fill=(253, 230, 138, 255))

    rows = [keys_base, keys_god, tr_row]
    for r_idx, items in enumerate(rows):
        y = hdr + r_idx * (ch + lbl + pad)
        for c_idx, (label, im) in enumerate(items):
            x = pad + c_idx * (cw + pad)
            d.text((x + 2, y + 2), label, fill=(226, 232, 240, 255))
            cell_bg = draw_checkerboard(cw, ch, 12)
            scaled = im.resize((cw, round(H * (cw / W))), NEAREST)
            off_y = ch - scaled.height + 2
            cell_bg.alpha_composite(scaled, (0, off_y))
            cd = ImageDraw.Draw(cell_bg)
            gy = off_y + round(GROUND_Y * (cw / W))
            hy = gy - round(TARGET_BODY_HEIGHT * (cw / W))
            cd.line([(0, gy), (cw, gy)], fill=(34, 197, 94, 180), width=1)
            cd.line([(0, hy), (cw, hy)], fill=(56, 189, 248, 120), width=1)
            sheet.paste(cell_bg, (x, y + lbl))
    sheet.convert("RGB").save(out_path, optimize=True)
    print(f"Saved body review sheet: {out_path}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Pack Doctor Doom V7.42 VFX and body sprites.")
    parser.add_argument("--vfx-only", action="store_true", help="Pack only VFX sheets.")
    args = parser.parse_args()

    DOCS.mkdir(parents=True, exist_ok=True)
    vfx_outputs = pack_vfx_sheets()

    missing = [name for name in BODY_SHEETS.values() if not (RAW / name).exists()]
    manifest: dict = {
        "version": "7.42",
        "vfx": {k: str(v.relative_to(ROOT)) for k, v in vfx_outputs.items()},
        "shieldCells": {
            "open0": 0, "open1": 1, "open2": 2, "loopA": 3,
            "loopB": 4, "impact": 5, "parry": 6, "shatter": 7,
        },
        "powerCells": {
            "arcaneOrb": 0, "arcaneImpact": 1, "runicRing": 2, "beamCore": 3,
            "groundSeal": 4, "portalOpen": 5, "portalFull": 6, "cosmicColumn": 7,
        },
        "pendingBodySheets": missing,
    }

    if not args.vfx_only and not missing:
        base_loc = load_cells(RAW / BODY_SHEETS["base_loc"], 4, 3, keep_small_fx=False)
        base_cmb = load_cells(RAW / BODY_SHEETS["base_cmb"], 4, 3, keep_small_fx=True)
        base_aux = load_cells(RAW / BODY_SHEETS["base_aux"], 4, 3, keep_small_fx=False)
        god_loc = load_cells(RAW / BODY_SHEETS["god_loc"], 4, 3, keep_small_fx=False)
        god_cmb = load_cells(RAW / BODY_SHEETS["god_cmb"], 4, 3, keep_small_fx=True)
        god_aux = load_cells(RAW / BODY_SHEETS["god_aux"], 4, 3, keep_small_fx=False)
        tr_chg = load_cells(RAW / BODY_SHEETS["tr_chg"], 4, 2, keep_small_fx=True)

        # Remove ONLY the baked-in horizontal beam jet past the outstretched palm in 50 KI cast (cmb[9])
        base_cmb[9] = strip_baked_beam_jet(base_cmb[9])
        god_cmb[9] = strip_baked_beam_jet(god_cmb[9])

        # Clean subtle JPEG pink bleed on God Emperor floating cast rings (cells 10 & 11)
        god_cmb[10] = shift_pink_rings_to_pale_gold(god_cmb[10])
        god_cmb[11] = shift_pink_rings_to_pale_gold(god_cmb[11])
        # Strip faint soft aura halo on transform-4 so it reads crisp in pixel art
        tr_chg[4] = strip_soft_white_glow(tr_chg[4])

        # Compute consistent scale from idle-0 body height -> TARGET_BODY_HEIGHT (68px like Ghost Rider/Goku/Batman)
        _hx, head_y, foot_y = measure_body(base_loc[0])
        base_scale = TARGET_BODY_HEIGHT / max(1, (foot_y - head_y))
        _ghx, ghead_y, gfoot_y = measure_body(god_loc[0])
        god_scale = TARGET_BODY_HEIGHT / max(1, (gfoot_y - ghead_y))

        transform_seq = [place(tr_chg[i], base_scale) for i in range(6)]
        base_g, base_walk, base_gait = build_form(base_loc, base_cmb, base_aux, tr_chg[6], base_scale, transform_seq)
        god_g, god_walk, god_gait = build_form(god_loc, god_cmb, god_aux, tr_chg[7], god_scale, None)

        roster_keys = [
            "idle-0", "walk-0", "walk-6", "dash-0", "jump-2", "defend-2",
            "combo-1-3", "combo-2-3", "combo-3-3", "beam-2", "domain-2", "victory-0",
        ]
        base_info = shelf_pack("doom", base_g, base_walk, base_gait, roster_keys)
        god_info = shelf_pack("doom_ssj", god_g, god_walk, god_gait, roster_keys)
        manifest["forms"] = {"doom": base_info, "doom_ssj": god_info}
        print("Packed doom:", json.dumps(base_info))
        print("Packed doom_ssj:", json.dumps(god_info))

        ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
        make_body_review_sheet(base_g, god_g, ARTIFACT_DIR / "doom_review_sheet.png")
    elif missing:
        print(f"Body atlas packing skipped — waiting for {len(missing)} sheets: {', '.join(missing)}")

    (DOCS / "frame-map.json").write_text(json.dumps(manifest, indent=2) + "\n")


if __name__ == "__main__":
    main()
