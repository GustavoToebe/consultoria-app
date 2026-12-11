# Editor do tipo de série na Metodologia (11/12)

Situação: Em andamento · Onde: branch `front/editor-tipo-de-serie` (base `origin/main` c638f59e, sem commit) · Atualizado: 11/12/2026

## Objetivo
O tipo de série aberto (Metodologia › Tipos de série › Aquecimento, FS…) deixa de ser uma lista vertical de campos com o
mesmo peso: blocos com título, o código num selo de leitura, a prévia do que o aluno vê, a prescrição padrão numa frase com
o resumo ao vivo e a regra de percentuais numa tabela com o resultado de cada linha. Só visual e organização: nenhum campo,
regra, validação, código ou valor gravado muda.

## Pedido (Gustavo, 11/12/2026, fim da tarde; literal no scratchpad da sessão)
1. Seções em blocos com título de verdade e respiro; duas colunas dentro do tipo em tela larga, quando couber.
2. Identificação: nome e papel na mesma linha em tela larga; "Código: WARM_UP" num selo pequeno com cadeado, a frase do
   código na dica do selo; explicações longas viram uma linha curta e o resto vai para um (i).
3. Explicação para o aluno: a caixa como hoje, contador à direita; ao lado (largo) ou embaixo (estreito), a prévia do selo do
   tipo na cor dele + a explicação.
4. Prescrição padrão numa linha em frase (Reps [ ] a [ ] · Carga [opções] · RIR [ ]), faixa da carga na mesma linha, resumo
   ao vivo "Séries novas: …", "Mudar aqui não altera séries já gravadas" como dica do bloco.
5. Percentuais por quantidade: só com a carga padrão em % da WS (senão linha apagada); tabela (linhas = quantidade, colunas =
   1ª, 2ª…, células "[70] – [85] %" com máximo opcional "—"); resultado ao vivo e lixeira (com confirmação) no fim da linha;
   "+ Regra para N séries"; cabeçalho de uma linha + "Como funciona"; erro na própria célula com a mensagem de hoje.
6. Cabeçalho recolhido: barra na cor do tipo, nome, papel e o resumo da prescrição num selo.
7. Espaços, raios, alturas e cabeçalhos dos outros editores; claro, escuro e areia; tokens; guarda "sem faixa vazia" verde em
   1280, 1366, 1920, 2560 e 3440 com um tipo aberto.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Formato dos textos novos | Travessão nas faixas ("10–15 reps", "85–90%"), como os selos da prescrição; linha da regra com todas as faixas iguais aparece uma vez ("80% da WS"), como `textoDosPercentuais`; o RIR entra no resumo | executor-front |
| D2 | Nome da série de trabalho nos textos | `tipoTrabalho(config)` (o nome configurado: "WS" na metodologia padrão; "Working set" só se a consultoria chamar assim), o mesmo das opções de carga | executor-front |
| D3 | Carga fixa "[ ] a [ ] kg" do pedido | Um campo só ("[ ] kg"): a carga fixa tem um valor (`valorKg`) e o pedido proíbe campo novo | executor-front |
| D4 | Opções de carga | As do papel de hoje (`escolhaDeCargaDoPapel`): % da WS, Carga fixa, Sem sugestão, Carga de trabalho no trabalho e Acima da anterior (% ou kg) no Top set | executor-front |
| D5 | Erro "na própria célula" | A validação continua por linha (`regraPercentuais.N`, mensagem de hoje); a célula fora da regra fica marcada (borda e `aria-invalid`, por `celulasInvalidasDaRegra`, o mesmo predicado, com teste de que bate com a validação) e a mensagem aparece uma vez, logo abaixo das células da linha (P5: uma mensagem, uma vez) | executor-front |
| D6 | Bloco de percentuais | Continua só no tipo de preparação (a validação proíbe em outro papel). Com a carga padrão fora de % da WS, a tabela some e uma linha apagada diz por quê; a regra continua guardada. Se a regra escondida tiver erro, a tabela aparece (senão o "Salvar modelo" travaria sem saída) | executor-front |
| D7 | Remover regra | Hoje removia direto; o pedido pede "a confirmação de hoje": entrou o `PainelConfirmacao` ("Remover regra" / "Manter regra") | executor-front (pedido) |
| D8 | Tabela × linhas | Cada quantidade tem o nome, o resultado ao vivo e a lixeira numa linha; embaixo, as células alinhadas nas colunas "1ª (%)", "2ª (%)"… (o "%" sai da célula e vai ao cabeçalho). Assim a tabela cabe no item de ~400 px em 1280 com até 3 colunas (a regra de 3 séries de hoje). Sem espaço (celular, regra de 4+ séries), as células quebram linha com o "1ª" à frente e o "%" atrás. O e2e de 1280 confere o cabeçalho e o alinhamento da 1ª coluna | executor-front |
| D9 | Duas colunas | `ui/Grade` com os blocos em pares (Identificação · Explicação, Prescrição · Percentuais), linhas alinhadas e da mesma altura, a partir de 2 × 340 px de item (na prática, 3440) | executor-front |
| D10 | Selo do cabeçalho | Resumo da prescrição no espaço de selo do `CabecalhoDeGrupo` (neutro, ícone de haltere), logo depois do nome; com problema, o selo vira o de problemas e o resumo vai para a linha do papel. A pílula ao lado do ⋯ apertava o título em 390 e 1280 e saiu | executor-front |
| D11 | (i) e dica do código | `BotaoDeInfo` + `Explicacao` (abre no próprio texto): o item tem `overflow: hidden` e cortaria um balão | executor-front |
| D12 | Lixeira só ícone | O pedido pede botão de ícone; o nome acessível diz "Remover a regra de N séries" e a confirmação diz o que sai | Gustavo (pedido) |

## Passos
- [x] 1. Textos em `dominio/prescricaoPadraoDoTipo.ts` (resumo, selo, resultado da linha, células fora da regra) + jest — commit: —
- [x] 2. Tela: `CartaoDoTipo` (blocos), `PrescricaoPadraoDoTipo`, `PercentuaisPorQuantidade`, `ItemDaMetodologia` (selo) — commit: —
- [x] 3. e2e `editor-tipo-de-serie.spec.ts` (390 e 1280) + guarda com o FS aberto nas 5 resoluções; specs antigos na tabela — commit: —

## Fora do escopo
- `MetodologiaEmLeitura.tsx` (modo somente leitura) continua com o resumo corrido (`resumoDoTipo`).
- Peças compartilhadas (`ui/`, `treinador/treino/*`) não mudaram: só importadas.

## Evidências (11/12/2026, worktree `tipo-de-serie`, base `origin/main` c638f59e, sem commit)
- `npx tsc --noEmit` limpo; `eslint` nos arquivos tocados limpo.
- jest: `dominio/prescricaoPadraoDoTipo`, `dominio/metodologia` e `treinador/marca`, 8 suítes e 48 testes passando. Numa rodada sob carga, `TrocaLivreDoAluno.test.tsx` (não tocado) falhou uma vez e passou sozinho.
- e2e (export com `--clear`, porta 8721, 2 workers): `editor-tipo-de-serie`, `metodologia`, `series-metodologia` e `aluno-series-novas`, 85 de 85 passando, inclusive o guarda sem faixa vazia com o FS aberto em 1280, 1366, 1920, 2560 e 3440 (menu aberto e recolhido).
- Depois da tabela em colunas (cabeçalho "1ª (%)", vão de 20 px entre colunas e 4 px dentro da célula): `editor-tipo-de-serie`, `metodologia` e `series-metodologia`, 77 de 77 passando, com a checagem de alinhamento da 1ª coluna em 1280.
- Capturas vistas: temas claro, escuro e areia em 390 e 1280, carga fixa, tabela, Aquecimento e guarda nas 5 resoluções (em `CAPTURAS_TIPO_DE_SERIE`, fora do repositório).
- Validade: vale até outra mudança em `CartaoDoTipo`, `CabecalhoDeGrupo`, `Grade` ou nos textos de `modosDeCarga`.

## O que ficou para trás
- Três pontos "em tela larga" do pedido só aparecem quando o item passa de 2 × 340 px (vistas em 3440): Nome e Papel na mesma linha, a prévia ao lado da caixa de texto e a prescrição numa linha só (em 1280 ela ocupa três linhas: Reps · Carga · faixa e RIR). A causa é a largura do item: a coluna da lista de tipos tem ~420 a 470 px até 2560, e ela não é desta frente. Decisão para o Gustavo: o tipo aberto ocupar as duas colunas da lista (Tipos + Técnicas).
- A tabela de percentuais com regra de 4 séries ou mais volta às linhas que quebram em 1280 (4 colunas não cabem em ~400 px).
- O e2e do `sem-faixa-vazia.spec.ts` geral não rodou inteiro; a medida dele foi repetida no spec novo com o tipo aberto.
