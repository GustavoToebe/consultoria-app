# Perfil de resistência: o treinador prescreve e o aluno executa

Situação: Em andamento · Onde: branch `perfil-de-resistencia` · Atualizado: 29/12/2026

## Objetivo
O treinador pede, por exercício ou por série, como dividir o peso entre os pontos do movimento e em que posição deixar a alavanca. O aluno vê o pedido e registra o que fez.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Formato | `perfilDeResistencia {divisao?: [{nome, percentual?}], alavanca?, recado?}` no exercício e na série; sem migration | Pedido (lista de pontos); Claude (nomes das chaves) |
| D2 | Série × exercício | O objeto da série ("Mudar só nesta") vale no lugar do do exercício, sem mesclar; mudar o do exercício depois não mexe nela | Claude |
| D3 | Nomes e explicação | Iniciais Em cima, No meio, Embaixo (no lugar de Alongado, Meio, Encurtado); o treinador renomeia (até 20 letras, conferido no servidor). Em cima pesa mais no começo, no meio no meio, embaixo no final: curva, desenho e explicação seguem a posição, não o nome | Gustavo, 29/12 |
| D4 | Ponto sem número ou com 0% | Guardado, conta zero, fora do resumo e do PDF; no lançamento do aluno aparece ("Embaixo, 0 kg, Treinador: 0%") | Gustavo, 29/12 |
| D5 | Percentual | Inteiro de 0 a 100, soma 100 na publicação; o passo de 5 é do controle | Gustavo, 29/12 |
| D6 | Troca de exercício (alternativa do dia, editor, todas as sessões, Over) | O perfil sai: foi escrito para o aparelho que saiu. No editor, avisa na hora com "Desfazer" | Gustavo, 29/12 |
| D7 | Pacote do aluno | A API manda o campo (29/12). O app instalado sem a OTA recusa plano com chave que não conhece: a OTA sai antes de alguém prescrever | Claude |
| D8 | Cardio | Não aceita perfil | Claude |
| D9 | Limites | 6 pontos, nome 20, alavanca 20, recado 120 | Pedido (alavanca 20); Claude |
| D10 | Para quais séries | A divisão é do exercício e vale para todas. "Mudar só nesta" é opção discreta em cada série; num bloco de séries iguais, o app pergunta qual e separa a escolhida. Sai o "Vale para / Só algumas séries". No Simples vale para todas; mudar uma é do Avançado | Gustavo, 29/12 (bloco: Claude) |
| D11 | Trocar o nome do ponto ou ter mais pontos | Renomear: sim (D3). Mais de três pontos: o formato e a tela mostram (sem curva nem desenho), mas não há botão | Nome: Gustavo; mais pontos: Claude, a confirmar |
| D12 | Atalhos | Descendente (em cima), U invertido (meio), Ascendente (embaixo): 100% num ponto. Linear não vira atalho | Gustavo, 29/12 |
| D13 | Lançamento do aluno | Peso de cada ponto de um lado; grava a soma dos dois lados em kg e a montagem com um suporte por ponto | Gustavo, 29/12 |
| D14 | Back-off | O percentual da WS em cada ponto; o exato é o que o ✓ grava e o montável aparece embaixo com "Usar" (precisa da Minha academia) | Gustavo, 29/12; a parte da academia: Claude |
| D15 | "Onde pesa mais" | Braço deitado pesa mais: começo = em cima, meio = do meio, final = de baixo. Vale a imagem | Gustavo, 29/12 |
| D16 | Histórico | O peso por ponto com o nome que valia naquele treino ("Alavanca 1: 20 kg · Alavanca 2: 10 kg"), mesmo renomeado depois. Sem campo novo: o suporte gravado já guarda o nome do dia. Vale antes de publicar | Gustavo, 29/12 |
| D17 | Alavanca no editor | O campo da posição só aparece ao ligar "Esta máquina tem alavanca" | Gustavo, 29/12 |
| D18 | Soma | Precisa dar 100%; a tela mostra quanto falta ou passou | Gustavo, 29/12 |

## Passos
- [ ] 1. API: formato, validação na publicação, cópias, rótulos do Over e o campo no pacote do aluno — commit: —
- [ ] 2. Regras puras do app (`dominio/perfilDeResistencia`), cópias, PDF e tolerância no `formatoDoPacote` — commit: —
- [ ] 3. Editor do treinador (`treinador/treino/PerfilDeResistencia`, e2e `perfil-de-resistencia.spec.ts`), com os três pontos, os atalhos e o desenho de 29/12 — commit: —
- [ ] 4. Ajuda e novidade do treinador — commit: —
- [ ] 5. Aluno: peso por ponto, back-off, "Onde pesa mais" e Ajuda (`dominio/pesoPorPonto`, e2e `perfil-no-treino-do-aluno.spec.ts`) — commit: —
- [ ] 6. O que o treinador vê depois (pedido × feito) — commit: —

PR #588. **Não mesclar** até o Gustavo confirmar a resposta do Saraiva (29/12).

29/12: `main` juntada no ramo (com "Prescrição no envio" e "Carga e ajustes") e "Seletor de resistência" passou a se chamar "Alavanca de resistência" (o formato gravado não mudou).

30/12: decisões de 29/12 (D2, D3, D10, D11, D16 a D18) aplicadas sobre a base `perfil-de-resistencia`, sem commit. O histórico por ponto aparece em "Por divisão" e "Por dia" (aluno e ficha do treinador), no PDF das cargas, no histórico do exercício do aluno, no "Ver treino" e nos Treinos concluídos. Verificado só o relacionado: jest (501 suítes; a única falha, em `AlunoProvider.execucao`, passou sozinha: 35/35), 3 classes Java (19 testes) e os specs das telas mexidas. Typecheck, lint e suítes completas ficam para o lote.

## O que as decisões de 29/12 deixam como está
- Três pontos continuam fixos, sem botão de acrescentar (D11 a confirmar).
- O aluno só lança por ponto em exercício da biblioteca, em kg e sem etapas: em placas, Cluster, Rest-pause e na prévia o pedido vai em texto.
- O back-off sai ponto a ponto só quando a WS de hoje tem a mesma divisão; com "Mudar só nesta" diferente, vale a conta pelo total. "A mais próxima que dá para montar" precisa da Minha academia.
- O histórico não traz o ponto que ficou sem peso, e o treinador sem a permissão de dado sensível vê só o total.
- Recorde, ranking e volume usam os dois lados somados: dividir diferente não separa o recorde.

## Fora do escopo
- Novo critério de recorde por divisão em %: recordes seguem por máquina e posição.

## O que ficou para trás
- App de treinador desatualizado que abre e salva o plano apaga o campo (só a OTA resolve).
- Antes de alguém prescrever em produção: OTA publicada (D7) e guias em PDF regerados.
