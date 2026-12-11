# Marca: cor personalizada, fontes do nome e colunas até a base da linha

Situação: Entregue no branch, sem push nem PR · Onde: branch `front/marca-cor-fontes` (base `origin/main` `31e2efbe`) · Atualizado: 09/12/2026

## Objetivo
Na Marca (Configurações), quem escolhe uma cor fora da lista passa a usar o mesmo seletor da cor da tag. O nome da consultoria
ganha mais oito fontes, e cada uma aparece escrita com o próprio nome. As três colunas da tela (cartões e Prévia) terminam
na mesma linha, sem vazio embaixo das mais curtas. O teste-guarda passa a acusar esse vazio em qualquer tela.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | "Outra cor (#)" sai; a última opção da grade é o "Personalizada" da tag (`ui/BotaoCorPersonalizada` + `ui/SeletorDeCorPersonalizada`, movido de `treinador/tags/`) | pedido de 09/12 | Gustavo |
| D2 | Dentro do seletor da Marca, a prévia é um botão "Começar" na cor, com o bloqueio de contraste e os avisos da marca; a regra da marca vence a da tag | pedido de 09/12 | Gustavo |
| D3 | Oito fontes OFL/Apache servidas pelo app (`@expo-google-fonts/*`): Anton, Archivo Black, Saira Extra Condensed 700, Russo One, Black Ops One, UnifrakturMaguntia, Permanent Marker (Apache-2.0) e Graduate. O padrão continua Geist | pedido de 09/12; as fontes, Claude | Gustavo / Claude |
| D4 | A API aceita os 12 códigos: enum `Consultoria.Fonte` + `V144__fontes_do_nome_da_marca.sql` (CHECK novo). A V143 é de outra frente e precisa entrar antes (Flyway sem out-of-order) | Claude |
| D5 | O PDF e o e-mail de verdade não usam a fonte do nome (já era assim): nada embutido no servidor | já existia | — |
| D6 | Cartões em colunas flex (não mais alvenaria absoluta): o último de cada coluna cresce até a base. A Prévia estica: celulares mais compridos na mesma escala e, ao lado do formulário numa coluna só, o PDF e o e-mail um embaixo do outro, crescendo junto | pedido de 09/12 | Gustavo |
| D7 | Formulário em duas colunas a partir de 856 px de coluna (era 1096); a prévia deitada continua pedindo 1096 | Claude (com as 12 fontes, numa coluna só ele ficava ~500 px mais alto que a prévia em 1920) | Claude |
| D8 | Terceira medida do guarda (`e2e/sem-faixa-vazia/colunas.ts`): página inteira, colunas lado a lado acabam a no máximo 24 px da base do contêiner | pedido de 09/12 | Gustavo |
| D9 | Telas fora da Marca acusadas pela medida nova não foram corrigidas: ficam em `COLUNAS_PENDENTES` (`e2e/sem-faixa-vazia/rotas.ts`), por resolução e menu, só como relatório | orquestração de 09/12 | Gustavo (via orquestrador) |
| D10 | (10/12) Mais quatro fontes fecham a grade em 4x4 (16): Elegante (Playfair Display 900), Arredondada (Righteous), Futurista (Orbitron 800) e Quadrinhos (Bangers), entre Universitária e Militar; `V151__mais_fontes_do_nome.sql` (a V149 é do suporte da Central e a V150 das novidades do painel) refaz o CHECK; branch `feat/fontes-do-nome-16` | pedido de 10/12; as fontes, Gustavo | Gustavo |

## Passos
- [x] 1. Terceira medida no guarda — commit `1e6a19d1` (leva também o `git mv` do seletor; os imports vêm no `a617e8bf`)
- [x] 2. Oito fontes (app, tokens, `global.css`, API, V144, testes) — commit `411bd176`
- [x] 3. "Personalizada" como peça de `ui/` e e2e da "Nova tag" — commit `a617e8bf`
- [x] 4. Marca: cor, fontes e colunas até a base, e2e — commit `f631ff87`
- [x] 5. Guarda: coluna que gruda ao rolar fica de fora, pendências por resolução e menu, docs — commit de fechamento deste plano

## Por que o guarda deixou passar
A segunda medida (`faixas.ts`) só olha a janela visível, sem rolar, e pede faixa com 60% da altura visível. O vazio da Marca
ficava embaixo das colunas curtas, mais abaixo na página e mais baixo que isso. Os cartões em alvenaria (posição absoluta)
também não formavam colunas no DOM. A medida nova olha a página inteira e agrupa as colunas pela posição.

## Fora do escopo
- As 55 telas acusadas pela medida nova (lista e números no relatório da frente e em `COLUNAS_PENDENTES`). O Contato usa o
  mesmo `ComPrevia` e deve sair com o mesmo `esticar`.
- A miniatura do e-mail na Prévia desenha o nome na fonte escolhida, mas o e-mail de verdade não usa essa fonte (já era assim).

## O que ficou para trás
- Tema areia e escuro da Marca não foram vistos renderizados nesta frente (só claro, em 390, 1920, 2560 e 3440).
