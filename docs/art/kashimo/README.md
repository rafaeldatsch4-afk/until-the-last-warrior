# Hajime Kashimo (V7.29) — Pixel Art & VFX

Arte original em pixel art estilo arcade LSW/ULSW/JUS criada para o lutador **Hajime Kashimo** (*Jujutsu Kaisen*) no UTLW, com duas formas jogáveis, passada biomecânica com cruzamento real de pernas (sem cisalhamento `shiftPaintAsRows`), corrida de combate inclinada (`_rush` / rasante elétrico) e frenagem plantada (`_brake`).

## Estrutura

- `raw/`: folhas brutas `4×3` geradas sobre fundo chroma sólido (`#FF00FF` para Base, `#00FF00` para Besta Mítica Âmbar e VFX para preservar tons ciano/menta e violeta).
- `preview-transparent.png`: apresentação transparente das duas formas.
- `review_base.png`: prancha de conferência da forma base (`kashimo`).
- `review_amber.png`: prancha de conferência da forma Besta Mítica Âmbar (`kashimo_ssj`).
- `review_vfx.png`: prancha de conferência dos dois atlas de VFX (`kashimo-lightning-vfx.png` e `kashimo-amber-vfx.png`).
- `review_roster_compare.png`: comparação de escala `2×` nearest-neighbor lado a lado com Goku, Gojo, Tanjiro e Thukuna na linha de base `y=126`.
- `frame-map.json`: mapa de quadros e dimensões dos atlas empacotados.

## Reempacotamento

```bash
python3 scripts/pack-kashimo-sprites.py
npm run generate:motion
```

## Notas de Locomoção (Estilo Power Warriors / Z Legends 4)

- **Passada (`stride-0..47`):** construída diretamente a partir das 8 poses biomecânicas (`Contact -> Down -> Pass/CROSS -> Reach` para perna direita e esquerda) sem cisalhamento de linhas.
- **Corrida / Rasante (`rush-0..5`):** 6 poses inclinadas acionadas pela máquina de locomoção de 4 estágios (`IMPULSE -> STRIDE -> RUSH -> BRAKE`) após manter o direcional por `>310 ms`, avançando estritamente pela distância real percorrida na arena (zero *moonwalk*).
- **Arranque (`stepin-0..1`) e Frenagem (`brake-0..1`):** eliminam o efeito de "passos em loop" em toques curtos e paradas bruscas.
