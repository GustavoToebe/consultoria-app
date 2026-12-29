# Perfil de resistência: o treinador prescreve e o aluno executa

Situação: Em andamento · Onde: branch `perfil-de-resistencia` · Atualizado: 29/12/2026

## Objetivo
O treinador pede, por exercício ou por série, como dividir o peso entre os pontos do movimento e em que posição deixar a alavanca. O aluno vê o pedido e registra o que fez.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Formato | `perfilDeResistencia {divisao?: [{nome, percentual?}], alavanca?, recado?}` no exercício e na série; sem migration | Pedido (lista de pontos); Claude (nomes das chaves) |
| D2 | Série × exercício | O objeto da série vale no lugar do do exercício, sem mesclar. "Só algumas séries" = só nas séries | Claude |
| D3 | Nomes iniciais | Alongado, Meio, Encurtado, só no app (`dominio/perfilDeResistencia`); o servidor aceita qualquer nome de até 20 | Pedido |
| D4 | Ponto sem número ou com 0% | Guardado, conta zero e não aparece no resumo, no PDF nem para o aluno | Claude, a confirmar |
| D5 | Percentual | Inteiro de 0 a 100, soma 100 na publicação; o passo de 5 é do controle | Claude, a confirmar |
| D6 | Troca de exercício (alternativa do dia, editor, todas as sessões, Over) | O perfil sai: foi escrito para o aparelho que saiu | Alternativa do dia: pedido; troca pelo treinador: Claude, a confirmar |
| D7 | Pacote do aluno | A API tira o campo até a tela do aluno existir (`AlunoAppService.PERFIL_NO_ALUNO`): o app instalado recusa plano com chave que não conhece | Claude |
| D8 | Cardio | Não aceita perfil | Claude |
| D9 | Limites | 6 pontos, nome 20, alavanca 20, recado 120 | Pedido (alavanca 20); Claude |
| D10 | "Só algumas séries" | Começa com todas marcadas e o treinador desmarca; a última não desmarca. No Simples vale para todas; escolher séries é do Avançado | Claude, a confirmar |
| D11 | Trocar o nome do ponto ou ter mais pontos | O formato e a tela mostram, mas não há botão para isso até a resposta do Saraiva | Claude, a confirmar |

## Passos
- [ ] 1. API: formato, validação na publicação, cópias, rótulos do Over e pacote do aluno sem o campo — commit: —
- [ ] 2. Regras puras do app (`dominio/perfilDeResistencia`), cópias, PDF e tolerância no `formatoDoPacote` — commit: —
- [ ] 3. Editor do treinador (tela; `treinador/treino/PerfilDeResistencia`, e2e `perfil-de-resistencia.spec.ts`) — pronto na branch, sem commit (28/12: typecheck verde; e2e da tela em 390 e 1280, claro e escuro (a série aberta só no claro), e os três specs vizinhos do editor verdes)
- [ ] 4. Ajuda do treinador e novidade (preencher `prs:` com o número do PR) — pronto na branch, sem commit
- [ ] 5. Aluno (depois de "Carga e ajustes" na `main`): ver o pedido, `PERFIL_NO_ALUNO = true` depois da OTA (tirar a frase `ONDE_O_PEDIDO_APARECE` do editor e o fim do tópico da Ajuda), ajuda do aluno — commit: —
- [ ] 6. O que o treinador vê depois (pedido × feito) — commit: —

PR aberto e verde, sem merge até a confirmação do Saraiva sobre nomes e jeito de prescrever.

29/12: `main` juntada no ramo (com "Prescrição no envio" e "Carga e ajustes") e "Seletor de resistência" passou a se chamar "Alavanca de resistência" (o formato gravado não mudou). A tela do aluno vem depois dos três PRs da Parte D do pacote de 29/12.

## Fora do escopo
- Novo critério de recorde por divisão em %: recordes seguem por máquina e posição.

## O que ficou para trás
- App de treinador desatualizado que abre e salva o plano apaga o campo (só a OTA resolve).
