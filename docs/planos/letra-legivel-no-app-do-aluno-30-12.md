# Letra legível no app do aluno

Situação: Em andamento · Onde: branch `aluno-letra-legivel` · Atualizado: 30/12/2026

## Objetivo
O aluno enxerga o que o treinador escreveu e o que precisa ler para fazer certo. Retorno do treinador: texto pequeno e cinza
passava despercebido, a troca de alimento saía errada e a observação não era vista.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Regra da letra | Texto do treinador ou que o aluno precisa ler: 15 px ou mais, na cor `texto`. Cinza só para data, "opcional" e contagem | Gustavo, 30/12 |
| D2 | Peça do recado | Uma só, `aluno/RecadoDoTreinador`: fundo próprio, faixa lateral, ícone e título "Do seu treinador" | Gustavo, 30/12 |
| D3 | Cor do recado | `informacao` pintada a 14%, fundo opaco. Não é ação (marca) nem pendência (âmbar) | Execução, a confirmar |
| D4 | Recolhido | O começo do texto aparece, até duas linhas | Gustavo, 30/12 (a primeira linha); duas na execução |
| D5 | Observação do exercício | Sai do "Guia" e fica na tela, antes das séries | Execução, consequência de D4 |
| D6 | Troca de alimento | Botão de 44 px "Pode trocar por 3 opções", título em cima e uma opção por linha | Gustavo, 30/12 |
| D7 | `ui/Texto` | As variantes não mudam (o treinador usa as mesmas); muda cada ponto de uso no aluno | Execução |

## Passos
- [x] 1. Peça do recado, começo do recado e `Cartao resumoFechado` — commit/run: —
- [x] 2. Dieta: alimento, refeição, observações, orientações, suplementos, medicação e trocas — commit/run: —
- [x] 3. Treino: exercício, série simples, com etapas e só guia, sessão, orientações e cardio — commit/run: —
- [x] 4. Mobilidade: lista, orientações e passo a passo — commit/run: —
- [x] 5. Varredura das outras telas do aluno — commit/run: —
- [x] 6. PDF, Ajuda, Novidades e regras — commit/run: —
- [x] 7. Achados da revisão, typecheck (0) e jest relacionado (7.903 casos; o único vermelho, do simulado do telefone, corrigido e verde sozinho); a spec nova falha no export antigo da `main` (19 de 20) — commit/run: —
- [ ] 7b. E2e no código novo e capturas "depois" abertas e criticadas (a fila do PC não deu vaga em 30/12: CI do PR em rascunho) — commit/run: —
- [ ] 8. CI, publicação e conferência com conta de teste — commit/run: —

## Fora do escopo
- "Carga e ajustes", perfil de resistência e alavanca: outro PR, que toca os mesmos arquivos da série.
- Tamanho e cor das variantes de `ui/Texto` e as telas do treinador.

## O que ficou para trás
- Depois de juntar a `main` (o perfil de resistência entra antes e mexe na série, na Ajuda e no PDF): rodar de novo `node scripts/guias/gerar-ajuda-do-assistente.mjs`, `node scripts/guias/gerar.mjs` e `node scripts/novidades/gerar.mjs` (em `app/`). `FolhaMinhaAcademia` da `main`: tirar o cinza das quatro instruções.
- Os textos pequenos de "Carga e ajustes" (`AparelhoDaSerie`, `FolhaDoAparelho`, `AjustesDaMaquina` e vizinhos) recebem a regra no PR do perfil de resistência.
