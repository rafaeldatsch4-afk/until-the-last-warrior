# Batman — Native 16-bit Pixel Art Redesign & Punhos de Choque (V7.32)

## Forms
- **Classic Batman (`batman`)**: 100% native 16-bit pixel art packed from 4 generated `4×3` sheets (`#00FF00` chroma key), `182` frames (`1280×664`).
- **Armored Dark Knight (`batman_ssj`)**: Native heavy tactical armor packed from 3 generated `4×3` sheets, `181` frames (`1280×746`), featuring **Punhos de Choque (electric shock gauntlets)** activated during the grounded transformation (`transform-4`) with flickering electric-cyan/white mini-lightning baked onto the gauntlets and reinforced by a live flickering Phaser graphics overlay (`shockGauntletInk`) in battle.

## Separate VFX Sheets (`768×384`, 4×3 grid of `192×128`)
- `game/assets/powers/batman-gadget-vfx.png` — cape/gauntlet strike arcs, spinning Batarang projectile, muzzle flash, smoke ring, bat-hook slash, utility burst, hit spark, shockwave ring.
- `game/assets/powers/batman-knight-vfx.png` — electric shock-gauntlet slash arcs, Plasma-Batarang projectile, EMP ring, armor burst, electric cross slash, lightning impact sparks, dark shockwave.

## Locomotion & Combat
- Organic idle breathing cycle + 48-cel alternating crossing walk (`contactGait`, zero row shearing).
- 4-stage `MobileStepLocomotion` (`stepin-0..1` → `stride` → `rush-0..5` → `brake-0..1`).
- Native `ki-0..5` synthesized cleanly by `scripts/generate-auxiliary-motion.mjs`.
- 5-frame melee combos with shock-gauntlet hit sparks and ring pulses.
- 3-stage spinning Batarang / Plasma-Batarang Ki Blast (0 KI cost, grants KI on hit; Phaser 3.90 tween-safe `tween.stop()`).
- Specials: `BATARANG BARRAGE` / `EMP BATARANG STORM` (50 KI), `THE DARK KNIGHT` / `KNIGHTFALL PROTOCOL` (100 KI).
- Grounded Armored Dark Knight transformation (`batman_transform_full`) showcasing **Punhos de Choque!** activation.
- Signature guard: `"cross"` (`batman_parry` / `batman_ssj_parry`).
