# Chapolin (`chapolim`, ID 11) — Native 16-bit Pixel Art (V7.33)

Redesign completo do **Chapolin Colorado** em pixel art nativa 16-bit (`192×128`), removendo os overlays legados HD (`chapolim-hd*.{png,json}` e `scripts/pack-chapolim-throw.py`) e os textos `"CH"` / martelos procedurais.

## Arquitetura de Assets
- **Spritesheet principal:** `game/assets/fighter-motion/chapolim.{png,json}` (`1280×574`, 182 frames, 48 cels de caminhada cruzada `stride-0..47` com `contactGait`, baseline `y=126`, altura ~67 px alinhada a Goku 64 px / Spider-Man 63 px / Batman 70 px / Tanjiro 68 px).
- **Roster strip:** `game/assets/roster/chapolim-v1.png` (compatível com `CustomArt`/`CustomPortrait`).
- **Folha separada de VFX e props:** `game/assets/powers/chapolim-vfx.png` (`768×384`, 12 frames `192×128`):
  `punch-arc-1`, `mallet-arc-2`, `mallet-slam-3`, `ch-heart-bolt`, `ch-muzzle`, `chipote-spin`, `mega-mallet`, `bonk-burst`, `antenna-spark`, `crater-wave`, `hit-spark`, `speed-trail`.
- **Empacotador:** `python3 scripts/pack-chapolim-sprites.py` (lê as 4 pranchas brutas em `docs/art/chapolim/raw/`).

## Técnicas
- **Combo corpo a corpo (3 golpes):** `combo-1/2/3` com arcos de soco/marreta sincronizados, pop de impacto `bonkBurst` / `hitSpark` e ganho de KI `[5, 5, 6]`.
- **Ki Blast (`chblast`, 0 KI):** Rajada escalonada de **corações CH** (1 → 2 → 3 projéteis, concede +4 / +6 / +9 KI) com colisão varrida 2D (`chapolimProjectileHitsSweep`).
- **Especial (`CHIPOTE CHILLÓN`, 50 KI):** Alerta das Anteninhas de Vinil + arremesso bumerangue do `chipote-spin` com colisão varrida 2D, `bonkBurst` no impacto e retorno suave à mão.
- **Super (`MEGA MARRETA`, 100 KI):** Aproxima quando distante, ergue o `mega-mallet` ancorado no cabo (`origin(0.20 | 0.80, 0.80)`), salta e desfere esmagamento com `craterWave`, `malletSlam3`, `bonkBurst` e shake de câmera.
- **Defesa (`staff`):** `parry-0..1` acionado em `staff-break`; `knockdown` e `getup` em acertos críticos.

## Folhas de Revisão
- `review_base.png`
- `review_vfx.png`
- `review_roster_compare.png`
