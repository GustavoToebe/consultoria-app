# Modal "Criar alimento" reorganizado

Situação: Em andamento · Onde: branch `feat/criar-alimento` · Atualizado: 18/12/2026

## Objetivo
O "Criar alimento" da montagem da dieta (aberto pelo "Criar “termo”" do Escolher/Trocar alimento e pelo "Salvar na
biblioteca" do item manual) passa a seguir a tabela nutricional da embalagem: a base dos valores pode ser 100 g, a porção
da embalagem (convertida e guardada por 100 g) ou a unidade; o mínimo para salvar é nome, base e calorias (ou os 3 macros),
e o rodapé fixo diz o que falta.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Base dos valores | Segmento "Por 100 g" · "Por porção da embalagem" (campo "Porção g", mostra "= N kcal por 100 g", grava por 100 g) · "Por unidade" (peso em g obrigatório; grava como hoje, base `un` + `gramasPorUnidade`) | Gustavo (pedido) |
| D2 | Conversão | `dominio/criarAlimento.valoresDoAlimento`: ×100/porção, arredondado a 2 casas (a API recusa mais) e conferido ≤ 99.999 depois de converter | Executor (contrato da API) |
| D3 | Calorias | Destaque, "kcal" dentro do campo; vazia com os 3 macros = "Calcular pelos macros" (4/4/9, `kcalDosMacros`) e, sem tocar, a conta vai no envio | Gustavo (pedido) |
| D4 | Aviso kcal × macros | Âmbar (`Alerta atencao`) quando a diferença passa de 10 kcal **e** de 15% da conta pelos macros (antes: ≥ 5 kcal) | Executor ("diferirem muito") |
| D5 | Grupo | Opcional; o mesmo seletor do Editar alimento (`EscolhaSuspensa` com busca, grupos da consultoria e do catálogo e "Usar “…”" como grupo novo) | Gustavo (pedido) / reaproveitado |
| D6 | Medida caseira | Opcional ("colher de sopa" = 15 g), gravada em `medidasCaseiras`; só com base em g (some em "Por unidade") | Contrato (V155) |
| D7 | Duplicado | "Já existe parecido: Nome (TACO)" com "Usar este", pela busca de similares que já existia (`/alimentos/similares`) e a origem de `origemDoAlimento` | Reaproveitado |
| D8 | Layout | Explicação (`ListaComIcones`) logo abaixo do título; corpo rola dentro da `Folha` de `LARGURA_FOLHA_LARGA` (família do Editar alimento); rodapé fixo [Cancelar] · [Salvar na biblioteca] com o motivo "Falta: …" | Gustavo (pedido) |
| D9 | Marca | **Não entra**: a API ignora `marca` no alimento comum (`Alimento.Valores.deAlimento` não a recebe; só o suplemento a grava). Campo que não grava não aparece (AGENTS.md) | Executor; lacuna para o Gustavo |
| D10 | Criar exercício | Não muda: o modal do alimento deixou de usar a `FolhaCriarNaMontagem` (o exercício continua nela) | Executor |

## Passos
- [x] 1. Regra pura `dominio/criarAlimento.ts` + `criarAlimento.test.ts` — commit: —
- [x] 2. `treinador/dieta/FolhaCriarAlimento.tsx` reorganizado; `FolhaAlimentos` e `LinhaDoAlimento` passam os grupos — commit: —
- [x] 3. Testes: jest do modal, e2e `criar-alimento-modal.spec.ts` (1280, 1366, 1920, 2560, 3440, 360, 390, 430); specs vizinhos atualizados no grupo (deixou de ser caixa de texto) — commit: —
  - Evidência local (18/12, sem commit, base `8b6137b4a`): `tsc` ok; eslint dos arquivos tocados ok; jest `src/treinador src/dominio` 618 suítes / 9.931 testes verdes; e2e `criar-alimento-modal` + `escolher-alimento-modal` + `trocar-alimento-equivalencia` 39/39 (porta 8131, `CI=1`). Sem capturas (pedido).

## Fora do escopo
- Marca do alimento (D9): precisa de mudança na API (`Valores.deAlimento` + coluna já existe para o suplemento). Em "Pendências soltas".
- "Por unidade" convertido para 100 g: segue a base `un` de hoje (a dieta prescreve "2 un").
- Parecido da TACO de leitura direta: `/alimentos/similares` só busca a biblioteca da consultoria; o "(TACO)" aparece para a cópia da TACO na biblioteca. Em "Pendências soltas".

## O que ficou para trás
- Marca no alimento comum (API) — próximo responsável: executor da API, com o aval do Gustavo.
- Capturas não feitas (pedido sem capturas): contraste e quebra em tema escuro/areia não conferidos a olho.
