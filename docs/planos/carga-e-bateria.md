# Carga e bateria: anilhas já montadas, pilha da máquina e ajustes

Situação: Em andamento · Onde: branch `carga-e-bateria-1` · Atualizado: 29/12/2026

## Objetivo
O aluno abre "Carga e ajustes" e o peso já está montado com as anilhas da academia dele. Depois, a máquina de pino mostra as placas
que ela tem de verdade, e os ajustes ficam mais curtos. Pedido do Gustavo de 29/12 (Parte D), em três PRs.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Abrir montada | A folha abre com as anilhas prontas; nada entra na série antes de "Usar" (muda a decisão 4 de `carga-e-ajustes.md`) | Gustavo |
| 2 | Pilha | Cada máquina tem os pesos dela; "um passo de pilha para a academia toda" sai no PR 2 | Gustavo |
| 3 | Onde fica a academia | Passa do aparelho para a conta do aluno no PR 2 | Gustavo |
| 4 | Continuam | A barra não entra na conta; anilhas sem limite de quantidade; uma academia só; carga fixa do treinador nunca é trocada | Gustavo |
| 5 | Equipamento | Uma linha com "Trocar" no lugar das abas; a escolha é a mesma da linha Equipamento do exercício (`tipoDeEquipamentoPorExercicio`). Sem tipo conhecido, pergunta "Onde fica o peso?" | Gustavo |
| 6 | Peso a montar | Série, carga fixa, sugestão, última vez; sem nenhum, vazia. Montagem salva ou da última vez com o mesmo peso vale mais que a calculada | Gustavo |
| 7 | Conteúdo × escolha | O que a série já tem manda no equipamento mostrado até o aluno tocar em "Trocar"; o da última vez só responde quando não há tipo conhecido | executor-front |
| 8 | Vários suportes | O app não sabe como dividir o peso entre os suportes: mostra a última montagem como estava e diz o peso pedido | executor-front |
| 9 | Pino | Continua abrindo no peso da série ou do cartão "Da última vez"; a ordem da decisão 6 vale para as anilhas | executor-front |

## Passos
- [ ] 1. PR 1, só app: `dominio/anilhasMontadas` (menor número de peças, soma exata), equipamento com "Trocar", peso que não fecha,
  "Minhas anilhas" e convite dentro da folha — commit/run: escrito em 29/12, sem commit; jest da área e os e2e `carga-montada`,
  `carga-e-ajustes`, `aparelho-na-serie` e `carga-extra-e-academia` verdes no PC (320, 390 e 1280, claro e escuro, texto maior; não
  conferidos: claro areia, contraste alto e celular de verdade). Faltam o espelho da Ajuda (`gerar-ajuda-do-assistente`), os guias e a novidade
- [ ] 2. PR 2, API antes do app: pesos de cada máquina no cadastro do aparelho, desenho da pilha, academia e equipamento por exercício na
  conta do aluno (versão, sem internet, exportação e exclusão dos dados) — commit/run: —
- [ ] 3. PR 3, só app: ajustes em linha com − e +, "Outro ajuste" em tela curta, "Alavanca de resistência" — commit/run: —

## Fora do escopo
- Limite de quantidade por anilha, peso da barra e várias academias.

## O que ficou para trás
- Até o PR 2, "Minhas anilhas" diz "Fica neste aparelho" (a imagem do pedido diz "Fica na sua conta"): trocar o texto quando for verdade.
- `anilhasQueSomam` já serve por suporte; falta usá-la no perfil de resistência.
