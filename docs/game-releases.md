# Versão do UTLW

O arquivo `game/version.json` é a fonte oficial do número que aparece somente
no menu inicial. A primeira versão com essa indicação é **V7.12**.

Ao preparar cada nova atualização aprovada para produção, confira a versão no
`main` e rode `node scripts/bump-game-version.mjs` uma única vez na branch
que vai sair. Inclua a mudança no mesmo PR da atualização. A sequência é
**V7.12 → V7.13 → V7.14**. Use `--dry-run` para consultar o próximo número
sem alterar o arquivo. Se várias mudanças saírem juntas, elas ganham uma versão só.

Não aumente o número ao abrir uma prévia, repetir um build, validar testes ou
reimplantar a mesma versão. Depois da publicação, confira o número no menu do
jogo oficial. A versão está no próprio pacote, então uma instalação que ainda
não recebeu a atualização continua exibindo o número que realmente carrega.
