"""Pack Chapolin (native 16-bit pixel-art) spritesheet, anatomical crossing-walk
stride cels (zero row shearing), 4-stage combat locomotion clips (stepin/rush/brake),
and separate VFX/mallet prop sheet for UTLW.

Usage (from repo root):
    python3 scripts/pack-chapolim-sprites.py
"""
from __future__ import annotations

import json
import math
from collections import deque
from pathlib import Path
from statistics import median
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "docs" / "art" / "chapolim" / "raw"
DOCS = ROOT / "docs" / "art" / "chapolim"
ROSTER_OUT = ROOT / "game" / "assets" / "roster"
MOTION_OUT = ROOT / "game" / "assets" / "fighter-motion"
POWERS_OUT = ROOT / "game" / "assets" / "powers"

W, H = 192, 128
NEAREST = Image.Resampling.NEAREST
GROUND_Y = 126
CENTER_X = 96
TARGET_BODY_HEIGHT = 65  # Agile comic hero parity vs Goku (64), Spider-Man (65), Batman (68), Tanjiro (68)


def is_green_key(r: int, g: int, b: int, strict: bool = False) -> bool:
    # Protects bright reds, golds/yellows, tanned skin, whites, and dark outlines.
    if strict:
        return g >= 170 and r <= 115 and b <= 115 and (g - r) >= 80 and (g - b) >= 80
    return g >= 130 and (g - r) >= 50 and (g - b) >= 50


def remove_background(im: Image.Image, remove_interior: bool = True, keep_small_fx: bool = False) -> Image.Image:
    """Remove solid #00FF00 background via exterior BFS + strict interior pass + green-halo cleanup."""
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
        if a < 16 or is_green_key(r, g, b, False):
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
                if a < 16 or is_green_key(r, g, b, True):
                    bg[row + x] = 1

    # Single-pixel JPEG green-halo cleanup bordering removed bg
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
            if adj and g > r + 18 and g > b + 16 and g > 60:
                spill = g - max(r, b, 24)
                g = max(0, int(g - spill * 0.78))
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


def keep_largest_component(im: Image.Image) -> Image.Image:
    """Keep only the single largest opaque connected component (drops floating spark islands)."""
    rgba = im.copy()
    w, h = rgba.size
    px = rgba.load()
    seen = bytearray(w * h)
    best: list[tuple[int, int]] = []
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
            if len(comp) > len(best):
                best = comp
    keep = set(best)
    for y in range(h):
        for x in range(w):
            if (x, y) not in keep:
                px[x, y] = (0, 0, 0, 0)
    return crop_tight(rgba)


def strip_clipped_beam(im: Image.Image) -> Image.Image:
    """Trim the horizontal yellow energy beam clipped against the right border of c_spc[1],
    preserving the entire body and raised casting palm cleanly.
    """
    rgba = im.copy()
    w, h = rgba.size
    px = rgba.load()

    # The head/torso end well before ~64% of the raw cell width when a horizontal beam is clipped right.
    # Find the rightmost x where the vertical outline of the raised palm still has dark outline pixels.
    arm_y0 = int(h * 0.25)
    arm_y1 = int(h * 0.56)
    palm_candidates = []
    for x in range(int(w * 0.45), int(w * 0.85)):
        dark_in_arm = sum(
            1 for y in range(arm_y0, arm_y1)
            if px[x, y][3] > 0 and px[x, y][0] < 75 and px[x, y][1] < 60 and px[x, y][2] < 55
        )
        if dark_in_arm >= 3:
            palm_candidates.append(x)

    cut_x = max(palm_candidates) + 2 if palm_candidates else int(w * 0.62)
    for y in range(h):
        for x in range(cut_x, w):
            px[x, y] = (0, 0, 0, 0)
    return keep_largest_component(rgba)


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
    """Estimate (hip_x, head_top_y, foot_bottom_y) ignoring antennae tips and extended mallet."""
    w, h = im.size
    px = im.load()
    row_counts = [sum(1 for x in range(w) if px[x, y][3] > 0) for y in range(h)]
    # Ignore thin antennae (width < 12% of cell width) when measuring main hood/head top
    min_body_row_w = max(8, int(w * 0.16))
    head_y = next((y for y, c in enumerate(row_counts) if c >= min_body_row_w), 0)
    foot_y = next((y for y in range(h - 1, -1, -1) if row_counts[y] >= 2), h - 1)
    body_h = max(1, foot_y - head_y)
    y0 = max(0, head_y + int(body_h * 0.50))
    y1 = min(h, head_y + int(body_h * 0.74))
    centers = []
    for y in range(y0, y1):
        xs = [x for x in range(w) if px[x, y][3] > 0]
        if xs:
            centers.append(xs[int(len(xs) * 0.48)])
    hip_x = round(median(centers)) if centers else w // 2
    return hip_x, head_y, foot_y


def detect_hand_socket(im: Image.Image) -> tuple[int, int]:
    """Find forward hand / mallet socket inside a 192x128 frame."""
    w, h = im.size
    px = im.load()
    pts = []
    for y in range(18, h - 10):
        xs = [x for x in range(w) if px[x, y][3] > 0]
        if xs:
            pts.append((xs[-1], y))
    if not pts:
        return (124, 86)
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
    pre_clean: dict[int, callable] | None = None,
) -> list[Image.Image]:
    cells = load_sheet_cells(path, cols, rows, keep_small_fx=False)
    if pre_clean:
        for idx, fn in pre_clean.items():
            cells[idx] = fn(cells[idx])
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
    socket = detect_hand_socket(canvas)
    return canvas, socket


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


def build_direct_crossing_stride(walk8: list[tuple[Image.Image, tuple[int, int]]], step: float = 23.0):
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
            "punch": sockets.get("punch-3", [124, 86]),
            "windup": sockets.get("launch-2", [96, 84]),
            "special": sockets.get("launch-5", [128, 84]),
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
    for label, items in rows_spec:
        draw.text((12, y + H // 2 - 6), label, fill=(203, 213, 225, 255))
        for col, (cap, im) in enumerate(items):
            x = left_label + col * (W + pad_x)
            draw.rectangle((x, y, x + W - 1, y + H - 1), fill=(36, 46, 66, 255), outline=(71, 85, 105, 255))
            draw.line((x, y + GROUND_Y, x + W - 1, y + GROUND_Y), fill=(56, 189, 248, 130))
            sheet.alpha_composite(im, (x, y))
            draw.text((x + 4, y + H + 3), cap, fill=(148, 163, 184, 255))
        y += H + pad_y
    sheet.save(out_path, optimize=True)


def make_roster_comparison(chapolim_idle: Image.Image) -> None:
    peers = [("goku", "Goku"), ("spiderman", "Spider-Man"), ("batman", "Batman"), ("tanjiro", "Tanjiro")]
    loaded: list[tuple[str, Image.Image]] = []
    for key, label in peers:
        p = ROSTER_OUT / f"{key}-v1.png"
        if p.exists():
            strip = Image.open(p).convert("RGBA")
            loaded.append((label, strip.crop((0, 0, W, H))))
    loaded.append(("Chapolin NEW", chapolim_idle))
    sheet = Image.new("RGBA", (len(loaded) * (W + 8) + 16, H + 46), (20, 28, 42, 255))
    draw = ImageDraw.Draw(sheet)
    draw.text((12, 8), "Roster Scale Parity (baseline y=126)", fill=(248, 250, 252, 255))
    for i, (label, im) in enumerate(loaded):
        x = 8 + i * (W + 8)
        draw.rectangle((x, 28, x + W - 1, 28 + H - 1), fill=(38, 48, 68, 255))
        draw.line((x, 28 + GROUND_Y, x + W - 1, 28 + GROUND_Y), fill=(250, 204, 21, 180))
        sheet.alpha_composite(im, (x, 28))
        bb = im.getbbox()
        bh = (bb[3] - bb[1]) if bb else 0
        draw.text((x + 6, 28 + H + 3), f"{label} ({bh}px)", fill=(226, 232, 240, 255))
    sheet.save(DOCS / "review_roster_compare.png", optimize=True)


def main() -> None:
    DOCS.mkdir(parents=True, exist_ok=True)
    ROSTER_OUT.mkdir(parents=True, exist_ok=True)
    MOTION_OUT.mkdir(parents=True, exist_ok=True)
    POWERS_OUT.mkdir(parents=True, exist_ok=True)

    print("1/4 Extracting and normalizing Chapolin 16-bit sheets...")
    c_loc = normalize_character_sheet(RAW / "chapolim_locomotion_idle.jpg", ref_indices=[0, 1, 2, 3])
    c_aux = normalize_character_sheet(RAW / "chapolim_rush_aux.jpg", ref_indices=[8, 9, 11])
    c_spc = normalize_character_sheet(
        RAW / "chapolim_specials.jpg",
        ref_indices=[0, 3, 5, 6],
        pre_clean={1: strip_clipped_beam, 2: keep_largest_component},
    )

    def put_seq(target: dict, prefix: str, seq: list):
        for i, item in enumerate(seq):
            target[f"{prefix}-{i}"] = item

    # Idle (ensure idle-0 and idle-3 are distinct raw frames!)
    idle_src = [place_in_frame(c_loc[i]) for i in range(4)]
    idle10 = [
        idle_src[0],  # 0: alert fighting stance
        idle_src[1],  # 1: chest-up inhale
        idle_src[3],  # 2: proud mallet-at-hip
        idle_src[1],  # 3: distinct from idle-0 for breathing test
        idle_src[0],  # 4
        idle_src[2],  # 5: alert antennae tilt
        idle_src[2],  # 6
        idle_src[3],  # 7
        idle_src[1],  # 8
        idle_src[0],  # 9
    ]

    walk_order_18 = [0, 0, 1, 1, 2, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 6, 7, 7]
    walk8 = [place_in_frame(c_loc[i]) for i in range(4, 12)]
    walk18 = [walk8[i] for i in walk_order_18]
    stride_items, contact_gait = build_direct_crossing_stride(walk8, step=23.0)

    stepin = [place_in_frame(c_aux[0], dx=2), place_in_frame(c_aux[1], dx=4)]
    rush = [
        place_in_frame(c_aux[2], dx=4),
        place_in_frame(c_aux[3], dx=5, airborne=2),
        place_in_frame(c_aux[4], dx=4),
        place_in_frame(c_aux[5], dx=5),
        place_in_frame(c_aux[6], dx=5, airborne=3),
        place_in_frame(c_aux[7], dx=4),
    ]
    brake = [place_in_frame(c_aux[8], dx=-2), idle_src[0]]
    dash = [rush[0], rush[1], rush[4], rush[5]]
    turn = [place_in_frame(c_aux[9]), idle_src[0]]
    jump = [place_in_frame(c_aux[0]), place_in_frame(c_aux[10], airborne=12), place_in_frame(c_aux[10], airborne=16), place_in_frame(c_aux[10], airborne=10)]
    fall = [place_in_frame(c_aux[10], airborne=10), place_in_frame(c_aux[10], airborne=5), place_in_frame(c_aux[10], airborne=2)]
    land = [place_in_frame(c_aux[0]), idle_src[2], idle_src[0]]
    defend = [idle_src[0], place_in_frame(c_aux[11]), place_in_frame(c_aux[11], dx=-1), place_in_frame(c_aux[11])]
    parry = [place_in_frame(c_aux[11]), place_in_frame(c_spc[10], dx=2)]
    charge = [idle_src[0], place_in_frame(c_spc[0]), place_in_frame(c_spc[0], dy=-1), place_in_frame(c_spc[0]), place_in_frame(c_spc[0], dy=-1), place_in_frame(c_spc[0])]
    hit = [place_in_frame(c_aux[8], dx=-5), place_in_frame(c_aux[8], dx=-2), idle_src[5 if len(idle_src) > 5 else 2]]
    knockdown = [place_in_frame(c_aux[8], dx=-4), place_in_frame(c_spc[11], dx=-2, center_mode="bbox"), place_in_frame(c_spc[11], center_mode="bbox")]
    getup = [place_in_frame(c_spc[11], center_mode="bbox"), place_in_frame(c_aux[0]), idle_src[0]]

    # 3 distinct native 5-frame melee combos
    c1 = [place_in_frame(c_aux[9]), place_in_frame(c_spc[5], dx=2), place_in_frame(c_spc[2], dx=5), place_in_frame(c_spc[4], dx=3), idle_src[0]]
    c2 = [place_in_frame(c_spc[3]), place_in_frame(c_spc[10], dx=2), place_in_frame(c_spc[9], dx=5), place_in_frame(c_spc[6], dx=2), idle_src[0]]
    c3 = [place_in_frame(c_spc[7]), place_in_frame(c_spc[8], dx=3, airborne=5), place_in_frame(c_spc[9], dx=6), place_in_frame(c_spc[6], dx=2), idle_src[0]]

    chblast = [idle_src[0], place_in_frame(c_spc[0]), place_in_frame(c_spc[1], dx=2), place_in_frame(c_spc[2], dx=3), idle_src[0]]
    chipote = [place_in_frame(c_spc[3]), place_in_frame(c_spc[4], dx=3), place_in_frame(c_spc[5], dx=2), place_in_frame(c_spc[5]), place_in_frame(c_spc[6]), idle_src[0]]
    megamarreta = [
        place_in_frame(c_spc[7]),
        place_in_frame(c_spc[8], dx=3, airborne=8),
        place_in_frame(c_spc[8], dx=4, airborne=10),
        place_in_frame(c_spc[9], dx=6),
        place_in_frame(c_spc[9], dx=5),
        place_in_frame(c_spc[6]),
    ]

    grouped: dict[str, tuple[Image.Image, tuple[int, int]]] = {}
    put_seq(grouped, "idle", idle10)
    put_seq(grouped, "walk", walk18)
    put_seq(grouped, "stepin", stepin)
    put_seq(grouped, "rush", rush)
    put_seq(grouped, "brake", brake)
    put_seq(grouped, "dash", dash)
    put_seq(grouped, "turn", turn)
    put_seq(grouped, "jump", jump)
    put_seq(grouped, "fall", fall)
    put_seq(grouped, "land", land)
    put_seq(grouped, "defend", defend)
    put_seq(grouped, "parry", parry)
    put_seq(grouped, "charge", charge)
    put_seq(grouped, "hit", hit)
    put_seq(grouped, "knockdown", knockdown)
    put_seq(grouped, "getup", getup)
    put_seq(grouped, "punch", [idle_src[0], *c1])
    put_seq(grouped, "kick", [idle_src[0], *c2])
    put_seq(grouped, "special", [idle_src[0], chblast[1], chblast[2], chblast[3], chblast[4], idle_src[0]])
    put_seq(grouped, "launch", [
        idle_src[0], place_in_frame(c_spc[0]), chblast[1],
        chblast[2], chblast[2], chblast[3],
        chblast[3], idle_src[2], idle_src[0],
    ])
    for j, seq in enumerate([c1, c2, c3], 1):
        for i, item in enumerate(seq, 1):
            grouped[f"combo-{j}-{i}"] = item
    put_seq(grouped, "chblast", chblast)
    put_seq(grouped, "chipote", chipote)
    put_seq(grouped, "megamarreta", megamarreta)
    grouped.update(stride_items)

    print("2/4 Packing roster strip & fighter-motion atlas...")
    roster_keys = ["idle-0", "idle-1", "idle-3", "idle-5", "walk-0", "walk-4", "walk-9", "walk-13", "punch-3", "kick-3", "defend-1", "charge-2"]
    contacts = compute_walk_contacts([im for im, _ in walk18])
    meta = shelf_pack_atlas("chapolim", grouped, contacts, contact_gait, roster_keys, ROSTER_OUT, MOTION_OUT)
    print(f"   chapolim: {meta['frameCount']} frames, size {meta['size']}, launchTrack={meta['launchTrack']}, punch={meta['punchSocket']}, cast={meta['castSocket']}")

    print("3/4 Packing separate Chapolin VFX & mallet prop sheet...")
    vfx_cells = pack_vfx_sheet(RAW / "chapolim_vfx.jpg", POWERS_OUT / "chapolim-vfx.png")

    print("4/4 Generating review contact sheets & frame map...")
    make_contact_sheet("Chapolin Colorado (Native 16-bit) — Key Frames & Crossing Walk / Rush (V7.33)", [
        ("Idle (10)", [(f"idle-{k}", idle10[k][0]) for k in range(10)]),
        ("Walk (8 cross)", [(f"w{k}" + ("*" if k in (2, 6) else ""), walk8[k][0]) for k in range(8)]),
        ("StepIn/Rush", [("stepin", stepin[0][0]), *[(f"rush-{k}", rush[k][0]) for k in range(6)], ("brake", brake[0][0])]),
        ("Air / Guard", [("turn", turn[0][0]), ("jump", jump[1][0]), ("fall", fall[0][0]), ("land", land[0][0]), ("defend", defend[1][0]), ("parry", parry[1][0]), ("charge", charge[1][0]), ("hit", hit[0][0]), ("kd", knockdown[1][0])]),
        ("Combo 1 (5)", [(f"c1-{k+1}", c1[k][0]) for k in range(5)]),
        ("Combo 2 (5)", [(f"c2-{k+1}", c2[k][0]) for k in range(5)]),
        ("Combo 3 (5)", [(f"c3-{k+1}", c3[k][0]) for k in range(5)]),
        ("CH Blast", [(f"ch-{k}", chblast[k][0]) for k in range(5)]),
        ("Chipote", [(f"cp-{k}", chipote[k][0]) for k in range(6)]),
        ("MegaMarreta", [(f"mm-{k}", megamarreta[k][0]) for k in range(6)]),
    ], DOCS / "review_base.png")

    vfx_names = [
        "punch-arc-1", "mallet-arc-2", "mallet-slam-3", "ch-heart-bolt",
        "ch-muzzle", "chipote-spin", "mega-mallet", "bonk-burst",
        "antenna-spark", "crater-wave", "hit-spark", "speed-trail",
    ]
    make_contact_sheet("Chapolin Separate VFX & Weapon Props Sheet (V7.33)", [
        ("VFX R1", [(vfx_names[k], vfx_cells[k]) for k in range(4)]),
        ("VFX R2", [(vfx_names[k], vfx_cells[k]) for k in range(4, 8)]),
        ("VFX R3", [(vfx_names[k], vfx_cells[k]) for k in range(8, 12)]),
    ], DOCS / "review_vfx.png")

    make_roster_comparison(grouped["idle-0"][0])

    frame_map = {
        "cellSize": [W, H],
        "baselineY": GROUND_Y,
        "centerX": CENTER_X,
        "targetBodyHeight": TARGET_BODY_HEIGHT,
        "forms": {"chapolim": meta},
        "vfx": {
            "chapolim": {"file": "game/assets/powers/chapolim-vfx.png", "grid": [4, 3], "cellSize": [192, 128], "frames": vfx_names},
        },
    }
    (DOCS / "frame-map.json").write_text(json.dumps(frame_map, indent=2) + "\n")
    print("Done packing Chapolin sprites & VFX!")


if __name__ == "__main__":
    main()
