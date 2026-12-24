"""Pack Tanjiro Kamado pixel-art spritesheets and separate VFX atlases for UTLW.

Usage (from repo root):
    python3 scripts/pack-tanjiro-sprites.py
"""
from __future__ import annotations

import json
import math
from collections import deque
from pathlib import Path
from statistics import median
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "docs" / "art" / "tanjiro" / "raw"
DOCS = ROOT / "docs" / "art" / "tanjiro"
ROSTER_OUT = ROOT / "game" / "assets" / "roster"
MOTION_OUT = ROOT / "game" / "assets" / "fighter-motion"
POWERS_OUT = ROOT / "game" / "assets" / "powers"

W, H = 192, 128
NEAREST = Image.Resampling.NEAREST
GROUND_Y = 126
CENTER_X = 96
TARGET_BODY_HEIGHT = 68  # Proportional to Goku (64), DIO (66), Leonardo (61), Luffy (~70 without hat)


def is_magenta_key(r: int, g: int, b: int, strict: bool = False) -> bool:
    if strict:
        # Safe for interior pockets: never catches dark burgundy hair, crimson scar, or dark eyes.
        return r >= 185 and b >= 175 and g <= 95 and (r - g) >= 100 and (b - g) >= 90
    # Broad exterior JPEG-tolerant magenta match (pure #FF00FF with minor chroma bleed)
    return r >= 150 and b >= 140 and g <= 135 and (r - g) >= 55 and (b - g) >= 45


def is_green_key(r: int, g: int, b: int, strict: bool = False) -> bool:
    if strict:
        return g >= 175 and r <= 120 and b <= 120 and (g - r) >= 75 and (g - b) >= 75
    return g >= 130 and (g - r) >= 40 and (g - b) >= 40


def remove_background(im: Image.Image, mode: str = "magenta", remove_interior: bool = True, keep_small_fx: bool = False) -> Image.Image:
    """Remove solid chroma background via exterior BFS + strict interior pocket pass + edge defringe."""
    rgba = im.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    key_fn = is_magenta_key if mode == "magenta" else is_green_key

    # 1. Exterior BFS flood fill from all 4 borders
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

    # 2. Strict interior key removal for enclosed holes (between legs/arms/inside vortex rings)
    if remove_interior:
        for y in range(h):
            row = y * w
            for x in range(w):
                if bg[row + x]:
                    continue
                r, g, b, a = px[x, y]
                if a < 16 or key_fn(r, g, b, True):
                    bg[row + x] = 1

    # 3. Expand one pixel ONLY if it's heavily tinted JPEG halo bordering already-removed bg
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
            r, g, b, a = px[x, y]
            if mode == "magenta":
                if r >= 130 and b >= 120 and g <= 110 and (min(r, b) - g) >= 35:
                    halo[idx] = 1
            else:
                if g >= 115 and (g - max(r, b)) >= 30:
                    halo[idx] = 1
    for i in range(w * h):
        if halo[i]:
            bg[i] = 1

    # 4. Write alpha=0 on removed pixels and defringe remaining border pixels
    for y in range(h):
        row = y * w
        for x in range(w):
            idx = row + x
            if bg[idx]:
                px[x, y] = (0, 0, 0, 0)
                continue
            r, g, b, a = px[x, y]
            adj = (
                (x > 0 and bg[idx - 1])
                or (x + 1 < w and bg[idx + 1])
                or (y > 0 and bg[idx - w])
                or (y + 1 < h and bg[idx + w])
            )
            if adj:
                if mode == "magenta":
                    # Clamp magenta bleed into neutral/dark outline
                    if r > g + 16 and b > g + 12 and r > 55:
                        if keep_small_fx:
                            # Pure water/mist VFX contains zero pink/magenta: neutralize into cool dark-blue outline
                            r = max(0, int(min(r, g * 0.72)))
                            b = max(r, int(b))
                        elif r - b < 35 and b - r < 35:
                            m = min(r, b)
                            spill = max(0, m - max(g, 20))
                            r = max(0, int(r - spill * 0.72))
                            b = max(0, int(b - spill * 0.72))
                        else:
                            b = max(0, int(min(b, g + 18)))
                else:
                    # Clamp green spill on fire edges into warm orange/amber
                    if g > r + 15 or g > b + 45:
                        g = max(0, int(min(g, max(r * 0.75, b))))
                px[x, y] = (r, g, b, 255)
            else:
                if keep_small_fx and mode == "magenta" and r > g + 28 and b > g + 18 and r > 90:
                    # Suppress stray interior JPEG pink pixels inside water VFX outlines
                    px[x, y] = (max(0, int(min(r, g * 0.78))), g, b, 255)
                else:
                    px[x, y] = (r, g, b, 255)

    # 5. Remove tiny isolated JPEG dust specks (< 12 px) unless VFX droplets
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
    """Find cleanest transparent gutter lines closest to uniform cols x rows grid."""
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
    cells = []
    for r in range(rows):
        for c in range(cols):
            cell = rgba.crop((xs[c], ys[r], xs[c + 1], ys[r + 1]))
            cells.append(cell)
    return cells


def crop_tight(im: Image.Image) -> Image.Image:
    bbox = im.getbbox()
    if bbox is None:
        raise ValueError("Empty sprite cell encountered!")
    return im.crop(bbox)


def measure_body_torso_and_height(im: Image.Image) -> tuple[int, int, int]:
    """Estimate (hip_x, head_top_y, foot_bottom_y) ignoring narrow sword tips above the head."""
    w, h = im.size
    px = im.load()

    # Count opaque pixels per row to ignore thin katana tips extending above the hair!
    row_counts = []
    for y in range(h):
        c = sum(1 for x in range(w) if px[x, y][3] > 0)
        row_counts.append(c)

    # Head starts where horizontal width is substantial (hair width >= 10% of image width)
    min_body_row_w = max(6, int(w * 0.08))
    head_y = next((y for y, c in enumerate(row_counts) if c >= min_body_row_w), 0)
    # Feet end at exact lowest opaque row so soles never dip below GROUND_Y
    foot_y = next((y for y in range(h - 1, -1, -1) if row_counts[y] >= 2), h - 1)

    # Hip X: median center of opaque pixels in lower torso band (55%-74% of body height)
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


def detect_sword_socket(im: Image.Image, facing_right: bool = True) -> tuple[int, int]:
    """Find the forward katana tip / hand socket coordinate inside a 192x128 frame."""
    w, h = im.size
    px = im.load()
    # Find rightmost (or furthest-extended) opaque pixels in the active height band
    pts = []
    for y in range(12, h - 8):
        xs = [x for x in range(w) if px[x, y][3] > 0]
        if xs:
            edge = xs[-1] if facing_right else xs[0]
            pts.append((edge, y))
    if not pts:
        return (122, 82)
    pts.sort(key=lambda p: p[0], reverse=facing_right)
    top = pts[:8]
    sx = round(median(p[0] for p in top))
    sy = round(median(p[1] for p in top))
    return (max(1, min(W - 2, sx)), max(1, min(H - 2, sy)))


def intensify_hinokami_mark(im: Image.Image) -> Image.Image:
    """Subtly brighten ONLY Tanjiro's crimson forehead mark in Hinokami Kagura form (no redesign)."""
    out = im.copy()
    px = out.load()
    w, h = out.size
    # Restrict search strictly to the head/forehead region (top 38% of sprite)
    for y in range(0, int(h * 0.38)):
        for x in range(int(w * 0.25), int(w * 0.85)):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            # Target vivid crimson scar/mark pixels (distinct from darker burgundy hair & peach skin)
            if r >= 145 and g <= 75 and b <= 95 and (r - g) >= 85:
                px[x, y] = (
                    min(255, int(r * 1.16 + 18)),
                    min(255, int(g * 0.85 + 8)),
                    max(0, int(b * 0.60)),
                    255,
                )
    return out


def load_sheet_cells(path: Path, cols: int = 4, rows: int = 3, mode: str = "magenta", keep_small_fx: bool = False) -> list[Image.Image]:
    raw = Image.open(path)
    clean = remove_background(raw, mode=mode, remove_interior=True, keep_small_fx=keep_small_fx)
    return [crop_tight(c) for c in segment_grid(clean, cols, rows)]


def normalize_character_sheet(
    path: Path,
    ref_indices: list[int],
    is_hinokami: bool = False,
    target_h: int = TARGET_BODY_HEIGHT,
    cols: int = 4,
    rows: int = 3,
) -> list[Image.Image]:
    cells = load_sheet_cells(path, cols, rows, mode="magenta", keep_small_fx=False)
    ref_heights = []
    for idx in ref_indices:
        _, hy, fy = measure_body_torso_and_height(cells[idx])
        ref_heights.append(fy - hy + 1)
    scale = target_h / median(ref_heights)

    scaled = []
    for im in cells:
        nw = max(1, round(im.width * scale))
        nh = max(1, round(im.height * scale))
        s = im.resize((nw, nh), NEAREST)
        if is_hinokami:
            s = intensify_hinokami_mark(s)
        scaled.append(s)
    return scaled


def place_in_frame(
    im: Image.Image,
    dx: int = 0,
    dy: int = 0,
    airborne: int = 0,
    center_mode: str = "hip",
) -> tuple[Image.Image, tuple[int, int]]:
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    hip_x, head_y, foot_y = measure_body_torso_and_height(im)
    if center_mode == "bbox":
        x = CENTER_X - im.width // 2 + dx
    elif center_mode == "mid":
        x = CENTER_X - (hip_x + im.width // 2) // 2 + dx
    else:
        x = CENTER_X - hip_x + dx

    if airborne > 0:
        # Center vertical midair poses cleanly within canvas without hitting top edge
        y = GROUND_Y - im.height - airborne + dy
    else:
        # Plant foot baseline directly on GROUND_Y
        y = GROUND_Y - foot_y + dy

    # Clamp strictly inside [2, W-3] and [2, H-2] so frames never touch neighbors
    x = max(2, min(W - 2 - im.width, x))
    y = max(2, min(H - 1 - im.height, y))
    canvas.paste(im, (x, y), im)
    socket = detect_sword_socket(canvas)
    return canvas, socket


def compute_walk_contacts(walk_frames: list[Image.Image]) -> list[list[float]]:
    # Smooth, continuous contact progression anchored to the sprite's actual sole band
    # (matching scripts/pack-luffy-sprites.py so WalkCycle transitions stay < 2.75 px).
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


def shelf_pack_atlas(
    key: str,
    grouped: dict[str, tuple[Image.Image, tuple[int, int]]],
    walk_contacts: list[list[float]],
    roster_keys: list[str],
    roster_out: Path,
    motion_out: Path,
) -> dict:
    # Pack trimmed cells onto a clean 1024px-wide spritesheet
    atlas_w = 1024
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
    }
    (motion_out / f"{key}.json").write_text(json.dumps(atlas_json, separators=(",", ":")) + "\n")

    # Emit 12-frame roster strip (2304 x 128)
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
        "frames": list(frames_meta.keys()),
    }


def pack_vfx_sheet(raw_path: Path, out_path: Path, mode: str, cell_w: int = 192, cell_h: int = 128) -> list[Image.Image]:
    cells = load_sheet_cells(raw_path, 4, 3, mode=mode, keep_small_fx=True)
    out = Image.new("RGBA", (cell_w * 4, cell_h * 3), (0, 0, 0, 0))
    packed = []
    # Fit each VFX artwork uniformly within (cell_w - 8) x (cell_h - 8) centered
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
    left_label = 110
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
            # Subtle checkerboard inside cell so transparency & white foam read sharply
            for cy in range(0, H, 16):
                for cx in range(0, W, 16):
                    c = (32, 41, 59, 255) if ((cx // 16 + cy // 16) % 2 == 0) else (44, 56, 79, 255)
                    draw.rectangle((x + cx, y + cy, x + cx + 15, y + cy + 15), fill=c)
            # Ground baseline indicator
            draw.line((x, y + GROUND_Y, x + W - 1, y + GROUND_Y), fill=(56, 189, 248, 120))
            sheet.alpha_composite(im, (x, y))
            draw.text((x + 4, y + H + 3), label, fill=(203, 213, 225, 255))
            x += W + pad_x
        y += H + pad_y
    sheet.save(out_path, optimize=True)


def make_transparent_preview() -> None:
    raw = Image.open(RAW / "preview.jpg")
    clean = remove_background(raw, mode="magenta", remove_interior=True, keep_small_fx=False)
    # Trim excess vertical space cleanly
    bbox = clean.getbbox()
    if bbox:
        l, t, r, b = bbox
        clean = clean.crop((max(0, l - 24), max(0, t - 24), min(clean.width, r + 24), min(clean.height, b + 24)))
    clean.save(DOCS / "preview-transparent.png", optimize=True)


def make_roster_comparison(base_idle: Image.Image, hino_idle: Image.Image) -> None:
    """Side-by-side scale check next to real UTLW Goku, Luffy, Leonardo, and DIO frames."""
    names = ["Goku", "Luffy", "Leonardo", "DIO", "Tanjiro Base", "Tanjiro Hinokami"]
    imgs = [
        Image.open(ROSTER_OUT / "goku-v1.png").crop((0, 0, W, H)),
        Image.open(ROSTER_OUT / "luffy-v1.png").crop((0, 0, W, H)),
        Image.open(ROSTER_OUT / "leonardo-v1.png").crop((0, 0, W, H)),
        Image.open(ROSTER_OUT / "dio-v1.png").crop((0, 0, W, H)),
        base_idle,
        hino_idle,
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

    print("2/5 Extracting and normalizing body sheets...")
    # Base sheets
    b1 = normalize_character_sheet(RAW / "base_sheet1.jpg", ref_indices=[0, 1, 2], is_hinokami=False)
    b2 = normalize_character_sheet(RAW / "base_sheet2.jpg", ref_indices=[5, 6, 7], is_hinokami=False)
    b3 = normalize_character_sheet(RAW / "base_sheet3.jpg", ref_indices=[0, 1, 2], is_hinokami=False)
    b_loc = normalize_character_sheet(RAW / "base_locomotion_idle.jpg", ref_indices=[0, 1, 2, 3], is_hinokami=False, cols=4, rows=3)
    bc = normalize_character_sheet(RAW / "base_combo_inbetweens.jpg", ref_indices=[0, 1, 3, 4, 5], is_hinokami=False, cols=3, rows=2)

    # Hinokami sheets
    h1 = normalize_character_sheet(RAW / "hinokami_sheet1.jpg", ref_indices=[3, 4, 5], is_hinokami=True)
    h2 = normalize_character_sheet(RAW / "hinokami_sheet2.jpg", ref_indices=[0, 1, 2], is_hinokami=True)
    h3 = normalize_character_sheet(RAW / "hinokami_sheet3.jpg", ref_indices=[0, 1, 3, 4], is_hinokami=True)
    h_loc = normalize_character_sheet(RAW / "hinokami_locomotion_idle.jpg", ref_indices=[0, 2, 3], is_hinokami=True, cols=4, rows=3)
    hc = normalize_character_sheet(RAW / "hinokami_combo_inbetweens.jpg", ref_indices=[0, 1, 2, 3, 4, 5], is_hinokami=True, cols=3, rows=2)

    # Place every authored pose on 192x128 canvas
    # Base:
    b_idle = [place_in_frame(b1[0]), place_in_frame(b1[1]), place_in_frame(b1[2])]
    b_idle_var = [place_in_frame(b_loc[0]), place_in_frame(b_loc[1]), place_in_frame(b_loc[2]), place_in_frame(b_loc[3])]
    # 10 organic idle cels (idle-0 !== idle-3 strictly guaranteed for FighterMotionClips.test.ts)
    b_idle10 = [
        b_idle[0],     # 0: calm guard
        b_idle[1],     # 1: light inhale
        b_idle[2],     # 2: breath peak
        b_idle_var[0], # 3: relaxed stance variation (distinct from idle-0)
        b_idle[1],     # 4: calm transition
        b_idle_var[1], # 5: deeper focus inhale
        b_idle[0],     # 6: neutral anchor
        b_idle_var[2], # 7: subtle blade raise / grip adjust
        b_idle_var[3], # 8: focused blade settle
        b_idle[2],     # 9: soft exhale return
    ]
    # True 8-phase unidirectional walk cycle (Row 2: R-step 4..7, Row 3: L-step 8..11)
    b_walk8 = [place_in_frame(b_loc[i]) for i in range(4, 12)]
    walk_order_18 = [0, 0, 1, 1, 2, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 6, 7, 7]
    b_walk18 = [b_walk8[i] for i in walk_order_18]

    b_dash = [place_in_frame(b1[10], dx=4), place_in_frame(b1[11], dx=4)]
    b_turn = [place_in_frame(b2[0])]
    b_jump = [
        place_in_frame(b2[1], airborne=0),
        place_in_frame(b2[2], airborne=14),
        place_in_frame(b2[3], airborne=18),
        place_in_frame(b2[2], airborne=10),
    ]
    b_fall = [place_in_frame(b2[3], airborne=10), place_in_frame(b2[3], airborne=4), place_in_frame(b2[4], airborne=0)]
    b_land = [place_in_frame(b2[4], dy=0), place_in_frame(b1[2]), place_in_frame(b1[0])]
    b_defend = [place_in_frame(b1[0]), place_in_frame(b2[5]), place_in_frame(b2[6]), place_in_frame(b2[5])]
    b_parry = [place_in_frame(b2[5]), place_in_frame(b2[7])]
    b_charge = [place_in_frame(b1[0]), place_in_frame(b2[8]), place_in_frame(b2[9]), place_in_frame(b2[8]), place_in_frame(b2[9]), place_in_frame(b2[8])]
    b_hit = [place_in_frame(b2[10], dx=-3), place_in_frame(b2[10], dx=-1), place_in_frame(b1[2])]
    b_knock = [place_in_frame(b2[10], dx=-4), place_in_frame(b2[11], dx=-2), place_in_frame(b2[11])]
    b_getup = [place_in_frame(b2[11]), place_in_frame(b2[4]), place_in_frame(b1[0])]

    # 5 genuinely distinct frames per combo cut: [anticipation, mid-swing, impact, follow-through, settle]
    b_c1 = [place_in_frame(b3[0]), place_in_frame(bc[0], dx=2), place_in_frame(b3[1], dx=4), place_in_frame(b3[2], dx=3), place_in_frame(bc[3], dx=1)]
    b_c2 = [place_in_frame(b3[3]), place_in_frame(bc[1], dx=2), place_in_frame(b3[4], dx=4), place_in_frame(b3[5], dx=3), place_in_frame(bc[4], dx=1)]
    b_c3 = [place_in_frame(b3[6]), place_in_frame(bc[2], dx=2, airborne=4), place_in_frame(b3[7], dx=5), place_in_frame(b3[8], dx=3), place_in_frame(bc[5], dx=1)]
    # Water Wheel: crouch -> somersault 1 -> upside down spin -> somersault 1 tilted -> land -> recover
    wheel_rot1 = place_in_frame(b3[9], airborne=14, center_mode="bbox")
    wheel_inv = place_in_frame(b3[10], airborne=16, center_mode="bbox")
    b_wheel = [place_in_frame(b2[1]), wheel_rot1, wheel_inv, wheel_rot1, place_in_frame(b2[4]), place_in_frame(b1[0])]
    # Constant Flux: crouch coil -> surging horizontal dash cut -> combo cuts -> final lunge
    b_flux = [place_in_frame(b3[6]), place_in_frame(b3[11], dx=6), place_in_frame(b3[4], dx=5), place_in_frame(b3[1], dx=6), place_in_frame(b3[11], dx=8), place_in_frame(b3[8], dx=4)]
    # Transformation sequence shared between Base & Hinokami handoff:
    b_transform = [
        place_in_frame(b2[8]),   # 0: water breath focus
        place_in_frame(b2[9]),   # 1: deeper water breath
        place_in_frame(h1[0]),   # 2: eyes shut transition
        place_in_frame(h1[1]),   # 3: mark ignites crimson
        place_in_frame(h1[2]),   # 4: solar awakening sweep
        place_in_frame(h1[3]),   # 5: Hinokami stance settled
    ]

    base_grouped: dict[str, tuple[Image.Image, tuple[int, int]]] = {}
    def put_seq(target: dict, prefix: str, seq: list):
        for i, item in enumerate(seq):
            target[f"{prefix}-{i}"] = item

    put_seq(base_grouped, "idle", b_idle10)
    put_seq(base_grouped, "walk", b_walk18)
    put_seq(base_grouped, "dash", [b_dash[0], b_dash[1], b_dash[0], b_dash[1]])
    put_seq(base_grouped, "turn", [b_turn[0], b_idle[0]])
    put_seq(base_grouped, "jump", b_jump)
    put_seq(base_grouped, "fall", b_fall)
    put_seq(base_grouped, "land", b_land)
    put_seq(base_grouped, "defend", b_defend)
    put_seq(base_grouped, "parry", b_parry)
    put_seq(base_grouped, "charge", b_charge)
    put_seq(base_grouped, "hit", b_hit)
    put_seq(base_grouped, "knockdown", b_knock)
    put_seq(base_grouped, "getup", b_getup)
    put_seq(base_grouped, "punch", [b_idle[0], *b_c1])
    put_seq(base_grouped, "kick", [b_idle[0], *b_c2])
    put_seq(base_grouped, "special", [b_idle[0], b_c1[0], b_c1[1], place_in_frame(b3[11], dx=6), b_c1[3], b_idle[0]])
    put_seq(base_grouped, "launch", [
        b_idle[0], place_in_frame(b3[0]), place_in_frame(b3[3]),
        place_in_frame(bc[0], dx=2), place_in_frame(b3[1], dx=4), place_in_frame(b3[11], dx=6),
        place_in_frame(b3[2]), place_in_frame(bc[3]), b_idle[0],
    ])
    for j, seq in enumerate([b_c1, b_c2, b_c3], 1):
        for i, item in enumerate(seq, 1):
            base_grouped[f"combo-{j}-{i}"] = item
    put_seq(base_grouped, "wheel", b_wheel)
    put_seq(base_grouped, "flux", b_flux)
    put_seq(base_grouped, "transform", b_transform)

    # Hinokami Kagura:
    h_idle = [place_in_frame(h1[3]), place_in_frame(h1[4]), place_in_frame(h1[5])]
    # Skip h_loc[1] (eyes squeezed shut looks like hitstun); use focused h_loc[0], blade-raise h_loc[2], settle h_loc[3]
    h_idle_var = [place_in_frame(h_loc[0]), place_in_frame(h_loc[2]), place_in_frame(h_loc[3])]
    h_idle10 = [
        h_idle[0],     # 0: low Hinokami guard (matches transform-5)
        h_idle[1],     # 1: inhale rise
        h_idle[2],     # 2: breath peak
        h_idle[2],     # 3: steady hold (distinct from idle-0)
        h_idle[1],     # 4: calm breath wave
        h_idle[2],     # 5: deeper breath peak
        h_idle_var[0], # 6: deliberate shift to forward low guard
        h_idle_var[1], # 7: subtle blade raise / grip tighten
        h_idle_var[2], # 8: return settle lowering blade forward
        h_idle[1],     # 9: calm exhale return to guard
    ]
    # True 8-phase unidirectional Hinokami combat walk cycle (katana stays angled forward-downward)
    h_walk8 = [place_in_frame(h_loc[i]) for i in range(4, 12)]
    h_walk18 = [h_walk8[i] for i in walk_order_18]

    h_dash = [place_in_frame(h1[6], dx=4), place_in_frame(h1[7], dx=5)]
    h_turn = [place_in_frame(h1[2])]
    h_jump = [
        place_in_frame(h3[7], airborne=0),
        place_in_frame(h3[8], airborne=15),
        place_in_frame(h3[9], airborne=14),
        place_in_frame(h3[8], airborne=9),
    ]
    h_fall = [place_in_frame(h3[9], airborne=10), place_in_frame(h3[9], airborne=4), place_in_frame(h3[10], airborne=0)]
    h_land = [place_in_frame(h3[10]), place_in_frame(h1[5]), place_in_frame(h1[3])]
    h_defend = [place_in_frame(h1[3]), place_in_frame(h1[8]), place_in_frame(h1[8], dx=-2), place_in_frame(h1[8])]
    h_parry = [place_in_frame(h1[8]), place_in_frame(h1[9])]
    h_charge = [place_in_frame(h1[3]), place_in_frame(h1[10]), place_in_frame(h1[10], dy=-1), place_in_frame(h1[10]), place_in_frame(h1[10], dy=-1), place_in_frame(h1[10])]
    h_hit = [place_in_frame(h1[11], dx=-4), place_in_frame(h1[11], dx=-2), place_in_frame(h1[5])]
    h_knock = [place_in_frame(h1[11], dx=-4), place_in_frame(h3[11], dx=-2), place_in_frame(h3[11])]
    h_getup = [place_in_frame(h3[11]), place_in_frame(h3[10]), place_in_frame(h1[3])]

    # 5 genuinely distinct frames per Hinokami combo cut
    h_c1 = [place_in_frame(h2[0]), place_in_frame(hc[0], dx=2), place_in_frame(h2[1], dx=4), place_in_frame(h2[2], dx=3), place_in_frame(hc[3], dx=1)]
    h_c2 = [place_in_frame(h2[3]), place_in_frame(hc[1], dx=2), place_in_frame(h2[4], dx=5), place_in_frame(h2[5], dx=3), place_in_frame(hc[4], dx=1)]
    h_c3 = [place_in_frame(h2[6]), place_in_frame(hc[2], dx=2), place_in_frame(h2[7], dx=5), place_in_frame(h2[8], dx=3), place_in_frame(hc[5], dx=1)]
    # Hinokami Dance (50 KI): coil -> leap slash -> wide cleave -> follow-through -> stance
    h_waltz = [place_in_frame(h2[0]), place_in_frame(h2[9], dx=6, airborne=8), place_in_frame(h2[9], dx=8), place_in_frame(h2[2], dx=4), place_in_frame(hc[3], dx=1)]
    # Solar Halo Dragon (100 KI): rapid cuts -> blazing finisher arc
    h_sundragon = [place_in_frame(h2[6]), place_in_frame(h2[10], dx=5), place_in_frame(h2[4], dx=6), place_in_frame(h2[10], dx=7), place_in_frame(h2[11], dx=8), place_in_frame(h2[8], dx=4)]

    hino_grouped: dict[str, tuple[Image.Image, tuple[int, int]]] = {}
    put_seq(hino_grouped, "idle", h_idle10)
    put_seq(hino_grouped, "walk", h_walk18)
    put_seq(hino_grouped, "dash", [h_dash[0], h_dash[1], h_dash[0], h_dash[1]])
    put_seq(hino_grouped, "turn", [h_turn[0], h_idle[0]])
    put_seq(hino_grouped, "jump", h_jump)
    put_seq(hino_grouped, "fall", h_fall)
    put_seq(hino_grouped, "land", h_land)
    put_seq(hino_grouped, "defend", h_defend)
    put_seq(hino_grouped, "parry", h_parry)
    put_seq(hino_grouped, "charge", h_charge)
    put_seq(hino_grouped, "hit", h_hit)
    put_seq(hino_grouped, "knockdown", h_knock)
    put_seq(hino_grouped, "getup", h_getup)
    put_seq(hino_grouped, "punch", [h_idle[0], *h_c1])
    put_seq(hino_grouped, "kick", [h_idle[0], *h_c2])
    put_seq(hino_grouped, "special", [h_idle[0], place_in_frame(h2[0]), place_in_frame(hc[0], dx=2), place_in_frame(h2[9], dx=6), place_in_frame(h2[2]), h_idle[0]])
    put_seq(hino_grouped, "launch", [
        h_idle[0], place_in_frame(h2[0]), place_in_frame(h2[3]),
        place_in_frame(hc[1], dx=3), place_in_frame(h2[4], dx=5), place_in_frame(h2[11], dx=6),
        place_in_frame(h2[2]), place_in_frame(hc[4]), h_idle[0],
    ])
    for j, seq in enumerate([h_c1, h_c2, h_c3], 1):
        for i, item in enumerate(seq, 1):
            hino_grouped[f"combo-{j}-{i}"] = item
    put_seq(hino_grouped, "waltz", h_waltz)
    put_seq(hino_grouped, "sundragon", h_sundragon)
    put_seq(hino_grouped, "transform", [h_idle[0], h_idle[1], h_idle[2], h_idle[1], h_idle[0]])

    print("3/5 Packing roster strips & motion atlases...")
    roster_keys = ["idle-0", "idle-1", "idle-3", "idle-7", "walk-0", "walk-4", "walk-9", "walk-13", "punch-3", "kick-3", "defend-1", "charge-2"]
    b_contacts = compute_walk_contacts([im for im, _ in b_walk18])
    h_contacts = compute_walk_contacts([im for im, _ in h_walk18])
    b_meta = shelf_pack_atlas("tanjiro", base_grouped, b_contacts, roster_keys, ROSTER_OUT, MOTION_OUT)
    h_meta = shelf_pack_atlas("tanjiro_ssj", hino_grouped, h_contacts, roster_keys, ROSTER_OUT, MOTION_OUT)
    print(f"   tanjiro: {b_meta['frameCount']} frames, size {b_meta['size']}")
    print(f"   tanjiro_ssj: {h_meta['frameCount']} frames, size {h_meta['size']}")

    print("4/5 Packing separate Water and Hinokami VFX sheets...")
    water_vfx = pack_vfx_sheet(RAW / "water_vfx.jpg", POWERS_OUT / "tanjiro-water-vfx.png", mode="magenta")
    hino_vfx = pack_vfx_sheet(RAW / "hinokami_vfx.jpg", POWERS_OUT / "tanjiro-hinokami-vfx.png", mode="green")

    print("5/5 Generating review contact sheets & frame map...")
    make_contact_sheet("Tanjiro Base (Respiracao da Agua) — All Key Frames (v7.28 Polish)", [
        ("Idle (10 cels)", [(f"idle-{i}", b_idle10[i][0]) for i in range(10)]),
        ("Walk (8 unique)", [(f"walk{i}", b_walk8[i][0]) for i in range(8)]),
        ("Turn / Dash", [("turn-0", base_grouped["turn-0"][0]), ("dash-0", base_grouped["dash-0"][0]), ("dash-1", base_grouped["dash-1"][0])]),
        ("Air / Guard", [("jump-0", b_jump[0][0]), ("jump-1", b_jump[1][0]), ("fall-0", b_fall[0][0]), ("land-0", b_land[0][0]), ("defend", b_defend[1][0]), ("recoil", b_defend[2][0]), ("parry", b_parry[1][0])]),
        ("KI / Hit / KD", [("ki-0", b_charge[1][0]), ("ki-1", b_charge[2][0]), ("hit", b_hit[0][0]), ("knock", b_knock[1][0]), ("getup", b_getup[1][0])]),
        ("Combo 1 (5)", [(f"c1-{i+1}", b_c1[i][0]) for i in range(5)]),
        ("Combo 2 (5)", [(f"c2-{i+1}", b_c2[i][0]) for i in range(5)]),
        ("Combo 3 (5)", [(f"c3-{i+1}", b_c3[i][0]) for i in range(5)]),
        ("Water Wheel", [(f"wheel-{i}", b_wheel[i][0]) for i in range(6)]),
        ("Constant Flux", [(f"flux-{i}", b_flux[i][0]) for i in range(6)]),
        ("Transform", [(f"tr-{i}", b_transform[i][0]) for i in range(6)]),
    ], DOCS / "review_base.png")

    make_contact_sheet("Tanjiro Hinokami Kagura — All Key Frames (v7.28 Polish)", [
        ("Idle (10 cels)", [(f"idle-{i}", h_idle10[i][0]) for i in range(10)]),
        ("Walk (8 unique)", [(f"walk{i}", h_walk8[i][0]) for i in range(8)]),
        ("Turn / Dash", [("turn-0", h_turn[0][0]), ("dash-0", h_dash[0][0]), ("dash-1", h_dash[1][0])]),
        ("Air / Guard", [("jump-0", h_jump[0][0]), ("jump-1", h_jump[1][0]), ("fall-0", h_fall[0][0]), ("land-0", h_land[0][0]), ("defend", h_defend[1][0]), ("parry", h_parry[1][0])]),
        ("KI / Hit / KD", [("ki", h_charge[1][0]), ("hit", h_hit[0][0]), ("knock", h_knock[1][0]), ("getup", h_getup[1][0])]),
        ("Combo 1 (5)", [(f"c1-{i+1}", h_c1[i][0]) for i in range(5)]),
        ("Combo 2 (5)", [(f"c2-{i+1}", h_c2[i][0]) for i in range(5)]),
        ("Combo 3 (5)", [(f"c3-{i+1}", h_c3[i][0]) for i in range(5)]),
        ("Dance (50 KI)", [(f"waltz-{i}", h_waltz[i][0]) for i in range(5)]),
        ("Solar Dragon", [(f"sun-{i}", h_sundragon[i][0]) for i in range(6)]),
    ], DOCS / "review_hinokami.png")

    water_names = ["slash-down", "slash-rev", "slash-up", "ki-wave", "wheel-0", "wheel-1", "wheel-2", "wheel-3", "dragon-head", "dragon-body", "splash", "mist-ring"]
    hino_names = ["slash-down", "slash-wide", "slash-up", "ki-wave", "dance-0", "dance-1", "dance-2", "trans-ring", "dragon-head", "dragon-body", "solar-burst", "ember-ring"]
    make_contact_sheet("Tanjiro Separate VFX Sheets (Water & Hinokami Kagura)", [
        ("Water R1", [(water_names[i], water_vfx[i]) for i in range(4)]),
        ("Water R2", [(water_names[i], water_vfx[i]) for i in range(4, 8)]),
        ("Water R3", [(water_names[i], water_vfx[i]) for i in range(8, 12)]),
        ("Fire R1", [(hino_names[i], hino_vfx[i]) for i in range(4)]),
        ("Fire R2", [(hino_names[i], hino_vfx[i]) for i in range(4, 8)]),
        ("Fire R3", [(hino_names[i], hino_vfx[i]) for i in range(8, 12)]),
    ], DOCS / "review_vfx.png")

    make_roster_comparison(base_grouped["idle-0"][0], hino_grouped["idle-0"][0])

    frame_map = {
        "cellSize": [W, H],
        "baselineY": GROUND_Y,
        "centerX": CENTER_X,
        "targetBodyHeight": TARGET_BODY_HEIGHT,
        "forms": {"tanjiro": b_meta, "tanjiro_ssj": h_meta},
        "vfx": {
            "water": {"file": "game/assets/powers/tanjiro-water-vfx.png", "grid": [4, 3], "cellSize": [192, 128], "frames": water_names},
            "hinokami": {"file": "game/assets/powers/tanjiro-hinokami-vfx.png", "grid": [4, 3], "cellSize": [192, 128], "frames": hino_names},
        },
    }
    (DOCS / "frame-map.json").write_text(json.dumps(frame_map, indent=2) + "\n")
    print("Done packing Tanjiro sprites & VFX!")


if __name__ == "__main__":
    main()
