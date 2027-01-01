# Produtividade de desenvolvimento (23/12/2026)

**Pedido do Gustavo:** aumentar a capacidade de entrega, não a de desenvolvimento. Vem antes de abrir funcionalidades grandes. Vale para todas as sessões.

## Linha de base

| Indicador | Antes | Meta |
|---|---:|---:|
| e2e do app (16 partes) | 29 min | 12 a 18 min |
| `mvn verify` na CI | 28 min | 10 a 15 min |
| Publicação | 8 min | 5 a 8 min |
| Primeiro retorno sobre erro | até 29 min | 3 a 5 min |
| Entregas por validação completa | 1 | 3 a 5 |

Medido em 23/12: PR 521 (e2e) e run de `testar-api` da branch `over-ve-modulos-23-12`. Cada merge pela fila grava o tempo em `~/.claude/scripts/ci-tempos.csv`.

## Passos

| ID | O quê | Onde | Aceite | Situação |
|---|---|---|---|---|
| P1 | Monitor da CI decide pelo conteúdo dos checks (saída 8 é pendente) e registra o tempo | `~/.claude/scripts/ci-mesclar.sh` | pendente não vira falha | feito |
| P2 | Controle de memória e fila de teste pesado | `~/.claude/scripts/pesado.sh` | 1 vaga de 6 a 12 GB livres, 2 acima, 0 abaixo de 6 | feito |
| P3 | Fila de integração em lotes (5 entregas ou 20 min, um por vez, urgente primeiro) | `~/.claude/scripts/fila.sh` e `lote.sh` | ensaio mostra o lote; nada entra num lote já na CI | feito (falta o primeiro lote real) |
| P4 | Exportar o Expo uma vez por execução, cache do Chromium, partes do e2e por duração | `.github/workflows/e2e.yml`, `app/playwright.config.ts` | um export por run; nenhum spec fora | implementado, falta a CI provar |
| P5 | `mvn verify` em grupos paralelos balanceados | `.github/workflows/deploy.yml`, `api/pom.xml` | nenhuma classe de teste fora; todas as verificações de hoje mantidas | implementado, falta a CI provar |
| P6 | Regressão rápida com API real (3 a 5 min) | `app/e2e-api/`, `.github/workflows/e2e-api.yml` | login, cadastro, treino, dieta, registro, navegação, permissão e isolamento | implementado, falta a CI provar |
| P7 | Instruções do Claude, do Codex e do Antigravity no mesmo fluxo | `~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md`, `~/.gemini/GEMINI.md`, `AGENTS.md`, `docs/regras/codex.md` | sem regra mandando abrir o máximo de agentes | feito (775aa26d8; falta entrar na `main`) |
| P8 | Testes intermitentes | `app/e2e` | PR #523 verde; instabilidade nova vira passo aqui | em andamento |

## Fluxo de entrega

1. Desenvolvedor: só os testes do que mexeu (unitário, e2e da tela, classe Java). Nada de suíte completa no PC.
2. Entrega pronta entra na fila: `sh ~/.claude/scripts/fila.sh por <branch>`. Migration, login, pagamento, LGPD e integração sensível passam antes por revisão independente.
3. Integrador: `fila.sh rodar` junta até 5 entregas sobre a `main`, abre um PR, espera tudo verde e mescla. Um lote pesado de front na CI por vez; um lote só de back pode ir junto.
4. Lote vermelho: tirar a entrega que quebrou, devolver as boas à fila.
5. Correção urgente de produção: `fila.sh por <branch> urgente`.

## Equipe

Um coordenador; 4 a 6 desenvolvedores; 1 ou 2 revisores; integrador, executor de teste pesado e monitor da CI podem ser o próprio coordenador.

## E2E de 30 para 16 min (pedido de 29/12/2026, depois do PR #600)

Medição do Gustavo em 29/12: cerca de 30 min por execução, 10.057 testes, 10,8 h somadas. Cada passo registra o tempo antes e depois.

| ID | Passo | Estado |
|---|---|---|
| V1 | `scripts/e2e-partes.mjs`: arredondar as fatias para cima (a `sem-faixa-vazia` tem 1.038 testes, 16% do tempo, e só 2 fatias, cerca de 25 min cada) e atualizar o `e2e-tempos.json` (40 specs sem tempo) | feito (branch e2e-mais-rapida, e949b0069): a divisão já dava 3 fatias; o ganho veio dos tempos novos (parte mais lenta prevista 29,4 -> 19,3 min) |
| V2 | `sem-faixa-vazia`: abrir cada tela uma vez por estado do menu e só mudar o tamanho da janela, com as mesmas medidas e resoluções; provar que ainda reprova uma faixa vazia de propósito | feito (29/12, branch e2e-velocidade, sem push): local, 2 workers, fatias 1 e 2 de 2.141 s para 1.448 s (mesma máquina, carga variável); 0 diferença de medida em 4.476 chaves; faixa de propósito reprovada em 1920 numa página redimensionada; falta a fatia 3 da versão final (vai na CI). O tempo do spec no e2e-tempos.json (3.895 s) é estimativa: regravar com o log do primeiro run verde |
| V3 | Comparar 2 e 3 workers na CI (máquinas de 4 núcleos); ficar com 3 só se as falhas não aumentarem | preparado (31/12, branch ci-mais-rapida): entrada `workers` no disparo manual do `e2e.yml`; falta rodar as duas e comparar falhas e instáveis |
| V4 | Passar de 16 para 32 partes quando o Gustavo confirmar o GitHub Pro (40 jobs) | feito (31/12, branch ci-mais-rapida), falta a CI provar |
| V5 | Consertar a causa dos testes que falham e passam sozinhos, sem tirar teste nem afrouxar asserção | a fazer |

## E2E: rascunho reduzido e suíte só no lote (pedido de 30/12/2026, PR #612)

Base: `origin/main` 563a504d9. Vence se `e2e.yml`, `e2e-suite.yml` ou `scripts/testes-afetados.mjs` mudarem.

| ID | Passo | Estado |
|---|---|---|
| R1 | Rascunho roda os afetados (check `afetados`); fora de rascunho, suíte inteira, uma por vez (check `suite-inteira`) | escrito, falta a CI provar |
| R2 | PR seguinte: guarda "sem faixa vazia" em 4 arquivos; no rascunho, só as telas mexidas em 1366 e 3440 | escrito, fora do #612 |
| R3 | Partes na imagem oficial do Playwright 1.56.1 (sem apt) | escrito, falta a CI provar |
| R4 | PR seguinte: `e2e-tempos.json` pelo run 52805972487, para reequilibrar as 16 partes | escrito, fora do #612 |
| R5 | `ci-mesclar.sh` recusar rascunho e exigir `suite-inteira`; `fila.sh` com lote de até 5 | pendente (fora do repositório) |

**Antes** (média de 5 rodadas verdes de 30/12: 52805972487, 52799503443, 52758631669, 52757438385, 52681172374): 27,7 min do início ao
fim; 289 min de runner; `montar` 276 s; parte mais rápida 691 a 824 s e mais lenta 1.248 a 1.577 s; passo do Chromium de até 628 s.
Em 30/12, 9 de 14 rodadas terminadas falharam; 6 delas por um spec só (não o mesmo em todas).

**Depois:** os mesmos números na primeira suíte inteira do PR #612 e no primeiro rascunho real
(`gh run view <id> --json createdAt,updatedAt,jobs`).
Medido em 30/12: rascunho com mudança em uma tela, 8 min (3 specs); suíte inteira, 26 min no #612 e 27 no #588
(maior parte 22 min, menor 12). O 2º PR (`velocidade-e2e-2`) atualiza os tempos e divide o guarda do painel: projeção de ~17 min
em todas as partes, a confirmar na primeira suíte dele.

## 32 partes e montagem com cache (pedido de 31/12/2026, branch `ci-mais-rapida`)

Base: `origin/main` ba13eb81d. Vence se `e2e.yml`, `e2e-suite.yml`, `metro.config.js` ou o Uniwind mudarem.

**Antes** (7 rodadas verdes, 30 e 31/12): 23 a 28 min sem fila; `montar` 3,4 a 5,5 min (exportar 2,6 a 4,4); partes 14 a 22 min
(média 16 a 17); 19 a 25 min de fila atrás de outra suíte; publicar 7 a 10 min, 15 quando o `testar-app` repetiu.

| ID | Passo | Estado |
|---|---|---|
| C1 | Suíte inteira em 32 partes (V4); à mão e rascunho reduzido seguem em até 16 | feito, falta a CI provar. Um PR pronto de app e API sozinho usa até 39 dos 40 jobs; rascunho (até 16), deploy na `main` ou `e2e-cache` juntos passam de 40 e esperam |
| C2 | `e2e-tempos.json` pela mediana de 4 runs (52886385222, 52882073442, 52877565718, 52861757328); guarda "sem faixa" de 4 para 8 arquivos (mesmos 11.666 testes) | feito. Contra o run 52865816699, que ficou de fora: partes de 7,0 a 7,9 min de teste, mais 1 a 1,5 min de preparo. A máquina do runner varia mais que a divisão (a mesma parte levou de 835 a 1.201 s), então a mais lenta deve ficar perto de 10 a 11 min |
| C3 | Cache de transformação do Metro gravado na `main` (`e2e-cache.yml`) | feito; só vale depois do primeiro push na `main`. Provado no PC (31/12): código mudado (texto, classe e rota novas) com cache quente deu 92 de 93 arquivos iguais ao build frio e o `index.html` só com a meta `overtraining-build` (data e hora) diferente; exportar caiu de 189 s para 19 s; cache de 104 MB. O cache do repositório já passa de 10 GB (LRU apaga o mais antigo) |
| C4 | `testar-app` repetido no #622 | sem mudança: a árvore era outra (#623 e #624 entraram em `app/` depois do teste). Pela falta dele no `ci-tempos.csv`, deve ter sido mesclado fora do `ci-mesclar.sh`, que recusa esse caso |

**Depois:** medir na primeira suíte inteira desta PR (frio) e na primeira depois do merge (cache quente).
