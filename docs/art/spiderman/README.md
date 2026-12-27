# Spider-Man — Native 16-bit Pixel Art Redesign (V7.30)

## Forms
- **Classic Spider-Man (`spiderman`)**: 100% native 16-bit pixel art packed from 4 generated `4×3` sheets (`#00FF00` chroma key), `188` frames (`1280×590`).
- **Iron Spider (`spiderman_ssj`)**: Native idle, 8-pose alternating crossing walk, transform, and VFX sheets, with combat/rush/special poses adapted cleanly into metallic crimson-gold Iron Spider armor, glowing cyan eye lenses, golden boots/gauntlets, golden chest crest, and the 4-pincer golden mechanical back rig extracted from `transform-3` (`187` frames, `1280×593`).

## Separate VFX Sheets (`768×384`, 4×3 grid of `192×128`)
- `game/assets/powers/spiderman-web-vfx.png` — white/ice-silver silk slash arcs, web bolt, muzzle blast, splat, net shield, braided web line, cross slashes, hit spark, shockwave ring.
- `game/assets/powers/spiderman-iron-vfx.png` — crimson-gold/cyan energy slashes, pincer X slash, lance bolt, nano bursts, hex shield ring, muzzle flash, max beam head, cross slash, gold nova, spark trail.

## Locomotion & Combat
- Organic 10-cel idle cycle (3 breathing/stance loops).
- 48-cel alternating crossing walk (`contactGait`, zero row shearing).
- 4-stage `MobileStepLocomotion` (`stepin-0..1` → `stride` → distance-driven `rush-0..5` → `brake-0..1`).
- 5-frame melee combos with synced VFX ribbons (`combo-1..3`).
- 3-stage Ki Blast combo (0 KI cost, grants KI on hit; Phaser 3.90 tween-safe `tween.stop()`).
- Specials: `WEB PULL PUNCH` / `IRON WEB GRAPPLE` (50 KI), `MAXIMUM SPIDER` / `MAXIMUM IRON` (100 KI).
- Grounded Iron Spider transformation (`spiderman_transform_full`).

## Note on Batman
Batman's native redesign will be completed in a follow-up PR once the temporary image-generation quota resets. Existing Batman assets and tests remain untouched in this PR.
