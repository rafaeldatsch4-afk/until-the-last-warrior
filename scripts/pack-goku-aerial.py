"""Pack the 3 generated 4x2 Goku aerial Kamehameha sheets into 768x256 RGBA PNGs
(8 frames of 192x128) matching UTLW's logical Goku fighter scale, plus generate
a zoomed socket-verification contact sheet.
"""
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ARTIFACT_DIR = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/a444ad2c-8719-4d39-ad66-b4790773ed1e"
)
OUT_DIR = Path("/home/antigravity/until-the-last-warrior/game/assets/powers")

SOURCES = {
    "goku": (
        ARTIFACT_DIR / "goku_aerial_kamehameha_1798587544135.jpg",
        OUT_DIR / "goku-aerial-kamehameha.png",
        64,
    ),
    "goku_ssj": (
        ARTIFACT_DIR / "goku_ssj_aerial_kamehameha_1798587571642.jpg",
        OUT_DIR / "goku-ssj-aerial-kamehameha.png",
        66,
    ),
    "goku_ui": (
        ARTIFACT_DIR / "goku_ui_aerial_kamehameha_1798587573527.jpg",
        OUT_DIR / "goku-ui-aerial-kamehameha.png",
        66,
    ),
}

FRAME_W, FRAME_H = 192, 128
COLS, ROWS = 4, 2


def remove_magenta_bg(rgb: np.ndarray) -> np.ndarray:
    """Remove flat magenta chroma background and enclosed magenta holes cleanly
    while preserving dark outlines, orange gi, blue belt, skin, yellow/white hair.
    """
    h, w, _ = rgb.shape
    r = rgb[:, :, 0].astype(np.int16)
    g = rgb[:, :, 1].astype(np.int16)
    b = rgb[:, :, 2].astype(np.int16)

    # Strong magenta signature (JPEG compression-safe)
    is_mag_strong = (r > 165) & (b > 155) & (g < 105) & ((r - g) > 95) & ((b - g) > 90)
    # Soft fringe around edges only reachable via flood-fill
    is_mag_soft = (r > 130) & (b > 120) & (g < 135) & ((r - g) > 55) & ((b - g) > 50)

    bg = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_mag_soft[y, x] and not bg[y, x]:
                bg[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if is_mag_soft[y, x] and not bg[y, x]:
                bg[y, x] = True
                q.append((y, x))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not bg[ny, nx]:
                if is_mag_strong[ny, nx] or (is_mag_soft[ny, nx] and bg[cy, cx]):
                    bg[ny, nx] = True
                    q.append((ny, nx))

    # Also remove enclosed interior magenta pockets (between bent arms / legs / hair)
    enclosed_mag = (r > 175) & (b > 165) & (g < 85) & ((r - g) > 115) & ((b - g) > 105)
    bg |= enclosed_mag

    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    rgba[:, :, :3] = rgb
    rgba[:, :, 3] = np.where(bg, 0, 255)

    # Despill slight magenta bleed on 1px opaque border adjacent to transparent bg
    padded = np.pad(bg, 1, constant_values=True)
    near_bg = (
        padded[:-2, 1:-1] | padded[2:, 1:-1] | padded[1:-1, :-2] | padded[1:-1, 2:]
    ) & (~bg)
    fringe = near_bg & ((r - g) > 35) & ((b - g) > 30) & (r > 95) & (b > 90)
    # Remove very light pink fringe pixels outright; darken remaining purple tint slightly
    drop_fringe = fringe & (r > 150) & (b > 140) & (g < 140)
    rgba[drop_fringe, 3] = 0
    tint_fringe = fringe & (~drop_fringe)
    if np.any(tint_fringe):
        nr = np.minimum(rgb[tint_fringe, 0].astype(np.int16), rgb[tint_fringe, 1].astype(np.int16) + 25)
        nb = np.minimum(rgb[tint_fringe, 2].astype(np.int16), rgb[tint_fringe, 1].astype(np.int16) + 25)
        rgba[tint_fringe, 0] = np.clip(nr, 0, 255).astype(np.uint8)
        rgba[tint_fringe, 2] = np.clip(nb, 0, 255).astype(np.uint8)

    return rgba


def split_cells(rgba: np.ndarray):
    """Split a 4x2 grid evenly and trim each sprite strictly to its own bbox."""
    h, w, _ = rgba.shape
    cw, ch = w / COLS, h / ROWS
    cells = []
    for row in range(ROWS):
        for col in range(COLS):
            x0, x1 = int(round(col * cw)), int(round((col + 1) * cw))
            y0, y1 = int(round(row * ch)), int(round((row + 1) * ch))
            cell = rgba[y0:y1, x0:x1]
            alpha = cell[:, :, 3]
            ys, xs = np.where(alpha > 128)
            if len(xs) == 0:
                cells.append((cell, (0, 0, 1, 1)))
                continue
            bx0, bx1 = int(xs.min()), int(xs.max()) + 1
            by0, by1 = int(ys.min()), int(ys.max()) + 1
            cells.append((cell[by0:by1, bx0:bx1], (bx0, by0, bx1, by1)))
    return cells


def pack_sheet(form: str, src_path: Path, dst_path: Path, target_h: int):
    img = Image.open(src_path).convert("RGB")
    rgba = remove_magenta_bg(np.array(img))
    cells = split_cells(rgba)

    # Use frame 0 (stabilized upright aerial pose) height as scale anchor so all
    # 8 frames of the same form share a single consistent scale factor.
    ref_h = cells[0][0].shape[0]
    scale = target_h / ref_h

    sheet = Image.new("RGBA", (FRAME_W * 4, FRAME_H * 2), (0, 0, 0, 0))
    # Target baseline inside 192x128: head near y~54, feet near y~118..120 (suspended slightly)
    anchor_foot_y = 120
    # Slight forward torso nudge on lunge/fire poses matches combat momentum cleanly
    cx_targets = [92, 92, 91, 91, 96, 95, 95, 92]

    info = []
    for idx, (crop, _) in enumerate(cells):
        ch, cw_c = crop.shape[:2]
        nw = max(1, int(round(cw_c * scale)))
        nh = max(1, int(round(ch * scale)))
        # Downscale from high-res JPEG with LANCZOS then crisp alpha threshold (no halo)
        pil_crop = Image.fromarray(crop, mode="RGBA")
        resized = pil_crop.resize((nw, nh), Image.Resampling.LANCZOS)
        rarr = np.array(resized)
        # Keep crisp pixel edges
        rarr[:, :, 3] = np.where(rarr[:, :, 3] >= 115, 255, 0)
        # Measure horizontal centroid of torso/body (middle 40%..80% height) so
        # extended arms on frames 4..6 don't push Goku backward visually.
        ys_b, xs_b = np.where(rarr[:, :, 3] > 128)
        y_top, y_bot = int(ys_b.min()), int(ys_b.max())
        torso_mask = (ys_b >= y_top + int(0.32 * (y_bot - y_top))) & (
            ys_b <= y_top + int(0.75 * (y_bot - y_top))
        )
        # Weight toward left half of torso slightly during extended firing frames
        if idx in (4, 5, 6):
            torso_x = float(np.percentile(xs_b[torso_mask], 38))
        else:
            torso_x = float(np.mean(xs_b[torso_mask]))

        paste_x = int(round(cx_targets[idx] - torso_x))
        paste_y = int(round(anchor_foot_y - nh))
        paste_x = max(2, min(FRAME_W - nw - 2, paste_x))
        paste_y = max(2, min(FRAME_H - nh - 2, paste_y))

        frame_img = Image.new("RGBA", (FRAME_W, FRAME_H), (0, 0, 0, 0))
        frame_img.paste(Image.fromarray(rarr, mode="RGBA"), (paste_x, paste_y))

        col, row = idx % 4, idx // 4
        sheet.paste(frame_img, (col * FRAME_W, row * FRAME_H))

        # Estimate initial right-most hand cluster for socket verification
        fx0, fx1 = int(xs_b.min()) + paste_x, int(xs_b.max()) + paste_x
        fy0, fy1 = int(ys_b.min()) + paste_y, int(ys_b.max()) + paste_y
        info.append((idx, (fx0, fy0, fx1, fy1)))

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    sheet.save(dst_path)
    print(f"Saved {dst_path} ({sheet.size}) scale={scale:.4f}: {info}")
    return sheet, info


def estimate_sockets(sheet: Image.Image, form: str):
    """Estimate cupped-hand / open-palm sockets from opaque pixels for inspection."""
    sockets = {}
    arr = np.array(sheet)
    for idx in range(8):
        col, row = idx % 4, idx // 4
        cell = arr[row * FRAME_H : (row + 1) * FRAME_H, col * FRAME_W : (col + 1) * FRAME_W]
        alpha = cell[:, :, 3] > 128
        ys, xs = np.where(alpha)
        x_min, x_max = int(xs.min()), int(xs.max())
        y_min, y_max = int(ys.min()), int(ys.max())
        h = y_max - y_min
        if idx in (4, 5, 6):
            # Extended open palms on far right side of upper-mid torso
            band = (ys >= y_min + int(h * 0.25)) & (ys <= y_min + int(h * 0.56))
            rx = int(xs[band].max())
            palm_pts = (xs >= rx - 5) & band
            py = int(round(float(np.mean(ys[palm_pts]))))
            sockets[str(idx)] = [rx + 1, py]
        elif idx in (1, 2, 3):
            # Cupped hands held near chest/right-hip coil
            band = (ys >= y_min + int(h * 0.30)) & (ys <= y_min + int(h * 0.55))
            bx_min = int(xs[band].min())
            hand_y = int(round(y_min + h * 0.42))
            sockets[str(idx)] = [bx_min + 6, hand_y]
        elif idx == 0:
            sockets[str(idx)] = [int(round((x_min + x_max) * 0.5)) + 6, int(round(y_min + h * 0.44))]
        else:
            sockets[str(idx)] = [int(round((x_min + x_max) * 0.5)) + 10, int(round(y_min + h * 0.45))]
    return sockets


def render_verification_sheet(packed: dict, sockets_map: dict, out_path: Path):
    """Draw 3x zoomed frames with a neutral grid and red socket crosshairs."""
    zoom = 2
    pad = 8
    tile_w, tile_h = 120 * zoom, 96 * zoom
    canvas = Image.new("RGBA", (tile_w * 8 + pad * 9, tile_h * 3 + pad * 4), (36, 44, 60, 255))
    draw = ImageDraw.Draw(canvas)
    for r, (form, sheet) in enumerate(packed.items()):
        arr = np.array(sheet)
        for idx in range(8):
            col, row = idx % 4, idx // 4
            cell = sheet.crop((col * FRAME_W, row * FRAME_H, (col + 1) * FRAME_W, (row + 1) * FRAME_H))
            # Crop logical region [40..160, 32..128] so Goku fills the zoomed tile nicely
            crop = cell.crop((40, 32, 160, 128)).resize((tile_w, tile_h), Image.Resampling.NEAREST)
            ox = pad + idx * (tile_w + pad)
            oy = pad + r * (tile_h + pad)
            # Checker background to verify alpha cleanly
            for cy in range(0, tile_h, 16):
                for cx in range(0, tile_w, 16):
                    c = (52, 62, 82, 255) if ((cx // 16 + cy // 16) % 2 == 0) else (40, 48, 66, 255)
                    draw.rectangle((ox + cx, oy + cy, ox + cx + 15, oy + cy + 15), fill=c)
            canvas.alpha_composite(crop, (ox, oy))
            sx, sy = sockets_map[form][str(idx)]
            px = ox + (sx - 40) * zoom
            py = oy + (sy - 32) * zoom
            draw.line((px - 10, py, px + 10, py), fill=(255, 60, 60, 255), width=2)
            draw.line((px, py - 10, px, py + 10), fill=(255, 60, 60, 255), width=2)
            draw.text((ox + 4, oy + 4), f"{form}#{idx} [{sx},{sy}]", fill=(255, 255, 255, 255))
    canvas.save(out_path)
    print("Verification sheet:", out_path)


if __name__ == "__main__":
    packed = {}
    sockets_map = {}
    for form, (src, dst, th) in SOURCES.items():
        sheet, _ = pack_sheet(form, src, dst, th)
        packed[form] = sheet
        sockets_map[form] = estimate_sockets(sheet, form)
        print(f"Estimated sockets {form}:", sockets_map[form])
    render_verification_sheet(packed, sockets_map, ARTIFACT_DIR / "goku_aerial_verify_sockets.png")
