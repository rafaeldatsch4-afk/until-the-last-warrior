"""Pack Wolverine (UTLW V7.43) claw VFX sheet, fighter-motion atlas, and roster strip.

Usage (from repo root):
    python3 scripts/pack-wolverine-sprites.py

Expects 4 original magenta-keyed (#FF00FF) pixel-art sheets under docs/art/wolverine/raw/:
    - wolverine_locomotion.jpg      (4x3: idle 0..3, walk 4..7, dash/brake/jump0/jump1 8..11)
    - wolverine_combat.jpg          (4x3: c1/c2/c3 prep+strike 0..5, ki 6..7, sp50 8..9, sp100 10..11)
    - wolverine_aux.jpg             (4x3: defend 0..3, hit 4..5, kd 6..7, ko/fall/land/charge 8..11)
    - wolverine_intro_victory_vfx.jpg (4x2: intro sheathed/snikt/ready/victory 0..3, VFX 4..7)

If any raw sheet is missing, cleanly records `pendingSheets` in docs/art/wolverine/frame-map.json
and exits 0 without generating placeholder assets.
"""
from __future__ import annotations

import json
import math
from collections import deque
from pathlib import Path
from statistics import median
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "docs" / "art" / "wolverine" / "raw"
DOCS = ROOT / "docs" / "art" / "wolverine"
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
TARGET_BODY_HEIGHT = 62  # ~91% of Goku/Batman/Ghost Rider/Doom (68px) — compact stocky build

SHEETS = {
    "loc": "wolverine_locomotion.jpg",
    "cmb": "wolverine_combat.jpg",
    "aux": "wolverine_aux.jpg",
    "ivf": "wolverine_intro_victory_vfx.jpg",
}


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

    for y in range(h):
        for x in range(w):
            idx = y * w + x
            if bg[idx]:
                continue
            r, g, b, a = px[x, y]
            if a < 16 or is_magenta_key(r, g, b, True):
                bg[idx] = 1

    # Two-pass JPEG chroma halo cleanup
    for _ in range(2):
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

    for y in range(h):
        for x in range(w):
            idx = y * w + x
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
            if adj and r > g + 14 and b > g + 14 and r > 55:
                m = min(r, b)
                spill = max(0, m - max(g, 20))
                r = max(0, int(r - spill * 0.85))
                b = max(0, int(b - spill * 0.85))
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
            best_i, best_score = wish, 10**12
            for i in range(max(1, wish - span), min(extent - 1, wish + span + 1)):
                rect = (i - 1, 0, i + 2, cross) if along_x else (0, i - 1, cross, i + 2)
                occ = sum(1 for v in alpha.crop(rect).get_flattened_data() if v > 0)
                score = occ * 10 + abs(i - wish)
                if score < best_score:
                    best_score, best_i = score, i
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


def measure_body(im: Image.Image) -> tuple[int, int, int]:
    w, h = im.size
    px = im.load()
    row_counts = [sum(1 for x in range(w) if px[x, y][3] > 0) for y in range(h)]
    min_row_w = max(5, int(w * 0.08))
    head_y = next((y for y, c in enumerate(row_counts) if c >= min_row_w), 0)
    foot_y = next((y for y in range(h - 1, -1, -1) if row_counts[y] >= 2), h - 1)
    body_h = max(1, foot_y - head_y)
    centers = []
    for y in range(max(0, head_y + int(body_h * 0.48)), min(h, head_y + int(body_h * 0.72))):
        xs = [x for x in range(w) if px[x, y][3] > 0]
        if xs:
            centers.append(xs[len(xs) // 2])
    return (round(median(centers)) if centers else w // 2), head_y, foot_y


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
        return (126, 84)
    pts.sort(key=lambda p: p[0], reverse=True)
    top = pts[:8]
    return (
        max(1, min(W - 2, round(median(p[0] for p in top)))),
        max(1, min(H - 2, round(median(p[1] for p in top)))),
    )


def place(im: Image.Image, scale: float, dx=0, dy=0, airborne=0, center_mode="hip"):
    nw, nh = max(1, round(im.width * scale)), max(1, round(im.height * scale))
    if nh > H - 6:
        s = (H - 6) / im.height
        nw, nh = max(1, round(im.width * s)), H - 6
    if nw > W - 8:
        s = (W - 8) / im.width
        nw, nh = W - 8, max(1, round(im.height * s))
    resized = im.resize((nw, nh), NEAREST)
    hip_x, _hy, foot_y = measure_body(resized)
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    x = (CENTER_X - resized.width // 2 + dx) if center_mode == "box" else (CENTER_X - hip_x + dx)
    y = (GROUND_Y - resized.height - airborne + dy) if airborne > 0 else (GROUND_Y - foot_y + dy)
    x = max(2, min(W - 2 - resized.width, x))
    y = max(2, min(H - 1 - resized.height, y))
    canvas.paste(resized, (x, y), resized)
    return canvas, detect_socket(canvas)


def fit_in_cell(im: Image.Image, cw: int, ch: int, pad: int = 8) -> Image.Image:
    tight = crop_tight(im)
    s = min((cw - pad * 2) / tight.width, (ch - pad * 2) / tight.height)
    nw, nh = max(1, round(tight.width * s)), max(1, round(tight.height * s))
    rs = tight.resize((nw, nh), NEAREST)
    cv = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    cv.paste(rs, ((cw - nw) // 2, (ch - nh) // 2), rs)
    return cv


def build_crossing_stride(walk4, step: float = 22.0):
    pose_map = [0] * 12 + [1] * 12 + [2] * 12 + [3] * 12
    items, contacts = {}, []
    for i in range(48):
        items[f"stride-{i}"] = walk4[pose_map[i]]
        t = ((i % 24) + 0.5) / 24.0
        contacts.append([round(CENTER_X + step * (0.5 - t), 2), GROUND_Y])
    return items, {"step": step, "center": CENTER_X, "wheeled": False, "maxOriginCorrection": 3, "contacts": contacts}


def compute_walk_contacts(walk_frames: list[Image.Image]) -> list[list[float]]:
    lefts, rights = [], []
    for im in walk_frames:
        a = im.getchannel("A")
        sole = [x0 for x0 in range(W) if any(a.getpixel((x0, u)) > 128 for u in range(GROUND_Y - 3, GROUND_Y + 1))]
        if sole:
            lefts.append(sole[0])
            rights.append(sole[-1])
    mid_l = round(median(lefts)) if lefts else 86
    mid_r = round(median(rights)) if rights else 107
    if mid_r - mid_l < 14:
        cx = (mid_l + mid_r) // 2
        mid_l, mid_r = cx - 9, cx + 9
    return [
        [round(mid_l + 3 * math.sin(i * math.pi / (len(walk_frames) / 2))), round(mid_r - 3 * math.sin(i * math.pi / (len(walk_frames) / 2))), GROUND_Y]
        for i in range(len(walk_frames))
    ]


def put_seq(dst: dict, prefix: str, seq) -> None:
    for i, item in enumerate(seq):
        dst[f"{prefix}-{i}"] = item


def main() -> None:
    DOCS.mkdir(parents=True, exist_ok=True)
    missing = [name for name in SHEETS.values() if not (RAW / name).exists()]
    manifest: dict = {
        "version": "7.43",
        "fighter": "wolverine",
        "targetBodyHeight": TARGET_BODY_HEIGHT,
        "vfxCells": {"slashSingle": 0, "slashCross": 1, "sniktGlint": 2, "berserkImpact": 3},
        "expectedRawSheets": SHEETS,
        "pendingSheets": missing,
    }
    if missing:
        print(f"Wolverine packing skipped — waiting for {len(missing)} raw sheet(s): {', '.join(missing)}")
        (DOCS / "frame-map.json").write_text(json.dumps(manifest, indent=2) + "\n")
        return

    loc = [crop_tight(c) for c in segment_grid(remove_magenta_bg(Image.open(RAW / SHEETS["loc"]), False), 4, 3)]
    cmb = [crop_tight(c) for c in segment_grid(remove_magenta_bg(Image.open(RAW / SHEETS["cmb"]), True), 4, 3)]
    aux = [crop_tight(c) for c in segment_grid(remove_magenta_bg(Image.open(RAW / SHEETS["aux"]), False), 4, 3)]
    ivf = [crop_tight(c) for c in segment_grid(remove_magenta_bg(Image.open(RAW / SHEETS["ivf"]), True), 4, 2)]

    # Pack 4x1 claw VFX sheet
    POWERS_OUT.mkdir(parents=True, exist_ok=True)
    vfx_sheet = Image.new("RGBA", (W * 4, H), (0, 0, 0, 0))
    for i in range(4):
        vfx_sheet.paste(fit_in_cell(ivf[4 + i], W, H, pad=6), (i * W, 0))
    vfx_path = POWERS_OUT / "wolverine-claw-vfx.png"
    vfx_sheet.save(vfx_path, optimize=True)

    _hx, head_y, foot_y = measure_body(loc[0])
    scale = TARGET_BODY_HEIGHT / max(1, (foot_y - head_y))
    p = lambda im, dx=0, dy=0, airborne=0, cm="hip": place(im, scale, dx=dx, dy=dy, airborne=airborne, center_mode=cm)

    idle4 = [p(loc[i]) for i in range(4)]
    walk4 = [p(loc[4 + i]) for i in range(4)]
    walk18 = [walk4[i] for i in [0, 0, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 0, 0, 1, 2, 3]]
    stride_items, contact_gait = build_crossing_stride(walk4)

    c1 = [p(cmb[0]), p(cmb[0], dx=2), p(cmb[1], dx=5), p(cmb[0], dx=2), idle4[0]]
    c2 = [p(cmb[2]), p(cmb[2], dx=2), p(cmb[3], dx=5), p(cmb[2], dx=2), idle4[0]]
    c3 = [p(cmb[4]), p(cmb[4], dx=2), p(cmb[5], dx=6), p(cmb[4], dx=2), idle4[0]]
    ki_launch = [idle4[0], p(cmb[6]), p(cmb[7], dx=4), p(cmb[7], dx=6), p(cmb[6], dx=2), idle4[0]]
    claw_dash = [p(cmb[8], dx=3), p(cmb[9], dx=6), p(cmb[8], dx=4), p(cmb[9], dx=6), idle4[0]]
    berserk = [p(cmb[10]), p(cmb[10], dy=-1), p(cmb[11], dx=5), p(cmb[1], dx=4), p(cmb[3], dx=4), p(cmb[11], dx=6)]

    grouped: dict = {}
    put_seq(grouped, "idle", [idle4[0], idle4[1], idle4[2], idle4[3], idle4[2], idle4[1], idle4[0], idle4[3]])
    put_seq(grouped, "walk", walk18)
    put_seq(grouped, "stepin", [p(loc[8], dx=2), p(loc[9], dx=4)])
    put_seq(grouped, "rush", [p(loc[8], dx=4), p(loc[8], dx=5, airborne=2), p(loc[9], dx=4), p(loc[8], dx=5, airborne=1), p(loc[8], dx=4), p(loc[9], dx=4)])
    put_seq(grouped, "brake", [p(loc[9], dx=-2), idle4[0]])
    put_seq(grouped, "turn", [p(loc[1]), idle4[0]])
    put_seq(grouped, "dash", [p(loc[8], dx=4), p(loc[8], dx=8), p(loc[9], dx=4), idle4[0]])
    put_seq(grouped, "jump", [p(loc[10]), p(loc[10], airborne=10), p(loc[11], airborne=15), p(loc[11], airborne=10)])
    put_seq(grouped, "fall", [p(aux[9], airborne=10), p(aux[9], airborne=4), p(aux[10])])
    put_seq(grouped, "land", [p(aux[10]), idle4[1], idle4[0]])
    put_seq(grouped, "defend", [p(aux[0]), p(aux[1]), p(aux[2]), p(aux[3])])
    put_seq(grouped, "parry", [p(aux[1]), p(aux[2], dx=2)])
    put_seq(grouped, "hit", [p(aux[4], dx=-4), p(aux[5], dx=-2), idle4[1]])
    put_seq(grouped, "knockdown", [p(aux[5], dx=-4), p(aux[6], dx=-2, cm="box"), p(aux[7], cm="box")])
    put_seq(grouped, "ko", [p(aux[8], cm="box"), p(aux[8], cm="box"), p(aux[8], cm="box")])
    put_seq(grouped, "getup", [p(aux[8], cm="box"), p(aux[10]), idle4[0]])
    put_seq(grouped, "charge", [idle4[0], p(aux[11]), p(aux[11], dy=-1), p(aux[11]), p(aux[11], dy=-1), p(aux[11])])
    put_seq(grouped, "intro", [p(ivf[0]), p(ivf[1]), p(ivf[2])])
    put_seq(grouped, "victory", [p(ivf[3]), p(ivf[3], dy=-1)])
    put_seq(grouped, "punch", [idle4[0], *c1])
    put_seq(grouped, "kick", [idle4[0], *c2])
    put_seq(grouped, "special", [idle4[0], *claw_dash])
    put_seq(grouped, "launch", ki_launch)
    put_seq(grouped, "claw_dash", claw_dash)
    put_seq(grouped, "berserk", berserk)
    for j, seq in enumerate([c1, c2, c3], 1):
        for i, item in enumerate(seq, 1):
            grouped[f"combo-{j}-{i}"] = item
    grouped.update(stride_items)

    MOTION_OUT.mkdir(parents=True, exist_ok=True)
    ROSTER_OUT.mkdir(parents=True, exist_ok=True)
    atlas_w = 1280
    frames_meta, sockets, placements = {}, {}, []
    x = y = max_h = 0
    for name, (im, hand) in grouped.items():
        l, t, r, b = im.getbbox()
        fw, fh = r - l, b - t
        if x + fw + 1 > atlas_w:
            x, y, max_h = 0, y + max_h + 1, 0
        placements.append((im.crop((l, t, r, b)), (x, y)))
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
    sheet.save(MOTION_OUT / "wolverine.png", optimize=True)
    (MOTION_OUT / "wolverine.json").write_text(json.dumps({
        "frames": frames_meta,
        "meta": {"image": "wolverine.png", "size": {"w": atlas_w, "h": atlas_h}},
        "motions": {"punch": sockets["combo-1-3"], "windup": sockets["claw_dash-0"], "special": sockets["claw_dash-1"], "frames": sockets},
        "walk": compute_walk_contacts([im for im, _ in walk18]),
        "smoothWalk": True,
        "contactGait": contact_gait,
    }, separators=(",", ":")) + "\n")

    roster_keys = ["idle-0", "walk-0", "walk-6", "dash-0", "jump-2", "defend-2", "combo-1-3", "combo-2-3", "combo-3-3", "claw_dash-1", "berserk-2", "victory-0"]
    roster = Image.new("RGBA", (W * 12, H), (0, 0, 0, 0))
    for i, rk in enumerate(roster_keys):
        roster.alpha_composite(grouped[rk][0], (i * W, 0))
    roster.save(ROSTER_OUT / "wolverine-v1.png", optimize=True)

    manifest["atlas"] = {"path": "game/assets/fighter-motion/wolverine.png", "size": [atlas_w, atlas_h], "frameCount": len(frames_meta)}
    manifest["vfx"] = "game/assets/powers/wolverine-claw-vfx.png"
    (DOCS / "frame-map.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print("Packed Wolverine:", json.dumps(manifest["atlas"]))


if __name__ == "__main__":
    main()
