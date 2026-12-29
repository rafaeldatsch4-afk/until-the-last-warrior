# Sistema de Combate Aéreo — UTLW (V7.35)

## Arquitetura

O combate aéreo é uma camada determinística acoplada à `BattleScene` e aos sistemas existentes (`CombatPoses`, `BattleEffects`, `PowerArt`, `FighterAnimations`, `BattleAI`, `AnimKeyMap`), mantendo escala (`3×`) e identidade visual dos personagens.

### Máquina de Estados (`game/systems/AerialCombat.ts`)

Estados explícitos:
- `grounded`, `jumping`, `falling`, `aerial_prep`, `aerial_suspend`, `aerial_execute`, `aerial_recovery`, `landing`, `aerial_hit`.
- 1 especial aéreo por salto (`airSpecialUsed`), watchdog `suspend_timeout`, `MAX_STEP_DELTA_MS = 50ms`, carregamento de KI desativado no ar e contrato puro pronto para futuros combos aéreos (`AirComboPhase`, `DEFAULT_AIR_COMBO_CONFIG`, `computeAirComboDamageScale`).
- Sincronização multiplayer via bit de flag `16` (`isAerialSuspended`) + `AnimKeyMap` índices `32..34` (`aircastwindup`, `aircastrelease`, `aircastrecovery`), preservando `0..31`.

### Raios Diagonais Aéreos — Estilo *Z Legends 3* (V7.35)

Implementado em `game/utils/AerialHitbox.ts`, `game/battle/vfx/PowerArt.ts` e `game/battle/BattleEffects.ts`:
- **Fonte única de trajetória (`computeBeamTrajectory`):** renderização (`drawPowerBeam`), hitbox (`beamSegmentIntersectsEnvelope`) e ponto de impacto usam exatamente a mesma origem nas palmas, vetor `(dx, dy)` e comprimento.
- **Disparo travado sem perseguição (sem homing):** a mira é calculada **uma única vez** no instante do disparo. Se o adversário esquivar/sair da linha após o lançamento, o raio mantém o ângulo original e não aplica dano.
- **Inclinação corporal natural:** quando o atacante está no ar acima do adversário à frente (`dropY >= 56 px`), tronco/braços inclinam (`bodyTiltRad <= 0.42 rad`, com sinal `+dir`), recalculando a posição real rotacionada das palmas antes de traçar o feixe.
- **Preservação horizontal:** no chão ou no mesmo nível (ar vs ar), `pitchRad = 0` e `rotation = 0`, mantendo o raio horizontal.
- **Limites da arena:** raios diagonais encerram no solo (`arenaGroundY()`) ou nos muros laterais (`[50, 1950]`).
- **Limpeza garantida:** `rotation = 0` é restaurado em encerramento normal, `cancelActiveSpecial` e `onSpecialComplete`.

## Sprites Aéreos Dedicados do Goku (V7.35)

Gerados em pixel art 16-bit (`768×256` RGBA, 8 quadros de `192×128`), empacotados via `scripts/pack-goku-aerial.py`, carregados em `game/scenes/PreloadScene.ts` e registrados em `game/sprites/FighterAnimations.ts` (com fallback automático caso qualquer quadro falte):

| Forma | Arquivo | Textura Phaser | Socket de disparo (`"5"`) |
| --- | --- | --- | --- |
| Base | `game/assets/powers/goku-aerial-kamehameha.png` | `goku-aerial-kamehameha` | `[116, 81]` |
| Super Saiyajin | `game/assets/powers/goku-ssj-aerial-kamehameha.png` | `goku-ssj-aerial-kamehameha` | `[116, 80]` |
| Instinto Superior | `game/assets/powers/goku-ui-aerial-kamehameha.png` | `goku-ui-aerial-kamehameha` | `[116, 80]` |

## Classificação do Elenco (`game/utils/AerialSpecialCatalog.ts`)

| Lutador | Special (50 KI) | Super (100 KI) | Observação |
| --- | --- | --- | --- |
| `goku` (Base / SSJ / UI) | `suspend` | `suspend` | Kamehameha aéreo com folhas dedicadas + mira diagonal; Genki Dama preserva `spirit-0..5` |
| `vegeta`, `gohan`, `piccolo`, `cell`, `frieren`, `madara`, `gojo`, `static` | `suspend` | `suspend` | Feixes/técnicas suspensas no ar (feixes herdam mira diagonal) |
| `thukuna` | `suspend` | `ground_only` | — |
| `itachi` | `fall_cast` | `ground_only` | — |
| `obito` | `air_dash` | `suspend` | — |
| `tanjiro` | `air_dash` | `air_dash` | `Water Wheel` limitado a `y >= 20` |
| `kashimo` | `air_dash` | `ground_only` (Base) / `suspend` (Âmbar) | Base finca bastão no chão; Âmbar dispara Narukami |
| `spiderman`, `batman` | `fall_cast` | `air_dash` | Teia/batarangs na queda e investidas no ar |
| `naruto` | `air_dash` | `fall_cast` | — |
| `cyberninja`, `leonardo` | `air_dash` | `air_dash` | — |
| `chapolim` | `fall_cast` | `ground_only` | Mega Marreta permanece terrestre |
| `luffy` | `fall_cast` (Base/G2) / `suspend` (G5) | `ground_only` (Base/G2) / `suspend` (G5) | — |
| `dio` | `suspend` | `ground_only` | — |
| `jotaro`, `optimus` | `fall_cast` | `ground_only` | — |
| `saitama` | `air_dash` | `ground_only` | — |
| `minipekka` | `ground_only` | `ground_only` | Arte e código originais preservados |
