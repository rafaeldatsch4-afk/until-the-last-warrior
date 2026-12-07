# Mini P.E.K.K.A. e forma Heroica

As duas formas usam ilustrações próprias para este projeto, inspiradas no
visual da Mini P.E.K.K.A. Heroica do Clash Royale. A forma comum tem armadura
azul-acinzentada e espada de aço; a Heroica tem armadura e espada douradas,
mantendo o visor ciano. Ambas têm a mesma silhueta baixa, sem mudança de escala
ao transformar. O piso, IDs e regras de combate permanecem os mesmos.

Os arquivos de chaves de pose contêm nove poses em cada forma: descanso,
passos, salto, preparação, corte, guarda e pouso. Para reempacotar as duas
folhas e os campos de encaixe para Phaser:

```sh
node --import tsx scripts/pack-mini-pekka.mjs
node --import tsx scripts/generate-auxiliary-motion.mjs
```

Referência visual oficial: [Clash Royale, Natal Heroico](https://supercell.com/en/games/clashroyale/pt/blog/news/nova-temporada-natal-heroico/).
