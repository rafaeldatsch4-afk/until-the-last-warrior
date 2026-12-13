# Reformulação do Goku

Apenas Goku base, Super Saiyajin e Instinto Superior. A matriz abaixo usa os estados habilitados no jogo. Os PNGs foram gerados a partir do mestre, recortados e amostrados por vizinho mais próximo. Estão fora do build, em 192×128 RGBA com o quadril de referência em x=96 e sola de apoio em y=126. Os pontos nos arquivos JSON são cotações do cel inteiro após recorte, em pixels nativos. As três folhas antigas permanecem em uso até existir uma sequência completa por forma.

| Estado | Base | Super Saiyajin | Instinto Superior |
| --- | --- | --- | --- |
| Repouso e guarda neutra | Mestre ereto e guarda recortados. Leitura estática no Treinamento em duas arenas a 640×360 e 844×390 | Cel de guarda recortado. Falta sequência | Cel de guarda recortado. Falta sequência |
| Início, ciclo, fim e virada | Quatro cels novos de passagem e apoios. A pose de passagem sobrepõe as botas, falta interpolação desenhada e conferência completa de apoio e braços. A lógica de apoios do jogo está ativa | Passada antiga usa a lógica do piloto. O estudo novo de apoios teve contorno vermelho fora do cabelo. Aguardando cels aproveitáveis | Passada antiga usa a lógica do piloto. O estudo muda o rasgo da calça entre poses. Aguardando cels aproveitáveis |
| Salto, queda, pouso e dash | Um cel novo por estado preservado para revisão. O brilho externo do rascunho foi descartado no recorte de alfa. Falta sequência de entrada e saída | Aguardando folhas | Aguardando folhas |
| Soco, chute e recuperação | Impacto e recolhimento do soco recortados com cotação; preparação e chute completos pendentes | Aguardando folhas | Aguardando folhas |
| Defesa próxima / distante | Dois cels recortados distinguem guarda alta de antebraços cruzados à frente. Ainda em arte. O jogo distingue a posição do impacto, com as poses antigas | Dois cels novos de guarda em arte. Aguardando transições | Dois cels novos de guarda em arte. Aguardando transições |
| Dano, queda e retomada | Um cel novo de reação ao impacto. Queda e retomada pendentes | Aguardando folhas | Aguardando folhas |
| Esforço de carga / aura | Dois cels novos de esforço em arte; aura já atualizada no jogo. Integração do esforço pendente | Aura dourada atualizada no jogo. Um cel de esforço, preparação e retorno pendentes | Aura clara atualizada no jogo. Um cel de esforço, preparação e retorno pendentes |
| Transformação | Transformações existentes preservadas. Aguardando transições desenhadas por forma | Aguardando entrada e saída desenhadas | Aguardando entrada e saída desenhadas |
| Kamehameha | Quatro cels recortados para preparação, condução, disparo e recolhimento. Falta validar sequência completa com a guarda nova. O raio do jogo já acompanha a âncora atual | Saída, preparação, condução e recolhimento recortados. Cotas das mãos e continuidade entre as folhas em aberto. Raio acompanha a âncora atual | Saída, preparação, condução e recolhimento recortados. Cotas das mãos e continuidade entre as folhas em aberto. Raio acompanha a âncora atual |
| Genkidama | Cel isolado de acúmulo acima da cabeça. Lançamento e retorno à guarda pendentes | Aguardando conjunto completo da técnica | Aguardando conjunto completo da técnica |

O Kamehameha das três formas emite no `launch-5`, com a mesma configuração de duração e dano. Em um deslocamento controlado de +17 unidades durante o raio, a abertura antiga ficou 17 unidades atrás das palmas. A abertura atual coincidiu com as palmas nos seis testes (três formas, dois sentidos). O deslocamento foi aplicado só no teste. A animação antiga da Genkidama foi observada nas três formas. Nenhum novo gesto da Genkidama foi ativado.

Escala em aberto. Goku ereto e guarda foram colocados na linha comum do chão e testados com a escala normal do jogo. O Luffy disponível para a captura estava em guarda, com flexão diferente. A comparação lado a lado não sustenta uma alteração anatômica ou de colisão.

O navegador percorreu repouso, caminhada e inversão de lado, salto/queda/pouso, dash, primeiro ataque básico, guarda e recuperação, carga e recuperação, dano e retorno e as duas transformações. São verificações dos estados atuais, com as folhas ativas antigas. Os testes de especiais também passaram antes e depois, com a configuração de dano e duração preservada.
