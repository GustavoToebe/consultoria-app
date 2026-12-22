# Notas para ver — painel do treinador (bugs e melhorias)

Situação: Em execução (Bloco 14, worktree notas-21-12) · Onde: main (app e API) · Atualizado: 21/12/2026 · Pedido do Gustavo (21/12)

## Onde entra

Bloco 10 da execução de 21/12, rodado logo depois do Bloco 2 (é de tela, pequeno e tem bugs visíveis). O cartão e o modal já existem na main (`dominio/avisosDeNota.ts`, `dominio/painelDoInicio.ts`, bloco no Início do treinador `app/src/app/treinador/index.tsx`; notas em `api/.../notas/NotaDeExercicio`, avisos em `atencao/AvisoNotaNoTreinoRepository`). O "visto compartilhado pela equipe" segue o molde já usado nas trocas de exercício (`troca_exercicio_visto`, V080: uma linha por item visto, `usuario_id`, `visto_em`).

## Pedido (texto do Gustavo)

"Notas para ver" (painel do treinador: cartão + modal "Ver todas"): bugs e melhorias.

BUGS
1. Ordem: o modal mistura datas ("Há 6 dias" antes de "Há 3 dias"). Ordenar pela data/hora real da nota, mais recente primeiro (dentro de cada grupo do item 4). Teste com notas de 0, 2, 3 e 6 dias.
2. Texto cortado: no modal a nota aparece INTEIRA (quebra em várias linhas). Só o cartão do painel corta, em até 2 linhas, com "…" e o texto completo na dica.
3. Vão no cartão: em tela larga, nome à esquerda e data a ~1.500 px. Lista em grade de cartões compactos (1 coluna no celular, 2 em telas médias, 3 nas largas), com a data logo ao lado do nome. Mesmo mecanismo de colunas (gap fixo, sem espalhar), sem área vazia interna.

MELHORIAS
4. Dor primeiro: nota que menciona dor/lesão (dor, doendo, lesão, machuquei, incômodo, formigamento, travou, estalo; sem acento e sem diferenciar maiúsculas) ganha o selo âmbar "Dor" e vai para o topo, num grupo "Precisa de atenção". O resto fica em "Outras notas". Lista de palavras numa constante única, fácil de ajustar. Sem IA.
5. Agrupar por aluno: notas do mesmo aluno no mesmo dia viram UMA linha: nome + "2 notas", com as duas abaixo (exercício + nota).
6. Marcar como vista: cada linha tem "Marcar como vista" (ícone ✓ com rótulo, ≥ 44 px). Vista, sai da lista com animação curta e um "Desfazer" no aviso rápido. No modal: "Marcar todas como vistas" no topo, com confirmação curta. O contador "29 notas para ver" atualiza. O estado "vista" vale para a equipe toda e mostra quem viu ("Vista por Saraiva · hoje 15:02") se abrir o histórico. Backend: PR com os 7 checks, migration só aditiva.
7. Ícones com nome: Atualizar e Filtros com dica e aria-label. Se a lista já atualiza sozinha, tire o botão de atualizar. Filtros: Responsável, Só dor, Período.
8. Detalhes: data "Hoje · 14:32", "Ontem · 09:10", depois "Há 3 dias", com dica da data completa. Tocar na linha abre o registro do treino do aluno naquele exercício (já abre? confirmar). Nota do aluno é dado de saúde: nada em log.

Testes: ordem por data real; nota inteira no modal; selo "Dor" e grupo no topo; agrupamento por aluno; marcar como vista, desfazer e marcar todas; contador atualizado; sem área vazia interna no cartão em 1280, 1366, 1920, 2560 e 3440 e no celular.

## Passos

- [x] N1. Regra pura em `dominio/` (ordem por data real, detecção de dor com constante única, agrupamento por aluno e dia, rótulo de data) com testes — feito no commit 83ba49310; run da CI: pendente
- [x] N2. API: visto compartilhado das notas (coluna aditiva `visto_por` na V172, `PUT/DELETE` do visto, "marcar todas", quem viu e quando; nada em log) e a lista com `vistoPorNome` (e, no #432, o `texto` inteiro, desfeito em 21/12: ver a decisão D7 abaixo) — feito no commit 29078f0a6; run da CI: pendente
- [x] N3. Tela: cartão em grade, modal com nota inteira e grupos, selos, ações de visto, filtro "Só dor", e2e nas larguras (mínimo funcional; refino visual para o `executor-front`) — feito no commit b16e2da8c; run da CI: pendente

## Verificação

`mvn verify` (tem migration), typecheck, lint, jest, specs do painel em 390 e nas larguras pedidas; revisão independente só se o visto tocar permissão (confirmar qual permissão o "marcar como vista" usa: a mesma de "reagir ao registro").

## Registro da execução (21/12, agente do Bloco 14)

- Migration **V172** (a coordenadora renumera no merge): só `ALTER TABLE aviso_nota_no_treino ADD COLUMN visto_por uuid` (nula, sem FK). Não criou tabela: o aviso já tinha um `visto_em` único, então o estado já era da equipe toda; faltava o autor. O "visto" ao abrir o treino (`PUT .../notas/visto`) também grava `visto_por`.
- Contrato novo: `PUT|DELETE /notas-de-exercicio/avisos/{id}/visto` (204, `REGISTRO_REAGIR`, idempotente, 404 de outra consultoria), `POST /notas-de-exercicio/avisos/vistas` (`{ids}` até 100, `{marcadas}`, 404 e nada marcado se algum id não é da consultoria, auditoria `NOTAS_MARCADAS_VISTAS` só com a contagem). `GET /notas-de-exercicio/avisos` ganha `vistoPorNome`; `trecho` continua e é a única parte da nota na lista (o `texto` inteiro que o #432 trouxe foi removido em 21/12, D7 mantido).
- Bugs 1 a 3 e melhorias 4 a 8: 1 (ordem e data vêm de `criadoEm`), 2, 3, 4, 5, 6 feitos; 7 parcial (Responsável já é o Todos/Meus do bloco, "Só dor" feito, "Período" não: a API fixa 14 dias; o botão Atualizar fica porque a lista não se atualiza sozinha); 8: data "Hoje · 14:32" e dica feitas, tocar na linha já abre o treino do dia (existente).
- Ajuste depois da revisão do próprio agente: commit 44f2f817f (botões de marcar escondidos sem `REGISTRO_REAGIR`, comentário da V172 e do contrato).
- Pendente de CI: `mvn verify` (testes `NotasParaVerVistoIntegrationTest`, `FlywayMigrationIntegrationTest`, `PapeisBancoIntegrationTest`) e o spec `inicio-notas-no-treino.spec.ts` em 390 e 1280 (e as larguras de 1366 a 3440 no teste de "sem área vazia").
- **Decisão resolvida em 21/12 (Gustavo): D7 de 07/12 mantido, "nunca o texto inteiro" na lista de avisos.** O #432 tinha posto o `texto` inteiro na lista; isso voltou atrás (branch `notas-d7-21-12`): DTO, serviço e tipo do app só com o `trecho` (80 caracteres, nulo sem `ALUNO_SENSIVEL_LER`). O modal "Ver todas" mostra o trecho e, nas notas cortadas ("…"), um "Ver nota inteira" que busca a nota ao pedir em `GET /alunos/{id}/notas-de-exercicio` (já exige `ALUNO_SENSIVEL_LER` para o texto; casa por sessão, exercício e dia) com carregando, erro com "Tentar de novo" e, sem texto, o trecho com "Sem permissão para ver a nota inteira.". O selo "Dor" e o grupo "Precisa de atenção" passam a ler só o trecho (palavra de dor depois dos 80 primeiros caracteres não marca; atalho registrado em `dominio/avisosDeNota.ts`). O "marcar como vista" usa `REGISTRO_REAGIR` (a tela esconde os botões sem ela); quem tem só essa permissão marca sem ler o texto, e o aluno não vê "Visto" por isso (só abrir o treino marca a nota dele).
- Para o `executor-front`: dica (`title`) nos ícones Atualizar/Filtros do `BlocoDoPainel` (peça de todos os blocos), conferir se a saída animada roda dentro da `Grade`, filtro "Período" (a API fixa 14 dias), abrir a nota já na rolagem do exercício e o refino visual do cartão e da seção.
- Risco: "Desfazer" depois de "Marcar todas" manda até 50 `DELETE` em paralelo; se um falhar, tela e servidor divergem até o próximo recarregamento.
