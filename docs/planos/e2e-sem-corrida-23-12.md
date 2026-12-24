# E2e sem corrida de medida e clique (23/12)

Base: `origin/main` eb69ec9bf. Responsável: `executor`; integração pela sessão principal.

## Problema
Testes de tela mediam a posição ou clicavam antes de o layout assentar e falhavam de vez em quando na CI.

## Passos
- [x] 1. `caixaParada` em `app/e2e/layoutEstavel.ts` (duas leituras iguais) no lugar de `boundingBox()` onde se comparam posições; asserções e tempos iguais.
- [x] 2. Financeiro: esperar o cartão "Resultado do mês" antes do clique.
- [x] 3. Cabeçalho da ficha: simular as rotas que faltavam.
- [x] 4. Paletas do exercício: cada caso com a própria cópia do histórico.
- [ ] 5. CI verde e merge — commit/run: —

## Verificações
Typecheck e lint sem erro. Specs afetadas uma vez: 4.760 passaram, 2 falharam (passo 3), 1 instável (passo 4). Depois do conserto, 7 specs repetidas 3 vezes: 488 passaram, 1 instável.

## Fica de fora
- `financeiro.spec.ts`, caso dos juros do parcelamento: estourou o tempo com a máquina dividida; passou na segunda tentativa.
- Cliques logo após abrir a tela e `boundingBox()` de leitura única não foram revistos um a um.
