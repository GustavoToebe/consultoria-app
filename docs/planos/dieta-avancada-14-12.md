# Dieta avançada: medida caseira e substitutos (lote 3A)

Situação: Em andamento · Onde: branch `lote/dieta-avancada` (base `integra/fase2`) · Atualizado: 14/12/2026

## Objetivo
O treinador prescreve o alimento também em medida caseira ("4 colheres de sopa (100 g)") e oferece até 6 substitutos com a
quantidade equivalente, que o aluno vê como "Pode trocar por" e o PDF mostra recuados. A lista de compras passa a usar o nome
da biblioteca (P4 do lote 2C).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | `exibicaoValores` | Continua no JSON do `ConteudoDieta` (lote 2C); **não** existe coluna `dieta_exibicao_valores` | Plano-Mestre / lote 2C |
| 2 | Medidas da biblioteca | `medidas_caseiras jsonb` (lista `{nome, quantidade}`, CHECK de array) em `alimento` e `catalogo_alimento`, migration V199 **provisória** (renumerar no merge); até 12 por alimento, nome 1 a 40 único sem acento, peso 0,01 a 9.999,99 na unidade-base; `PUT` sem a chave mantém, `[]` apaga | Executor |
| 3 | Item da dieta | `medidaCaseira` (até 40) + `medidaCaseiraQtd`; `quantidade` continua o peso real em g/ml; medida só com unidade g ou ml | Briefing |
| 4 | Substitutos | Até 6, `{alimentoId, nome, quantidade, unidade}`; nunca somam no dia nem na lista de compras; repetido ou igual ao item = 422 | Briefing |
| 5 | `nomeBiblioteca` | Gravado na publicação (`paraPublicar`, como `grupo`), nulo para alimento fora da biblioteca da consultoria; a lista de compras usa `nomeBiblioteca ?? nome` (fecha a P4 do lote 2C) | Briefing |
| 6 | Importação, dietas padrão e V130 | Construtor de 15 argumentos do `Item` com os campos novos nulos (`shortcut:` no código) | Executor (advisor) |
| 7 | Curadoria TACO | 32 alimentos do catálogo com medidas aproximadas (arroz, feijão, ovos, mel, pães, leite, aveia…), propagadas aos alimentos `CATALOGO` da biblioteca pela regra de nome da V089, sem sobrescrever | Executor |

### Decisões a confirmar (Gustavo)
- **Exibição:** sempre "medida + gramas" (`4 colheres de sopa (100 g)`); o modo só-medida (SO_MEDIDA) não foi feito e o enum `exibicaoValores` não mudou.
- **Substitutos guardam só nome, quantidade e unidade** (sem kcal nem macros): aparecem em todos os modos de exibição e nunca entram em total.
- **Quantidade equivalente** = mesmo valor do macro dominante (P×4, C×4, G×9), senão a kcal, arredondada a 5 g (0,5 un); sem dado fica "—" (`null`, nunca a base do alimento) e o treinador digita.
- Mudar os gramas à mão **tira a medida** do item e **escala os substitutos** na mesma proporção; escolher uma medida que muda os gramas escala igual. A escala parte da base de quando a edição começou (`escalarNaEdicao`), não da tecla anterior, para o arredondamento a 5 g não acumular; mexer à mão num substituto começa outra base. Trocar o alimento tira a medida e o substituto igual ao novo alimento.
- Medida "avulsa" escolhida na linha (Outra medida) não é gravada na biblioteca (a folha sugere cadastrar lá).
- Os pesos da curadoria TACO são aproximações de referência, editáveis pelo treinador.
- A curadoria TACO da V199 foi escrita à mão, fora do `scripts/catalogo/` (que gera V002/V003/V030/V089): regerar o catálogo não a conhece; se for para o gerador, vira fonte em `dados/fontes/`.
- No formulário da biblioteca, base em `un` envia `medidasCaseiras: []`: trocar g → un e salvar apaga as medidas.
- `FatoresDoAlimento` (`GET /alimentos/fatores`) ganhou `nome`, para a prévia do treinador preencher `nomeBiblioteca`.

## Passos
- [x] 1. Migration V199 (provisória) com colunas, CHECKs e curadoria TACO — commit: —
- [x] 2. API: `ConteudoDieta.Item`/`Substituto`, `ValidadorDieta`, `paraPublicar`, biblioteca com `medidasCaseiras`, `FatoresDoAlimento.nome` — commit: —
- [x] 3. Testes API: `ValidadorDietaTest` (2 novos) e `DietaAvancadaIntegrationTest` (5, inclui isolamento por consultoria) — commit: —
- [x] 4. App, domínio: `dominio/medidaCaseira.ts`, `dominio/substitutos.ts`, `dieta.ts` (`comQuantidadeDigitada`, `trocarAlimento`, normalização), `listaDeCompras.ts` (P4) e testes — commit: —
- [x] 5. App, telas: `FolhaMedidaCaseira`, medida e substitutos no `LinhaDoAlimento`, `RefeicaoEmLeitura`, aluno (`SubstitutosDoItem`, quantidade com medida), PDF (linhas "ou …" recuadas), formulário da biblioteca (Medidas caseiras) — commit: —
- [ ] 6. Integração: renumerar V199 e subir os totais do Flyway (147 nesta árvore) em `FlywayMigrationIntegrationTest`, `PapeisBancoIntegrationTest` e `LimpezaDaProducaoIntegrationTest`; `mvn verify`; e2e da dieta; capturas nos 3 temas — sessão principal

## Fora do escopo
- Medida caseira no substituto; modo só-medida.
- Conferir na publicação que o `alimentoId` do substituto existe na biblioteca e copiar nome dele (hoje o nome vem do cliente, até 160).

## O que ficou para trás
- Revisão de 14/12, não tratado neste lote: base em `un` apagando as medidas (acima), azeite na curadoria e o construtor de 15 argumentos do `Item`; plural não flexiona adjetivo depois do complemento ("colher de chá cheia", `shortcut:` em `pluralDaMedida`).
- Substituto sem medida caseira e sem validação do `alimentoId` na publicação (acima).
- Exportação e anonimização não mudaram: o conteúdo é JSON da dieta, já coberto.
- Capturas de tela e e2e não rodados neste lote.
