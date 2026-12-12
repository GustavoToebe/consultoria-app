# Total do dia em cartões (11/12)

Situação: Em andamento · Onde: branch `front/total-do-dia-em-cartoes` (base: `front/f4-visualizacao-dieta`, PR #254) · Atualizado: 11/12/2026

## Objetivo
O "Total do dia" do editor de dieta e da visualização da dieta (`treinador/dieta/TotalDoDia.tsx`) deixa de ocupar só parte da
linha (blocos com teto de 640 e 560 px, ~60% da linha em 3440): os totais viram cinco cartões que dividem a linha toda e o
"Por refeição" vai para baixo deles, em colunas quando a linha é larga.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Escopo | Só o layout, com os dados e cálculos de hoje: sem meta, sem barra de progresso, sem g/kg (a dieta não tem metas nem peso; isso seria frente de dados própria) | Gustavo, 11/12 (via coordenação) |
| D2 | Cartões | Calorias, Proteína, Carboidrato, Gordura e Fibra; rótulo pequeno (com a marca do macro), número grande e "parcial" quando soma só os itens com valor | Gustavo, 11/12 |
| D3 | Linha larga | Os cinco numa linha, mesma altura, na largura do bloco (`ui/GradeDeIndicadores`, mínimo de 150 px por cartão); número de 30 px | Gustavo, 11/12; mínimo e tamanho, executor-front |
| D4 | Estreito (celular, coluna fixa de 400/460 px do editor) | 2 + 2 + 1: Calorias e Proteína, Carboidrato e Gordura, a Fibra na linha toda embaixo (o rateio da `GradeDeIndicadores` para 5 em 2 colunas); número de 22 px. Entre 474 e 797 px de bloco, 3 + 2 | Gustavo ("2 × 2, a Fibra na linha de baixo"); executor-front |
| D5 | "Por refeição" e aviso âmbar | Continuam, embaixo dos cartões. Na linha larga, as refeições em colunas de no mínimo 340 px, em linhas equilibradas (5 = 3 + 2 em 1920; 5 em 3440), na ordem do dia; estreito, uma embaixo da outra | Gustavo (embaixo); colunas, executor-front |
| D6 | Cores | As de hoje: Calorias neutra; P, C, G e Fibra com o fundo pintado na cor do macro (`superficiePintada`) e o número neutro | pedido ("não invente cores") |
| D7 | Rótulo da energia | "Calorias" (o termo que o leitor de tela e os e2e já usam), com a unidade "kcal" junto do número; não "Energia", que não existe no app | executor-front |
| D8 | Dieta do aluno | `aluno/DietaDoAluno.tsx` tem um `TotalDoDia` próprio e não muda nem é unificado | Gustavo, 11/12 |

## Passos
- [x] 1. `TotalDoDia` em cartões e `PorRefeicao` em colunas na linha larga — commit/run: — (sem commit, a pedido; estado local na base `b8c1df29`). tsc e eslint dos tocados ok; jest de `treinador/dieta`, `dominio/dieta`, `gradeDeIndicadores`, `colunasDaDieta` e `ValoresDaDieta`: 9 suítes, 173 testes ok
- [x] 2. e2e: caso novo `e2e/total-do-dia-em-cartoes-11-12.spec.ts` (14 ok, com capturas em claro, escuro e areia × 390, 1280 e 3440); ajustes em `tela-larga.spec.ts` (a coluna fixa passa de "P, C, G e Fibra numa linha" para 2 + 2 + 1) e `dieta-correcoes-30-11.spec.ts` (em faixa, de "Kcal em cima e os quatro embaixo, terminando com o Por refeição" para "cinco numa linha, mesma altura, Por refeição embaixo"); lote de dieta (10 specs, 110 ok; mais `dieta-indice-complementos`, `dieta-opcoes-e-preparo`, `soma-parcial-lista-e-inicio-03-12` e `dieta-por-dia`, 55 ok); teste-guarda sem-faixa-vazia das 4 rotas de dieta × 5 resoluções (20 ok) — commit/run: — (11/12, porta 8811)
- [ ] 3. Atualizar a descrição do `TotalDoDia` no `docs/design-e-front.md` (linha "Total do dia (`TotalDoDia`)") e no `AGENTS.md` ("o `TotalDoDia` traz os quatro macros numa linha") — fora da lista de arquivos desta unidade; fica para quem integrar

## Fora do escopo
- Metas de kcal e macros, barra de progresso, g/kg com o peso do aluno: exigem contrato e regra novos (devolvido em 11/12).
- O total da dieta do aluno (`aluno/DietaDoAluno.tsx`).

## O que ficou para trás
- Passo 3 (documentação do design system).
- Rótulo "Calorias" no lugar de "Energia" (D7): confirmar com o Gustavo; trocar é uma linha (o nome acessível segue "Calorias:").
- Tema de contraste alto não capturado (claro, escuro e areia sim). Capturas no scratchpad da sessão (temporário).
