# Carregamento de Ki por lutador

A preparação entra uma vez, o lutador sustenta sua pose enquanto o botão estiver pressionado e sai da pose pelo quadro atual quando soltar. A geração parte dos desenhos revisados de cada lutador e preserva a linha das solas. Batman, Homem-Aranha e a Oficina passam pelo gerador de poses raster que acompanha as roupas e os acessórios. Não se usa um disco no corpo nem um emissor por partícula: são dois objetos de desenho reutilizados e efeitos curtos perto das mãos, dos pés, do item ou do peito, conforme o lutador.

Exemplos: feixes baixos nas mãos do Goku, jatos firmes no Vegeta, faíscas convergentes no Gohan, foco no cajado da Frieren, brilho de lâmina no Leonardo, propulsores nos braços e nas botas do Optimus (escapamento no modo caminhão), teias no pulso do Homem-Aranha e raios azuis com núcleo branco ao redor do Super Choque. Transformações reconhecíveis mudam a paleta (Instinto Superior branco-azulado, Ultra Ego violeta com pedras que sobem e caem ao soltar, Beast violeta e rosa, Naruto dourado/âmbar, etc.).

O controle, o ganho de Ki, o disparo de Ki e o custo dos especiais permanecem separados e com as regras anteriores. A CPU conserva os 25 de Ki da ação de carregar. As três fases preservam os IDs online e as mesmas chaves de animação; o cliente remoto só desenha. O modo de gráficos reduzidos usa metade dos elementos de efeito e uma taxa de atualização menor do desenho.

Validação local: gerar os atlas com `node --import tsx scripts/generate-auxiliary-motion.mjs`, depois lint, build e testes. O cenário `tests/ki-charge-visual.py` roda no Chromium com a build servida na porta 4193 ou em `GAME_URL`.
