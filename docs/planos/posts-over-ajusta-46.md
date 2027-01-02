# Posts: Over ajusta o texto (item 46)

Situação: Em andamento · Onde: branch `posts-over-ajusta-46` (base `615f3e407`) · Atualizado: 02/01/2027

## Objetivo
Em "Já tenho o texto", o treinador pode pedir ao Over que encurte, corrija e divida o texto colado, e só usa depois de comparar o antes e o depois.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Nada sem confirmação; mesmo provedor, créditos, permissão e filtros da escrita; texto de aluno nunca vai à IA; falha mantém o texto; toque duplo não cobra duas vezes | pedido do item 46 | Gustavo |
| 2 | Resposta na própria chamada, sem post e sem migration; idempotência em memória por 10 minutos | a confirmar | Claude |
| 3 | Texto aceito não passa pelo "Conferi" do texto da IA: a comparação é a conferência, e número novo é recusado no servidor | a confirmar | Claude |
| 4 | Limite de 6.000 caracteres; vão à IA só o texto colado, sem fontes nem jeito de falar | a confirmar | Claude |

Contrato e limites: item "Ajustar com o Over" em `docs/regras/api-importacao-vitrine-e-inscricao.md`.

## Passos
- [ ] 1. Rota, regra pura, tela, Ajuda e novidade — commit/run: — (estado local sem commit)

## Verificação (02/01/2027, estado local sem commit)
- Passou: `tsc`, eslint dos arquivos mexidos, jest afetado (28 suítes, 300 testes), compilação das classes Java tocadas com `javac` e um harness
  descartável (Mockito, sem Spring nem banco) com 23 conferências de filtros, recusa, toque duplo e mesma chave.
- **Não rodou** (PC abaixo de 6 GB; `pesado.sh` saiu com 75): nenhum teste Java do projeto e nenhuma e2e; a tela não foi vista em 390 nem 1366 px.
- Antes do lote: PR em rascunho verde com `AjusteDoTextoIntegrationTest`, `PostsSemAgenteIntegrationTest`, `PostsIntegrationTest`,
  `ArquiteturaTest`, `TemasDoDiaIntegrationTest`, `EmAltaIntegrationTest`, `ReferenciaIntegrationTest` e `posts.spec.ts`; capturas olhadas nas duas
  larguras; revisão de outro agente (créditos e dado de aluno).

## Fora do escopo
- Ajustar o texto de um post já montado (no editor continua o "Refazer").

## O que ficou para trás
- Texto de aluno colado à mão não é detectável (mesma limitação do item 45): ficam o aviso na tela e o bloqueio de nome e contato.
