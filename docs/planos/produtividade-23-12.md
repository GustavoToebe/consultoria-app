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
