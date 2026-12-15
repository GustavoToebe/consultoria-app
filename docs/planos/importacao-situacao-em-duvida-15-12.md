# Planilha completa: situação não reconhecida vira dúvida (15/12/2026)

Pedido do Gustavo (pela Coordenação): "Não decida sozinho: situação não reconhecida ("Pausado", "Trancou"…) vira uma
DÚVIDA, agrupada por palavra ("Pausado · 4 alunos"), com a escolha Ativo | Inativo para cada palavra. Enquanto não
escolher, esses alunos não entram. Nada de padrão silencioso." Motivo: entrar ativo dispara o que ninguém vê (lembrete de
cobrança, convite da pesquisa, "Sem registro", vaga do plano); entrar inativo esconde o aluno.

Substitui a D7 de 28/11 ("situação desconhecida entra ativa com `STATUS_NAO_RECONHECIDO`, a confirmar").

| ID | O quê | Situação | Commit / PR |
| --- | --- | --- | --- |
| S1 | API: regra única pela `ValoresDeCelula.simNao`; dúvida na análise; resposta em `respostas.situacoes` (no `hash`); aluno novo sem resposta fica de fora (`SITUACAO_SEM_RESPOSTA`, não gasta vaga); pendência na prévia | concluído (na main) | PR #319, merge bee00c46 |
| S2 | App: seção "Situação dos alunos" na etapa Nomes do `AssistenteDaPlanilha` (Ativo · Inativo por palavra, nada marcado, "Falta: definir situação"); pendência na prévia | concluído (na main) | PR #319, merge bee00c46 |

## Evidência (15/12, local)

- API: `mvn test` nas classes da planilha completa (Montagem, Análise, Respostas, Diagnóstico, Amostra, FormatoDasAbas): 70 testes verdes. O teste de integração novo (`PlanilhaCompletaGravacaoIntegrationTest.situacaoEmDuvidaSoEntraComAResposta`: sem resposta não entra; Inativo e Ativo entram na situação escolhida) passou no `testar-api` da CI do PR #319.
- App: typecheck e lint verdes; jest `planilhaCompleta` e `resultadoDaPlanilha` (31); e2e `importacao-planilha-completa` e `migracao-assistida-amostra` (33, em 390 e 1280).

## Regra

- Célula de situação do aluno **novo** pela `ValoresDeCelula.simNao` (o conversor único de sim/não): vazia, "sim",
  "ativo(a)", "1" = ativo; "não", "inativo(a)", "0" = inativo; **qualquer outra palavra** ("Pausado", "Trancou",
  "Cancelado", "Em dia", "Pago") é dúvida. "Cancelado", "encerrado" e "desligado", que a D7 tratava como inativo,
  também viram dúvida: o treinador escolhe.
- A dúvida é por palavra (sem acento e sem caixa), com quantos alunos novos a usam. Sem resposta, o aluno não entra
  (problema `SITUACAO_SEM_RESPOSTA` na linha), não gasta vaga e o que liga a ele sai como `ALUNO_FORA`.
- Aluno que já existe é reaproveitado como sempre: a situação da planilha não muda a dele, nem pede resposta.
- A palavra é texto de célula: só volta ao próprio treinador na análise, não é guardada em `RespostasSalvas`, não vai a
  log e não aparece em `toString`.

## Outras importações (conferido, sem mudança)

- Importação de uma aba (alunos): já recusa palavra desconhecida (a linha fica de fora com "Situação inválida. Use
  ativo ou inativo."), pela mesma `simNao`. Sem padrão silencioso.
- Importação assistida (pendência para o Gustavo): não lê situação (a proposta da IA e as regras não têm o campo); todo aluno novo entra ativo.
  Documento que diz "Inativo" ou "Pausado" entra ativo sem aviso. Ler a situação mudaria o formato pedido ao provedor:
  fica como pendência para o Gustavo decidir.
