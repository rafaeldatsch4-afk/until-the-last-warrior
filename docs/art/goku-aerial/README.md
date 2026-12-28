# Sistema de Combate Aéreo — UTLW (V7.34)

## Arquitetura

O combate aéreo foi implementado como camada determinística acoplada à `BattleScene` e aos sistemas existentes (`CombatPoses`, `BattleEffects`, `FighterAnimations`, `BattleAI`, `AnimKeyMap`), sem reescrever a engine nem alterar a escala (`3×`) ou identidade visual dos personagens.

### Máquina de Estados (`game/systems/AerialCombat.ts`)

Estados explícitos:
- `grounded` — no chão (pode iniciar salto)
- `jumping` — subida (`JUMP_INITIAL_VY = -1390`, `JUMP_UP_GRAVITY = 3860`)
- `falling` — queda (`FALL_GRAVITY = 4880`, `MAX_FALL_SPEED = 1350`)
- `aerial_prep` — preparação inicial do especial aéreo (gravidade suspensa ou reduzida)
- `aerial_suspend` — sustentação durante concentração
- `aerial_execute` — disparo/execução ativa do especial
- `aerial_recovery` — recuperação pós-golpe antes de retomar a queda normal
- `landing` — trava curta de aterrissagem (`LANDING_LOCK_MS = 95ms`)
- `aerial_hit` — interrupção por dano no ar com restauração imediata da gravidade

Garantias:
- Um único especial aéreo por salto (`airSpecialUsed`), liberado somente ao retornar para `grounded`.
- Watchdog `suspend_timeout` vinculado ao ciclo da habilidade (impede flutuação infinita).
- `delta` limitado a `MAX_STEP_DELTA_MS = 50ms` para física estável em FPS reduzido.
- Limpeza em dano (`interruptAerialOnDamage`), quebra de guarda, transformação, KO, fim de rodada e `handleShutdown`.
- Carregamento de KI desativado enquanto no ar.
- Sincronização multiplayer via bit de flag `16` (`isAerialSuspended`) + sufixos de animação anexados em `AnimKeyMap` índices `32..34` (`aircastwindup`, `aircastrelease`, `aircastrecovery`), preservando `0..31`.

### Hitboxes Horizontais Sensíveis à Altura (`game/utils/AerialHitbox.ts`)

- `beamOverlapsTargetY`: verifica interseção vertical real entre `[beamY - halfHeight, beamY + halfHeight]` e `arenaFighterEnvelope(target)`.
- `horizontalBeamIntersectsEnvelope`: verificação contínua (swept) para evitar tunneling em FPS baixo.
- `horizontalBeamTargetDistance`: feixes altos que passam acima de alvos no chão atravessam até o muro da arena (`ARENA_WALL_LEFT..ARENA_WALL_RIGHT`) sem travar no `X` do adversário.

### Contrato para Expansão Futura: Combos Aéreos

`game/systems/AerialCombat.ts` já define os tipos e funções puras (não ativados em combate ainda):
- `AirComboPhase`: `"none" | "launched" | "pursuing" | "juggling" | "smashing"`
- `AirComboConfig` / `DEFAULT_AIR_COMBO_CONFIG` (`maxAirHits: 4`, `damageDecay: [1.0, 0.85, 0.72, 0.6]`, `escapeAfterHits: 3`)
- `canExtendAirCombo`, `computeAirComboDamageScale`, `createAirComboTrack`

## Classificação do Elenco (`game/utils/AerialSpecialCatalog.ts`)

| Lutador | Special (50 KI) | Super (100 KI) | Observação |
| --- | --- | --- | --- |
| `goku` (Base / SSJ / UI) | `suspend` | `suspend` | Piloto: Kamehameha (`_aircast*`) e Genki Dama (`spirit-*`) |
| `vegeta`, `gohan`, `piccolo`, `cell`, `frieren`, `madara`, `gojo`, `static` | `suspend` | `suspend` | Feixes/técnicas suspensas no ar |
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

## Sprites Aéreos Pendentes (Cota do Gerador)

Enquanto a cota do modelo `gemini-nano-banana-3` está esgotada (`resource_exhausted`), `GokuAerialArt.ts` usa automaticamente os quadros oficiais já autorados do Goku (`goku-jump-2` → `launch-0..7` → `goku-fall-0`, preservando o overlay HD 4× do Instinto Superior e as poses `spirit-0..5` da Genki Dama).

Folhas PNG dedicadas (pernas flexionadas no ar) pendentes de geração e prontas para carregamento automático via `FighterAnimations.ts` assim que adicionadas:
- `game/assets/powers/goku-aerial-kamehameha.png` (textura `goku-aerial-kamehameha`)
- `game/assets/powers/goku-ssj-aerial-kamehameha.png` (textura `goku-ssj-aerial-kamehameha`)
- `game/assets/powers/goku-ui-aerial-kamehameha.png` (textura `goku-ui-aerial-kamehameha`)
