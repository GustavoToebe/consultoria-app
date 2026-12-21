# Criar na montagem

Situação: Entregue (aguardando CI/deploy) · Onde: worktree criar-na-montagem · Atualizado: 16/12/2026

## Objetivo
Criar alimento ou exercício sem perder a montagem da dieta ou treino, usando a biblioteca própria quando a permissão deixa.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Sugestões | Até três, com a mesma confiança da importação e escolha explícita | Gustavo |
| 2 | Inserção local | Sem escrita na biblioteca, usa item manual onde o editor já aceita | Gustavo |

## Passos
- [x] 1. Criação e sugestões isoladas por consultoria (V160, `/similares`, selo "Criado na montagem") — evidência: revisão estática sem bloqueio; `mvn verify` ver abaixo
- [x] 2. Seletores, formulário rápido e verificações — evidência: typecheck, lint e jest (824 suítes, 19117 testes) verdes em 16/12

## Fora do escopo
- Criar alternativa manual de exercício. Esse vínculo exige um exercício da biblioteca.

## O que ficou para trás
- Alimento manual: hoje fica só no plano (item manual da dieta, sem escrita na biblioteca); ganhou a ação "Salvar na biblioteca" com a mesma checagem de duplicado.
- Peso em destaque nas séries (Feeder/Aquecimento): peso no mesmo estilo das séries de trabalho, selo "Sugerido", "—" e dica sem carga de trabalho; o contador "Séries de trabalho" só aparece quando todas as séries contadas são de trabalho/pós-trabalho.
- E2E completa não rodada localmente: fica para a CI do PR.
