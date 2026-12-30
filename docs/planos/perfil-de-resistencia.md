# Perfil de resistência: o treinador prescreve e o aluno executa

Situação: Em andamento · Onde: branch `perfil-de-resistencia` · Atualizado: 29/12/2026

## Objetivo
O treinador pede, por exercício ou por série, como dividir o peso entre os pontos do movimento e em que posição deixar a alavanca. O aluno vê o pedido e registra o que fez.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Formato | `perfilDeResistencia {divisao?: [{nome, percentual?}], alavanca?, recado?}` no exercício e na série; sem migration | Pedido (lista de pontos); Claude (nomes das chaves) |
| D2 | Série × exercício | O objeto da série vale no lugar do do exercício, sem mesclar. "Só algumas séries" = só nas séries | Claude |
| D3 | Nomes | Iniciais Em cima, No meio, Embaixo; o treinador renomeia (até 20 letras, conferido no servidor). Curva, desenho e explicação seguem a posição, não o nome. Sem esperar a foto da máquina | Gustavo, 29/12 |
| D4 | Ponto sem número ou com 0% | Guardado, conta zero, fora do resumo e do PDF; no lançamento do aluno aparece ("Embaixo, 0 kg, Treinador: 0%") | Gustavo, 29/12 |
| D5 | Percentual | Inteiro de 0 a 100, soma 100 na publicação; o passo de 5 é do controle | Gustavo, 29/12 |
| D6 | Troca de exercício (alternativa do dia, editor, todas as sessões, Over) | O perfil sai: foi escrito para o aparelho que saiu. No editor, avisa na hora com "Desfazer" | Gustavo, 29/12 |
| D7 | Pacote do aluno | A API manda o campo (29/12). O app instalado sem a OTA recusa plano com chave que não conhece: a OTA sai antes de alguém prescrever | Claude |
| D8 | Cardio | Não aceita perfil | Claude |
| D9 | Limites | 6 pontos, nome 20, alavanca 20, recado 120 | Pedido (alavanca 20); Claude |
| D10 | "Só algumas séries" | Começa com todas marcadas e o treinador desmarca; a última não desmarca. No Simples vale para todas; escolher séries é do Avançado | Gustavo, 29/12 |
| D11 | Ter mais pontos | O formato e a tela mostram (sem curva nem desenho), mas não há botão para isso | Claude, a confirmar |
| D12 | Atalhos | Descendente (em cima), U invertido (meio), Ascendente (embaixo): 100% num ponto. Linear não vira atalho | Gustavo, 29/12 |
| D13 | Lançamento do aluno | Peso de cada ponto de um lado; grava a soma dos dois lados em kg e a montagem com um suporte por ponto | Gustavo, 29/12 |
| D14 | Back-off | O percentual da WS em cada ponto; o exato é o que o ✓ grava e o montável aparece embaixo com "Usar" (precisa da Minha academia) | Gustavo, 29/12; a parte da academia: Claude |
| D15 | "Onde pesa mais" | Braço deitado pesa mais: começo = em cima, meio = do meio, final = de baixo. Vale a imagem | Gustavo, 29/12 |

## Passos
- [ ] 1. API: formato, validação na publicação, cópias, rótulos do Over e o campo no pacote do aluno — commit: —
- [ ] 2. Regras puras do app (`dominio/perfilDeResistencia`), cópias, PDF e tolerância no `formatoDoPacote` — commit: —
- [ ] 3. Editor do treinador (`treinador/treino/PerfilDeResistencia`, e2e `perfil-de-resistencia.spec.ts`), com os três pontos, os atalhos e o desenho de 29/12 — commit: —
- [ ] 4. Ajuda e novidade do treinador — commit: —
- [ ] 5. Aluno: peso por ponto, back-off, "Onde pesa mais" e Ajuda (`dominio/pesoPorPonto`, e2e `perfil-no-treino-do-aluno.spec.ts`) — commit: —
- [ ] 6. O que o treinador vê depois (pedido × feito) — commit: —

PR #588. O Saraiva já não segura (29/12): vale a seção 1 do pacote aprovado pelo Gustavo.

29/12: `main` juntada no ramo (com "Prescrição no envio" e "Carga e ajustes") e "Seletor de resistência" passou a se chamar "Alavanca de resistência" (o formato gravado não mudou).

## Fora do escopo
- Novo critério de recorde por divisão em %: recordes seguem por máquina e posição.

## O que ficou para trás
- Com ponto renomeado, o texto da montagem (histórico e "Ver treino") traz só o total de cada lado, sem o peso por ponto: o suporte gravado guarda o nome, não a posição. O dado fica inteiro.
- App de treinador desatualizado que abre e salva o plano apaga o campo (só a OTA resolve).
- Antes de alguém prescrever em produção: OTA publicada (D7) e guias em PDF regerados.
