# Importação assistida: situação do aluno lida do documento, com dúvida por palavra (15/12/2026)

Pedido do Gustavo (pela Coordenação, 15/12): hoje a assistida cria todo aluno novo como ativo, mesmo quando o documento
diz "Inativo". Vale a mesma regra da planilha completa (`importacao-situacao-em-duvida-15-12.md`): nada de padrão
silencioso.

| ID | O quê | Situação | Commit / PR |
| --- | --- | --- | --- |
| A1 | API: a IA lê a situação (`FormatoDaResposta`, esquema do Gemini) e as regras fixas também; `ValoresDeCelula.simNao` decide "ativo"/"inativo" e equivalentes; vazia = ativo; outra palavra vira dúvida `SITUACAO` na etapa 3, agrupada por palavra (`SITUACAO_DO_ALUNO`) | feito; `ImportacaoAssistidaServiceTest`, `PistaDeIdentidadeTest`, `DecodificadorDaPropostaTest` verdes | PR #335, merge d6d12d44, deploy 49542834450 |
| A2 | API: o grupo com a situação sem resposta fica de fora da confirmação; com a resposta grava Ativo ou Inativo (422 `SITUACAO_DO_ALUNO_PENDENTE`) | feito; `ImportacaoAssistidaIntegrationTest.situacaoEmDuvidaSoGravaComAEscolhaAtivoOuInativo` verde (15/12) | PR #335, merge d6d12d44, deploy 49542834450 |
| A3 | App: Ativo · Inativo na etapa 3 ("Pausado · 4 alunos"); "Falta: definir situação" na etapa 4 e fora do "Selecionar prontos" | feito; jest (`importacaoAssistida.test.ts`, 64), typecheck, lint e e2e `importacao-assistida.spec.ts` | PR #335, merge d6d12d44, deploy 49542834450 |

## Regra

- Situação do aluno novo, pela `ValoresDeCelula.simNao` (a mesma da planilha completa): vazia, "sim", "ativo" = ativo;
  "não", "inativo" = inativo; qualquer outra palavra = dúvida, que só a escolha do treinador decide.
- A palavra é texto do documento: volta só ao próprio treinador, nunca vai a log.
- Vincular a um aluno que já existe não muda a situação dele.

## Limites conhecidos

- Criar o aluno como Inativo ainda pede vaga do plano (`AlunoService.criar` confere a vaga antes; depois a situação muda).
- Ao juntar dois grupos, vale a situação do grupo que tem a palavra escrita.
