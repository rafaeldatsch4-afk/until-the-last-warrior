"""Pack Deadpool (UTLW V7.43 WIP) original pixel-art sprite sheets and comic VFX.

Standalone packer with zero placeholder generation. When raw sheets under
`docs/art/deadpool/raw/` are not present yet, this script prints the exact
pending sheet list and exits cleanly with status 0.

Usage (from repo root):
    python3 scripts/pack-deadpool-sprites.py
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "docs" / "art" / "deadpool" / "raw"
DOCS_DIR = ROOT / "docs" / "art" / "deadpool"
FRAME_MAP_PATH = DOCS_DIR / "frame-map.json"

TARGET_BODY_HEIGHT = 68
CANVAS_W = 192
CANVAS_H = 128
GROUND_Y = 126
CENTER_X = 96
CONTACT_GAIT_FRAMES = 48

REQUIRED_RAW_SHEETS = (
    "deadpool_locomotion.png",
    "deadpool_combat.png",
    "deadpool_aux.png",
    "deadpool_intro_victory_vfx.png",
)


def main() -> int:
    missing = [name for name in REQUIRED_RAW_SHEETS if not (RAW_DIR / name).is_file()]
    if missing:
        print("Deadpool V7.43 WIP packer: awaiting original raw sprite sheets (no placeholders generated).")
        print(f"Expected directory: {RAW_DIR}")
        for name in missing:
            print(f"  - PENDING: {name}")
        if FRAME_MAP_PATH.is_file():
            meta = json.loads(FRAME_MAP_PATH.read_text(encoding="utf-8"))
            print(
                f"Frame map loaded: targetBodyHeight={meta.get('targetBodyHeight')}px, "
                f"contactGaitFrames={meta.get('contactGaitFrames')}."
            )
        return 0

    print("All required Deadpool raw sheets found. Run full pack pipeline once art is approved.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
