# Financeiro: Movimentações (contas, categorias, lançamento, extrato e resultado)

Situação: Em andamento (entregas 1, 2 e 3 prontas; falta o lote de integração. **API e tela publicam juntas**) · Onde: branch `financeiro-movimentacoes-3` · Atualizado: 30/12/2026 · Base: `13d14537b`

Fonte: pedido do Gustavo, "Parte E: Financeiro", e a imagem da entrega 1. Reabre a decisão de 17/11 que deixou o plano de contas de fora: entra um simples, com categorias prontas. Validade: até o Gustavo mudar o pedido.

## Objetivo
A aba Lançamentos vira "Movimentações" (Extrato, A pagar, Contas, Resultado). O treinador registra saída, entrada e transferência, vê o saldo registrado de cada conta e o resultado do mês por regime de caixa. O aluno não vê nada disto.

## Conferências do pedido (29/12, base `107546da2`)
| Afirmação | Resultado |
| --- | --- |
| `resultadoDoMes` soma lançamento até o fim do mês e o recebido só até hoje | Confere: `FinanceiroService.java:308` (recebido até hoje) e `:316` (lançamentos até `atEndOfMonth`); a série tinha o mesmo (`:253`, `inicio..fim`) |
| Criar lançamento não tem proteção contra repetição | Confere: `PagamentosDtos.LancamentoRequest` não tinha `pedidoId` |
| `valor_liquido_centavos` é gravado no Overtraining Pay | Confere: `AsaasCliente.java:303` lê `netValue`; grava em `ConclusaoDoAvisoAsaas.java:231` e `ContratacaoDaAprovacao.java:104`. O cartão era sempre indisponível (`FinanceiroService.java:191`) |
| O líquido desconta a nossa parte (split) ou só a taxa do Asaas? | **Só a taxa do Asaas.** O split sai do líquido depois: `docs/planos/overtraining-pay-asaas/ligacao-passo-a-passo.md:82-85` (rodada de sandbox de 07/12: Pix de R$ 5,00, `netValue` 4,01, split de 35% = R$ 1,40). Evidência de sandbox, não de produção. A retenção é calculada em `CalculadorDeSplitAsaas`; desde a revisão é gravada em `retencao_centavos` (V606) |

## Decisões de desenho (entrega 1)
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| M1 | Líquido | Soma `valor_liquido_centavos - retencao_centavos` das pagas do período; o resto é contado em "sem líquido informado" (baixa manual não vira taxa zero). `retencao_centavos` é o valor fixo do split gravado quando a cobrança nasce no Asaas (também no link antes do aceite, copiado na aprovação) e sai quando essa cobrança morre (baixa fora do Asaas, valor novo, cancelamento). Não depende do modo de split de hoje. A API manda `disponivel=false` sempre (o app instalado mostraria o bruto); o app decide por `liquidoCentavos` | Revisão da entrega 1 |
| M2 | Só aditiva | Categorias, contas, padrão por forma, transferência e série em tabelas novas, uma por arquivo (V601 a V605). `lancamento_financeiro` e `cobranca_aluno` só ganham colunas nulas, sem índice, FK ou CHECK (V606) | Regra de migrations |
| M3 | Conversão do legado | Nada de `UPDATE` na migration. `RotinaDeLancamentos` (ao subir a API e todo dia, por consultoria, em lotes, só trava de linha) preenche situação (data até hoje = `PAGO`, futura = `A_PAGAR`) e liga o texto livre a uma categoria, unindo "Aluguel" e "aluguel" (sem caixa nem acento). Antes dela, situação nula com data até hoje conta como paga | Executor |
| M4 | `data` | Data de caixa quando pago; quando a pagar, é o vencimento (também guardado em `vencimento`, que fica depois de pago) | Executor |
| M5 | Repetir | Só saída (entrada a receber está fora). Parcelado segue o texto: só a próxima é criada, até o total. A próxima nasce quando a última está paga ou com data antes de hoje; datas sempre da âncora (dia 29 a 31 volta ao dia nos meses que o têm). "Excluir só esta" não é recriada | Executor |
| M6 | "Esta e as próximas" | Muda ou apaga só as **a pagar** daqui em diante e o modelo da série; paga nunca muda, nem a própria | Pedido ("o que já foi pago não muda") |
| M7 | Forma do padrão da conta | `OVERTRAINING_PAY`, `INFINITEPAY`, `KIWIFY`, `PIX_DIRETO`, `DINHEIRO`, `TRANSFERENCIA`, `OUTRO` (provedor nos automáticos, forma na baixa manual) | Executor, pela imagem |
| M8 | Saldo | Inicial + pagas (líquido quando informado, senão o bruto, menos a retenção) + entradas − saídas ± transferências, da data inicial até hoje. Saldo somado = só contas ativas. Arquivar tira a conta dos padrões, das séries ativas e do que está a pagar | Executor (fecha com a linha de taxa da entrega 2) |
| M9 | "Sem conta" em lote | Por filtro (período e forma), sem escolher item a item: a lista item a item vem com o extrato (entrega 2) | Executor |
| M10 | Categoria | Única por grupo + nome sem caixa/acento; as prontas têm `codigo` estável (renomear não recria). Grupo não muda depois de usada nem nas prontas | Executor |
| M11 | Receita automática (entrega 3) | Mensalidade, renegociação, saída e parcelas/entrada/saldo de contrato fechado = Consultoria; avulsa sem contrato = Avulsos. Derivado na leitura, sem coluna | Executor |
| M12 | Só os próprios alunos | Contas, categorias, lançamentos e transferências respondem 403 | Pedido ("Movimentações não aparece") |
| M13 | Comprovante | PDF ou JPEG até 5 MB pela API, para caber no teto de 6 MiB do proxy (a tela converte outra imagem em JPEG, como no exame), bucket privado, link de 5 min no toque, apagado com o lançamento | Executor |
| M14 | App instalado | `pedidoId` nulo no lançamento grava sem proteção de repetição (transferência continua exigindo). PUT sem `situacao` é o contrato antigo: conta, para quem, forma e observação omitidos ficam como estão. A tela nova manda sempre `situacao` | Revisão da entrega 1 |
| M15 | Reenvio | Mesmo `pedidoId` com outro conteúdo = 409 `PEDIDO_JA_USADO` | Revisão da entrega 1 |
| M16 | Excluir a partir de um pago | "Esta e as próximas" num item pago = 409 `LANCAMENTO_PAGO`, sem mudar nada; a repetição se encerra pela próxima a pagar. Se ela foi excluída "só esta", só dá para encerrar quando a seguinte nascer | Revisão da entrega 1, **a confirmar** |

## Decisões de desenho (entrega 2)
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| E1 | Linha da taxa | A cobrança entra pelo maior entre o valor e o que caiu na conta; a taxa é a diferença. Inclui a retenção gravada mesmo sem líquido (não é estimativa), para o extrato fechar com o saldo | Executor |
| E2 | Transferência nos totais | Fora de Entrou/Saiu sem conta escolhida; com conta, conta como entrada ou saída dela (saldo inicial + diferença = saldo) | Executor, pelo pedido |
| E3 | Desfazer pagamento | Volta a pagar com o vencimento e o valor de antes (V610); a próxima repetição já criada fica. Também pela folha do lançamento | Executor |
| E4 | Permissão do extrato | `FINANCEIRO_LER` e `ALUNO_LER` (traz o nome do aluno; o catálogo já amarra um ao outro) | Executor |
| E5 | Entrada a receber antiga | Não aparece: o extrato mostra o realizado e o A pagar só saídas | **A confirmar** |
| E6 | Resultado do mês no Extrato | O cartão saiu do Extrato (os três totais tomam o lugar); segue na Visão geral | Executor, pela imagem |

## Decisões de desenho (entrega 3)
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| R1 | Resultado | Receitas − despesas (taxas incluídas); a retirada vem à parte. Sai do mesmo recorte do extrato | Pedido ("total do extrato = resultado − retirada") |
| R2 | Comparação | Mês anterior inteiro, também quando o corrente está parcial | **A confirmar** |
| R4 | Mês do Resultado | O mesmo do Extrato (mesmas chaves do endereço); período solto, "todos os meses" ou mês futuro no Extrato caem no corrente | Tela |
| R5 | Retirada na tela | Fora dos três totais do topo; vem na tabela, depois da linha do resultado, com "(fora do resultado)" | Tela |
| R3 | CSV | Só o resultado (categorias e totais), sem aluno; as linhas do extrato não saem | **A confirmar** |

## Passos
### Entrega 1
- [x] 1.1 Correções: caixa até hoje (cartão e série), `pedidoId`, líquido — commit/run: `eca0e28f4`; 29/12: 389 testes Java da área (única falha era do teste novo, classe repetida verde) e jest relacionado 289/289; typecheck, lint e e2e não rodados
- [x] 1.2 Migrations V601 a V606 (provisórias, renumerar no merge) — idem 1.1
- [x] 1.3 Contas, saldo, padrão por forma, baixa, transferência — idem 1.1
- [x] 1.4 Categorias e conversão — idem 1.1
- [x] 1.5 Lançamento (situação, detalhes, repetição, comprovante) — idem 1.1
- [x] 1.6 `app/src/dominio/movimentacoes.ts`, `financeiroTipos.ts`, `rotas.ts` — idem 1.1
- [x] Revisão da entrega 1 (líquido no app antigo, retenção gravada, PUT antigo, arquivar conta, reenvio, menores) — commit/run: sem commit; 29/12: 12 classes Java, 179 testes, 0 falhas; jest (`dominio/financeiro`, `dominio/movimentacoes`, `api`) 252/252; typecheck, lint e e2e não rodados
- [x] 1.7 Tela, Ajuda, novidade e e2e — commit/run: sem commit; 29/12: `financeiro-movimentacoes.spec.ts` (390 e 1280, claro e escuro) e os specs do financeiro, filtros, exames e `sem-faixa-vazia` de Movimentações verdes no PC; typecheck limpo
- [x] 1.8 Gerar `app/public/guias/guia-treinador.pdf` (a Ajuda mudou) — commit/run: sem commit; 29/12, já com o texto da entrega 2

### Entrega 2 (extrato e a pagar) e 3 (resultado e exportação)
- [x] 2. Extrato (junta pagas, lançamentos, transferências e taxas no servidor, paginado), A pagar, cartão no Início, "sem conta" item a item; 5 mil movimentações medidas — commit/run: sem commit; 29/12: Java `ExtratoIntegrationTest` 5, `MovimentacoesIntegrationTest` 17, `FlywayMigrationIntegrationTest` 4, `PapeisBancoIntegrationTest` 6 e `ArquiteturaTest` 32, sem falha; jest relacionado 304/304; e2e do financeiro, filtros, seletor de mês e `sem-faixa-vazia` de Movimentações verdes; rodada final (Java `TravaDosAlunosPropriosCoberturaTest`, `CatalogoPermissoesTest`, `SoAlunosPropriosIntegrationTest`, `PagamentosIntegrationTest`, `ClienteAntigoDoAppIntegrationTest` e `ExtratoIntegrationTest`: 90, sem falha; e2e folha no centro, filtros laterais, telas largas e financeiro: 223 passaram, 2 pulados); typecheck e lint dos arquivos mexidos limpos. Extrato com 5.999 movimentações (PC, resposta inteira da API, segunda chamada): página 1 em 92 ms, página 81 em 97 ms, mês com conta 96 ms, busca 161 ms. V610 é aditiva (coluna nula); o classificador de migration só roda depois do commit
- [x] 3. Resultado por categoria com comparação; exportar PDF e CSV — servidor, contrato e regra pura: `ae1e25900` (sem migration); tela (`ResultadoPorCategoria.tsx`), PDF (`pdf/pdfResultado.ts`), Ajuda, novidade e guia: 30/12, sem commit; e2e `financeiro-movimentacoes` 45 e `sem-faixa-vazia` de Movimentações 20, sem falha; jest relacionado 201/201; typecheck limpo e lint sem erro nas pastas mexidas; jest e e2e inteiros ficam para o lote. Servidor, antes da tela; Java: `ResultadoIntegrationTest` 3, `ExtratoIntegrationTest` 6, `ArquiteturaTest` 32 e as demais classes da exportação sem falha; `PagamentosIntegrationTest` 52 com 2 falhas que dependem da data (retomar trimestral quando hoje − 31 cai no dia 29 a 31; o código delas não foi mexido); jest `movimentacoes`, `permissoes` e `api` verdes
- [ ] 3b. Junta com a `main` (31/12, item 6 do plano único): tela ajustada à prévia (Sobrou, Ficou na consultoria, barras, frase nos cartões) e folha Exportar (Resultado, Extrato, Cobranças; PDF ou CSV) — commit/run: —

## Tela da entrega 1 (para o agente de tela)
**A API e a tela publicam juntas**: a API desta entrega não sobe sozinha. A tela precisa mostrar a situação de cada lançamento e oferecer "Já paguei" (saída) e "Já recebi" (entrada). Com "só os próprios alunos" a aba Lançamentos/Movimentações não aparece, nem abrindo por `?aba=`.

Contrato em `app/src/api/rotas.ts` e `financeiroTipos.ts`; regras puras em `app/src/dominio/movimentacoes.ts`. Valores e saldos sempre do servidor.
1. Aba "Lançamentos" vira "Movimentações" (mesmo lugar), com segmentado. Na entrega 1: Extrato (a lista de hoje) e Contas; "A pagar" e "Resultado" não aparecem até existirem. Com o perfil "só os próprios alunos", a aba não aparece.
2. Contas (imagem 1): saldo somado com "Calculado pelo que está registrado no app"; cartão por conta (ícone por tipo, sem logo de banco, menu: editar, arquivar, excluir quando `temMovimentacao` for falso); arquivadas à parte; "Onde cai cada recebimento" (uma linha por forma, com "Sem conta"); aviso "N pagamentos e M lançamentos sem conta" com a ação de definir (conta, período e forma opcionais) e confirmação em painel; Transferir e Nova conta (Nome, Tipo, Saldo inicial, Contar a partir de; sem agência, número ou senha).
3. Novo lançamento (imagem 1): Saída, Entrada, Transferência; Descrição, Valor, Categoria, Conta, Situação (Já paguei / A pagar; entrada só "Já recebi"), data ou "Vence em", Repetir (só saída; parcelado 2 a 24, valor de cada parcela); "Mais detalhes": Para quem, Forma, Observação, comprovante (só com `comprovanteDisponivel`; anexar depois de salvar); "Salvar e incluir outro" e o 409 `CONFLITO_EDICAO` como hoje. `pedidoId` novo por lançamento e o mesmo ao reenviar.
4. Editar ou excluir item de série (`repeticao` não nulo): perguntar "Só esta" ou "Esta e as próximas" (`escopo`). Num item já pago, a **exclusão** não oferece "Esta e as próximas" (a API responde 409 `LANCAMENTO_PAGO`). Editar manda o PUT com todos os campos (é substituição); Mande sempre `situacao`: sem ela a API trata como app antigo e não limpa conta, para quem, forma nem observação. Reenvio com o mesmo `pedidoId` e conteúdo mudado dá 409 `PEDIDO_JA_USADO` (gere outro `pedidoId` quando a pessoa alterar o formulário).
5. Categorias (imagem 1): por grupo, criar, renomear, arquivar.
6. Baixa manual e em lote: campo "Entrou na conta", preenchido com `contaDaBaixa(forma, contas)` (a resposta de `GET /financeiro/contas`) e enviado em `contaId` (omitido = o servidor usa o padrão). Quem tem "só os próprios alunos" dá baixa mas recebe 403 nas contas: nesse perfil a folha não chama a rota nem mostra o campo. Importação de cobranças e contrato fechado não têm o campo e usam a conta padrão da forma.
7. Ajuda e guias; e2e em 390 e 1280, claro e escuro, lista vazia e valores grandes.

O cartão "Líquido para você" mostra o valor e quantas cobranças ficaram sem. O campo de categoria em texto segue aceito pela API (vira a categoria cadastrada).

Decisões da tela (29/12, agente de tela):
- O endereço continua `?aba=lancamentos` (atalhos e links já salvos); as Contas são `&parte=contas`. As transferências registradas ficam em Contas, para um engano poder ser corrigido antes do extrato da entrega 2.
- A API não diz quando uma cobrança do Asaas ficou sem retenção gravada (P1): a tela mostra só o que vem do servidor e não estima.
- "Entrou na conta" mostra "Sem conta" só quando a forma não tem conta padrão: sem `contaId`, o servidor usaria o padrão.
- Comprovante que falha não perde o lançamento: a folha passa a editar o que já foi salvo e salvar de novo repete só o envio.
- Fechar o lançamento ou a transferência com algo digitado pergunta "Sair sem salvar?".

## Verificação
Isolamento (404), permissão (403), "só os próprios alunos", saldo, transferência, baixa e desfazer, estorno, troca do padrão, pagamento sem conta, repetição, parcelas, dias 29 a 31, virada do mês em Brasília, clique repetido e conversão do legado. Entrega 2: total do extrato = resultado − retirada e soma das contas = saldo somado.

## Fora do escopo
Código contábil, partida dobrada, centro de custo, nota fiscal, conexão com banco, OFX, cartão de crédito e entrada a receber.

## O que ficou para trás
- P1 (resolvido na revisão): a retenção é gravada por cobrança. Cobrança criada no Asaas antes da V606 fica sem ela e conta como zero. A API não sinaliza esse caso, então a tela não tem como avisar: falta decidir se a resposta passa a contar essas cobranças à parte ou se não existe nenhuma em produção (a confirmar antes de publicar).
- P4: repetição com início antigo cria uma por mês até a primeira que não venceu (M5). O pedido diz "mantém só a próxima criada", que não decide se as vencidas contam; ficou como estava, a confirmar.
- P2 (deploy seguinte): FK e índice de `lancamento_financeiro.categoria_id/conta_id/serie_id`, `cobranca_aluno.conta_id` e índice único de `lancamento_financeiro.pedido_id` (hoje garantidos pela aplicação, com a trava da consultoria).
- P3: entrada antiga com data futura vira "a pagar", como o texto diz, e fica fora dos totais; entrada a receber não existe nas telas.

## Onde a tela difere da prévia (31/12)
- "Comparar com novembro" (lista suspensa): não há. O pedido compara só com o mês anterior; escolher outro mês pediria parâmetro novo na API. A tabela já mostra os dois meses e diz qual é.
- Exportar: o período usa o seletor de mês da casa (mês ou período solto, para não perder a exportação de vários meses); o arquivo da folha nova não lista lançamentos a pagar (o Extrato é só o realizado).
- Cartão do Resultado: "Mês em andamento" fica abaixo do título (o `resumo` do `Cartao`), não à direita, e os nomes das colunas saem em minúsculas.
- O cartão "Resultado do mês" da Visão geral continua: o pedido falava em trocá-lo, mas ele está no ar; falta o ok do Gustavo para tirar.
