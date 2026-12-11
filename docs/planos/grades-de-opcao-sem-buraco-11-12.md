# Grades de opção sem buraco

Situação: Concluída em 11/12/2026 (sem commit; o coordenador sobe) · Onde: branch `front/grades-de-opcao-sem-buraco` · Atualizado: 11/12/2026

## Objetivo
Nenhuma grade de opções deixa buraco no fim da linha: em cada linha, as opções têm a mesma largura e enchem a linha, e todas as opções de um grupo têm a mesma altura. O pedido do Gustavo (11/12) partiu de Aparência e preferências › "Tema e cores". A referência dele é o "Tamanho do texto" da coluna Leitura. O pedido é só visual: nenhuma opção muda de nome, de valor ou de onde é salva.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Regra das colunas | O número de colunas é o maior divisor do número de opções que cabe na largura medida da grade, com cada opção de pelo menos `minimo` px (`app/src/dominio/colunasSemBuraco.ts`). Se nenhum divisor couber, fica uma por linha: 4 vira 2 + 2, e 5 e 7 ficam numa linha ou uma por linha. Todas as opções do grupo têm a altura da mais alta, medida (`GradeDeOpcoes`) | Gustavo (11/12) |
| D2 | Variações de tom | Ficam em dois grupos com subtítulo, na ordem e com os nomes da Marca: Escuras (Meia-noite, Oceano, Ameixa) e Claras (Areia, Céu, Lavanda, Rosa). Os dois grupos têm a mesma cara: os dois com a amostra em cima do nome, ou os dois deitados | Gustavo (11/12) |
| D3 | Cor de ação | Linha 1: "Índigo · Padrão" e "Cor da marca", em 2 colunas iguais. Linha 2: Azul, Verde-água, Violeta, Laranja e Personalizada, em 5 colunas. A Prévia fica embaixo | Gustavo (11/12) |
| D4 | 1280 e 1366 | Claras com 4 na linha. As cinco cores e o Tamanho do texto com 5 na linha. A opção fica em coluna (a amostra ou o ✓ em cima, o nome embaixo, em até duas linhas, sem cortar), com mínimo de 76 (cores e Tamanho) e de 96 (variações). Uma por linha só abaixo disso | Gustavo (11/12, pelo coordenador) |
| D5 | Personalizada da Marca | Sai do meio das bolinhas, porque 12 + 1 = 13 só cabe numa linha ou uma por linha. Vira um cartão de opção (`OpcaoCartao`, 52 px) na largura toda, embaixo das doze, no mesmo radiogroup "Cor da marca". Fica marcada quando está em uso e o nome é "Personalizada. Qualquer cor" | Gustavo (11/12, pelo coordenador) |

## Passos
- [x] 1. Regra pura `colunasSemBuraco` e `maiorDivisorAte`, com jest (3, 4, 5 e 7 opções, várias larguras). Commit: —
- [x] 2. `GradeDeOpcoes` (colunas pela regra, altura igual medida, rótulo opcional e papel). `OpcaoCartao` em coluna. Jest do componente. Commit: —
- [x] 3. Aparência: Escuras e Claras, cor de ação em duas linhas, Tamanho do texto, e o ajuste de 1280 e 1366 (D4). Commit: —
- [x] 4. Outras grades: Marca (cores com a Personalizada em cartão, temas e fontes), cores da tag e grade da folha de lesão. Commit: —
- [x] 5. `docs/design-e-front.md` (P3, a regra e as telas onde vale). Commit: —
- [x] 6. Verificações. Evidência abaixo. Commit: —

## Telas afetadas
- Aparência e preferências: aluno e treinador (`ui/PreferenciasDoApp.tsx`). Usam a regra o Tema, as variações, a cor de ação e o Tamanho do texto.
- Marca: cor (`GradeDeAmostras` com a Personalizada em cartão), temas (Escuras e Claras crescem na proporção) e fontes (`GradeDeOpcoes`, 4 ou 2 por linha).
- Nova tag e edição de tag: as dez cores (`treinador/tags/CoresDaTag.tsx`) com o mesmo número em cada linha.
- Folha de lesão (`treinador/FolhaLesao.tsx`): saem as células vazias, pela mesma regra.
- Usam a `GradeDeOpcoes` compartilhada sem mudança de chamada: Meu perfil (nome para os colegas), troca do exercício do dia e Cor de destaque do PDF. Os e2e delas passaram (ver evidência).

## Evidência
- Colunas por largura da grade em Aparência (Escuras, Claras, com subtítulo, cinco cores, Tamanho):
  - 390 (324): 3, 2, 1, 1, 1;
  - 1280 (434) e 1366 (477): 3, 4, 2, 5, 5;
  - 1920 (754), 2560 (697) e 3440 (977): 3, 4, 2, 5, 5.
- Verificações (11/12, estado local sem commit sobre a origin/main da branch):
  - tsc sem erros; `npm run lint` com 0 erros (10 avisos, todos em arquivos de outros);
  - jest de `colunasSemBuraco` e `GradeDeOpcoes`: 27 testes passaram; jest de `src/ui`, `src/dominio`, `treinador/marca` e `treinador/tags`: 542 suítes e 9.781 testes passaram;
  - e2e `aparencia-e-preferencias`, `marca-paletas`, `marca-cor-e-fontes` e `tags-de-aluno` em 390 e 1280: 79 passaram;
  - guarda `sem-faixa-vazia` nas 5 resoluções: 587 passaram, 55 pulados, 0 falhas.
- O cartão "Personalizada" da Marca mede 70 px, não 52: são duas linhas, o título e "Qualquer cor". O e2e confere só que ele tem 44 px ou mais.
- Revalidar se mudar a largura das colunas de Aparência, a fonte ou o `fatorDoTexto` do Tamanho do texto: "Grande" a 20 px mede 69 px e a célula de 80 deixa 70 úteis.

## Fora do escopo
- Nome, valor e lugar de gravação das opções (pedido só visual).

## O que ficou para trás
- Nada até aqui.
