# Arquivo da Oficina — UTLW V7.19

- [Estado publicado da Oficina, Modo História e demais recursos](/rafaeldatsch4-afk/until-the-last-warrior/tree/ca085db591c85b3ebbeca1b2edf21b28a4e7d87c). O commit contém código, funções, testes e assets usados pela V7.19.
- [Candidato visual local recuperável](oficina-candidato-b37658f.patch). SHA do checkout de origem: `b37658f5a658220ac1fbaf352d4c2e90cb7f62d4`. O arquivo é somente um patch arquivado, fora do build. SHA-256 `58ccec9822abff02f62034d07fe5528d5300382a352ccaa743b83a853a0b7a62`.

Para restaurar a versão publicada, crie um checkout separado em `ca085db591c85b3ebbeca1b2edf21b28a4e7d87c`. Para recuperar o candidato, baixe o patch desta pasta e rode `git apply --check /caminho/oficina-candidato-b37658f.patch` seguido de `git apply --index /caminho/oficina-candidato-b37658f.patch` nesse checkout. Nunca aplique diretamente em produção. Faça a reativação em uma PR separada.

Os pontos originais de entrada incluem `game/gameConfig.ts`, `game/scenes/MenuScene.ts`, `game/scenes/ModeSelectScene.ts`, `game/scenes/CharacterCreatorScene.ts` e `game/scenes/StoryHubScene.ts`. Os dados de jogo existentes ficam nos seus armazenamentos originais. Este arquivo contém somente código já versionado e o patch do candidato, sem registros de jogadores, exports de saves ou credenciais adicionais.
