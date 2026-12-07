# DIO e The World
Inclui arte de seleção e cels autorais próprios para as duas formas do lutador. As sprites ficam ancoradas no mesmo chão de 192×128 usado pelo elenco. Reempacotar: `python scripts/pack-dio-sprites.py` com Pillow.

| Entrada | Base | The World |
| --- | --- | --- |
| Projétil / Ki | Faca | Golpes rápidos do Stand |
| Especial (50 Ki) | Facas do Vampiro | Para o oponente por 1,5 s; metade do dano (inteiros arredondados para baixo) |
| Super (100 Ki) | Chuva de Facas | The World invoca, carrega no alto e mergulha com o rolo; o ponto de impacto é fixado no lançamento |

A transformação usa a mesma passagem de uma etapa do Jotaro. O rolo tem alcance e área de colisão definidos, não persegue o oponente nem causa dano se errar. Um acerto limpo tem uma queda e recuperação breve; um KO não se levanta. As mãos e o rolo compartilham um pivô anotado nas quatro poses do Stand. O tempo parado afeta só o adversário, não o relógio de cena nem a duração da partida. A réplica de dano recebe o valor já reduzido pelo emissor.

**Despertador do The World:** aperte o especial de 50 Ki de novo enquanto a própria parada de tempo estiver ativa. Uma utilização por parada e somente com Ki suficiente. O Stand acerta com um despertador, a curta distância. Ele dá dois toques e estoura numa nuvem de molas e engrenagens, sem uma segunda aplicação de dano; pode errar e nunca estende a parada. O dano obedece à redução já aplicada pela arena. Segurar para super continua selecionando o rolo compressor normalmente.
