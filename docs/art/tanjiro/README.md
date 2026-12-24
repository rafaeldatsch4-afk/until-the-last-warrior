# Tanjiro Kamado — UTLW Pixel Art Assets

Personagem original em pixel art criado especificamente para o **Until the Last Warrior (UTLW)** em duas formas:

- **Base (`tanjiro`)**: Respiração da Água — *Roda d'Água* (50 KI) e *Fluxo Constante* (100 KI).
- **Evoluída (`tanjiro_ssj`)**: Hinokami Kagura (Respiração do Sol) — *Dança* (50 KI) e *Dança do Dragão Solar* (100 KI).

## Arquivos principais

| Arquivo | Função | Dimensão / Grade |
| --- | --- | --- |
| `game/assets/roster/tanjiro-v1.png` | Tira de seleção/base do elenco (Base) | `2304×128` (`12` quadros `192×128`) |
| `game/assets/roster/tanjiro_ssj-v1.png` | Tira de seleção/base do elenco (Hinokami) | `2304×128` (`12` quadros `192×128`) |
| `game/assets/fighter-motion/tanjiro.{png,json}` | Atlas completo de animações (Base) | `1024×640` (`125` quadros trimmed + sockets: `idle-0..9`, `walk-0..17` unidirecional, `combo-1..3` com 5 quadros reais) |
| `game/assets/fighter-motion/tanjiro_ssj.{png,json}` | Atlas completo de animações (Hinokami) | `1024×626` (`123` quadros trimmed + sockets: `idle-0..9`, `walk-0..17` unidirecional, `combo-1..3` com 5 quadros reais) |
| `game/assets/powers/tanjiro-water-vfx.png` | Efeitos separados de água (Ukiyo-e) | `768×384` (grade `4×3`, `192×128`/célula) |
| `game/assets/powers/tanjiro-hinokami-vfx.png` | Efeitos separados de chamas solares | `768×384` (grade `4×3`, `192×128`/célula) |

## Ordem dos quadros VFX

### `tanjiro-water-vfx.png` (`4×3`)
0. `slash-down` — corte diagonal descendente
1. `slash-rev` — corte diagonal reverso
2. `slash-up` — corte ascendente final
3. `ki-wave` — projétil crescente de KI básico em combo de 3 estágios (sai da katana; 3º disparo = onda dupla cruzada)
4. `wheel-0` — anel Roda d'Água (fase 1)
5. `wheel-1` — anel Roda d'Água (fase 2)
6. `wheel-2` — anel Roda d'Água (fase 3)
7. `wheel-3` — dissipação em gotas
8. `dragon-head` — cabeça do dragão de água (Fluxo Constante)
9. `dragon-body` — segmento sinuoso do corpo do dragão de água
10. `splash` — explosão/dissipação de água no corte final
11. `mist-ring` — névoa respiratória circular (carga de KI / início da transformação)

### `tanjiro-hinokami-vfx.png` (`4×3`)
0. `slash-down` — rastro solar diagonal
1. `slash-wide` — rastro solar horizontal-oblíquo
2. `slash-up` — rastro solar ascendente
3. `ki-wave` — projétil crescente solar de KI básico em combo de 3 estágios (sai da katana; 3º disparo = onda dupla cruzada)
4. `dance-0` — arco flamejante da Dança (formação)
5. `dance-1` — arco flamejante da Dança (pico)
6. `dance-2` — arco flamejante da Dança (dissipação)
7. `trans-ring` — espiral vapor→chamas (transformação)
8. `dragon-head` — cabeça do dragão solar (Dança do Dragão Solar)
9. `dragon-body` — segmento sinuoso do corpo do dragão de fogo
10. `solar-burst` — arco/anel final breve de chamas
11. `ember-ring` — anel de brasas (carga de KI Hinokami)

Consulte `docs/art/tanjiro/frame-map.json` para o índice completo de todos os quadros das duas formas.

## Reempacotamento

```bash
python3 scripts/pack-tanjiro-sprites.py
npm run generate:motion
```
