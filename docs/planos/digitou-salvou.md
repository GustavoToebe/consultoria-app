# Digitou, salvou (treino do aluno)

Situação: Em andamento · Onde: branch `digitou-salvou-2` (PR 2) · Atualizado: 01/01/2027

## Objetivo
O aluno que preenche carga e repetições e não toca no ✓ não perde mais o treino: a série vira registro sozinha, o treino
começa sozinho e o que ficou de outro dia pode ser revisado e salvo. PR 1 do pedido de 28/12 no ar; o PR 2 (marcar todas,
usar nas próximas, "Sem registro" por motivo e dica da primeira vez) é a segunda parte.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Regra nova | Digitou, salvou; substitui "só o ✓ cria registro" | Gustavo, 28/12 |
| 2 | O que conta como preenchida | Repetições digitadas e carga digitada (sem carga, aquecimento e feeder: bastam as repetições). Sugestão apagada nunca conta | Gustavo, 28/12 |
| 3 | Quando salva | Troca de série, saída do exercício, app no fundo (`background`, nunca `inactive`), `pagehide` na web e abertura do app. Nunca a cada tecla nem com número inválido | Gustavo, 28/12 |
| 4 | Garantia | O digitado é gravado no aparelho a cada tecla; se o processo morrer antes do salvamento, a abertura seguinte salva | Execução |
| 5 | Sem duplicar | O repositório só registra se o rascunho ainda existe com o mesmo instante, e apaga na mesma operação | Execução |
| 6 | Dois aparelhos | O registro automático leva o instante da DIGITAÇÃO: o servidor fica com o mais novo | Execução |
| 7 | Início | Nasce no primeiro número digitado ou no ✓; o salvamento automático não grava início. Com outro treino em andamento, só o rascunho é guardado e a pergunta de sempre aparece | Gustavo e execução |
| 8 | Só o peso | Não salva sozinho; o ✓ grava sem repetições e o "Salvar treino" pergunta | Gustavo, 28/12 |
| 10 | Aviso de só o peso | "Faltam as repetições. Se não quiser anotar, toque no ✓"; com repetição sugerida na tela continua "Falta tocar no ✓", porque o ✓ grava a sugestão (a confirmar) | Gustavo e execução, 28/12 |
| 11 | "Marcar todas" | Só o digitado; em branco, a série fica feita sem carga e sem repetições. Fora: aquecimento, feeder, etapas, cardio e número inválido. Com "Desfazer" | Pedido (não inventar e desfazer); detalhe da execução, a confirmar |
| 12 | "Usar nas próximas" | Copia peso e repetições para as seguintes de mesma prescrição, sem marcar nem salvar sozinho; não passa por cima do digitado | Execução, a confirmar |
| 13 | Motivo do "Sem registro" | Nunca entrou (sem login), entrou e não registrou, parou. Textos fixos para os dois primeiros; "parou" usa o do Aviso para quem sumiu | Pedido; textos da execução, a confirmar |
| 9 | Prazo do digitado | 60 dias da data do treino (o que a API aceita); antes disso só sai virando registro ou descartado pelo aluno | Gustavo, 28/12 |

## Passos
- [x] 1. Regra pura (`dominio/rascunhoDaSerie`, `dominio/preenchidas`) e repositórios — commit/run: —
- [x] 2. Provider, gatilhos e a tela do exercício — commit/run: —
- [x] 3. ✓ só com o peso, início sozinho, concluir e "Ainda treinando?" — commit/run: —
- [x] 4. Séries com etapas — commit/run: —
- [x] 5. Treino de outro dia sem salvar e "Sair" — commit/run: —
- [x] 6. Regras, Ajuda, novidade e consulta de diagnóstico — commit/run: —
- [x] 7. CI, web (28/12 20:45, `aa16e4bb`, run 52408495489) e OTA em `production` (28/12 20:50, grupo `f02ab34a-ab2e-4b8f-81c9-f9d38036ed5f`, runtime `a40ab74f…`, só o APK de 09/12; sem teste prévio em aparelho) — commit/run: ver linha

- [ ] 8. PR 2: "Marcar todas", "Usar nas próximas", dica, motivo no "Sem registro" (API e telas), Ajuda e novidades — commit/run: —

## Diagnóstico
`docs/operacao/sem-registro-diagnostico.sql`: só leitura e só contagens de quem está em "Sem registro", por consultoria. Conferida em Postgres 18 com dados fictícios; em produção, só o Gustavo roda ou autoriza (rodadas em 28/12 com o ok dele).

## O que ficou para trás
- Depois de o servidor ignorar um registro por outro aparelho ter gravado depois (`IGNORADO_ANTIGO`), este aparelho continua mostrando o valor dele (já era assim).
- O envio ao fechar a aba na hora pode ser cortado pelo navegador (sem `keepalive`, `api/cliente.ts` está com a frente da versão): o registro já está na fila do aparelho e sai na próxima abertura.
- Rascunho de antes de 28/12 cujo plano já foi trocado não diz de que treino era: fica guardado, sem pergunta, até os 60 dias.
