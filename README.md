# Until the Last Warrior (UTLW)

Jogo de luta 2D independente inspirado em animes, quadrinhos e jogos, feito em pixel art com modos História, Arcade, Torneio, Treinamento, 1v1 Local, PvP Online e Criador de Personagens.

Canal do criador no YouTube: [@RafaelDatsch](https://www.youtube.com/@RafaelDatsch)

## Aviso de Fangame (Projeto Não Oficial)

Until the Last Warrior (UTLW) é um fangame gratuito e independente, desenvolvido por Rafael e feito por fãs para fins de entretenimento e aprendizado, sem fins lucrativos. Não é um jogo oficial e não possui afiliação com as empresas e criadores das obras homenageadas. Os personagens, nomes e marcas pertencem aos seus respectivos titulares.

> Este aviso esclarece apenas a natureza não oficial do projeto. Ele **não** equivale a uma licença e **não** atribui licença de código ou permissão de uso a personagens, nomes, marcas ou assets de terceiros.

## Tecnologias Principais

Conforme declarado em `package.json`:

- **Phaser 3** — motor do jogo 2D e renderização das cenas/batalhas
- **React** e **TypeScript** — interface auxiliar, modais e tipagem
- **Vite** — build e desenvolvimento local (com suporte a PWA)
- **Tailwind CSS** — estilos de modais e overlays HTML
- **Socket.IO** e **Express** — servidor multiplayer online (`server.ts`)

## Desenvolvimento e Verificação

```bash
npm install
npm run dev          # servidor local de desenvolvimento
npm run lint         # checagem TypeScript (tsc --noEmit)
npm test             # testes unitários
npm run test:mobile  # testes de entrada mobile
npm run test:creator # testes de persistência do criador
npm run build        # build do cliente + servidor (dist/server.cjs)
```

O número da versão exibido apenas no canto inferior esquerdo da tela inicial é controlado por `game/version.json`.
