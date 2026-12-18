# Hotfix: Placas, data futura e botão "Próximo"

Situação: Em andamento · Onde: branch `hotfix/placas-e-data-futura` · Atualizado: 18/12/2026

## Objetivo
Corrigir três pontos do app do aluno (só JS, OTA): treino nunca nasce nem é marcado em data futura (com "Mover para hoje" para o que já ficou assim), o modo Placas mostra a carga em kg com as séries-guia ajustáveis, e o botão "Próximo" do rodapé usa a cor de ação.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Abrir uma divisão sempre abre em "Hoje" (`dataParaAbrir` removida) | Plano de dia fixo fora do dia também abre hoje | Gustavo (18/12) |
| D2 | `podeRegistrarEm` recusa data futura; o servidor segue aceitando ±60 dias (trava só no cliente) | APK antigo sem OTA ainda pode mandar data futura | Gustavo (18/12) |
| D3 | "Mover para hoje" = registrar linha nova hoje e desmarcar a antiga (chave natural do servidor inclui a data) | `AlunoProvider.moverTreinoParaHoje`, regra em `dominio/moverTreinoParaHoje.ts` | Claude, revisado pelo advisor |
| D4 | Série-guia (alimentadora) em placas é ajustável; o valor ajustado fica no rascunho da série e não é sobrescrito ao mudar a carga de trabalho | `LinhaSomenteGuia` + `salvarRascunho` | Gustavo (18/12) |
| D5 | Cartão "Carga de trabalho de hoje" continua minimizado quando há registro anterior (regra de 30/11) | Mantida | Claude |
| D6 | Botão do rodapé "Próximo" é `primario`; no último exercício vira "Concluir treino" | `TituloDoExercicio`, `[exercicio].tsx` | Gustavo (18/12) |

## Passos
- [x] 1. Datas: abrir em hoje, sem data futura, aviso + "Mover para hoje" — commit/run: —
- [x] 2. Placas: linha "≈ kg" e guias ajustáveis ("Ajustado"/"Sugerido") — commit/run: —
- [x] 3. Botão "Próximo"/"Concluir treino" na cor de ação — commit/run: —
- [ ] 4. Duração estimada pelo primeiro e último horário das séries ao concluir sem "Começar treino" — não feito
- [ ] 5. CI verde, merge na main, OTA (com o Gustavo)

## Fora do escopo
- Trava no servidor contra data futura (`SincronizacaoService` segue ±60).
- Mover o aviso âmbar "Informar peso da placa" para dentro do cartão.

## O que ficou para trás
- Duração estimada (passo 4): hoje a duração sugerida ao concluir é agora − primeira série.
- Contagem de registros com data futura no banco: consulta agregada entregue ao Gustavo (VPS fica com ele).
- Specs e2e editadas por outra ferramenta (`aluno-layout-treino*`, `concluir-treino`, `inicio-aluno`) não foram rodadas.
