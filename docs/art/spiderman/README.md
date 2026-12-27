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

## V7.32 Polish — `thwip` 🤟 & Sentido Aranha
- **Wrist-launcher Ki Blast (`thwip-0..4`)**: Dedicated 🤟 hand-pose animation (`spiderman_thwip` / `spiderman_ssj_thwip`) emitting web strands directly from the under-wrist launcher socket (`origin.x - facing * 4`) with a taut stretching trail behind each projectile.
- **Spider-Sense Dodge Defense (`sense-dodge-0..2`)**: Local Ultra Instinct-style dodge guard (`SpiderSenseGuard.ts` / `SpiderSenseDodge.ts`). Hides the generic shield ring, pulses comic zig-zag Spider-Sense head-tingle waves while guarding, triggers duck-weave / Matrix lean / side-slip evasion frames on contact (`0` dmg on timed dodge, `15%` chip on sustained slip), logs `SENTIDO ARANHA!`, and suppresses the generic `BLOCKED` floating text.

## Batman
Completed in V7.32 — see `docs/art/batman/README.md`.
