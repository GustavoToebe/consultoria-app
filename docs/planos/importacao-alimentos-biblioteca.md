# Importação assistida: alimentos ligados à biblioteca

Situação: Em andamento · Onde: branch `importacao-alimentos-biblioteca` · Atualizado: 03/12/2026

## Objetivo
Na Importação assistida, o alimento do documento que existe na biblioteca (ou no catálogo TACO) entra na dieta como
alimento da biblioteca, com kcal e macros, e não como texto digitado. Relato do Saraiva: Ricota, Whey Protein (pó) e
Iogurte zero lactose vieram como "Alimento não reconhecido" e, na dieta, só dava para apagar e adicionar de novo.

## Causa (diagnóstico de 03/12, base `d0aa77e6`)
1. **Nenhum item importado ficava ligado.** `InterpretadorPorRegras.extrairDieta` e `DecodificadorDaProposta` criam
   todo item com `alimentoId = null` e `manual = true`. O nome que batia exato com a biblioteca não abria dúvida, mas
   também nunca recebia o `alimentoId`. O "Usar" (`ImportacaoAssistidaService.reconstruirDieta`) gravava o
   `alimentoId` e mantinha `manual = true`, sem kcal: no editor a linha aparecia como "Item manual", sem
   "Trocar alimento".
2. **Whey fora da busca.** O casamento olhava só `Alimento.Tipo.ALIMENTO` (`buscarAtivos`); o "Whey Protein" de toda
   consultoria é `SUPLEMENTO` (`BibliotecaService.garantirWhey`). Também a lista mandada à IA não tinha o Whey.
3. **Normalização fraca.** Só tirava acento e caixa: "Whey Protein (pó)" ≠ "Whey Protein"; pontuação, artigos e
   plural contavam.
4. **Ricota fora da biblioteca.** O catálogo TACO tem "Queijo, ricota" (V002), mas a importação só olhava a
   biblioteca da consultoria, que não tem ricota se o treinador não a importou do catálogo. Sem migration: os dois
   alimentos já existem pelos mecanismos atuais.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Casamento | o mesmo motor (contém palavra), com chave melhor: sem o que está entre parênteses, sem pontuação, artigos e plural (`CasamentoDeNomes.chave`), ordem das palavras livre | Claude (tarefa: não trocar o motor) |
| 2 | Nome igual depois de normalizar | o nome inteiro igual liga sozinho ao alimento da biblioteca (ALIMENTO ou SUPLEMENTO); igual só sem o parêntese ("Whey Protein (pó)") vira dúvida com esse alimento como única sugestão, porque o parêntese pode mudar o alimento ("Leite (desnatado)" ≠ "Leite"); "whey" sozinho continua dúvida | Claude, com a revisão do advisor |
| 3 | Catálogo | só sugere, quando a biblioteca não tem candidato, e só nome que contém todas as palavras do termo; no "Usar", a confirmação copia o item para a biblioteca (como "Importar do catálogo"), só com `BIBLIOTECA_ALTERAR` | Claude |
| 4 | Confirmação | um passo só valida cada `alimentoId` contra a biblioteca da consultoria, põe nome, `manual = false` e os valores na quantidade (`DietasPadrao.valorNaQuantidade`); id de fora vira item digitado | Claude |

## Passos
- [x] 1. Leitura: candidatos com suplementos, chave nova, vínculo do exato e sugestão do catálogo — commit: este PR
- [x] 2. Confirmação: vínculo validado com valores, cópia do catálogo; responder uma dúvida não desliga mais o item
  ligado sozinho (`reconstruirDieta` só refaz o item que alguma decisão tocou) — commit: este PR
- [x] 3. Testes: `AlimentosDaImportacaoTest` (Ricota, Whey Protein (pó), Iogurte zero lactose, "whey" sozinho, termo
  sem sugestão, apelido, confirmação com e sem `BIBLIOTECA_ALTERAR`) e
  `ImportacaoAssistidaIntegrationTest.alimentosDaDietaEntramLigadosABibliotecaComValores` (TACO real, id de outra
  consultoria descartado). `mvn verify` local em 03/12 — commit: este PR

## Fora do escopo
- Dietas já importadas continuam com itens digitados (a correção vale para importações novas).
- "Trocar alimento" em item digitado no editor da dieta (`LinhaDoAlimento`: hoje o manual troca só pelo nome).
- O mesmo padrão no treino (`exercicioId` só pelo "Usar") não foi mexido.

## O que ficou para trás
- Os três itens de "Fora do escopo" e a `origem` "BIBLIOTECA" na sugestão vinda do TACO (o app não usa o campo):
  em "Pendências soltas" do README.
