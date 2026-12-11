# Treinos concluídos a partir do Início (Frente 5, pedido do Saraiva)

Situação: Pronto para revisão (sem commit) · Onde: branch `feat/treinos-concluidos` (base `origin/main` 410d63e9) · Atualizado: 11/12/2026

## Objetivo
No Início, o quadro "Concluídos" do cartão "Treinos · Últimos 7 dias" passa a abrir uma tela com todos os treinos concluídos
no período, de todos os alunos que a pessoa alcança, em vez da lista de alunos. O número do quadro e o total da lista são a
mesma consulta.

## Achados (antes do código)
- Hoje "Concluídos" leva a `listaDeAlunos(meus)` (`dominio/painelDoInicio.blocoTreinos`).
- A "tela de Recordes" é a `Folha` do Início (`folhaRecordes`, `GET /recordes/semana`, até 50 séries), sem filtros e sem
  paginação. A tela nova é uma rota própria (o guarda "sem faixa vazia" só mede rotas) com o mesmo título, a linha de resumo
  com o escopo ("Só os meus alunos"), o vazio e as iniciais do aluno da Folha; filtros e paginação seguem a Satisfação
  (endereço, `Paginacao`, `Vazio`).
- O período do cartão é fixo ("Últimos 7 dias", sem opções). A tela mostra o período, sem outra opção.
- O registro do treino já existe na ficha: `treinador/treinoConcluido/FolhaTreinoConcluido` (só leitura). É reaproveitado;
  não depende da Frente 4.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Uma regra para o número e a lista | `TreinosConcluidosService` (alunos ativos do escopo, `ACEITO`, `concluida`, hoje-6 a hoje); o `PainelService` delega a ele; mesma condição JPQL nas duas consultas | Claude (pedido: "mesma consulta") |
| D2 | Rota | `GET /treinos-concluidos?meus=&alunoId=&tagId=&comRecorde=&comObservacao=&pagina=&tamanho=`, `@ExigeRetorno`, `REGISTRO_LER` + `ALUNO_LER` (a guarda do bloco), `no-store` | Claude |
| D3 | Hora da conclusão | não há coluna; `inicioEm + duracaoSegundos` quando os dois existem, senão só a data | Claude |
| D4 | "Observação" | `comNota` (nota de exercício com texto, já sai sem `ALUNO_SENSIVEL_LER`); o comentário não entra | Claude (advisor) |
| D5 | Recordes por treino | a mesma conta do `/recordes/semana`, sem o corte de 50, casada por aluno, versão, sessão e dia; o selo abre o registro com os recordes no topo | Claude |
| D6 | Aluno fora do alcance | filtro de aluno é interseção com o escopo (fora = lista vazia, nunca 403/404 que confirme existência) | Claude |
| D7 | Sem migration | tudo calculado das tabelas que existem | Claude |

## Passos
- [x] 1. API: service, rota, delegação do painel e teste de integração (número = total, fora do alcance) — commit: — (11/12, `mvn -o test -Dtest=TreinosConcluidosIntegrationTest` 3/3; lote de 21 classes que usam os services mexidos (painel, recordes, anteriores, execuções, notas, sessões, tags, retorno desligado, `ArquiteturaTest`) 171/171; `mvn verify` completo não terminou: interrompido por tempo, sem falha nas 43 classes que rodaram)
- [x] 2. App: contrato, regra pura em `dominio/` com jest, tela e rota, destino do cartão, folha com recordes e "Abrir ficha do aluno" — commit: — (tsc, lint e jest de `treinosConcluidos`, `painelDoInicio`, `permissoes`, `semana`, `ajudaDaTela` e `ajuda`)
- [x] 3. e2e da tela e entrada no guarda "sem faixa vazia" — commit: — (11/12, build com `--clear` e TEMP próprio: `treinos-concluidos.spec` 7/7 ×3 (fluxo em 390 e 1280, vazios, sem permissão, retorno desligado, temas areia e escuro com o registro aberto); guarda da rota nas 5 resoluções + cobertura 7/7; `painel`, `visto-e-semana` e `sem-faixa-vazia-inicio` 89/89; specs do "Ver treino" (`inicio-notas-no-treino`, `placas-treinador`, `treinador-treino-concluido-notas`, `troca-livre`) verdes)
- [x] 4. `AGENTS.md` e Ajuda (`ajuda/conteudo.ts`, `ajudaDaTela`) — commit: —

## Fora do escopo
- Outros períodos além dos 7 dias do cartão (o cartão não tem opções).
- Modo somente leitura da Frente 4 (plano não aprovado); o registro usa a folha que já existe.

## O que ficou para trás
- PDFs dos guias regerados (`node scripts/guias/gerar.mjs`); o `guia-aluno.pdf` mudou só pelo gerador (texto do aluno não foi tocado).
- Sem conferência no aparelho nativo. Temas areia e escuro conferidos pelo e2e e por imagem fora do repositório; o guarda "sem faixa vazia" mede no tema padrão.
- A troca tabela/empilhada mede a janela (como `LinhaDaLista`/`CabecalhoDasColunas`, que somem pela janela), não `useFaixaDeLargura`; o guarda nas 5 resoluções, com menu aberto e recolhido, passou.
- Retorno desligado: a tela mostra a nota "Concluídos e recordes aparecem com o 'Concluir treino' ligado." no lugar da lista.
- Expectativa do jest `painelDoInicio.test.ts` trocada de `/treinador/alunos?meus=false` para `/treinador/treinos-concluidos?meus=false`: é a mudança pedida, não um ajuste para passar.
