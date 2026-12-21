# Notas para ver — painel do treinador (bugs e melhorias)

Situação: Planejando · Onde: main (app e API) · Atualizado: 21/12/2026 · Pedido do Gustavo (21/12)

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

- [ ] N1. Regra pura em `dominio/` (ordem por data real, detecção de dor com constante única, agrupamento por aluno e dia, rótulo de data) com testes — commit/run: —
- [ ] N2. API: visto compartilhado das notas (tabela aditiva, `PUT/DELETE` do visto, "marcar todas", quem viu e quando; só leitura de dado, nada em log) e a lista sem as vistas — commit/run: —
- [ ] N3. Tela: cartão em grade, modal com nota inteira e grupos, selos, ações de visto, filtros, ícones com nome, e2e nas larguras — commit/run: —

## Verificação

`mvn verify` (tem migration), typecheck, lint, jest, specs do painel em 390 e nas larguras pedidas; revisão independente só se o visto tocar permissão (confirmar qual permissão o "marcar como vista" usa: a mesma de "reagir ao registro").
