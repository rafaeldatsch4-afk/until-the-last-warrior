"""Pack Spider-Man (Classic & Iron Spider) native 16-bit pixel-art spritesheets,
anatomical crossing-walk stride cels (zero row shearing), 4-stage combat locomotion
clips (stepin/rush/brake), and separate Web & Iron Spider VFX sheets for UTLW.

Classic Spider-Man is 100% native from its 4 generated 4x3 sheets.
Iron Spider uses its native idle/walk/transform/VFX sheets and converts the
aligned Classic combat/rush/special poses into matching metallic crimson-gold
Iron Spider armor with the extracted 4-pincer golden mechanical back rig.

Usage (from repo root):
    python3 scripts/pack-spiderman-sprites.py
"""
from __future__ import annotations

import json
import math
from collections import deque
from pathlib import Path
from statistics import median
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "docs" / "art" / "spiderman" / "raw"
DOCS = ROOT / "docs" / "art" / "spiderman"
ROSTER_OUT = ROOT / "game" / "assets" / "roster"
MOTION_OUT = ROOT / "game" / "assets" / "fighter-motion"
POWERS_OUT = ROOT / "game" / "assets" / "powers"

W, H = 192, 128
NEAREST = Image.Resampling.NEAREST
GROUND_Y = 126
CENTER_X = 96
TARGET_BODY_HEIGHT = 65  # Agile proportion vs Goku (64), DIO (66), Tanjiro (68), Kashimo (68)


def is_green_key(r: int, g: int, b: int, strict: bool = False) -> bool:
    # Protects cyan Iron Spider eye lenses & VFX (high G AND high B) as well as gold/white/red/blue.
    if strict:
        return g >= 170 and r <= 115 and b <= 115 and (g - r) >= 80 and (g - b) >= 80
    return g >= 130 and (g - r) >= 50 and (g - b) >= 50


def remove_background(im: Image.Image, remove_interior: bool = True, keep_small_fx: bool = False) -> Image.Image:
    """Remove solid #00FF00 background via exterior BFS + strict interior pass + cyan-safe defringe."""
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
            if adj and g > b + 28 and g > r + 24:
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
    """Estimate (hip_x, head_top_y, foot_bottom_y) ignoring thin back-rig tips."""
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
            centers.append(xs[len(xs) // 2])
    hip_x = round(median(centers)) if centers else w // 2
    return hip_x, head_y, foot_y


def detect_wrist_socket(im: Image.Image) -> tuple[int, int]:
    """Find forward hand/wrist socket coordinate inside a 192x128 frame."""
    w, h = im.size
    px = im.load()
    pts = []
    for y in range(18, h - 10):
        xs = [x for x in range(w) if px[x, y][3] > 0]
        if xs:
            pts.append((xs[-1], y))
    if not pts:
        return (124, 84)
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
    socket_override: tuple[int, int] | None = None,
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
    socket = socket_override if socket_override else detect_wrist_socket(canvas)
    return canvas, socket


def extract_pincer_rig_from_tr3(tr3: Image.Image) -> Image.Image:
    """Extract the bold, complete 4-legged golden mechanical spider rig from
    transform-3 (where all 4 golden arms flare wide behind the shoulders in pure
    empty space), keeping both gold shading and its crisp dark pixel outline.
    """
    canvas, _ = place_in_frame(tr3)
    px = canvas.load()
    hip_x, head_y, foot_y = measure_body_torso_and_height(canvas)
    rig = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    rp = rig.load()

    def is_gold_px(r: int, g: int, b: int, a: int) -> bool:
        return a >= 128 and r >= 100 and g >= 72 and (r - b) >= 24

    def is_dark_px(r: int, g: int, b: int, a: int) -> bool:
        return a >= 128 and r < 72 and g < 66 and b < 62

    # First pass: take all gold/dark-outlined appendage pixels clearly outside the
    # central red torso/head box (left wing x < hip_x-10, right wing x > hip_x+12).
    # Keep them slightly lower than the head? No, all 4 pincers arch above/behind shoulders!
    for y in range(max(2, head_y - 22), min(H - 2, foot_y - 10)):
        for x in range(2, W - 2):
            r, g, b, a = px[x, y]
            if a < 128:
                continue
            dx = x - hip_x
            # Exclude the red head/neck/central torso/thighs
            if -13 <= dx <= 15 and y >= head_y:
                continue
            # Exclude the extended right arm/gauntlet/fist region
            if dx > 14 and y > head_y + 20:
                continue
            # Exclude lower-left knee/calf/boot
            if dx < -10 and y > foot_y - 26:
                continue
            if is_gold_px(r, g, b, a):
                rp[x, y] = (r, g, b, 255)

    # Dilate gold mask by 1px to recover dark outlines belonging strictly to the pincers
    gold_copy = [[rp[x, y][3] > 0 for x in range(W)] for y in range(H)]
    for y in range(1, H - 1):
        for x in range(1, W - 1):
            if gold_copy[y][x]:
                continue
            r, g, b, a = px[x, y]
            if not is_dark_px(r, g, b, a):
                continue
            if any(gold_copy[y + oy][x + ox] for ox in (-1, 0, 1) for oy in (-1, 0, 1)):
                rp[x, y] = (28, 18, 12, 255)

    # Keep only connected components >= 16 px so zero stray dots survive
    seen = bytearray(W * H)
    for y in range(H):
        for x in range(W):
            idx = y * W + x
            if seen[idx] or rp[x, y][3] == 0:
                continue
            comp = []
            cq = deque([(x, y)])
            seen[idx] = 1
            while cq:
                cx, cy = cq.popleft()
                comp.append((cx, cy))
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 0 <= nx < W and 0 <= ny < H:
                        nidx = ny * W + nx
                        if not seen[nidx] and rp[nx, ny][3] > 0:
                            seen[nidx] = 1
                            cq.append((nx, ny))
            if len(comp) < 16:
                for cx, cy in comp:
                    rp[cx, cy] = (0, 0, 0, 0)

    # Scale rig slightly to match the sleek compact native idle proportions (~82%)
    bbox = rig.getbbox()
    if bbox:
        l, t, r, b = bbox
        cropped = rig.crop(bbox)
        nw = max(1, round(cropped.width * 0.84))
        nh = max(1, round(cropped.height * 0.84))
        scaled = cropped.resize((nw, nh), NEAREST)
        out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        out.paste(scaled, (CENTER_X - nw // 2 - 2, 74 - nh // 2), scaled)
        return out
    return rig


def recolor_to_iron_spider(im: Image.Image) -> Image.Image:
    """Convert a Classic red-and-blue Spider-Man pose into metallic crimson-and-gold
    Iron Spider armor with glowing cyan eye lenses, golden boots, golden forearm
    highlights, and a gleaming golden chest spider emblem.
    """
    out = im.copy().convert("RGBA")
    w, h = out.size
    px = out.load()
    hip_x, head_y, foot_y = measure_body_torso_and_height(out)
    body_h = max(1, foot_y - head_y)

    # Locate true white eye lenses (upper 30% of body, neutral bright)
    eye_pixels = set()
    for y in range(head_y, min(h, head_y + int(body_h * 0.30))):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a < 128:
                continue
            if r >= 185 and g >= 185 and b >= 185 and max(r, g, b) - min(r, g, b) <= 38:
                eye_pixels.add((x, y))

    # Measure chest center row (around rel_y = 0.28..0.44) for gold spider crest
    chest_xs: list[int] = []
    for y in range(head_y + int(body_h * 0.26), min(h, head_y + int(body_h * 0.44))):
        xs = [x for x in range(w) if px[x, y][3] > 128]
        if xs:
            chest_xs.extend([x for x in xs if abs(x - hip_x) <= 14])
    chest_cx = round(median(chest_xs)) if chest_xs else hip_x
    chest_cy = head_y + int(body_h * 0.34)

    # Recolor suit cleanly into metallic Iron Spider crimson + gold
    for y in range(h):
        rel_y = (y - head_y) / body_h
        for x in range(w):
            r, g, b, a = px[x, y]
            if a < 128:
                continue
            if (x, y) in eye_pixels:
                lum = (r + g + b) / 3.0
                px[x, y] = (210, 250, 255, 255) if lum >= 230 else (72, 212, 248, 255)
                continue

            # Classic blue suit regions -> rich metallic dark-crimson armor
            if b > 70 and (b - r) >= 20 and b >= g:
                lum = (r * 0.25 + g * 0.35 + b * 0.40) / 255.0
                if lum < 0.32:
                    px[x, y] = (86, 14, 22, 255)
                elif lum < 0.48:
                    px[x, y] = (128, 20, 28, 255)
                elif lum < 0.64:
                    px[x, y] = (168, 28, 36, 255)
                else:
                    px[x, y] = (206, 48, 48, 255)
                continue

            # Classic red suit regions -> metallic ruby-crimson + golden boots & gauntlets
            if r > 80 and (r - b) >= 25 and (r - g) >= 18:
                lum = (r * 0.55 + g * 0.25 + b * 0.20) / 255.0
                # Golden armor boots (bottom 24% of height)
                if rel_y >= 0.76:
                    if lum < 0.36:
                        px[x, y] = (146, 102, 22, 255)
                    elif lum < 0.52:
                        px[x, y] = (198, 148, 36, 255)
                    elif lum < 0.68:
                        px[x, y] = (234, 192, 70, 255)
                    else:
                        px[x, y] = (254, 232, 134, 255)
                # Golden shoulder/collar rim & extended forearm highlight
                elif (0.20 <= rel_y <= 0.36 and abs(x - chest_cx) <= 10 and lum >= 0.62):
                    px[x, y] = (238, 196, 74, 255)
                elif (0.26 <= rel_y <= 0.56 and (x - hip_x) >= 15 and lum >= 0.46):
                    px[x, y] = (224, 176, 54, 255) if lum < 0.65 else (252, 224, 118, 255)
                else:
                    if lum < 0.36:
                        px[x, y] = (102, 16, 22, 255)
                    elif lum < 0.52:
                        px[x, y] = (148, 22, 28, 255)
                    elif lum < 0.68:
                        px[x, y] = (190, 34, 38, 255)
                    else:
                        px[x, y] = (226, 66, 56, 255)
                continue

            # Dark web-line intersections / emblem on chest -> warm gold crest lines
            if 0.24 <= rel_y <= 0.44 and abs(x - chest_cx) <= 7 and r < 72 and g < 60 and b < 60:
                px[x, y] = (236, 192, 66, 255)

    # Stamp a crisp minimal 7x5 golden spider-crest diamond on torso center if inside opaque suit
    if 0 <= chest_cy < h and 0 <= chest_cx < w:
        crest = [
            (-3, -2), (-2, -1), (2, -1), (3, -2),
            (-1, 0), (0, 0), (1, 0), (2, 0),
            (-2, 1), (-1, 1), (0, 1), (1, 1), (2, 1),
            (-3, 2), (-1, 2), (1, 2), (3, 2),
        ]
        for ox, oy in crest:
            tx, ty = chest_cx + ox, chest_cy + oy
            if 0 <= tx < w and 0 <= ty < h and px[tx, ty][3] > 128:
                px[tx, ty] = (246, 208, 86, 255) if abs(ox) <= 1 else (216, 164, 42, 255)

    return out


def make_iron_pose(
    classic_cell: Image.Image,
    pincer_rig: Image.Image,
    dx: int = 0,
    dy: int = 0,
    airborne: int = 0,
    rig_angle: float = 0.0,
    rig_dx: int = 0,
    rig_dy: int = 0,
    attach_rig: bool = True,
    center_mode: str = "hip",
) -> tuple[Image.Image, tuple[int, int]]:
    armor = recolor_to_iron_spider(classic_cell)
    fg, socket = place_in_frame(armor, dx=dx, dy=dy, airborne=airborne, center_mode=center_mode)
    if not attach_rig:
        return fg, socket

    # Align bold pincer rig behind the upper back/shoulders of the placed pose
    hip_x, head_y, foot_y = measure_body_torso_and_height(fg)
    body_h = foot_y - head_y
    rig = pincer_rig
    if abs(rig_angle) > 0.5:
        rig = rig.rotate(rig_angle, resample=NEAREST, expand=False, center=(CENTER_X, 74))

    shift_x = (hip_x - CENTER_X) - 3 + rig_dx
    shift_y = (head_y - 62) + (5 if body_h < 50 else 0) + rig_dy

    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    shifted_rig = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    shifted_rig.paste(rig, (shift_x, shift_y), rig)
    out.alpha_composite(shifted_rig)
    out.alpha_composite(fg)
    bbox = out.getbbox()
    if bbox:
        l, t, r, b = bbox
        ox = max(0, 1 - l) - max(0, r - (W - 1))
        oy = max(0, 1 - t) - max(0, b - (H - 1))
        if ox or oy:
            clamped = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            clamped.paste(out, (ox, oy), out)
            out = clamped
            socket = (max(1, min(W - 2, socket[0] + ox)), max(1, min(H - 2, socket[1] + oy)))
    return out, socket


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


def make_roster_comparison(base_idle: Image.Image, iron_idle: Image.Image) -> None:
    names = ["Goku", "Tanjiro", "Kashimo", "Batman (legacy)", "Spider-Man Classic", "Iron Spider"]
    imgs = [
        Image.open(ROSTER_OUT / "goku-v1.png").crop((0, 0, W, H)),
        Image.open(ROSTER_OUT / "tanjiro-v1.png").crop((0, 0, W, H)),
        Image.open(ROSTER_OUT / "kashimo-v1.png").crop((0, 0, W, H)),
        Image.open(ROSTER_OUT / "batman-v1.png").crop((0, 0, W, H)),
        base_idle,
        iron_idle,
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

    print("1/4 Extracting and normalizing Spider-Man Classic & Iron Spider sheets...")
    b_loc = normalize_character_sheet(RAW / "spiderman_base_locomotion_idle.jpg", ref_indices=[0, 1, 2, 3])
    b_aux = normalize_character_sheet(RAW / "spiderman_base_rush_aux.jpg", ref_indices=[0, 1, 9, 11])
    b_cmb = normalize_character_sheet(RAW / "spiderman_base_combat_combos.jpg", ref_indices=[0, 1, 3, 4])
    b_spc = normalize_character_sheet(RAW / "spiderman_base_specials_transform.jpg", ref_indices=[0, 1, 2, 6])
    # Match Iron Spider crouched head-to-foot height tightly to Classic Spider-Man (ignoring tall pincers)
    i_loc = normalize_character_sheet(RAW / "spiderman_iron_locomotion_idle.jpg", ref_indices=[0, 1, 2, 3], extra_scale=0.95)
    # 🤟 Wrist Web Shoot + Spider-Sense Dodge sheet (Rows 1-2 Classic, Row 3 Iron Spider)
    s_ts = normalize_character_sheet(RAW / "spiderman_thwip_sense_sheet.jpg", ref_indices=[0, 1, 2, 3])

    # Extract bold, complete 4-pincer golden mechanical back rig from transform-3 (flared wide in open green space)
    pincer_rig = extract_pincer_rig_from_tr3(b_spc[11])

    def put_seq(target: dict, prefix: str, seq: list):
        for i, item in enumerate(seq):
            target[f"{prefix}-{i}"] = item

    # --- CLASSIC SPIDER-MAN (`spiderman`) — 100% NATIVE ---
    b_idle_src = [place_in_frame(b_loc[0]), place_in_frame(b_loc[1]), place_in_frame(b_loc[2]), place_in_frame(b_loc[3])]
    b_idle10 = [
        b_idle_src[0], b_idle_src[1], b_idle_src[3], b_idle_src[1],
        b_idle_src[0], b_idle_src[1], b_idle_src[2], b_idle_src[2],
        b_idle_src[3], b_idle_src[1],
    ]
    b_walk8 = [place_in_frame(b_loc[i]) for i in range(4, 12)]
    walk_order_18 = [0, 0, 1, 1, 2, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 6, 7, 7]
    b_walk18 = [b_walk8[i] for i in walk_order_18]
    b_stride_items, b_contact_gait = build_direct_crossing_stride(b_walk8, step=24.0)

    # 4-stage combat locomotion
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
    # Alert Spider-Sense ready crouch instead of crossed-arm block!
    b_defend = [b_idle_src[0], place_in_frame(s_ts[3]), place_in_frame(s_ts[3], dx=-1), place_in_frame(s_ts[3])]
    b_sense_dodge = [
        place_in_frame(s_ts[4], dx=-2),  # 0: deep duck-weave under punch
        place_in_frame(s_ts[5], dx=-5),  # 1: matrix backward lean
        place_in_frame(s_ts[6], dx=-2),  # 2: agile side-slip
    ]
    # 🤟 Wrist-launcher thwip Ki Blast sequence
    b_thwip = [
        place_in_frame(s_ts[0]),         # 0: wrist-cock windup
        place_in_frame(s_ts[1], dx=2),   # 1: snapping arm forward forming 🤟
        place_in_frame(s_ts[2], dx=4),   # 2: full crisp 🤟 wrist-launcher release
        place_in_frame(s_ts[1], dx=3),   # 3: recoil hold
        b_idle_src[0],                   # 4: return ready
    ]
    b_parry = [place_in_frame(s_ts[7]), place_in_frame(b_spc[6], dx=2)]
    b_charge = [b_idle_src[0], place_in_frame(b_cmb[8]), place_in_frame(b_cmb[8], dy=-1), place_in_frame(b_cmb[8]), place_in_frame(b_cmb[8], dy=-1), place_in_frame(b_cmb[8])]
    b_ki = [b_idle_src[0], b_thwip[0], b_thwip[1], b_thwip[2], b_thwip[3], b_idle_src[0]]
    b_hit = [place_in_frame(b_cmb[11], dx=-4), place_in_frame(b_cmb[11], dx=-2), b_idle_src[2]]
    b_knock = [place_in_frame(b_cmb[11], dx=-4), place_in_frame(b_spc[7], dx=-2), place_in_frame(b_spc[7])]
    b_getup = [place_in_frame(b_spc[7]), place_in_frame(b_aux[0]), b_idle_src[0]]

    # 5-frame melee combos
    b_c1 = [place_in_frame(b_cmb[0]), place_in_frame(b_cmb[1], dx=3), place_in_frame(b_cmb[2], dx=5), place_in_frame(b_cmb[3], dx=2), b_idle_src[0]]
    b_c2 = [place_in_frame(b_cmb[4]), place_in_frame(b_cmb[5], dx=3), place_in_frame(b_cmb[6], dx=5), place_in_frame(b_cmb[7], dx=3), b_idle_src[0]]
    b_c3 = [place_in_frame(b_cmb[8]), place_in_frame(b_cmb[9], dx=3, airborne=3), place_in_frame(b_cmb[10], dx=5, airborne=8), place_in_frame(b_cmb[7], dx=3), b_idle_src[0]]

    # Specials & grounded transform
    b_webpull = [place_in_frame(s_ts[0]), place_in_frame(s_ts[2], dx=3), place_in_frame(b_spc[2], dx=-2), place_in_frame(b_cmb[9], dx=4), place_in_frame(b_spc[3], dx=2)]
    b_maxspider = [place_in_frame(b_spc[4]), place_in_frame(b_spc[5], dx=5, airborne=8), place_in_frame(b_cmb[10], dx=5, airborne=10), place_in_frame(b_cmb[6], dx=4, airborne=4), place_in_frame(b_spc[5], dx=6, airborne=7), place_in_frame(b_spc[3])]
    b_transform = [
        place_in_frame(b_spc[8]),  # 0: classic charging
        place_in_frame(b_spc[8], dy=-1),  # 1: power surge
        place_in_frame(b_spc[9]),  # 2: half-armored gold nano plating
        place_in_frame(b_spc[10]), # 3: iron spider crouch w/ unfolding pincers
        place_in_frame(b_spc[11]), # 4: iron spider heroic stance
        place_in_frame(i_loc[0]),  # 5: iron spider idle ready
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
    put_seq(base_grouped, "sense-dodge", b_sense_dodge)
    put_seq(base_grouped, "thwip", b_thwip)
    put_seq(base_grouped, "parry", b_parry)
    put_seq(base_grouped, "charge", b_charge)
    put_seq(base_grouped, "ki", b_ki)
    put_seq(base_grouped, "hit", b_hit)
    put_seq(base_grouped, "knockdown", b_knock)
    put_seq(base_grouped, "getup", b_getup)
    put_seq(base_grouped, "punch", [b_idle_src[0], *b_c1])
    put_seq(base_grouped, "kick", [b_idle_src[0], *b_c2])
    put_seq(base_grouped, "special", [b_idle_src[0], b_thwip[0], b_thwip[1], b_thwip[2], place_in_frame(b_spc[2], dx=-2), b_idle_src[0]])
    put_seq(base_grouped, "launch", [
        b_idle_src[0], place_in_frame(b_cmb[0]), b_thwip[0],
        b_thwip[1], b_thwip[2], b_thwip[2],
        place_in_frame(b_spc[2], dx=-1), b_idle_src[3], b_idle_src[0],
    ])
    for j, seq in enumerate([b_c1, b_c2, b_c3], 1):
        for i, item in enumerate(seq, 1):
            base_grouped[f"combo-{j}-{i}"] = item
    put_seq(base_grouped, "webpull", b_webpull)
    put_seq(base_grouped, "maxspider", b_maxspider)
    put_seq(base_grouped, "transform", b_transform)
    base_grouped.update(b_stride_items)

    # --- IRON SPIDER (`spiderman_ssj`) — native idle/walk/thwip/dodge/transform + armor-recolored pincer combat ---
    i_idle_src = [place_in_frame(i_loc[0]), place_in_frame(i_loc[1]), place_in_frame(i_loc[2]), place_in_frame(i_loc[3])]
    i_idle10 = [
        i_idle_src[0], i_idle_src[1], i_idle_src[3], i_idle_src[1],
        i_idle_src[0], i_idle_src[2], i_idle_src[2], i_idle_src[1],
        i_idle_src[3], i_idle_src[0],
    ]
    i_walk8 = [place_in_frame(i_loc[k]) for k in range(4, 12)]
    i_walk18 = [i_walk8[k] for k in walk_order_18]
    i_stride_items, i_contact_gait = build_direct_crossing_stride(i_walk8, step=24.0)

    def ip(cell: Image.Image, **kw):
        return make_iron_pose(cell, pincer_rig, **kw)

    i_stepin = [ip(b_aux[0], dx=2, rig_angle=-12, rig_dy=6), ip(b_aux[1], dx=4, rig_angle=-14, rig_dy=2)]
    i_rush = [
        ip(b_aux[2], dx=4, rig_angle=-20, rig_dx=-4, rig_dy=2),
        ip(b_aux[3], dx=5, airborne=2, rig_angle=-22, rig_dx=-4, rig_dy=2),
        ip(b_aux[4], dx=4, rig_angle=-20, rig_dx=-4, rig_dy=2),
        ip(b_aux[5], dx=5, rig_angle=-20, rig_dx=-4, rig_dy=2),
        ip(b_aux[6], dx=5, airborne=3, rig_angle=-24, rig_dx=-4, rig_dy=2),
        ip(b_aux[7], dx=4, rig_angle=-20, rig_dx=-4, rig_dy=2),
    ]
    i_brake = [ip(b_aux[8], dx=-2, rig_angle=16, rig_dx=2), i_idle_src[0]]
    i_dash = [i_rush[0], i_rush[1], i_rush[4], i_rush[5]]
    i_turn = [ip(b_aux[9], rig_angle=6), i_idle_src[0]]
    i_jump = [ip(b_aux[0], rig_angle=-10, rig_dy=6), ip(b_aux[10], airborne=12, rig_angle=-14), ip(b_aux[10], airborne=16, rig_angle=-14), ip(b_aux[10], airborne=10, rig_angle=-10)]
    i_fall = [ip(b_aux[10], airborne=11, rig_angle=-6), ip(b_aux[10], airborne=5, rig_angle=-4), ip(b_aux[10], airborne=2, rig_angle=-2)]
    i_land = [ip(b_aux[0], rig_angle=-8, rig_dy=6), i_idle_src[2], i_idle_src[0]]
    # Alert Iron Spider-Sense ready crouch
    i_defend = [i_idle_src[0], ip(s_ts[3], rig_angle=6), ip(s_ts[3], dx=-1, rig_angle=8), ip(s_ts[3], rig_angle=6)]
    i_sense_dodge = [
        place_in_frame(s_ts[10], dx=-2),  # 0: native armored duck-weave
        place_in_frame(s_ts[11], dx=-5),  # 1: native armored matrix backward lean
        ip(s_ts[6], dx=-2, rig_angle=12), # 2: agile side-slip
    ]
    # Native Iron Spider 🤟 wrist-launcher thwip Ki Blast
    i_thwip = [
        place_in_frame(s_ts[8]),          # 0: native armored wrist-cock
        place_in_frame(s_ts[9], dx=2),    # 1: native armored 🤟 wrist aim
        place_in_frame(s_ts[9], dx=4),    # 2: native armored 🤟 release
        place_in_frame(s_ts[9], dx=2),    # 3: recoil hold
        i_idle_src[0],                    # 4: return ready
    ]
    i_parry = [ip(s_ts[7], rig_angle=8), ip(b_spc[6], dx=2, rig_angle=-6)]
    i_charge = [i_idle_src[0], place_in_frame(b_spc[10]), place_in_frame(b_spc[10], dy=-1), place_in_frame(b_spc[11]), place_in_frame(b_spc[11], dy=-1), place_in_frame(b_spc[10])]
    i_ki = [i_idle_src[0], i_thwip[0], i_thwip[1], i_thwip[2], i_thwip[3], i_idle_src[0]]
    i_hit = [ip(b_cmb[11], dx=-4, rig_angle=18), ip(b_cmb[11], dx=-2, rig_angle=14), i_idle_src[2]]
    i_knock = [ip(b_cmb[11], dx=-4, rig_angle=18), ip(b_spc[7], dx=-2, attach_rig=False), ip(b_spc[7], attach_rig=False)]
    i_getup = [ip(b_spc[7], attach_rig=False), place_in_frame(b_spc[10]), i_idle_src[0]]

    i_c1 = [ip(b_cmb[0], rig_angle=6), ip(b_cmb[1], dx=3, rig_angle=-8), ip(b_cmb[2], dx=5, rig_angle=-12), ip(b_cmb[3], dx=2, rig_angle=0), i_idle_src[0]]
    i_c2 = [ip(b_cmb[4], rig_angle=4), ip(b_cmb[5], dx=3, rig_angle=-8), ip(b_cmb[6], dx=5, rig_angle=10), ip(b_cmb[7], dx=3, rig_angle=-10, rig_dy=6), i_idle_src[0]]
    i_c3 = [place_in_frame(b_spc[10]), ip(b_cmb[9], dx=3, airborne=3, rig_angle=-8), ip(b_cmb[10], dx=5, airborne=8, rig_angle=18, attach_rig=False), ip(b_cmb[7], dx=3, rig_angle=-10, rig_dy=6), i_idle_src[0]]

    i_ironweb = [i_thwip[0], i_thwip[2], ip(b_spc[2], dx=-2, rig_angle=14), ip(b_cmb[9], dx=4, rig_angle=-10), place_in_frame(b_spc[11])]
    i_ironmax = [place_in_frame(b_spc[10]), ip(b_spc[5], dx=5, airborne=8, rig_angle=-18), ip(b_cmb[10], dx=5, airborne=10, attach_rig=False), ip(b_cmb[6], dx=4, airborne=4, rig_angle=12), ip(b_spc[5], dx=6, airborne=7, rig_angle=-18), place_in_frame(b_spc[11])]

    iron_grouped: dict[str, tuple[Image.Image, tuple[int, int]]] = {}
    put_seq(iron_grouped, "idle", i_idle10)
    put_seq(iron_grouped, "walk", i_walk18)
    put_seq(iron_grouped, "stepin", i_stepin)
    put_seq(iron_grouped, "rush", i_rush)
    put_seq(iron_grouped, "brake", i_brake)
    put_seq(iron_grouped, "dash", i_dash)
    put_seq(iron_grouped, "turn", i_turn)
    put_seq(iron_grouped, "jump", i_jump)
    put_seq(iron_grouped, "fall", i_fall)
    put_seq(iron_grouped, "land", i_land)
    put_seq(iron_grouped, "defend", i_defend)
    put_seq(iron_grouped, "sense-dodge", i_sense_dodge)
    put_seq(iron_grouped, "thwip", i_thwip)
    put_seq(iron_grouped, "parry", i_parry)
    put_seq(iron_grouped, "charge", i_charge)
    put_seq(iron_grouped, "ki", i_ki)
    put_seq(iron_grouped, "hit", i_hit)
    put_seq(iron_grouped, "knockdown", i_knock)
    put_seq(iron_grouped, "getup", i_getup)
    put_seq(iron_grouped, "punch", [i_idle_src[0], *i_c1])
    put_seq(iron_grouped, "kick", [i_idle_src[0], *i_c2])
    put_seq(iron_grouped, "special", [i_idle_src[0], i_thwip[0], i_thwip[1], i_thwip[2], ip(b_spc[2], dx=-2, rig_angle=14), i_idle_src[0]])
    put_seq(iron_grouped, "launch", [
        i_idle_src[0], ip(b_cmb[0]), i_thwip[0],
        i_thwip[1], i_thwip[2], i_thwip[2],
        ip(b_spc[2], dx=-1, rig_angle=12), i_idle_src[3], i_idle_src[0],
    ])
    for j, seq in enumerate([i_c1, i_c2, i_c3], 1):
        for k, item in enumerate(seq, 1):
            iron_grouped[f"combo-{j}-{k}"] = item
    put_seq(iron_grouped, "ironweb", i_ironweb)
    put_seq(iron_grouped, "ironmax", i_ironmax)
    put_seq(iron_grouped, "transform", [place_in_frame(b_spc[10]), place_in_frame(b_spc[11]), i_idle_src[0], i_idle_src[1], i_idle_src[0]])
    iron_grouped.update(i_stride_items)

    print("2/4 Packing roster strips & fighter-motion atlases...")
    roster_keys = ["idle-0", "idle-1", "idle-3", "idle-6", "walk-0", "walk-4", "walk-9", "walk-13", "punch-3", "kick-3", "defend-1", "charge-2"]
    b_contacts = compute_walk_contacts([im for im, _ in b_walk18])
    i_contacts = compute_walk_contacts([im for im, _ in i_walk18])
    b_meta = shelf_pack_atlas("spiderman", base_grouped, b_contacts, b_contact_gait, roster_keys, ROSTER_OUT, MOTION_OUT)
    i_meta = shelf_pack_atlas("spiderman_ssj", iron_grouped, i_contacts, i_contact_gait, roster_keys, ROSTER_OUT, MOTION_OUT)
    print(f"   spiderman:     {b_meta['frameCount']} frames, size {b_meta['size']}, launchTrack={b_meta['launchTrack']}, punch={b_meta['punchSocket']}, cast={b_meta['castSocket']}")
    print(f"   spiderman_ssj: {i_meta['frameCount']} frames, size {i_meta['size']}, launchTrack={i_meta['launchTrack']}, punch={i_meta['punchSocket']}, cast={i_meta['castSocket']}")

    print("3/4 Packing separate Web & Iron Spider VFX sheets...")
    web_vfx = pack_vfx_sheet(RAW / "spiderman_web_vfx.jpg", POWERS_OUT / "spiderman-web-vfx.png")
    iron_vfx = pack_vfx_sheet(RAW / "spiderman_iron_vfx.jpg", POWERS_OUT / "spiderman-iron-vfx.png")

    print("4/4 Generating review contact sheets & frame map...")
    make_contact_sheet("Spider-Man Classic (Native 16-bit) — Key Frames, 🤟 Thwip & Spider-Sense (V7.32)", [
        ("Idle (10)", [(f"idle-{k}", b_idle10[k][0]) for k in range(10)]),
        ("Walk (8 cross)", [(f"w{k}" + ("*" if k in (2, 6) else ""), b_walk8[k][0]) for k in range(8)]),
        ("StepIn/Rush", [("stepin", b_stepin[0][0]), *[(f"rush-{k}", b_rush[k][0]) for k in range(6)], ("brake", b_brake[0][0])]),
        ("Air / Guard", [("turn", b_turn[0][0]), ("jump", b_jump[1][0]), ("fall", b_fall[0][0]), ("land", b_land[0][0]), ("defend", b_defend[1][0]), ("parry", b_parry[1][0]), ("charge", b_charge[1][0]), ("hit", b_hit[0][0]), ("kd", b_knock[1][0])]),
        ("Thwip / Sense", [*[(f"tw-{k}", b_thwip[k][0]) for k in range(5)], *[(f"sd-{k}", b_sense_dodge[k][0]) for k in range(3)]]),
        ("Combo 1 (5)", [(f"c1-{k+1}", b_c1[k][0]) for k in range(5)]),
        ("Combo 2 (5)", [(f"c2-{k+1}", b_c2[k][0]) for k in range(5)]),
        ("Combo 3 (5)", [(f"c3-{k+1}", b_c3[k][0]) for k in range(5)]),
        ("Web Pull", [(f"wp-{k}", b_webpull[k][0]) for k in range(5)]),
        ("Max Spider", [(f"ms-{k}", b_maxspider[k][0]) for k in range(6)]),
        ("Transform", [(f"tr-{k}", b_transform[k][0]) for k in range(6)]),
    ], DOCS / "review_base.png")

    make_contact_sheet("Iron Spider (spiderman_ssj) — Native Idle/Walk/Thwip/Dodge (V7.32)", [
        ("Idle (10)", [(f"idle-{k}", i_idle10[k][0]) for k in range(10)]),
        ("Walk (8 cross)", [(f"w{k}" + ("*" if k in (2, 6) else ""), i_walk8[k][0]) for k in range(8)]),
        ("StepIn/Rush", [("stepin", i_stepin[0][0]), *[(f"rush-{k}", i_rush[k][0]) for k in range(6)], ("brake", i_brake[0][0])]),
        ("Air / Guard", [("turn", i_turn[0][0]), ("jump", i_jump[1][0]), ("fall", i_fall[0][0]), ("land", i_land[0][0]), ("defend", i_defend[1][0]), ("parry", i_parry[1][0]), ("charge", i_charge[1][0]), ("hit", i_hit[0][0]), ("kd", i_knock[1][0])]),
        ("Thwip / Sense", [*[(f"tw-{k}", i_thwip[k][0]) for k in range(5)], *[(f"sd-{k}", i_sense_dodge[k][0]) for k in range(3)]]),
        ("Combo 1 (5)", [(f"c1-{k+1}", i_c1[k][0]) for k in range(5)]),
        ("Combo 2 (5)", [(f"c2-{k+1}", i_c2[k][0]) for k in range(5)]),
        ("Combo 3 (5)", [(f"c3-{k+1}", i_c3[k][0]) for k in range(5)]),
        ("Iron Web", [(f"iw-{k}", i_ironweb[k][0]) for k in range(5)]),
        ("Iron Max", [(f"im-{k}", i_ironmax[k][0]) for k in range(6)]),
    ], DOCS / "review_ssj.png")

    w_names = ["web-arc-1", "web-arc-2", "web-slam-3", "web-bolt", "web-muzzle", "web-splat", "web-net", "web-line", "web-cross-1", "web-cross-2", "hit-spark", "web-ring"]
    ir_names = ["iron-slash-1", "iron-slash-2", "iron-pincer-x", "iron-bolt", "nano-burst-0", "nano-burst-1", "iron-ring", "muzzle-flash", "max-beam-head", "max-slash-x", "gold-nova", "spark-trail"]
    make_contact_sheet("Spider-Man Separate VFX Sheets (Web & Iron Spider)", [
        ("Web R1", [(w_names[k], web_vfx[k]) for k in range(4)]),
        ("Web R2", [(w_names[k], web_vfx[k]) for k in range(4, 8)]),
        ("Web R3", [(w_names[k], web_vfx[k]) for k in range(8, 12)]),
        ("Iron R1", [(ir_names[k], iron_vfx[k]) for k in range(4)]),
        ("Iron R2", [(ir_names[k], iron_vfx[k]) for k in range(4, 8)]),
        ("Iron R3", [(ir_names[k], iron_vfx[k]) for k in range(8, 12)]),
    ], DOCS / "review_vfx.png")

    make_roster_comparison(base_grouped["idle-0"][0], iron_grouped["idle-0"][0])

    frame_map = {
        "cellSize": [W, H],
        "baselineY": GROUND_Y,
        "centerX": CENTER_X,
        "targetBodyHeight": TARGET_BODY_HEIGHT,
        "forms": {"spiderman": b_meta, "spiderman_ssj": i_meta},
        "vfx": {
            "web": {"file": "game/assets/powers/spiderman-web-vfx.png", "grid": [4, 3], "cellSize": [192, 128], "frames": w_names},
            "iron": {"file": "game/assets/powers/spiderman-iron-vfx.png", "grid": [4, 3], "cellSize": [192, 128], "frames": ir_names},
        },
    }
    (DOCS / "frame-map.json").write_text(json.dumps(frame_map, indent=2) + "\n")
    print("Done packing Spider-Man sprites & VFX!")


if __name__ == "__main__":
    main()
