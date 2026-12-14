# "Sem grupo" vira biblioteca e Observação conta o comentário geral

Situação: Em andamento · Onde: branch `lote/sem-grupo` (pasta de trabalho `wt-sem-grupo`) · Atualizado: 14/12/2026

## Objetivo
O treinador liga à biblioteca, sem sair do editor, o exercício digitado à mão que aparece como "Sem grupo", e o selo e o filtro "Observação" dos Treinos concluídos passam a contar também o comentário geral do aluno.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| S1 | Adicionar à biblioteca no editor de treino (D6) | Folha `FolhaAdicionarNaBiblioteca`: nome que já existe (mesma `chaveDeNome`, mesmo lado cardio/musculação) dá "Vincular agora"; senão escolhe o grupo e cria (`POST /exercicios`). Liga todas as ocorrências do mesmo nome (`vincularNaBiblioteca`, só o `exercicioId`). Nome ocupado do outro lado (a API compara `lower(nome)` entre os ativos) explica e fica só o "Cancelar". Desvios do pedido: o botão do Resumo é pequeno, no título do bloco "Séries de trabalho por grupo" (onde aparece o "Sem grupo"); o "Desfazer" do aviso desfaz só o vínculo (o exercício novo continua na biblioteca) | Claude, revisão do lote 2B |
| S2 | Observação conta nota + comentário geral (D15) | `comObservacao` = nota de exercício com texto OU comentário geral; o comentário só conta para quem tem `ALUNO_SENSIVEL_LER`; o modo restrito fica só com a nota. Vale para o selo e para o filtro "Só com observação" | Gustavo, 14/12 |
| S3 | Asserções antigas atualizadas pela regra nova (não enfraquecidas) | `app/e2e/treinos-concluidos.spec.ts`: o selo "Observação" passa a `toHaveCount(2)` (linha 127 de antes) e o contador do filtro a "2 de 3" (linha 150 de antes), com o T2 ganhando só comentário geral | Gustavo, 14/12 (S2) |

## Passos
- [x] 1. S1 no app: `dominio/adicionarNaBiblioteca.ts` (+ teste), `FolhaAdicionarNaBiblioteca`, botões no cartão, no Simples e nos Resumos da semana e da sessão (nomes acessíveis distintos), e2e `sem-grupo-adicionar-biblioteca-14-12.spec.ts` — commit/run: —
- [x] 2. S2 na API (`TreinosConcluidosService.comObservacao`, `TreinosConcluidosIntegrationTest`) e no app (`temObservacaoNaLinha`, `TelaTreinosConcluidos`) — commit/run: —
- [x] 3. Correções da revisão do lote 2B (409 do outro lado, nomes acessíveis, nome com trim no aviso, comentários, AGENTS.md) — commit/run: —
- [ ] 4. Verificações pesadas: `mvn verify` em `api/` e os e2e `sem-grupo-adicionar-biblioteca-14-12.spec.ts`, `treinos-concluidos.spec.ts` e `treinos-concluidos-modal.spec.ts` — commit/run: —

## Fora do escopo
- Copiar modalidade, vídeo ou grupo do exercício da biblioteca para o do treino ao vincular (ver abaixo).

## O que ficou para trás
- Vincular troca só o `exercicioId` (não copia modalidade nem vídeo da biblioteca): confirmar com o Gustavo se é o desejado.
- O OR do selo `temObservacaoNaLinha` (`comObservacao` da API ou `temObservacaoDoAluno`) repete no app a regra que a API já põe na flag; com a D15 na API, o selo pode ler só a flag.
