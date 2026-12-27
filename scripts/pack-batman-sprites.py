"""Pack Batman (Classic & Armored Dark Knight) native 16-bit pixel-art spritesheets,
anatomical crossing-walk stride cels (zero row shearing), 4-stage combat locomotion
clips (stepin/rush/brake), and separate Gadget & Knight VFX sheets for UTLW.

Usage (from repo root):
    python3 scripts/pack-batman-sprites.py
"""
from __future__ import annotations

import json
import math
from collections import deque
from pathlib import Path
from statistics import median
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "docs" / "art" / "batman" / "raw"
DOCS = ROOT / "docs" / "art" / "batman"
ROSTER_OUT = ROOT / "game" / "assets" / "roster"
MOTION_OUT = ROOT / "game" / "assets" / "fighter-motion"
POWERS_OUT = ROOT / "game" / "assets" / "powers"

W, H = 192, 128
NEAREST = Image.Resampling.NEAREST
GROUND_Y = 126
CENTER_X = 96
TARGET_BODY_HEIGHT = 68  # Proportional to Tanjiro (68), Kashimo (68), Goku (64), Spider-Man (65 crouched)


def is_magenta_key(r: int, g: int, b: int, strict: bool = False) -> bool:
    # Protects dark slate-grey kevlar, midnight blue-black cowl/cape, gold belt/emblem, and cyan eyes/EMP VFX.
    if strict:
        return r >= 185 and b >= 175 and g <= 95 and (r - g) >= 105 and (b - g) >= 95
    return r >= 150 and b >= 140 and g <= 135 and (r - g) >= 55 and (b - g) >= 45


def remove_background(im: Image.Image, remove_interior: bool = True, keep_small_fx: bool = False) -> Image.Image:
    """Remove solid #FF00FF magenta background via exterior BFS + strict interior pass + cyan-safe defringe."""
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

    if remove_interior:
        for y in range(h):
            row = y * w
            for x in range(w):
                if bg[row + x]:
                    continue
                r, g, b, a = px[x, y]
                if a < 16 or is_magenta_key(r, g, b, True):
                    bg[row + x] = 1

    # Single-pixel JPEG magenta-halo cleanup bordering removed bg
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
            if r >= 130 and b >= 120 and g <= 110 and (min(r, b) - g) >= 35:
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
            if adj and r > g + 18 and b > g + 16 and r > 60:
                m = min(r, b)
                spill = max(0, m - max(g, 24))
                if abs(r - b) < 40:
                    r = max(0, int(r - spill * 0.72))
                    b = max(0, int(b - spill * 0.72))
                else:
                    b = max(0, int(min(b, g + 22)))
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
    """Estimate (hip_x, head_top_y, foot_bottom_y) ignoring cape tips."""
    w, h = im.size
    px = im.load()
    row_counts = [sum(1 for x in range(w) if px[x, y][3] > 0) for y in range(h)]
    min_body_row_w = max(5, int(w * 0.08))
    head_y = next((y for y, c in enumerate(row_counts) if c >= min_body_row_w), 0)
    foot_y = next((y for y in range(h - 1, -1, -1) if row_counts[y] >= 2), h - 1)
    body_h = max(1, foot_y - head_y)
    y0 = max(0, head_y + int(body_h * 0.48))
    y1 = min(h, head_y + int(body_h * 0.72))
    centers = []
    for y in range(y0, y1):
        xs = [x for x in range(w) if px[x, y][3] > 0]
        if xs:
            # Bias slightly toward front torso/belt instead of billowing rear cape
            centers.append(xs[int(len(xs) * 0.58)])
    hip_x = round(median(centers)) if centers else w // 2
    return hip_x, head_y, foot_y


def detect_gauntlet_socket(im: Image.Image) -> tuple[int, int]:
    """Find forward gauntlet/throwing socket inside a 192x128 frame."""
    w, h = im.size
    px = im.load()
    pts = []
    for y in range(18, h - 10):
        xs = [x for x in range(w) if px[x, y][3] > 0]
        if xs:
            pts.append((xs[-1], y))
    if not pts:
        return (126, 82)
    pts.sort(key=lambda p: p[0], reverse=True)
    top = pts[:6]
    sx = round(median(p[0] for p in top))
    sy = round(median(p[1] for p in top))
    return (max(1, min(W - 2, sx)), max(1, min(H - 2, sy)))


def load_sheet_cells(path: Path, cols: int = 4, rows: int = 3, keep_small_fx: bool = False) -> list[Image.Image]:
    raw = Image.open(path)
    clean = remove_background(raw, remove_interior=True, keep_small_fx=keep_small_fx)
    return [crop_tight(c) for c in segment_grid(clean, cols, rows)]


def normalize_character_sheet(
    path: Path,
    ref_indices: list[int],
    target_h: int = TARGET_BODY_HEIGHT,
    cols: int = 4,
    rows: int = 3,
    extra_scale: float = 1.0,
) -> list[Image.Image]:
    cells = load_sheet_cells(path, cols, rows, keep_small_fx=False)
    ref_heights = []
    for idx in ref_indices:
        _, hy, fy = measure_body_torso_and_height(cells[idx])
        ref_heights.append(fy - hy + 1)
    scale = (target_h / median(ref_heights)) * extra_scale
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
    socket = detect_gauntlet_socket(canvas)
    return canvas, socket


def add_shock_gauntlets(
    item: tuple[Image.Image, tuple[int, int]],
    seed: int,
    strong: bool = False,
) -> tuple[Image.Image, tuple[int, int]]:
    """Paint crisp 16-bit crackling electric-cyan/white mini lightning arcs around
    Armored Batman's forward gauntlet fist (and a subtle arc on the rear gauntlet
    when strong=True), varying deterministically per frame seed so the electricity
    visibly crackles across idle, walk, rush, combos, and transformation!
    """
    import random

    canvas, socket = item
    out = canvas.copy()
    draw = ImageDraw.Draw(out)
    rng = random.Random(seed)
    fx = max(10, min(W - 10, socket[0] - 2))
    fy = max(10, min(H - 10, socket[1]))

    def draw_bolt(cx: int, cy: int, radius: int, color_main: tuple[int, int, int, int], core: bool = True):
        ang = rng.uniform(0, math.tau)
        pts = [(cx + round(math.cos(ang) * 2), cy + round(math.sin(ang) * 2))]
        segs = 3 if not strong else 4
        for s in range(1, segs + 1):
            r = 2 + (radius * s) / segs
            jitter = rng.uniform(-0.62, 0.62)
            px = max(2, min(W - 3, round(cx + math.cos(ang + jitter) * r)))
            py = max(2, min(H - 3, round(cy + math.sin(ang + jitter) * r)))
            pts.append((px, py))
        draw.line(pts, fill=color_main, width=1)
        if core and len(pts) >= 2:
            draw.line(pts[:2], fill=(240, 253, 255, 255), width=1)

    # Forward gauntlet crackling cyan/white arcs
    bolt_count = 4 if strong else 3
    for i in range(bolt_count):
        col = (34, 211, 238, 255) if i % 2 == 0 else (125, 211, 252, 255)
        draw_bolt(fx, fy, rng.randint(6, 9 if strong else 7), col, core=(i < 2))

    # Crisp white-cyan glow dots hugging the gauntlet knuckles
    for _ in range(3 if strong else 2):
        dx = rng.randint(-4, 4)
        dy = rng.randint(-4, 4)
        px = max(2, min(W - 3, fx + dx))
        py = max(2, min(H - 3, fy + dy))
        out.putpixel((px, py), (224, 250, 255, 255))

    # Subtle secondary mini-spark near the rear gauntlet for heroic/idle/charge poses
    if strong:
        hip_x, head_y, foot_y = measure_body_torso_and_height(out)
        rx = max(8, min(W - 8, hip_x - 10))
        ry = max(10, min(H - 10, head_y + int((foot_y - head_y) * 0.40)))
        for i in range(2):
            draw_bolt(rx, ry, rng.randint(5, 7), (56, 189, 248, 240), core=(i == 0))

    return out, socket


def compute_walk_contacts(walk_frames: list[Image.Image]) -> list[list[float]]:
    lefts, rights = [], []
    for im in walk_frames:
        alpha = im.getchannel("A")
        sole = [x0 for x0 in range(W) if any(alpha.getpixel((x0, u)) > 128 for u in range(GROUND_Y - 3, GROUND_Y + 1))]
        if sole:
            lefts.append(sole[0])
            rights.append(sole[-1])
    mid_l = round(median(lefts)) if lefts else 84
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
    half_map = [0] * 6 + [1] * 6 + [2] * 6 + [3] * 6
    stride_items: dict[str, tuple[Image.Image, tuple[int, int]]] = {}
    contacts: list[list[float]] = []

    for i in range(48):
        half = 0 if i < 24 else 1
        local_i = i % 24
        pose_idx = half * 4 + half_map[local_i]
        stride_items[f"stride-{i}"] = walk8[pose_idx]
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
            "punch": sockets.get("punch-3", [126, 82]),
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
        "launchTrack": [sockets["launch-2"], sockets["launch-3"], sockets["launch-5"]],
        "punchSocket": sockets["punch-3"],
        "castSocket": sockets["launch-5"],
        "roster": f"game/assets/roster/{key}-v1.png",
        "rosterFrames": roster_keys,
        "strideCount": 48,
    }


def pack_vfx_sheet(raw_path: Path, out_path: Path, cell_w: int = 192, cell_h: int = 128) -> list[Image.Image]:
    cells = load_sheet_cells(raw_path, 4, 3, keep_small_fx=True)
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


def make_roster_comparison(base_idle: Image.Image, armored_idle: Image.Image) -> None:
    names = ["Goku", "Tanjiro", "Kashimo", "Spider-Man", "Batman Classic", "Armored Batman"]
    imgs = [
        Image.open(ROSTER_OUT / "goku-v1.png").crop((0, 0, W, H)),
        Image.open(ROSTER_OUT / "tanjiro-v1.png").crop((0, 0, W, H)),
        Image.open(ROSTER_OUT / "kashimo-v1.png").crop((0, 0, W, H)),
        Image.open(ROSTER_OUT / "spiderman-v1.png").crop((0, 0, W, H)),
        base_idle,
        armored_idle,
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

    print("1/4 Extracting and normalizing Batman Classic & Armored Dark Knight sheets...")
    b_loc = normalize_character_sheet(RAW / "batman_base_locomotion_idle.jpg", ref_indices=[0, 1, 2, 3])
    b_aux = normalize_character_sheet(RAW / "batman_base_rush_aux.jpg", ref_indices=[0, 1, 9, 11])
    b_cmb = normalize_character_sheet(RAW / "batman_base_combat_combos.jpg", ref_indices=[0, 1, 3, 4])
    b_spc = normalize_character_sheet(RAW / "batman_base_specials_transform.jpg", ref_indices=[0, 1, 2, 6])

    a_loc = normalize_character_sheet(RAW / "batman_armored_locomotion_idle.jpg", ref_indices=[0, 1, 2, 3])
    a_aux = normalize_character_sheet(RAW / "batman_armored_rush_aux.jpg", ref_indices=[0, 1, 9, 11])
    a_cmb = normalize_character_sheet(RAW / "batman_armored_combat_specials.jpg", ref_indices=[0, 1, 2, 10])

    def put_seq(target: dict, prefix: str, seq: list):
        for i, item in enumerate(seq):
            target[f"{prefix}-{i}"] = item

    # --- CLASSIC BATMAN (`batman`) — 100% NATIVE ---
    b_idle_src = [place_in_frame(b_loc[0]), place_in_frame(b_loc[1]), place_in_frame(b_loc[2]), place_in_frame(b_loc[3])]
    b_idle10 = [
        b_idle_src[0], b_idle_src[1], b_idle_src[3], b_idle_src[1],
        b_idle_src[0], b_idle_src[1], b_idle_src[2], b_idle_src[2],
        b_idle_src[3], b_idle_src[1],
    ]
    walk_order_18 = [0, 0, 1, 1, 2, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 6, 7, 7]
    b_walk8 = [place_in_frame(b_loc[i]) for i in range(4, 12)]
    b_walk18 = [b_walk8[i] for i in walk_order_18]
    b_stride_items, b_contact_gait = build_direct_crossing_stride(b_walk8, step=24.0)

    b_stepin = [place_in_frame(b_aux[0], dx=2), place_in_frame(b_aux[1], dx=4)]
    b_rush = [
        place_in_frame(b_aux[2], dx=4),
        place_in_frame(b_aux[3], dx=5, airborne=2),
        place_in_frame(b_aux[4], dx=4),
        place_in_frame(b_aux[5], dx=5),
        place_in_frame(b_aux[6], dx=5, airborne=3),
        place_in_frame(b_aux[7], dx=4),
    ]
    b_brake = [place_in_frame(b_aux[8], dx=-2), b_idle_src[0]]
    b_dash = [b_rush[0], b_rush[1], b_rush[4], b_rush[5]]
    b_turn = [place_in_frame(b_aux[9]), b_idle_src[0]]
    b_jump = [place_in_frame(b_aux[0]), place_in_frame(b_aux[10], airborne=12), place_in_frame(b_aux[10], airborne=16), place_in_frame(b_aux[10], airborne=10)]
    b_fall = [place_in_frame(b_aux[10], airborne=11), place_in_frame(b_aux[10], airborne=5), place_in_frame(b_aux[10], airborne=2)]
    b_land = [place_in_frame(b_aux[0]), b_idle_src[2], b_idle_src[0]]
    b_defend = [b_idle_src[0], place_in_frame(b_aux[11]), place_in_frame(b_aux[11], dx=-1), place_in_frame(b_aux[11])]
    b_parry = [place_in_frame(b_aux[11]), place_in_frame(b_spc[6], dx=2)]
    b_charge = [b_idle_src[0], place_in_frame(b_cmb[8]), place_in_frame(b_cmb[8], dy=-1), place_in_frame(b_cmb[8]), place_in_frame(b_cmb[8], dy=-1), place_in_frame(b_cmb[8])]
    b_hit = [place_in_frame(b_cmb[11], dx=-4), place_in_frame(b_cmb[11], dx=-2), b_idle_src[2]]
    b_knock = [place_in_frame(b_cmb[11], dx=-4), place_in_frame(b_spc[7], dx=-2), place_in_frame(b_spc[7])]
    b_getup = [place_in_frame(b_spc[7]), place_in_frame(b_aux[0]), b_idle_src[0]]

    b_c1 = [place_in_frame(b_cmb[0]), place_in_frame(b_cmb[1], dx=3), place_in_frame(b_cmb[2], dx=5), place_in_frame(b_cmb[3], dx=2), b_idle_src[0]]
    b_c2 = [place_in_frame(b_cmb[4]), place_in_frame(b_cmb[5], dx=3), place_in_frame(b_cmb[6], dx=5), place_in_frame(b_cmb[7], dx=3), b_idle_src[0]]
    b_c3 = [place_in_frame(b_cmb[8]), place_in_frame(b_cmb[9], dx=3, airborne=3), place_in_frame(b_cmb[10], dx=5), place_in_frame(b_cmb[7], dx=3), b_idle_src[0]]

    b_batarang = [place_in_frame(b_spc[0]), place_in_frame(b_spc[1]), place_in_frame(b_spc[2], dx=4), place_in_frame(b_spc[3], dx=2), b_idle_src[0]]
    b_darkknight = [place_in_frame(b_spc[4]), place_in_frame(b_spc[5], dx=5, airborne=8), place_in_frame(b_cmb[2], dx=5), place_in_frame(b_cmb[6], dx=5, airborne=4), place_in_frame(b_cmb[10], dx=5), place_in_frame(b_spc[3])]
    b_transform = [
        place_in_frame(b_spc[8]),                                        # 0: slate-grey charging
        place_in_frame(b_spc[8], dy=-1),                                 # 1: power surge
        place_in_frame(b_spc[9]),                                        # 2: armor plates snapping on
        add_shock_gauntlets(place_in_frame(b_spc[10]), 303, True),       # 3: armored crouch w/ shock gauntlets
        place_in_frame(a_cmb[6], dx=2),                                  # 4: native blazing cyan shock-gauntlet activation!
        add_shock_gauntlets(place_in_frame(a_loc[0]), 505, True),        # 5: armored idle w/ crackling fists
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
    put_seq(base_grouped, "special", [b_idle_src[0], b_batarang[0], b_batarang[1], b_batarang[2], b_batarang[3], b_idle_src[0]])
    put_seq(base_grouped, "launch", [
        b_idle_src[0], place_in_frame(b_cmb[0]), b_batarang[0],
        b_batarang[1], b_batarang[2], b_batarang[2],
        b_batarang[3], b_idle_src[3], b_idle_src[0],
    ])
    for j, seq in enumerate([b_c1, b_c2, b_c3], 1):
        for i, item in enumerate(seq, 1):
            base_grouped[f"combo-{j}-{i}"] = item
    put_seq(base_grouped, "batarang", b_batarang)
    put_seq(base_grouped, "darkknight", b_darkknight)
    put_seq(base_grouped, "transform", b_transform)
    base_grouped.update(b_stride_items)

    # --- ARMORED DARK KNIGHT (`batman_ssj`) — 100% NATIVE + PUNHOS DE CHOQUE ---
    def shock(item: tuple[Image.Image, tuple[int, int]], seed: int, strong: bool = False):
        return add_shock_gauntlets(item, seed, strong=strong)

    a_idle_src = [
        shock(place_in_frame(a_loc[0]), 11, True),
        shock(place_in_frame(a_loc[1]), 22, True),
        shock(place_in_frame(a_loc[2]), 33, True),
        shock(place_in_frame(a_loc[3]), 44, True),
    ]
    a_idle10 = [
        a_idle_src[0], a_idle_src[1], a_idle_src[3], a_idle_src[1],
        shock(place_in_frame(a_loc[0]), 55, True),
        shock(place_in_frame(a_loc[2]), 66, True),
        a_idle_src[2], a_idle_src[1],
        shock(place_in_frame(a_loc[3]), 77, True),
        a_idle_src[0],
    ]
    a_walk8 = [shock(place_in_frame(a_loc[i]), 100 + i * 7, False) for i in range(4, 12)]
    a_walk18 = [a_walk8[i] for i in walk_order_18]
    a_stride_items, a_contact_gait = build_direct_crossing_stride(a_walk8, step=24.0)

    a_stepin = [shock(place_in_frame(a_aux[0], dx=2), 201), shock(place_in_frame(a_aux[1], dx=4), 202)]
    a_rush = [
        shock(place_in_frame(a_aux[2], dx=4), 210),
        shock(place_in_frame(a_aux[3], dx=5, airborne=2), 211),
        shock(place_in_frame(a_aux[4], dx=4), 212),
        shock(place_in_frame(a_aux[5], dx=5), 213),
        shock(place_in_frame(a_aux[6], dx=5, airborne=3), 214),
        shock(place_in_frame(a_aux[7], dx=4), 215),
    ]
    a_brake = [shock(place_in_frame(a_aux[8], dx=-2), 220), a_idle_src[0]]
    a_dash = [a_rush[0], a_rush[1], a_rush[4], a_rush[5]]
    a_turn = [shock(place_in_frame(a_aux[9]), 225), a_idle_src[0]]
    a_jump = [place_in_frame(a_aux[0]), place_in_frame(a_aux[10], airborne=12), place_in_frame(a_aux[10], airborne=16), place_in_frame(a_aux[10], airborne=10)]
    a_fall = [place_in_frame(a_aux[10], airborne=11), place_in_frame(a_aux[10], airborne=5), place_in_frame(a_aux[10], airborne=2)]
    a_land = [place_in_frame(a_aux[0]), a_idle_src[2], a_idle_src[0]]
    a_defend = [a_idle_src[0], shock(place_in_frame(a_aux[11]), 230, True), shock(place_in_frame(a_aux[11], dx=-1), 231, True), shock(place_in_frame(a_aux[11]), 232, True)]
    a_parry = [shock(place_in_frame(a_aux[11]), 235, True), shock(place_in_frame(a_cmb[10], dx=2), 236, True)]
    a_charge = [a_idle_src[0], shock(place_in_frame(a_cmb[8]), 240, True), place_in_frame(a_cmb[6], dy=-1), shock(place_in_frame(a_cmb[6]), 242, True), place_in_frame(a_cmb[6], dy=-1), shock(place_in_frame(a_cmb[8]), 244, True)]
    a_hit = [place_in_frame(a_aux[8], dx=-4), place_in_frame(a_aux[8], dx=-2), a_idle_src[2]]
    a_knock = [place_in_frame(a_aux[8], dx=-4), place_in_frame(a_cmb[11], dx=-2), place_in_frame(a_cmb[11])]
    a_getup = [place_in_frame(a_cmb[11]), shock(place_in_frame(a_cmb[8]), 249, True), a_idle_src[0]]

    a_c1 = [shock(place_in_frame(a_cmb[8]), 250, True), shock(place_in_frame(a_cmb[0], dx=3), 251, True), shock(place_in_frame(a_cmb[1], dx=5), 252, True), shock(place_in_frame(a_cmb[0], dx=2), 253), a_idle_src[0]]
    a_c2 = [shock(place_in_frame(a_aux[0]), 260), shock(place_in_frame(a_cmb[2], dx=3), 261), shock(place_in_frame(a_cmb[3], dx=5), 262, True), shock(place_in_frame(a_aux[0], dx=2), 263), a_idle_src[0]]
    a_c3 = [shock(place_in_frame(a_cmb[8]), 270, True), shock(place_in_frame(a_cmb[4], dx=3, airborne=3), 271, True), shock(place_in_frame(a_cmb[5], dx=5), 272, True), shock(place_in_frame(a_cmb[8], dx=2), 273, True), a_idle_src[0]]

    # Native blazing cyan shock-gauntlet pose (a_cmb[6]) + glowing plasma batarang throw (a_cmb[7])!
    a_batemp = [shock(place_in_frame(a_cmb[8]), 280, True), place_in_frame(a_cmb[6], dx=2), shock(place_in_frame(a_cmb[7], dx=4), 282, True), place_in_frame(a_cmb[6], dx=2), a_idle_src[0]]
    a_batknight = [shock(place_in_frame(a_cmb[8]), 290, True), shock(place_in_frame(a_cmb[9], dx=5, airborne=8), 291, True), shock(place_in_frame(a_cmb[5], dx=5), 292, True), shock(place_in_frame(a_cmb[3], dx=5, airborne=4), 293, True), place_in_frame(a_cmb[6], dx=3), a_idle_src[0]]

    armored_grouped: dict[str, tuple[Image.Image, tuple[int, int]]] = {}
    put_seq(armored_grouped, "idle", a_idle10)
    put_seq(armored_grouped, "walk", a_walk18)
    put_seq(armored_grouped, "stepin", a_stepin)
    put_seq(armored_grouped, "rush", a_rush)
    put_seq(armored_grouped, "brake", a_brake)
    put_seq(armored_grouped, "dash", a_dash)
    put_seq(armored_grouped, "turn", a_turn)
    put_seq(armored_grouped, "jump", a_jump)
    put_seq(armored_grouped, "fall", a_fall)
    put_seq(armored_grouped, "land", a_land)
    put_seq(armored_grouped, "defend", a_defend)
    put_seq(armored_grouped, "parry", a_parry)
    put_seq(armored_grouped, "charge", a_charge)
    put_seq(armored_grouped, "hit", a_hit)
    put_seq(armored_grouped, "knockdown", a_knock)
    put_seq(armored_grouped, "getup", a_getup)
    put_seq(armored_grouped, "punch", [a_idle_src[0], *a_c1])
    put_seq(armored_grouped, "kick", [a_idle_src[0], *a_c2])
    put_seq(armored_grouped, "special", [a_idle_src[0], a_batemp[0], a_batemp[1], a_batemp[2], a_batemp[3], a_idle_src[0]])
    put_seq(armored_grouped, "launch", [
        a_idle_src[0], shock(place_in_frame(a_cmb[8]), 300, True), a_batemp[0],
        a_batemp[1], a_batemp[2], a_batemp[2],
        a_batemp[3], a_idle_src[3], a_idle_src[0],
    ])
    for j, seq in enumerate([a_c1, a_c2, a_c3], 1):
        for i, item in enumerate(seq, 1):
            armored_grouped[f"combo-{j}-{i}"] = item
    put_seq(armored_grouped, "batemp", a_batemp)
    put_seq(armored_grouped, "batknight", a_batknight)
    put_seq(armored_grouped, "transform", [shock(place_in_frame(b_spc[10]), 310, True), place_in_frame(a_cmb[6], dx=2), a_idle_src[0], a_idle_src[1], a_idle_src[0]])
    armored_grouped.update(a_stride_items)

    print("2/4 Packing roster strips & fighter-motion atlases...")
    roster_keys = ["idle-0", "idle-1", "idle-3", "idle-6", "walk-0", "walk-4", "walk-9", "walk-13", "punch-3", "kick-3", "defend-1", "charge-2"]
    b_contacts = compute_walk_contacts([im for im, _ in b_walk18])
    a_contacts = compute_walk_contacts([im for im, _ in a_walk18])
    b_meta = shelf_pack_atlas("batman", base_grouped, b_contacts, b_contact_gait, roster_keys, ROSTER_OUT, MOTION_OUT)
    a_meta = shelf_pack_atlas("batman_ssj", armored_grouped, a_contacts, a_contact_gait, roster_keys, ROSTER_OUT, MOTION_OUT)
    print(f"   batman:     {b_meta['frameCount']} frames, size {b_meta['size']}, launchTrack={b_meta['launchTrack']}, punch={b_meta['punchSocket']}, cast={b_meta['castSocket']}")
    print(f"   batman_ssj: {a_meta['frameCount']} frames, size {a_meta['size']}, launchTrack={a_meta['launchTrack']}, punch={a_meta['punchSocket']}, cast={a_meta['castSocket']}")

    print("3/4 Packing separate Gadget & Armored Knight VFX sheets...")
    gadget_vfx = pack_vfx_sheet(RAW / "batman_gadget_vfx.jpg", POWERS_OUT / "batman-gadget-vfx.png")
    knight_vfx = pack_vfx_sheet(RAW / "batman_knight_vfx.jpg", POWERS_OUT / "batman-knight-vfx.png")

    print("4/4 Generating review contact sheets & frame map...")
    make_contact_sheet("Batman Classic (Native 16-bit) — Key Frames & Crossing Walk / Rush (V7.32)", [
        ("Idle (10)", [(f"idle-{k}", b_idle10[k][0]) for k in range(10)]),
        ("Walk (8 cross)", [(f"w{k}" + ("*" if k in (2, 6) else ""), b_walk8[k][0]) for k in range(8)]),
        ("StepIn/Rush", [("stepin", b_stepin[0][0]), *[(f"rush-{k}", b_rush[k][0]) for k in range(6)], ("brake", b_brake[0][0])]),
        ("Air / Guard", [("turn", b_turn[0][0]), ("jump", b_jump[1][0]), ("fall", b_fall[0][0]), ("land", b_land[0][0]), ("defend", b_defend[1][0]), ("parry", b_parry[1][0]), ("charge", b_charge[1][0]), ("hit", b_hit[0][0]), ("kd", b_knock[1][0])]),
        ("Combo 1 (5)", [(f"c1-{k+1}", b_c1[k][0]) for k in range(5)]),
        ("Combo 2 (5)", [(f"c2-{k+1}", b_c2[k][0]) for k in range(5)]),
        ("Combo 3 (5)", [(f"c3-{k+1}", b_c3[k][0]) for k in range(5)]),
        ("Batarang", [(f"bt-{k}", b_batarang[k][0]) for k in range(5)]),
        ("Dark Knight", [(f"dk-{k}", b_darkknight[k][0]) for k in range(6)]),
        ("Transform", [(f"tr-{k}", b_transform[k][0]) for k in range(6)]),
    ], DOCS / "review_base.png")

    make_contact_sheet("Batman Armored Dark Knight (batman_ssj) — Native 16-bit (V7.32)", [
        ("Idle (10)", [(f"idle-{k}", a_idle10[k][0]) for k in range(10)]),
        ("Walk (8 cross)", [(f"w{k}" + ("*" if k in (2, 6) else ""), a_walk8[k][0]) for k in range(8)]),
        ("StepIn/Rush", [("stepin", a_stepin[0][0]), *[(f"rush-{k}", a_rush[k][0]) for k in range(6)], ("brake", a_brake[0][0])]),
        ("Air / Guard", [("turn", a_turn[0][0]), ("jump", a_jump[1][0]), ("fall", a_fall[0][0]), ("land", a_land[0][0]), ("defend", a_defend[1][0]), ("parry", a_parry[1][0]), ("charge", a_charge[1][0]), ("hit", a_hit[0][0]), ("kd", a_knock[1][0])]),
        ("Combo 1 (5)", [(f"c1-{k+1}", a_c1[k][0]) for k in range(5)]),
        ("Combo 2 (5)", [(f"c2-{k+1}", a_c2[k][0]) for k in range(5)]),
        ("Combo 3 (5)", [(f"c3-{k+1}", a_c3[k][0]) for k in range(5)]),
        ("EMP Storm", [(f"emp-{k}", a_batemp[k][0]) for k in range(5)]),
        ("Knightfall", [(f"kf-{k}", a_batknight[k][0]) for k in range(6)]),
    ], DOCS / "review_ssj.png")

    g_names = ["gauntlet-arc-1", "gauntlet-arc-2", "cape-strike-3", "batarang-spin", "throw-flash", "smoke-cloud", "bat-explode", "shock-ring", "shadow-slash-1", "shadow-slash-2", "bat-emblem-burst", "smoke-ring"]
    k_names = ["armor-arc-1", "armor-arc-2", "shock-slam-3", "plasma-batarang", "armor-burst-0", "armor-burst-1", "emp-ring", "muzzle-flash", "knight-beam-head", "knight-slash-x", "gold-bat-nova", "spark-trail"]
    make_contact_sheet("Batman Separate VFX Sheets (Gadgets & Armored Dark Knight)", [
        ("Gadget R1", [(g_names[k], gadget_vfx[k]) for k in range(4)]),
        ("Gadget R2", [(g_names[k], gadget_vfx[k]) for k in range(4, 8)]),
        ("Gadget R3", [(g_names[k], gadget_vfx[k]) for k in range(8, 12)]),
        ("Knight R1", [(k_names[k], knight_vfx[k]) for k in range(4)]),
        ("Knight R2", [(k_names[k], knight_vfx[k]) for k in range(4, 8)]),
        ("Knight R3", [(k_names[k], knight_vfx[k]) for k in range(8, 12)]),
    ], DOCS / "review_vfx.png")

    make_roster_comparison(base_grouped["idle-0"][0], armored_grouped["idle-0"][0])

    frame_map = {
        "cellSize": [W, H],
        "baselineY": GROUND_Y,
        "centerX": CENTER_X,
        "targetBodyHeight": TARGET_BODY_HEIGHT,
        "forms": {"batman": b_meta, "batman_ssj": a_meta},
        "vfx": {
            "gadget": {"file": "game/assets/powers/batman-gadget-vfx.png", "grid": [4, 3], "cellSize": [192, 128], "frames": g_names},
            "knight": {"file": "game/assets/powers/batman-knight-vfx.png", "grid": [4, 3], "cellSize": [192, 128], "frames": k_names},
        },
    }
    (DOCS / "frame-map.json").write_text(json.dumps(frame_map, indent=2) + "\n")
    print("Done packing Batman sprites & VFX!")


if __name__ == "__main__":
    main()
