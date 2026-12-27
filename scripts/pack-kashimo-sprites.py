"""Pack Hajime Kashimo (Base & Mythical Beast Amber) pixel-art spritesheets,
anatomical crossing-walk stride cels (no row shearing), combat rush/brake clips,
and separate Lightning & Amber VFX atlases for UTLW.

Usage (from repo root):
    python3 scripts/pack-kashimo-sprites.py
"""
from __future__ import annotations

import json
import math
from collections import deque
from pathlib import Path
from statistics import median
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "docs" / "art" / "kashimo" / "raw"
DOCS = ROOT / "docs" / "art" / "kashimo"
ROSTER_OUT = ROOT / "game" / "assets" / "roster"
MOTION_OUT = ROOT / "game" / "assets" / "fighter-motion"
POWERS_OUT = ROOT / "game" / "assets" / "powers"

W, H = 192, 128
NEAREST = Image.Resampling.NEAREST
GROUND_Y = 126
CENTER_X = 96
TARGET_BODY_HEIGHT = 68  # Proportional to Goku (64), Tanjiro (68), DIO (66), Gojo (~66)


def is_magenta_key(r: int, g: int, b: int, strict: bool = False) -> bool:
    if strict:
        # Protects purple zigzag eye marks & cool cyan hair completely.
        return r >= 185 and b >= 175 and g <= 95 and (r - g) >= 105 and (b - g) >= 95
    return r >= 150 and b >= 140 and g <= 135 and (r - g) >= 55 and (b - g) >= 45


def is_green_key(r: int, g: int, b: int, strict: bool = False) -> bool:
    # Careful: Kashimo Amber has mint-cyan hair & glowing cyan plasma (high G AND high B).
    # Requiring (g - b) >= 50 broad / >= 80 strict protects every single mint/cyan pixel!
    if strict:
        return g >= 170 and r <= 115 and b <= 115 and (g - r) >= 80 and (g - b) >= 80
    return g >= 130 and (g - r) >= 50 and (g - b) >= 50


def remove_background(
    im: Image.Image,
    mode: str = "magenta",
    remove_interior: bool = True,
    keep_small_fx: bool = False,
) -> Image.Image:
    """Remove solid chroma background via exterior BFS + strict interior pass + cyan-safe defringe."""
    rgba = im.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    key_fn = is_magenta_key if mode == "magenta" else is_green_key

    visited = bytearray(w * h)
    bg = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()

    def push(x: int, y: int) -> None:
        idx = y * w + x
        if visited[idx]:
            return
        r, g, b, a = px[x, y]
        if a < 16 or key_fn(r, g, b, False):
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

    if remove_interior:
        for y in range(h):
            row = y * w
            for x in range(w):
                if bg[row + x]:
                    continue
                r, g, b, a = px[x, y]
                if a < 16 or key_fn(r, g, b, True):
                    bg[row + x] = 1

    # Single-pixel JPEG chroma-halo cleanup bordering removed bg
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
            if mode == "magenta":
                if r >= 130 and b >= 120 and g <= 110 and (min(r, b) - g) >= 35:
                    halo[idx] = 1
            else:
                if g >= 120 and (g - r) >= 38 and (g - b) >= 38:
                    halo[idx] = 1
    for i in range(w * h):
        if halo[i]:
            bg[i] = 1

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
            if adj:
                if mode == "magenta":
                    if r > g + 18 and b > g + 16 and r > 60:
                        m = min(r, b)
                        spill = max(0, m - max(g, 24))
                        if abs(r - b) < 40:
                            r = max(0, int(r - spill * 0.72))
                            b = max(0, int(b - spill * 0.72))
                        else:
                            b = max(0, int(min(b, g + 22)))
                else:
                    # Only neutralize green-tinted JPEG fringe; NEVER dull mint/cyan hair or plasma!
                    if g > b + 28 and g > r + 24:
                        g = max(0, int(min(g, max(b, r) + 12)))
            px[x, y] = (r, g, b, 255)

    # Remove tiny JPEG specks (< 18 px) unless VFX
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
                if len(comp) < 18:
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
    if bbox is None:
        raise ValueError("Empty sprite cell encountered!")
    return im.crop(bbox)


def measure_body_torso_and_height(im: Image.Image) -> tuple[int, int, int]:
    """Estimate (hip_x, head_top_y, foot_bottom_y) ignoring thin staff tips above hair."""
    w, h = im.size
    px = im.load()
    row_counts = [sum(1 for x in range(w) if px[x, y][3] > 0) for y in range(h)]
    min_body_row_w = max(6, int(w * 0.08))
    head_y = next((y for y, c in enumerate(row_counts) if c >= min_body_row_w), 0)
    foot_y = next((y for y in range(h - 1, -1, -1) if row_counts[y] >= 2), h - 1)
    body_h = max(1, foot_y - head_y)
    y0 = max(0, head_y + int(body_h * 0.50))
    y1 = min(h, head_y + int(body_h * 0.72))
    centers = []
    for y in range(y0, y1):
        xs = [x for x in range(w) if px[x, y][3] > 0]
        if xs:
            centers.append(xs[len(xs) // 2])
    hip_x = round(median(centers)) if centers else w // 2
    return hip_x, head_y, foot_y


def detect_weapon_socket(im: Image.Image) -> tuple[int, int]:
    """Find forward staff/claw socket coordinate inside a 192x128 frame."""
    w, h = im.size
    px = im.load()
    pts = []
    for y in range(12, h - 8):
        xs = [x for x in range(w) if px[x, y][3] > 0]
        if xs:
            pts.append((xs[-1], y))
    if not pts:
        return (126, 82)
    pts.sort(key=lambda p: p[0], reverse=True)
    top = pts[:8]
    sx = round(median(p[0] for p in top))
    sy = round(median(p[1] for p in top))
    return (max(1, min(W - 2, sx)), max(1, min(H - 2, sy)))


def load_sheet_cells(path: Path, cols: int = 4, rows: int = 3, mode: str = "magenta", keep_small_fx: bool = False) -> list[Image.Image]:
    raw = Image.open(path)
    clean = remove_background(raw, mode=mode, remove_interior=True, keep_small_fx=keep_small_fx)
    return [crop_tight(c) for c in segment_grid(clean, cols, rows)]


def normalize_character_sheet(
    path: Path,
    ref_indices: list[int],
    mode: str,
    target_h: int = TARGET_BODY_HEIGHT,
    cols: int = 4,
    rows: int = 3,
) -> list[Image.Image]:
    cells = load_sheet_cells(path, cols, rows, mode=mode, keep_small_fx=False)
    ref_heights = []
    for idx in ref_indices:
        _, hy, fy = measure_body_torso_and_height(cells[idx])
        ref_heights.append(fy - hy + 1)
    scale = target_h / median(ref_heights)
    return [im.resize((max(1, round(im.width * scale)), max(1, round(im.height * scale))), NEAREST) for im in cells]


def place_in_frame(
    im: Image.Image,
    dx: int = 0,
    dy: int = 0,
    airborne: int = 0,
    center_mode: str = "hip",
) -> tuple[Image.Image, tuple[int, int]]:
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    hip_x, _, foot_y = measure_body_torso_and_height(im)
    if center_mode == "bbox":
        x = CENTER_X - im.width // 2 + dx
    elif center_mode == "mid":
        x = CENTER_X - (hip_x + im.width // 2) // 2 + dx
    else:
        x = CENTER_X - hip_x + dx

    if airborne > 0:
        y = GROUND_Y - im.height - airborne + dy
    else:
        y = GROUND_Y - foot_y + dy

    x = max(2, min(W - 2 - im.width, x))
    y = max(2, min(H - 1 - im.height, y))
    canvas.paste(im, (x, y), im)
    socket = detect_weapon_socket(canvas)
    return canvas, socket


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


def build_direct_crossing_stride(walk8: list[tuple[Image.Image, tuple[int, int]]], step: float = 24.0):
    """Build 48 clean stride cels directly from 8 biomechanical walk poses
    (Contact -> Down -> Pass/CROSS -> Reach for R and L) with ZERO row shearing!
    """
    # Map each 24-cel half-stride smoothly across the 4 poses:
    # Contact(0..5) -> Down(6..11) -> Pass/CROSS(12..17) -> Reach(18..23)
    half_map = [0] * 6 + [1] * 6 + [2] * 6 + [3] * 6
    stride_items: dict[str, tuple[Image.Image, tuple[int, int]]] = {}
    contacts: list[list[float]] = []

    for i in range(48):
        half = 0 if i < 24 else 1
        local_i = i % 24
        pose_idx = half * 4 + half_map[local_i]
        stride_items[f"stride-{i}"] = walk8[pose_idx]
        # Linear contact sweep matching AlternatingGait.sampleAlternatingGait exactly (< 1 px origin correction)
        t = (local_i + 0.5) / 24.0
        support_x = round(CENTER_X + step * (0.5 - t), 2)
        contacts.append([support_x, GROUND_Y])

    contact_gait = {
        "step": step,
        "center": CENTER_X,
        "wheeled": False,
        "maxOriginCorrection": 3,
        "contacts": contacts,
    }
    return stride_items, contact_gait


def shelf_pack_atlas(
    key: str,
    grouped: dict[str, tuple[Image.Image, tuple[int, int]]],
    walk_contacts: list[list[float]],
    contact_gait: dict,
    roster_keys: list[str],
    roster_out: Path,
    motion_out: Path,
) -> dict:
    # Use 1280px wide so 125+ frames (including 48 stride + rush/stepin/brake) pack well under 2048x2048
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
        raise ValueError(f"{key}: atlas height {atlas_h} exceeds 2048px limit!")
    sheet = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    for cropped, pos in placements:
        sheet.alpha_composite(cropped, pos)
    sheet.save(motion_out / f"{key}.png", optimize=True)

    atlas_json = {
        "frames": frames_meta,
        "meta": {"image": f"{key}.png", "size": {"w": atlas_w, "h": atlas_h}},
        "motions": {
            "punch": sockets.get("punch-3", [128, 82]),
            "windup": sockets.get("launch-2", [100, 82]),
            "special": sockets.get("launch-5", [132, 82]),
            "frames": sockets,
        },
        "walk": walk_contacts,
        "smoothWalk": True,
        "contactGait": contact_gait,
    }
    (motion_out / f"{key}.json").write_text(json.dumps(atlas_json, separators=(",", ":")) + "\n")

    roster = Image.new("RGBA", (W * 12, H), (0, 0, 0, 0))
    for i, rk in enumerate(roster_keys):
        roster.alpha_composite(grouped[rk][0], (i * W, 0))
    roster.save(roster_out / f"{key}-v1.png", optimize=True)
    return {
        "atlas": f"game/assets/fighter-motion/{key}.png",
        "size": [atlas_w, atlas_h],
        "frameCount": len(frames_meta),
        "roster": f"game/assets/roster/{key}-v1.png",
        "rosterFrames": roster_keys,
        "frames": [f for f in frames_meta.keys() if not f.startswith("stride-")],
        "strideCount": 48,
    }


def pack_vfx_sheet(raw_path: Path, out_path: Path, mode: str = "green", cell_w: int = 192, cell_h: int = 128) -> list[Image.Image]:
    cells = load_sheet_cells(raw_path, 4, 3, mode=mode, keep_small_fx=True)
    out = Image.new("RGBA", (cell_w * 4, cell_h * 3), (0, 0, 0, 0))
    packed = []
    for i, im in enumerate(cells):
        scale = min((cell_w - 8) / im.width, (cell_h - 8) / im.height)
        nw = max(1, round(im.width * scale))
        nh = max(1, round(im.height * scale))
        resized = im.resize((nw, nh), NEAREST)
        canvas = Image.new("RGBA", (cell_w, cell_h), (0, 0, 0, 0))
        canvas.paste(resized, ((cell_w - nw) // 2, (cell_h - nh) // 2), resized)
        out.paste(canvas, ((i % 4) * cell_w, (i // 4) * cell_h), canvas)
        packed.append(canvas)
    out.save(out_path, optimize=True)
    return packed


def make_contact_sheet(
    title: str,
    rows_spec: list[tuple[str, list[tuple[str, Image.Image]]]],
    out_path: Path,
    bg_color: tuple[int, int, int, int] = (22, 29, 44, 255),
) -> None:
    max_cols = max(len(items) for _, items in rows_spec)
    pad_x, pad_y = 8, 22
    left_label = 120
    sheet_w = left_label + max_cols * (W + pad_x) + 16
    sheet_h = 34 + len(rows_spec) * (H + pad_y) + 16
    sheet = Image.new("RGBA", (sheet_w, sheet_h), bg_color)
    draw = ImageDraw.Draw(sheet)
    draw.text((12, 10), title, fill=(248, 250, 252, 255))

    y = 34
    for row_label, items in rows_spec:
        draw.text((10, y + H // 2 - 6), row_label, fill=(148, 163, 184, 255))
        x = left_label
        for label, im in items:
            for cy in range(0, H, 16):
                for cx in range(0, W, 16):
                    c = (32, 41, 59, 255) if ((cx // 16 + cy // 16) % 2 == 0) else (44, 56, 79, 255)
                    draw.rectangle((x + cx, y + cy, x + cx + 15, y + cy + 15), fill=c)
            draw.line((x, y + GROUND_Y, x + W - 1, y + GROUND_Y), fill=(56, 189, 248, 120))
            sheet.alpha_composite(im, (x, y))
            draw.text((x + 4, y + H + 3), label, fill=(203, 213, 225, 255))
            x += W + pad_x
        y += H + pad_y
    sheet.save(out_path, optimize=True)


def make_transparent_preview() -> None:
    raw = Image.open(RAW / "preview.jpg")
    clean = remove_background(raw, mode="magenta", remove_interior=True, keep_small_fx=False)
    bbox = clean.getbbox()
    if bbox:
        l, t, r, b = bbox
        clean = clean.crop((max(0, l - 24), max(0, t - 24), min(clean.width, r + 24), min(clean.height, b + 24)))
    clean.save(DOCS / "preview-transparent.png", optimize=True)


def make_roster_comparison(base_idle: Image.Image, amber_idle: Image.Image) -> None:
    names = ["Goku", "Gojo", "Tanjiro", "Thukuna", "Kashimo Base", "Kashimo Amber"]
    imgs = [
        Image.open(ROSTER_OUT / "goku-v1.png").crop((0, 0, W, H)),
        Image.open(ROSTER_OUT / "gojo-v1.png").crop((0, 0, W, H)),
        Image.open(ROSTER_OUT / "tanjiro-v1.png").crop((0, 0, W, H)),
        Image.open(ROSTER_OUT / "thukuna-v1.png").crop((0, 0, W, H)),
        base_idle,
        amber_idle,
    ]
    scale = 2
    cw, ch = W * scale, H * scale
    out = Image.new("RGBA", (cw * 3 + 32, ch * 2 + 80), (15, 23, 42, 255))
    draw = ImageDraw.Draw(out)
    draw.text((16, 10), "UTLW Scale Comparison (2x Nearest Neighbor) — Baseline y=126", fill=(255, 255, 255, 255))
    for i, (name, im) in enumerate(zip(names, imgs)):
        gx = 16 + (i % 3) * cw
        gy = 38 + (i // 3) * (ch + 20)
        draw.line((gx, gy + GROUND_Y * scale, gx + cw - 1, gy + GROUND_Y * scale), fill=(56, 189, 248, 160))
        scaled = im.resize((cw, ch), NEAREST)
        out.alpha_composite(scaled, (gx, gy))
        _, hy, fy = measure_body_torso_and_height(im)
        draw.text((gx + 12, gy + ch - 18), f"{name} (body ~{fy - hy + 1}px)", fill=(250, 204, 21, 255))
    out.save(DOCS / "review_roster_compare.png", optimize=True)


def main() -> None:
    DOCS.mkdir(parents=True, exist_ok=True)
    ROSTER_OUT.mkdir(parents=True, exist_ok=True)
    MOTION_OUT.mkdir(parents=True, exist_ok=True)
    POWERS_OUT.mkdir(parents=True, exist_ok=True)

    print("1/5 Generating transparent preview...")
    make_transparent_preview()

    print("2/5 Extracting and normalizing Kashimo Base & Amber sheets...")
    # Base (magenta #FF00FF)
    b_loc = normalize_character_sheet(RAW / "base_locomotion_idle.jpg", ref_indices=[0, 1, 2, 3], mode="magenta")
    b_aux = normalize_character_sheet(RAW / "base_rush_aux.jpg", ref_indices=[0, 7, 8, 11], mode="magenta")
    b_cmb = normalize_character_sheet(RAW / "base_combat_combos.jpg", ref_indices=[0, 1, 8, 9], mode="magenta")
    b_spc = normalize_character_sheet(RAW / "base_specials_transform.jpg", ref_indices=[3, 4, 7, 8], mode="magenta")

    # Amber (green #00FF00 protecting violet/cyan plasma)
    a_loc = normalize_character_sheet(RAW / "amber_locomotion_idle.jpg", ref_indices=[0, 1, 2, 3], mode="green")
    a_aux = normalize_character_sheet(RAW / "amber_rush_aux.jpg", ref_indices=[0, 7, 8, 11], mode="green")
    a_cmb = normalize_character_sheet(RAW / "amber_combat_specials.jpg", ref_indices=[0, 4, 6, 8], mode="green")

    def put_seq(target: dict, prefix: str, seq: list):
        for i, item in enumerate(seq):
            target[f"{prefix}-{i}"] = item

    # --- BASE FORM (`kashimo`) ---
    b_idle_src = [place_in_frame(b_loc[0]), place_in_frame(b_loc[1]), place_in_frame(b_loc[2]), place_in_frame(b_loc[3])]
    # 10 organic idle cels (idle-0 !== idle-3 guaranteed!)
    b_idle10 = [
        b_idle_src[0], b_idle_src[1], b_idle_src[3], b_idle_src[1],
        b_idle_src[0], b_idle_src[1], b_idle_src[2], b_idle_src[2],
        b_idle_src[3], b_idle_src[1],
    ]
    # 8 biomechanical walk phases with real crossing poses at index 2 (b_loc[6]) & index 6 (b_loc[10])
    b_walk8 = [place_in_frame(b_loc[i]) for i in range(4, 12)]
    walk_order_18 = [0, 0, 1, 1, 2, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 6, 7, 7]
    b_walk18 = [b_walk8[i] for i in walk_order_18]
    b_stride_items, b_contact_gait = build_direct_crossing_stride(b_walk8, step=24.0)

    # Power Warriors / Z Legends combat locomotion clips
    b_stepin = [place_in_frame(b_aux[0], dx=2), place_in_frame(b_aux[1], dx=4)]
    b_rush = [
        place_in_frame(b_aux[1], dx=4),
        place_in_frame(b_aux[2], dx=4, airborne=2),
        place_in_frame(b_aux[3], dx=4),
        place_in_frame(b_aux[4], dx=4),
        place_in_frame(b_aux[5], dx=4, airborne=2),
        place_in_frame(b_aux[6], dx=4),
    ]
    b_brake = [place_in_frame(b_aux[7], dx=-1), b_idle_src[0]]
    b_dash = [b_rush[0], b_rush[1], b_rush[3], b_rush[5]]
    b_turn = [place_in_frame(b_aux[8]), b_idle_src[0]]
    b_jump = [place_in_frame(b_aux[0]), place_in_frame(b_aux[9], airborne=12), place_in_frame(b_aux[9], airborne=16), place_in_frame(b_aux[10], airborne=10)]
    b_fall = [place_in_frame(b_aux[10], airborne=10), place_in_frame(b_aux[10], airborne=4), place_in_frame(b_aux[0])]
    b_land = [place_in_frame(b_aux[0]), b_idle_src[1], b_idle_src[0]]
    b_defend = [b_idle_src[0], place_in_frame(b_aux[11]), place_in_frame(b_aux[11], dx=-2), place_in_frame(b_aux[11])]
    b_parry = [place_in_frame(b_aux[11]), place_in_frame(b_cmb[8], dx=2)]
    b_charge = [b_idle_src[0], place_in_frame(b_cmb[9]), place_in_frame(b_cmb[9], dy=-1), place_in_frame(b_cmb[9]), place_in_frame(b_cmb[9], dy=-1), place_in_frame(b_cmb[9])]
    b_hit = [place_in_frame(b_cmb[10], dx=-4), place_in_frame(b_cmb[10], dx=-2), b_idle_src[1]]
    b_knock = [place_in_frame(b_cmb[10], dx=-4), place_in_frame(b_cmb[11], dx=-2), place_in_frame(b_cmb[11])]
    b_getup = [place_in_frame(b_cmb[11]), place_in_frame(b_aux[0]), b_idle_src[0]]

    # 5 distinct frames per combo: [windup, mid, impact, follow-through, settle]
    b_c1 = [place_in_frame(b_cmb[0]), place_in_frame(b_cmb[1], dx=2), place_in_frame(b_cmb[2], dx=5), place_in_frame(b_spc[0], dx=4), b_idle_src[3]]
    b_c2 = [place_in_frame(b_cmb[3]), place_in_frame(b_cmb[4], dx=2), place_in_frame(b_cmb[5], dx=4, airborne=4), place_in_frame(b_spc[1], dx=3), b_idle_src[0]]
    b_c3 = [place_in_frame(b_cmb[6]), place_in_frame(b_spc[2], dx=3, airborne=5), place_in_frame(b_cmb[7], dx=6), place_in_frame(b_spc[0], dx=4), b_idle_src[3]]

    # Specials Base
    b_discharge = [place_in_frame(b_spc[4]), place_in_frame(b_spc[4], dx=2), place_in_frame(b_spc[5], dx=5), place_in_frame(b_spc[5], dx=6), b_idle_src[0]]
    b_nyoistorm = [place_in_frame(b_cmb[6]), place_in_frame(b_spc[6], dx=5), place_in_frame(b_spc[7], dx=2), place_in_frame(b_spc[7], dx=3, dy=-1), place_in_frame(b_spc[5], dx=4), b_idle_src[0]]
    b_transform = [
        place_in_frame(b_spc[8]),  # 0: focus low
        place_in_frame(b_spc[9]),  # 1: drop staff, flex fists
        place_in_frame(b_spc[10]), # 2: roar burst
        place_in_frame(b_spc[11]), # 3: feral amber transition
        place_in_frame(a_loc[2]),  # 4: Mythical Beast Amber pulse
        place_in_frame(a_loc[0]),  # 5: Amber guard settled
    ]

    base_grouped: dict[str, tuple[Image.Image, tuple[int, int]]] = {}
    put_seq(base_grouped, "idle", b_idle10)
    put_seq(base_grouped, "walk", b_walk18)
    put_seq(base_grouped, "stepin", b_stepin)
    put_seq(base_grouped, "rush", b_rush)
    put_seq(base_grouped, "brake", b_brake)
    put_seq(base_grouped, "dash", b_dash)
    put_seq(base_grouped, "turn", b_turn)
    put_seq(base_grouped, "jump", b_jump)
    put_seq(base_grouped, "fall", b_fall)
    put_seq(base_grouped, "land", b_land)
    put_seq(base_grouped, "defend", b_defend)
    put_seq(base_grouped, "parry", b_parry)
    put_seq(base_grouped, "charge", b_charge)
    put_seq(base_grouped, "hit", b_hit)
    put_seq(base_grouped, "knockdown", b_knock)
    put_seq(base_grouped, "getup", b_getup)
    put_seq(base_grouped, "punch", [b_idle_src[0], *b_c1])
    put_seq(base_grouped, "kick", [b_idle_src[0], *b_c2])
    put_seq(base_grouped, "special", [b_idle_src[0], b_spc[4] if False else place_in_frame(b_spc[4]), place_in_frame(b_spc[4], dx=2), place_in_frame(b_spc[5], dx=6), place_in_frame(b_spc[3], dx=3), b_idle_src[0]])
    put_seq(base_grouped, "launch", [
        b_idle_src[0], place_in_frame(b_cmb[0]), place_in_frame(b_spc[4]),
        place_in_frame(b_spc[3], dx=3), place_in_frame(b_spc[5], dx=5), place_in_frame(b_spc[3], dx=4),
        place_in_frame(b_spc[0], dx=2), b_idle_src[3], b_idle_src[0],
    ])
    for j, seq in enumerate([b_c1, b_c2, b_c3], 1):
        for i, item in enumerate(seq, 1):
            base_grouped[f"combo-{j}-{i}"] = item
    put_seq(base_grouped, "discharge", b_discharge)
    put_seq(base_grouped, "nyoistorm", b_nyoistorm)
    put_seq(base_grouped, "transform", b_transform)
    base_grouped.update(b_stride_items)

    # --- TRANSFORMED FORM (`kashimo_ssj` — Mythical Beast Amber) ---
    a_idle_src = [place_in_frame(a_loc[0]), place_in_frame(a_loc[1]), place_in_frame(a_loc[2]), place_in_frame(a_loc[3])]
    a_idle10 = [
        a_idle_src[0], a_idle_src[1], a_idle_src[3], a_idle_src[1],
        a_idle_src[0], a_idle_src[2], a_idle_src[2], a_idle_src[1],
        a_idle_src[3], a_idle_src[0],
    ]
    a_walk8 = [place_in_frame(a_loc[i]) for i in range(4, 12)]
    a_walk18 = [a_walk8[i] for i in walk_order_18]
    a_stride_items, a_contact_gait = build_direct_crossing_stride(a_walk8, step=24.0)

    a_stepin = [place_in_frame(a_aux[0], dx=2), place_in_frame(a_aux[1], dx=5)]
    a_rush = [
        place_in_frame(a_aux[1], dx=5),
        place_in_frame(a_aux[2], dx=6, airborne=3),
        place_in_frame(a_aux[3], dx=5),
        place_in_frame(a_aux[4], dx=4),
        place_in_frame(a_aux[5], dx=5, airborne=2),
        place_in_frame(a_aux[6], dx=7, airborne=2),
    ]
    a_brake = [place_in_frame(a_aux[7], dx=-1), a_idle_src[0]]
    a_dash = [a_rush[0], a_rush[1], a_rush[4], a_rush[5]]
    a_turn = [place_in_frame(a_aux[8]), a_idle_src[0]]
    a_jump = [place_in_frame(a_aux[0]), place_in_frame(a_aux[9], airborne=14), place_in_frame(a_aux[9], airborne=18), place_in_frame(a_aux[10], airborne=11)]
    a_fall = [place_in_frame(a_aux[10], airborne=10), place_in_frame(a_aux[10], airborne=4), place_in_frame(a_aux[0])]
    a_land = [place_in_frame(a_aux[0]), a_idle_src[3], a_idle_src[0]]
    a_defend = [a_idle_src[0], place_in_frame(a_aux[11]), place_in_frame(a_aux[11], dx=-2), place_in_frame(a_aux[11])]
    a_parry = [place_in_frame(a_aux[11]), place_in_frame(a_cmb[4], dx=3)]
    a_charge = [a_idle_src[0], a_idle_src[2], place_in_frame(a_loc[2], dy=-1), a_idle_src[2], place_in_frame(a_loc[2], dy=-1), a_idle_src[2]]
    a_hit = [place_in_frame(a_cmb[10], dx=-4), place_in_frame(a_cmb[10], dx=-2), a_idle_src[3]]
    a_knock = [place_in_frame(a_cmb[10], dx=-4), place_in_frame(a_cmb[11], dx=-2), place_in_frame(a_cmb[11])]
    a_getup = [place_in_frame(a_cmb[11]), place_in_frame(a_aux[0]), a_idle_src[0]]

    a_c1 = [place_in_frame(a_cmb[0]), place_in_frame(a_cmb[4], dx=3), place_in_frame(a_cmb[1], dx=6), place_in_frame(a_cmb[4], dx=4), a_idle_src[0]]
    a_c2 = [place_in_frame(a_cmb[2]), place_in_frame(a_cmb[5], dx=3), place_in_frame(a_cmb[3], dx=5, airborne=6), place_in_frame(a_cmb[5], dx=2), a_idle_src[0]]
    a_c3 = [place_in_frame(a_cmb[6]), place_in_frame(a_cmb[6], dx=2), place_in_frame(a_cmb[7], dx=6), place_in_frame(a_cmb[9], dx=4), a_idle_src[0]]

    a_emwave = [place_in_frame(a_cmb[6]), place_in_frame(a_cmb[7], dx=5), place_in_frame(a_cmb[7], dx=7), place_in_frame(a_cmb[9], dx=4), a_idle_src[0]]
    a_narukami = [place_in_frame(a_cmb[8]), place_in_frame(a_cmb[8], dx=1, dy=-1), place_in_frame(a_cmb[9], dx=6), place_in_frame(a_cmb[9], dx=8), place_in_frame(a_cmb[7], dx=6), a_idle_src[0]]

    amber_grouped: dict[str, tuple[Image.Image, tuple[int, int]]] = {}
    put_seq(amber_grouped, "idle", a_idle10)
    put_seq(amber_grouped, "walk", a_walk18)
    put_seq(amber_grouped, "stepin", a_stepin)
    put_seq(amber_grouped, "rush", a_rush)
    put_seq(amber_grouped, "brake", a_brake)
    put_seq(amber_grouped, "dash", a_dash)
    put_seq(amber_grouped, "turn", a_turn)
    put_seq(amber_grouped, "jump", a_jump)
    put_seq(amber_grouped, "fall", a_fall)
    put_seq(amber_grouped, "land", a_land)
    put_seq(amber_grouped, "defend", a_defend)
    put_seq(amber_grouped, "parry", a_parry)
    put_seq(amber_grouped, "charge", a_charge)
    put_seq(amber_grouped, "hit", a_hit)
    put_seq(amber_grouped, "knockdown", a_knock)
    put_seq(amber_grouped, "getup", a_getup)
    put_seq(amber_grouped, "punch", [a_idle_src[0], *a_c1])
    put_seq(amber_grouped, "kick", [a_idle_src[0], *a_c2])
    put_seq(amber_grouped, "special", [a_idle_src[0], place_in_frame(a_cmb[6]), place_in_frame(a_cmb[8]), place_in_frame(a_cmb[7], dx=6), place_in_frame(a_cmb[9], dx=4), a_idle_src[0]])
    put_seq(amber_grouped, "launch", [
        a_idle_src[0], place_in_frame(a_cmb[0]), place_in_frame(a_cmb[8]),
        place_in_frame(a_cmb[4], dx=3), place_in_frame(a_cmb[9], dx=6), place_in_frame(a_cmb[7], dx=5),
        place_in_frame(a_cmb[4], dx=2), a_idle_src[2], a_idle_src[0],
    ])
    for j, seq in enumerate([a_c1, a_c2, a_c3], 1):
        for i, item in enumerate(seq, 1):
            amber_grouped[f"combo-{j}-{i}"] = item
    put_seq(amber_grouped, "emwave", a_emwave)
    put_seq(amber_grouped, "narukami", a_narukami)
    put_seq(amber_grouped, "transform", [a_idle_src[0], a_idle_src[1], a_idle_src[2], a_idle_src[1], a_idle_src[0]])
    amber_grouped.update(a_stride_items)

    print("3/5 Packing roster strips & motion atlases...")
    roster_keys = ["idle-0", "idle-1", "idle-3", "idle-6", "walk-0", "walk-4", "walk-9", "walk-13", "punch-3", "kick-3", "defend-1", "charge-2"]
    b_contacts = compute_walk_contacts([im for im, _ in b_walk18])
    a_contacts = compute_walk_contacts([im for im, _ in a_walk18])
    b_meta = shelf_pack_atlas("kashimo", base_grouped, b_contacts, b_contact_gait, roster_keys, ROSTER_OUT, MOTION_OUT)
    a_meta = shelf_pack_atlas("kashimo_ssj", amber_grouped, a_contacts, a_contact_gait, roster_keys, ROSTER_OUT, MOTION_OUT)
    print(f"   kashimo: {b_meta['frameCount']} frames, size {b_meta['size']}")
    print(f"   kashimo_ssj: {a_meta['frameCount']} frames, size {a_meta['size']}")

    print("4/5 Packing separate Lightning & Amber VFX sheets...")
    lightning_vfx = pack_vfx_sheet(RAW / "lightning_vfx.jpg", POWERS_OUT / "kashimo-lightning-vfx.png", mode="green")
    amber_vfx = pack_vfx_sheet(RAW / "amber_vfx.jpg", POWERS_OUT / "kashimo-amber-vfx.png", mode="green")

    print("5/5 Generating review contact sheets & frame map...")
    make_contact_sheet("Hajime Kashimo Base — Key Frames & Crossing Walk / Rush (V7.29)", [
        ("Idle (10)", [(f"idle-{i}", b_idle10[i][0]) for i in range(10)]),
        ("Walk (8 cross)", [(f"w{i}" + ("*" if i in (2, 6) else ""), b_walk8[i][0]) for i in range(8)]),
        ("StepIn/Rush", [("stepin", b_stepin[0][0]), *[(f"rush-{i}", b_rush[i][0]) for i in range(6)], ("brake", b_brake[0][0])]),
        ("Air / Guard", [("turn", b_turn[0][0]), ("jump", b_jump[1][0]), ("fall", b_fall[0][0]), ("land", b_land[0][0]), ("defend", b_defend[1][0]), ("parry", b_parry[1][0]), ("charge", b_charge[1][0]), ("hit", b_hit[0][0]), ("kd", b_knock[1][0])]),
        ("Combo 1 (5)", [(f"c1-{i+1}", b_c1[i][0]) for i in range(5)]),
        ("Combo 2 (5)", [(f"c2-{i+1}", b_c2[i][0]) for i in range(5)]),
        ("Combo 3 (5)", [(f"c3-{i+1}", b_c3[i][0]) for i in range(5)]),
        ("Discharge", [(f"dis-{i}", b_discharge[i][0]) for i in range(5)]),
        ("Nyoi Storm", [(f"nyoi-{i}", b_nyoistorm[i][0]) for i in range(6)]),
        ("Transform", [(f"tr-{i}", b_transform[i][0]) for i in range(6)]),
    ], DOCS / "review_base.png")

    make_contact_sheet("Hajime Kashimo Mythical Beast Amber — Key Frames & Glide Rush (V7.29)", [
        ("Idle (10)", [(f"idle-{i}", a_idle10[i][0]) for i in range(10)]),
        ("Walk (8 cross)", [(f"w{i}" + ("*" if i in (2, 6) else ""), a_walk8[i][0]) for i in range(8)]),
        ("StepIn/Glide", [("stepin", a_stepin[0][0]), *[(f"rush-{i}", a_rush[i][0]) for i in range(6)], ("brake", a_brake[0][0])]),
        ("Air / Guard", [("turn", a_turn[0][0]), ("jump", a_jump[1][0]), ("fall", a_fall[0][0]), ("land", a_land[0][0]), ("defend", a_defend[1][0]), ("parry", a_parry[1][0]), ("charge", a_charge[1][0]), ("hit", a_hit[0][0]), ("kd", a_knock[1][0])]),
        ("Combo 1 (5)", [(f"c1-{i+1}", a_c1[i][0]) for i in range(5)]),
        ("Combo 2 (5)", [(f"c2-{i+1}", a_c2[i][0]) for i in range(5)]),
        ("Combo 3 (5)", [(f"c3-{i+1}", a_c3[i][0]) for i in range(5)]),
        ("EM Waves", [(f"em-{i}", a_emwave[i][0]) for i in range(5)]),
        ("Narukami", [(f"naru-{i}", a_narukami[i][0]) for i in range(6)]),
    ], DOCS / "review_amber.png")

    l_names = ["staff-arc-1", "staff-arc-2", "staff-thrust-3", "ki-bolt", "charge-orb-1", "charge-orb-2", "nyoi-rod", "return-stroke", "thunder-pillar-top", "thunder-pillar-base", "hit-spark", "static-ring"]
    a_names = ["claw-slash-1", "claw-slash-2", "sonic-roar-3", "em-wave", "amber-burst-0", "amber-burst-1", "amber-aura-ring", "xray-flash", "railgun-head", "railgun-beam", "plasma-nova", "spark-trail"]
    make_contact_sheet("Kashimo Separate VFX Sheets (Lightning & Mythical Beast Amber)", [
        ("Bolt R1", [(l_names[i], lightning_vfx[i]) for i in range(4)]),
        ("Bolt R2", [(l_names[i], lightning_vfx[i]) for i in range(4, 8)]),
        ("Bolt R3", [(l_names[i], lightning_vfx[i]) for i in range(8, 12)]),
        ("Amber R1", [(a_names[i], amber_vfx[i]) for i in range(4)]),
        ("Amber R2", [(a_names[i], amber_vfx[i]) for i in range(4, 8)]),
        ("Amber R3", [(a_names[i], amber_vfx[i]) for i in range(8, 12)]),
    ], DOCS / "review_vfx.png")

    make_roster_comparison(base_grouped["idle-0"][0], amber_grouped["idle-0"][0])

    frame_map = {
        "cellSize": [W, H],
        "baselineY": GROUND_Y,
        "centerX": CENTER_X,
        "targetBodyHeight": TARGET_BODY_HEIGHT,
        "forms": {"kashimo": b_meta, "kashimo_ssj": a_meta},
        "vfx": {
            "lightning": {"file": "game/assets/powers/kashimo-lightning-vfx.png", "grid": [4, 3], "cellSize": [192, 128], "frames": l_names},
            "amber": {"file": "game/assets/powers/kashimo-amber-vfx.png", "grid": [4, 3], "cellSize": [192, 128], "frames": a_names},
        },
    }
    (DOCS / "frame-map.json").write_text(json.dumps(frame_map, indent=2) + "\n")
    print("Done packing Hajime Kashimo sprites & VFX!")


if __name__ == "__main__":
    main()
