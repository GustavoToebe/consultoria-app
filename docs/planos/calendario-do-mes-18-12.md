# Dias de treino: calendário do mês no lugar do mapa anual (18/12)

Situação: Em andamento · Onde: branch `feat/calendario-do-mes` · Atualizado: 18/12/2026

## Objetivo
Pedido de aluno, levado pelo Gustavo: o mapa anual (estilo GitHub) confundia (semanas em colunas, quase tudo vazio, rótulos
cortados "t"/"ez"). O cartão "Dias de treino" do app do aluno (Início e topo do próprio perfil na Comunidade) passa a ser o
calendário de um mês, segunda a domingo, com navegação entre meses e o treino do dia tocado.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Visão do ano | Removida (sem alternância Mês/Ano) | Gustavo (recomendação do pedido) |
| D2 | Limites da navegação | Do primeiro mês com treino (dentro dos 12 meses lidos, `periodoDoMapa`) até o mês de hoje; sem treino, só o mês de hoje | Gustavo |
| D3 | "2 semanas seguidas" no resumo | É a sequência de agora (`constanciaDeTreinos`): aparece só no mês de hoje; meses passados mostram só a contagem. O convite "Treine esta semana para começar uma sequência." saiu (o resumo é uma linha) | executor-front |
| D4 | "Ver no Histórico" | Abre `/aluno/historico` (aba Treinos). O Histórico não tem endereço para um dia (`?aba=` só), e o período dele é pasta em uso, anterior ou 30 dias, então não cai no dia exato; ver/continuar/editar fica no registro do Histórico | executor-front (a confirmar pelo Gustavo) |
| D5 | Dia previsto (ponto) | Dias da semana com sessão `TREINO` de dia fixo do plano em uso, dentro de `inicio`..`fim`; só aparece no dia sem treino. Plano de várias semanas soma os dias de todas (`shortcut:` em `diasPrevistos`) | executor-front |
| D6 | Estados sem depender da cor | Fiz tudo = fundo `sucesso` + ✓ (número em `textoSobre`); Em parte = contorno `sucesso` + ◐ (`Contrast` do lucide, o glifo ◐ não está garantido na fonte); hoje = anel `texto`; futuro = `textoSuave` sem toque; tocado = `sobre` + contorno `bordaCampo` | executor-front |
| D7 | Tamanho | Sem vão entre os dias: 7 colunas de ~41 px em 360 (toque na coluna inteira, 44 de altura); grade até 448 (`LARGURA_DA_GRADE`); cartão largo (≥ 752 de conteúdo) leva legenda e dia tocado para a coluna ao lado; ao lado da vitrine o cartão tem 876 (`LARGURA_DO_MAPA_CHEIO`, antes 1352), então o lado a lado começa em ~1444 de área (antes 1920) | executor-front |
| D8 | Gesto e teclado | Deslizar para o lado troca de mês (`Gesture.Pan`, só com 24 px de lado e desiste com 12 de altura); na web, a grade é uma parada do Tab e ← → andam um dia, ↑ ↓ uma semana, trocando de mês nos limites | executor-front |

## Passos
- [x] 1. Regra pura em `app/src/dominio/mapaDeTreinos.ts` (`treinosPorDia`, `limitesDoCalendario`, `outroMes`, `diasPrevistos`, `montarMes`, `tituloDoMes`, `resumoDoMes`, `rotuloDoDia`, `detalheDoDia`) com teste — commit/run: —
- [x] 2. Tela `app/src/aluno/MapaDeTreinos.tsx` + `useMapaDeTreinos.ts` + `coresDoMapa.ts` — commit/run: —
- [x] 3. Testes: jest do domínio, cores e arranjo; e2e novo `app/e2e/calendario-do-mes.spec.ts`; specs antigos do mapa ajustados — commit/run: —

## Testes que mudaram de propósito (o mapa anual saiu)
- `dominio/mapaDeTreinos.test.ts`: saíram `montarMapa` (53 semanas, nível 0/1/2, rótulo de mês), `semanasParaCelular` e `textoDaCelula`; entraram `treinosPorDia`, `montarMes`, limites e navegação e textos. `periodoDoMapa`, `periodoDasConclusoes` e `juntarConclusoes` ficaram iguais.
- `dominio/constanciaDeTreinos.test.ts`: saiu `textoDaConstancia` (função removida; o resumo do mês a substitui).
- `aluno/coresDoMapa.test.ts`: em vez dos três níveis (vazio/parcial/tudo), o verde contra o cartão e o `sobre` (3:1) e o número sobre o verde (4,5:1), em todas as paletas e no contraste alto.
- `dominio/arranjoDoInicioLargo.test.ts`: o lado a lado com a vitrine passa de 1920 para 1444 de área (cartão de 876).
- e2e `inicio-aluno.spec.ts` (título "Dias de treino", legenda "Em parte", resumo do mês, rótulo do dia, vazio, constância, sem o retorno), `tela-larga-app-do-aluno.spec.ts` (em 2560/3440 a grade não estica e a legenda fica ao lado, no lugar de "a grade ocupa 90% do cartão"), `aluno-layout-inicio.spec.ts` e `inicio-aluno-sessoes-concluidas.spec.ts` (localizador `Calendário de treinos:`).

## Evidências (18/12/2026, worktree `calendario-do-mes`, base `f7028d768`, sem commit)
- `npx tsc --noEmit`: 0 erros. `npx eslint` nos arquivos tocados: 0 avisos.
- `npx jest src/dominio src/aluno src/comunidade src/ajuda src/app/aluno`: 587 suítes, 8399 testes, todos passaram.
- e2e (porta 4180): `calendario-do-mes.spec.ts` 6/6 (360, 390 e 430: estados, toque ≥ 40 px, sem rolagem de lado, dia com dois treinos, "Ver no Histórico"; agosto com 6 linhas e limites; vazio; falha da leitura) e `inicio-aluno.spec.ts` inteiro passaram; `tela-larga-app-do-aluno`, `aluno-layout-inicio`, `inicio-aluno-sessoes-concluidas`, `perfil-do-colega` e `nivel-do-aluno`: 70 passaram, 2 falharam em `aluno-layout-inicio` ("1920 sem pendências e sem compromissos" e "1920 sem o retorno"), que não envolvem o calendário: a captura mostra o cartão "Faltou da refeição 2 … Marcar agora" (marcação da dieta, já na main) mudando as colunas; refazer depois da frente da dieta por refeição.
- Sem capturas (dispensadas pelo Gustavo): o visual não foi conferido em tela; o deslizar entre meses e as setas do teclado não têm e2e.

## Fora do escopo
- Abrir o Histórico já no dia tocado (precisa de `?data=` e de um período que contenha o dia no Histórico).
- Guias em PDF da Ajuda (o texto "Dias de treino" mudou em `ajuda/conteudo.ts`): gerar no fechamento do lote.

## O que ficou para trás
- (cada sobra também vai para "Pendências soltas" no README)
