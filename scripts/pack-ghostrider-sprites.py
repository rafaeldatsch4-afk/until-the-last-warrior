"""Pack Ghost Rider (Motoqueiro Fantasma — Base Orange & Evolved Blue Flames)
pixel-art spritesheets, Hellcycle unified rider+bike sheet, and Orange/Blue
Hellfire VFX sheets for UTLW V7.39.

Usage (from repo root):
    python3 scripts/pack-ghostrider-sprites.py
"""
from __future__ import annotations

import colorsys
import json
import math
from collections import deque
from pathlib import Path
from statistics import median
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "docs" / "art" / "ghostrider" / "raw"
DOCS = ROOT / "docs" / "art" / "ghostrider"
ROSTER_OUT = ROOT / "game" / "assets" / "roster"
MOTION_OUT = ROOT / "game" / "assets" / "fighter-motion"
POWERS_OUT = ROOT / "game" / "assets" / "powers"
ARTIFACT_DIR = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/a444ad2c-8719-4d39-ad66-b4790773ed1e"
)

W, H = 192, 128
BIKE_W, BIKE_H = 256, 144
NEAREST = Image.Resampling.NEAREST
GROUND_Y = 126
BIKE_GROUND_Y = 141
CENTER_X = 96
TARGET_BODY_HEIGHT = 68


def is_magenta_key(r: int, g: int, b: int, strict: bool = False) -> bool:
    if strict:
        return r >= 185 and b >= 175 and g <= 95 and (r - g) >= 105 and (b - g) >= 95
    return r >= 150 and b >= 140 and g <= 135 and (r - g) >= 55 and (b - g) >= 45


def remove_magenta_bg(im: Image.Image, keep_small_fx: bool = False) -> Image.Image:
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

    # Interior holes (inside wheel spokes, between chain links, between arm/torso)
    for y in range(h):
        row = y * w
        for x in range(w):
            idx = row + x
            if bg[idx]:
                continue
            r, g, b, a = px[x, y]
            if a < 16 or is_magenta_key(r, g, b, True):
                bg[idx] = 1

    # Single-pixel JPEG chroma halo bordering background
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
            if r >= 125 and b >= 115 and g <= 115 and (min(r, b) - g) >= 32:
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
            if adj and r > g + 16 and b > g + 16 and r > 55:
                m = min(r, b)
                spill = max(0, m - max(g, 24))
                if abs(r - b) < 42:
                    r = max(0, int(r - spill * 0.78))
                    b = max(0, int(b - spill * 0.78))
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
                if len(comp) < 22:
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


def load_cells(path: Path, cols: int, rows: int, keep_small_fx: bool = False) -> list[Image.Image]:
    raw = Image.open(path)
    clean = remove_magenta_bg(raw, keep_small_fx=keep_small_fx)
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
    for y in range(18, h - 10):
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


def place(im: Image.Image, target_scale: float, dx: int = 0, dy: int = 0, airborne: int = 0, center_mode: str = "hip") -> tuple[Image.Image, tuple[int, int]]:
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
    if center_mode == "box":
        x = CENTER_X - resized.width // 2 + dx
    else:
        x = CENTER_X - hip_x + dx
    if airborne > 0:
        y = GROUND_Y - resized.height - airborne + dy
    else:
        y = GROUND_Y - foot_y + dy
    x = max(2, min(W - 2 - resized.width, x))
    y = max(2, min(H - 1 - resized.height, y))
    canvas.paste(resized, (x, y), resized)
    return canvas, detect_socket(canvas)


def shift_orange_to_blue(im: Image.Image) -> Image.Image:
    """Convert orange/gold/red hellfire VFX pixels to vivid electric blue/cyan
    while preserving iron/gray metallic links, dark outlines, and white cores!
    """
    out = im.convert("RGBA").copy()
    px = out.load()
    w, h = out.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            hh, s, v = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
            deg = hh * 360.0
            # Target warm fire hues (red/orange/yellow) with noticeable saturation
            if s > 0.24 and (deg <= 72 or deg >= 325):
                # Map red->deep electric blue (222), orange->bright blue (206), yellow->cyan-white (192)
                if deg >= 325:
                    new_deg = 224.0
                else:
                    t = min(1.0, deg / 62.0)
                    new_deg = 222.0 - t * 30.0  # 222 -> 192
                new_s = s * (0.68 if v > 0.90 else 0.96)
                nr, ng, nb = colorsys.hsv_to_rgb(new_deg / 360.0, min(1.0, new_s), min(1.0, v * 1.04))
                px[x, y] = (int(nr * 255), int(ng * 255), int(nb * 255), a)
    return out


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
    # Expand 4 alternating biomechanical poses into 8-pose R/L sequence -> 48 stride cels
    # Order: [R-contact, R-pass, L-contact, L-pass] repeated cleanly across stride
    pose_map = [0] * 12 + [1] * 12 + [2] * 12 + [3] * 12
    stride_items: dict[str, tuple[Image.Image, tuple[int, int]]] = {}
    contacts: list[list[float]] = []
    for i in range(48):
        stride_items[f"stride-{i}"] = walk4[pose_map[i]]
        local_i = i % 24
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
            "punch": sockets.get("punch-3", [126, 82]),
            "windup": sockets.get("launch-2", [100, 82]),
            "special": sockets.get("chain-2", [132, 82]),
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
        "chainSocket": sockets.get("chain-2"),
    }


def pack_hellcycle(raw_path: Path, dismount_path: Path, cinematic_path: Path, out_path: Path) -> list[Image.Image]:
    """Pack 5x3 (15 frames, 256x144 each):
    0,1: Orange riding A/B   2: Orange brake skid   3: Foot-down dismount   4,5: Blue riding A/B
    6: Leg-off dismount      7: Standing beside     8: EMPTY flaming bike  9: EMPTY dissolving bike
    10: Steer handlebar turn 11: EMPTY accel A     12: EMPTY accel B      13: EMPTY leap arc
    14: EMPTY landing dip
    """
    base_cells = load_cells(raw_path, 3, 2, keep_small_fx=True)
    dm_cells = load_cells(dismount_path, 2, 2, keep_small_fx=True)
    cin_cells = load_cells(cinematic_path, 2, 2, keep_small_fx=True)
    empty_land = cin_cells[1].rotate(-8, resample=NEAREST, expand=True)
    ordered = [
        base_cells[0],  # 0: orange ride A
        base_cells[1],  # 1: orange ride B
        base_cells[2],  # 2: orange brake skid
        base_cells[3],  # 3: orange foot-down dismount
        base_cells[4],  # 4: blue ride A
        base_cells[5],  # 5: blue ride B
        dm_cells[0],    # 6: leg-off dismount (hands lifting off bars)
        dm_cells[1],    # 7: standing clear beside bike
        dm_cells[2],    # 8: EMPTY flaming orange Hellcycle (NO rider!)
        dm_cells[3],    # 9: EMPTY dissolving Hellcycle in flames (NO rider!)
        cin_cells[0],   # 10: handlebar turn / wheel angled + suspension dip
        cin_cells[1],   # 11: EMPTY accelerating A (NO rider!)
        cin_cells[2],   # 12: EMPTY accelerating B (NO rider!)
        cin_cells[3],   # 13: EMPTY mid-air leap arc (NO rider!)
        empty_land,     # 14: EMPTY landing suspension dip (NO rider!)
    ]
    cols, rows = 5, 3
    sheet = Image.new("RGBA", (BIKE_W * cols, BIKE_H * rows), (0, 0, 0, 0))
    packed = []
    ref_h = base_cells[0].height
    target_h = 94
    scale = target_h / max(1, ref_h)
    ref_w = round(base_cells[0].width * scale)
    for i, im in enumerate(ordered):
        if i in (6, 7, 8, 10, 11, 12, 14):
            # Match motorcycle wheelbase width identically across dismount, steer & empty bike
            frame_scale = ref_w / max(1, im.width)
        elif i == 13:
            # Pitched mid-air leap keeps same body mass visually
            frame_scale = (ref_w * 0.98) / max(1, im.width)
        elif i == 9:
            # Dissolving flame plume expands ~10% wider/taller around the same bike core
            frame_scale = (ref_w * 1.10) / max(1, im.width)
        else:
            frame_scale = scale
        sc = min(frame_scale, (BIKE_W - 14) / max(1, im.width), (BIKE_H - 8) / max(1, im.height))
        nw = max(1, round(im.width * sc))
        nh = max(1, round(im.height * sc))
        resized = im.resize((nw, nh), NEAREST)
        canvas = Image.new("RGBA", (BIKE_W, BIKE_H), (0, 0, 0, 0))
        x = (BIKE_W - nw) // 2
        y = BIKE_GROUND_Y - nh
        canvas.paste(resized, (x, max(2, y)), resized)
        sheet.paste(canvas, ((i % cols) * BIKE_W, (i // cols) * BIKE_H), canvas)
        packed.append(canvas)
    sheet.save(out_path, optimize=True)
    return packed


def pack_vfx(raw_path: Path, orange_out: Path, blue_out: Path) -> tuple[list[Image.Image], list[Image.Image]]:
    cells = load_cells(raw_path, 4, 3, keep_small_fx=True)
    orange_sheet = Image.new("RGBA", (W * 4, H * 3), (0, 0, 0, 0))
    blue_sheet = Image.new("RGBA", (W * 4, H * 3), (0, 0, 0, 0))
    orange_frames, blue_frames = [], []
    for i, im in enumerate(cells):
        # Cell 3 is the seamless chain link tile — stretch wider cleanly so chaining looks tight
        if i == 3:
            nw, nh = W - 4, min(H - 20, max(24, round(im.height * ((W - 4) / max(1, im.width)))))
        else:
            sc = min((W - 10) / max(1, im.width), (H - 10) / max(1, im.height))
            nw = max(1, round(im.width * sc))
            nh = max(1, round(im.height * sc))
        resized = im.resize((nw, nh), NEAREST)
        canvas_o = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        canvas_o.paste(resized, ((W - nw) // 2, (H - nh) // 2), resized)
        canvas_b = shift_orange_to_blue(canvas_o)
        pos = ((i % 4) * W, (i // 4) * H)
        orange_sheet.paste(canvas_o, pos, canvas_o)
        blue_sheet.paste(canvas_b, pos, canvas_b)
        orange_frames.append(canvas_o)
        blue_frames.append(canvas_b)
    orange_sheet.save(orange_out, optimize=True)
    blue_sheet.save(blue_out, optimize=True)
    return orange_frames, blue_frames


def pack_cinematic_vfx(raw_path: Path, orange_out: Path, blue_out: Path) -> tuple[list[Image.Image], list[Image.Image]]:
    """Pack 2x2 (4 frames, 192x128 each):
    0: snapSpark   1: penanceSmoke   2: soulRise   3: soulDissolve
    """
    cells = load_cells(raw_path, 2, 2, keep_small_fx=True)
    orange_sheet = Image.new("RGBA", (W * 2, H * 2), (0, 0, 0, 0))
    blue_sheet = Image.new("RGBA", (W * 2, H * 2), (0, 0, 0, 0))
    orange_frames, blue_frames = [], []
    for i, im in enumerate(cells):
        sc = min((W - 12) / max(1, im.width), (H - 8) / max(1, im.height))
        nw = max(1, round(im.width * sc))
        nh = max(1, round(im.height * sc))
        resized = im.resize((nw, nh), NEAREST)
        canvas_o = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        canvas_o.paste(resized, ((W - nw) // 2, (H - nh) // 2), resized)
        canvas_b = shift_orange_to_blue(canvas_o)
        pos = ((i % 2) * W, (i // 2) * H)
        orange_sheet.paste(canvas_o, pos, canvas_o)
        blue_sheet.paste(canvas_b, pos, canvas_b)
        orange_frames.append(canvas_o)
        blue_frames.append(canvas_b)
    orange_sheet.save(orange_out, optimize=True)
    blue_sheet.save(blue_out, optimize=True)
    return orange_frames, blue_frames


def build_form(
    loc: list[Image.Image],
    cmb: list[Image.Image],
    aux: list[Image.Image],
    snap_cells: list[Image.Image],
    penance_cells: list[Image.Image],
    scale: float,
    transform_seq: list[tuple[Image.Image, tuple[int, int]]],
    cin_scale: float | None = None,
) -> tuple[dict, list[list[float]], dict]:
    p = lambda im, dx=0, dy=0, airborne=0, cm="hip": place(im, scale, dx=dx, dy=dy, airborne=airborne, center_mode=cm)
    pc = lambda im, dx=0, dy=0: place(im, cin_scale if cin_scale is not None else scale, dx=dx, dy=dy)

    idle4 = [p(loc[0]), p(loc[1]), p(loc[2]), p(loc[3])]
    idle8 = [idle4[0], idle4[1], idle4[2], idle4[3], idle4[2], idle4[1], idle4[0], idle4[3]]

    walk4 = [p(loc[4]), p(loc[5]), p(loc[6]), p(loc[7])]
    walk_idx18 = [0, 0, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 0, 0, 1, 2, 3]
    walk18 = [walk4[i] for i in walk_idx18]
    stride_items, contact_gait = build_crossing_stride(walk4, step=24.0)

    stepin = [p(loc[8], dx=2), p(loc[9], dx=4)]
    rush = [p(loc[8], dx=4), p(loc[9], dx=5, airborne=2), p(loc[8], dx=4), p(loc[9], dx=5, airborne=1), p(loc[8], dx=4), p(loc[9], dx=4)]
    brake = [p(loc[10], dx=-2), idle4[0]]
    turn = [p(loc[11]), idle4[0]]
    dash = [p(aux[3], dx=4), p(aux[3], dx=8), p(loc[8], dx=4), idle4[0]]
    jump = [p(aux[0]), p(aux[0], airborne=10), p(aux[0], airborne=15), p(aux[1], airborne=10)]
    fall = [p(aux[1], airborne=10), p(aux[1], airborne=4), p(aux[2])]
    land = [p(aux[2]), idle4[1], idle4[0]]
    defend = [idle4[0], p(aux[4]), p(aux[4], dx=-2), p(aux[4])]
    parry = [p(aux[4]), p(cmb[1], dx=2)]
    hit = [p(aux[5], dx=-4), p(aux[5], dx=-2), idle4[1]]
    knockdown = [p(aux[5], dx=-4), p(aux[6], dx=-2, cm="box"), p(aux[6], cm="box")]
    ko = [p(aux[6], cm="box"), p(aux[6], cm="box"), p(aux[6], cm="box")]
    getup = [p(aux[6], cm="box"), p(aux[2]), idle4[0]]
    charge = [idle4[0], p(aux[7]), p(aux[7], dy=-1), p(aux[7]), p(aux[7], dy=-1), p(aux[7])]

    c1 = [p(cmb[0]), p(cmb[0], dx=2), p(cmb[1], dx=5), p(cmb[2], dx=2), idle4[0]]
    c2 = [p(cmb[3]), p(cmb[3], dx=2), p(cmb[4], dx=5), p(cmb[5], dx=2), idle4[0]]
    c3 = [p(cmb[6]), p(cmb[6], dx=2), p(cmb[7], dx=6), p(cmb[8], dx=3), idle4[0]]

    chain = [p(cmb[8]), p(cmb[0], dx=2), p(cmb[4], dx=4), p(cmb[2], dx=1)]
    snap = [pc(snap_cells[0]), pc(snap_cells[1]), pc(snap_cells[2]), pc(snap_cells[3])]
    penance = [pc(penance_cells[0]), pc(penance_cells[1], dx=2), pc(penance_cells[2], dx=3), pc(penance_cells[3])]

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
    put_seq(grouped, "charge", charge)
    put_seq(grouped, "punch", [idle4[0], *c1])
    put_seq(grouped, "kick", [idle4[0], *c2])
    put_seq(grouped, "special", [idle4[0], chain[0], chain[1], chain[2], chain[3], idle4[0]])
    put_seq(grouped, "launch", [idle4[0], p(cmb[0]), chain[0], chain[1], chain[2], chain[3], p(cmb[2]), idle4[1], idle4[0]])
    put_seq(grouped, "chain", chain)
    put_seq(grouped, "snap", snap)
    put_seq(grouped, "penance", penance)
    put_seq(grouped, "transform", transform_seq)
    for j, seq in enumerate([c1, c2, c3], 1):
        for i, item in enumerate(seq, 1):
            grouped[f"combo-{j}-{i}"] = item
    grouped.update(stride_items)

    walk_contacts = compute_walk_contacts([im for im, _ in walk18])
    return grouped, walk_contacts, contact_gait


def make_review_sheet(
    base_g: dict,
    blue_g: dict,
    bike_frames: list[Image.Image],
    orange_vfx: list[Image.Image],
    blue_vfx: list[Image.Image],
    cin_o_vfx: list[Image.Image],
    cin_b_vfx: list[Image.Image],
    out_path: Path,
) -> None:
    rows = [
        ("Base Snap V7.41", [base_g["snap-0"][0], base_g["snap-1"][0], base_g["snap-2"][0], base_g["snap-3"][0], cin_o_vfx[0], cin_o_vfx[1]]),
        ("Base Penance V7.41", [base_g["penance-0"][0], base_g["penance-1"][0], base_g["penance-2"][0], base_g["penance-3"][0], cin_o_vfx[2], cin_o_vfx[3]]),
        ("Blue Snap V7.41", [blue_g["snap-0"][0], blue_g["snap-1"][0], blue_g["snap-2"][0], blue_g["snap-3"][0], cin_b_vfx[0], cin_b_vfx[1]]),
        ("Blue Penance V7.41", [blue_g["penance-0"][0], blue_g["penance-1"][0], blue_g["penance-2"][0], blue_g["penance-3"][0], cin_b_vfx[2], cin_b_vfx[3]]),
        ("Hellcycle V7.41", [bike_frames[2], bike_frames[10], bike_frames[6], bike_frames[7], bike_frames[8], bike_frames[11]]),
        ("Empty Launch/Arc", [bike_frames[11], bike_frames[12], bike_frames[13], bike_frames[14], bike_frames[9], orange_vfx[5]]),
        ("Base Combat", [base_g["idle-0"][0], base_g["combo-1-3"][0], base_g["chain-0"][0], base_g["chain-2"][0], base_g["chain-3"][0], blue_vfx[7]]),
    ]
    cw, ch = 196, 128
    label_w = 140
    sheet = Image.new("RGBA", (label_w + 6 * cw + 12, len(rows) * ch + 28), (22, 26, 38, 255))
    draw = ImageDraw.Draw(sheet)
    draw.text((10, 8), "Ghost Rider V7.41 — Steer/Empty Leap Hellcycle + Finger Snap + Collar-Grab Penance Stare + Soul VFX", fill=(248, 250, 252, 255))
    for r, (label, imgs) in enumerate(rows):
        y = 24 + r * ch
        draw.text((10, y + ch // 2 - 6), label, fill=(203, 213, 225, 255))
        draw.line([(label_w, y + ch - 2), (sheet.width - 8, y + ch - 2)], fill=(56, 70, 96, 255), width=1)
        for c, im in enumerate(imgs[:6]):
            thumb = im.copy()
            thumb.thumbnail((cw - 4, ch - 4), NEAREST)
            tx = label_w + c * cw + (cw - thumb.width) // 2
            ty = y + (ch - 2 - thumb.height)
            sheet.alpha_composite(thumb, (tx, ty))
    sheet.save(out_path, optimize=True)


def main() -> None:
    DOCS.mkdir(parents=True, exist_ok=True)
    ROSTER_OUT.mkdir(parents=True, exist_ok=True)
    MOTION_OUT.mkdir(parents=True, exist_ok=True)
    POWERS_OUT.mkdir(parents=True, exist_ok=True)

    print("1/4 Loading & chroma-keying Ghost Rider V7.41 sheets...")
    b_loc = load_cells(RAW / "base_locomotion.jpg", 4, 3)
    b_cmb = load_cells(RAW / "base_combat.jpg", 4, 3)
    b_aux = load_cells(RAW / "base_aux.jpg", 4, 3)
    u_loc = load_cells(RAW / "blue_locomotion.jpg", 4, 3)
    u_cmb = load_cells(RAW / "blue_combat.jpg", 4, 3)
    u_aux = load_cells(RAW / "blue_aux.jpg", 4, 3)

    cin_poses = load_cells(RAW / "cinematic_poses_v741.jpg", 4, 2, keep_small_fx=True)
    b_snap, b_penance = cin_poses[:4], cin_poses[4:]
    u_snap = [shift_orange_to_blue(im) for im in b_snap]
    u_penance = [shift_orange_to_blue(im) for im in b_penance]

    # Consistent scale derived from base idle-0 total height (~68-71px incl. crown flame; skull ~60-62px matching Cell/Batman!)
    _hx, hy, fy = measure_body(b_loc[0])
    scale = TARGET_BODY_HEIGHT / max(1, fy - hy)
    _chx, chy, cfy = measure_body(b_snap[0])
    cin_scale = TARGET_BODY_HEIGHT / max(1, cfy - chy)
    print(f"   Measured idle-0 height={fy - hy}px -> scale={scale:.4f}; cin-0 height={cfy - chy}px -> cin_scale={cin_scale:.4f}")

    # Transformation sequence on base sheet smoothly bridges Orange -> Blue core -> Full Blue!
    p = lambda im, dx=0, dy=0: place(im, scale, dx=dx, dy=dy)
    b_transform = [
        p(b_aux[10]),         # 0: clench compressing orange fire
        p(b_aux[10], dy=-1),  # 1: intensify orange compression
        p(b_aux[11]),         # 2: orange + erupting blue flame core!
        p(u_aux[10]),         # 3: full blue flame burst rising
        p(u_aux[11]),         # 4: evolved blue heroic roar
        p(u_loc[0]),          # 5: evolved blue combat stance
    ]
    u_transform = [p(u_loc[0]), p(u_aux[10]), p(u_aux[11]), p(u_loc[0])]

    print("2/4 Building base (`ghostrider`) & blue (`ghostrider_ssj`) frame sets...")
    base_g, b_walk_c, b_gait = build_form(b_loc, b_cmb, b_aux, b_snap, b_penance, scale, b_transform, cin_scale)
    blue_g, u_walk_c, u_gait = build_form(u_loc, u_cmb, u_aux, u_snap, u_penance, scale, u_transform, cin_scale)

    roster_keys = ["idle-0", "idle-1", "idle-2", "idle-3", "walk-0", "walk-4", "walk-9", "walk-13", "punch-3", "kick-3", "defend-1", "charge-2"]
    b_meta = shelf_pack("ghostrider", base_g, b_walk_c, b_gait, roster_keys)
    u_meta = shelf_pack("ghostrider_ssj", blue_g, u_walk_c, u_gait, roster_keys)
    print(f"   ghostrider: {b_meta}")
    print(f"   ghostrider_ssj: {u_meta}")

    print("3/4 Packing Hellcycle (5x3 w/ steer, empty accel/leap/land) & VFX sheets...")
    bike_frames = pack_hellcycle(
        RAW / "hellcycle.jpg",
        RAW / "hellcycle_dismount.jpg",
        RAW / "hellcycle_cinematic_v741.jpg",
        POWERS_OUT / "ghostrider-hellcycle.png",
    )
    orange_vfx, blue_vfx = pack_vfx(
        RAW / "vfx.jpg",
        POWERS_OUT / "ghostrider-hellfire-vfx.png",
        POWERS_OUT / "ghostrider-bluefire-vfx.png",
    )
    cin_o_vfx, cin_b_vfx = pack_cinematic_vfx(
        RAW / "soul_vfx_v741.jpg",
        POWERS_OUT / "ghostrider-cinematic-vfx.png",
        POWERS_OUT / "ghostrider-cinematic-blue-vfx.png",
    )

    print("4/4 Saving review sheet...")
    review_path = ARTIFACT_DIR / "ghostrider_review_sheet.png"
    make_review_sheet(base_g, blue_g, bike_frames, orange_vfx, blue_vfx, cin_o_vfx, cin_b_vfx, review_path)
    (DOCS / "frame-map.json").write_text(json.dumps({"ghostrider": b_meta, "ghostrider_ssj": u_meta}, indent=2) + "\n")
    print(f"Done! Review sheet: {review_path}")


if __name__ == "__main__":
    main()
