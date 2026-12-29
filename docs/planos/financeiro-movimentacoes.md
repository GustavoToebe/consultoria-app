# Financeiro: Movimentações (contas, categorias, lançamento, extrato e resultado)

Situação: Em andamento (entrega 1: servidor, regras puras e contrato; falta a tela) · Onde: branch `financeiro-movimentacoes-1` (sem commit) · Atualizado: 29/12/2026 · Base: `107546da2`

Fonte: pedido do Gustavo, "Parte E: Financeiro", e a imagem da entrega 1. Reabre a decisão de 17/11 que deixou o plano de contas de fora: entra um simples, com categorias prontas. Validade: até o Gustavo mudar o pedido.

## Objetivo
A aba Lançamentos vira "Movimentações" (Extrato, A pagar, Contas, Resultado). O treinador registra saída, entrada e transferência, vê o saldo registrado de cada conta e o resultado do mês por regime de caixa. O aluno não vê nada disto.

## Conferências do pedido (29/12, base `107546da2`)
| Afirmação | Resultado |
| --- | --- |
| `resultadoDoMes` soma lançamento até o fim do mês e o recebido só até hoje | Confere: `FinanceiroService.java:308` (recebido até hoje) e `:316` (lançamentos até `atEndOfMonth`); a série tinha o mesmo (`:253`, `inicio..fim`) |
| Criar lançamento não tem proteção contra repetição | Confere: `PagamentosDtos.LancamentoRequest` não tinha `pedidoId` |
| `valor_liquido_centavos` é gravado no Overtraining Pay | Confere: `AsaasCliente.java:303` lê `netValue`; grava em `ConclusaoDoAvisoAsaas.java:231` e `ContratacaoDaAprovacao.java:104`. O cartão era sempre indisponível (`FinanceiroService.java:191`) |
| O líquido desconta a nossa parte (split) ou só a taxa do Asaas? | **Só a taxa do Asaas.** O split sai do líquido depois: `docs/planos/overtraining-pay-asaas/ligacao-passo-a-passo.md:82-85` (rodada de sandbox de 07/12: Pix de R$ 5,00, `netValue` 4,01, split de 35% = R$ 1,40). Evidência de sandbox, não de produção. A retenção é calculada em `CalculadorDeSplitAsaas` e **não é gravada por cobrança** |

## Decisões de desenho (entrega 1)
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| M1 | Líquido | Soma `valor_liquido_centavos` das pagas do período; o resto é contado em "sem líquido informado" (baixa manual não vira taxa zero). Com split ativo na consultoria (mesma regra do `CalculadorDeSplitAsaas`), o líquido do Asaas não é "para você" e conta como sem líquido, em vez de estimar | Executor, **a confirmar** (ver P1) |
| M2 | Só aditiva | Categorias, contas, padrão por forma, transferência e série em tabelas novas, uma por arquivo (V601 a V605). `lancamento_financeiro` e `cobranca_aluno` só ganham colunas nulas, sem índice, FK ou CHECK (V606) | Regra de migrations |
| M3 | Conversão do legado | Nada de `UPDATE` na migration. `RotinaDeLancamentos` (ao subir a API e todo dia, por consultoria, em lotes, só trava de linha) preenche situação (data até hoje = `PAGO`, futura = `A_PAGAR`) e liga o texto livre a uma categoria, unindo "Aluguel" e "aluguel" (sem caixa nem acento). Antes dela, situação nula com data até hoje conta como paga | Executor |
| M4 | `data` | Data de caixa quando pago; quando a pagar, é o vencimento (também guardado em `vencimento`, que fica depois de pago) | Executor |
| M5 | Repetir | Só saída (entrada a receber está fora). Parcelado segue o texto: só a próxima é criada, até o total. A próxima nasce quando a última está paga ou com data antes de hoje; datas sempre da âncora (dia 29 a 31 volta ao dia nos meses que o têm). "Excluir só esta" não é recriada | Executor |
| M6 | "Esta e as próximas" | Muda ou apaga só as **a pagar** daqui em diante e o modelo da série; paga nunca muda, nem a própria | Pedido ("o que já foi pago não muda") |
| M7 | Forma do padrão da conta | `OVERTRAINING_PAY`, `INFINITEPAY`, `KIWIFY`, `PIX_DIRETO`, `DINHEIRO`, `TRANSFERENCIA`, `OUTRO` (provedor nos automáticos, forma na baixa manual) | Executor, pela imagem |
| M8 | Saldo | Inicial + pagas (líquido quando informado, senão o bruto) + entradas − saídas ± transferências, da data inicial até hoje. Saldo somado = só contas ativas. Arquivar tira a conta dos padrões | Executor (fecha com a linha de taxa da entrega 2) |
| M9 | "Sem conta" em lote | Por filtro (período e forma), sem escolher item a item: a lista item a item vem com o extrato (entrega 2) | Executor |
| M10 | Categoria | Única por grupo + nome sem caixa/acento; as prontas têm `codigo` estável (renomear não recria). Grupo não muda depois de usada nem nas prontas | Executor |
| M11 | Receita automática (entrega 3) | Mensalidade, renegociação, saída e parcelas/entrada/saldo de contrato fechado = Consultoria; avulsa sem contrato = Avulsos. Derivado na leitura, sem coluna | Executor |
| M12 | Só os próprios alunos | Contas, categorias, lançamentos e transferências respondem 403 | Pedido ("Movimentações não aparece") |
| M13 | Comprovante | PDF ou JPEG até 5 MB pela API, para caber no teto de 6 MiB do proxy (a tela converte outra imagem em JPEG, como no exame), bucket privado, link de 5 min no toque, apagado com o lançamento | Executor |

## Passos
### Entrega 1
- [x] 1.1 Correções: caixa até hoje (cartão e série), `pedidoId`, líquido — commit/run: sem commit; 29/12: 389 testes Java da área (única falha era do teste novo, classe repetida verde) e jest relacionado 289/289; typecheck, lint e e2e não rodados
- [x] 1.2 Migrations V601 a V606 (provisórias, renumerar no merge) — idem 1.1
- [x] 1.3 Contas, saldo, padrão por forma, baixa, transferência — idem 1.1
- [x] 1.4 Categorias e conversão — idem 1.1
- [x] 1.5 Lançamento (situação, detalhes, repetição, comprovante) — idem 1.1
- [x] 1.6 `app/src/dominio/movimentacoes.ts`, `financeiroTipos.ts`, `rotas.ts` — idem 1.1
- [ ] 1.7 Tela (agente de tela; ver abaixo), Ajuda, guias e e2e — commit/run: —

### Entrega 2 (extrato e a pagar) e 3 (resultado e exportação)
- [ ] 2. Extrato (junta pagas, lançamentos, transferências e taxas no servidor, paginado), A pagar, cartão no Início; medir com 5 mil movimentações — commit/run: —
- [ ] 3. Resultado por categoria com comparação; exportar PDF e CSV — commit/run: —

## Tela da entrega 1 (para o agente de tela)
Contrato em `app/src/api/rotas.ts` e `financeiroTipos.ts`; regras puras em `app/src/dominio/movimentacoes.ts`. Valores e saldos sempre do servidor.
1. Aba "Lançamentos" vira "Movimentações" (mesmo lugar), com segmentado. Na entrega 1: Extrato (a lista de hoje) e Contas; "A pagar" e "Resultado" não aparecem até existirem. Com o perfil "só os próprios alunos", a aba não aparece.
2. Contas (imagem 1): saldo somado com "Calculado pelo que está registrado no app"; cartão por conta (ícone por tipo, sem logo de banco, menu: editar, arquivar, excluir quando `temMovimentacao` for falso); arquivadas à parte; "Onde cai cada recebimento" (uma linha por forma, com "Sem conta"); aviso "N pagamentos e M lançamentos sem conta" com a ação de definir (conta, período e forma opcionais) e confirmação em painel; Transferir e Nova conta (Nome, Tipo, Saldo inicial, Contar a partir de; sem agência, número ou senha).
3. Novo lançamento (imagem 1): Saída, Entrada, Transferência; Descrição, Valor, Categoria, Conta, Situação (Já paguei / A pagar; entrada só "Já recebi"), data ou "Vence em", Repetir (só saída; parcelado 2 a 24, valor de cada parcela); "Mais detalhes": Para quem, Forma, Observação, comprovante (só com `comprovanteDisponivel`; anexar depois de salvar); "Salvar e incluir outro" e o 409 `CONFLITO_EDICAO` como hoje. `pedidoId` novo por lançamento e o mesmo ao reenviar.
4. Editar ou excluir item de série (`repeticao` não nulo): perguntar "Só esta" ou "Esta e as próximas" (`escopo`). Editar manda o PUT com todos os campos (é substituição); `situacao` omitida mantém a atual.
5. Categorias (imagem 1): por grupo, criar, renomear, arquivar.
6. Baixa manual e em lote: campo "Entrou na conta", preenchido com `contaDaBaixa(forma, contas)` (a resposta de `GET /financeiro/contas`) e enviado em `contaId` (omitido = o servidor usa o padrão). Quem tem "só os próprios alunos" dá baixa mas recebe 403 nas contas: nesse perfil a folha não chama a rota nem mostra o campo. Importação de cobranças e contrato fechado não têm o campo e usam a conta padrão da forma.
7. Ajuda e guias; e2e em 390 e 1280, claro e escuro, lista vazia e valores grandes.

Já feito na tela atual, só para não quebrar: `AbaLancamentos` envia `pedidoId`; o cartão "Líquido para você" mostra o valor e quantas cobranças ficaram sem. O campo de categoria em texto segue aceito pela API (vira a categoria cadastrada).

## Verificação
Isolamento (404), permissão (403), "só os próprios alunos", saldo, transferência, baixa e desfazer, estorno, troca do padrão, pagamento sem conta, repetição, parcelas, dias 29 a 31, virada do mês em Brasília, clique repetido e conversão do legado. Entrega 2: total do extrato = resultado − retirada e soma das contas = saldo somado.

## Fora do escopo
Código contábil, partida dobrada, centro de custo, nota fiscal, conexão com banco, OFX, cartão de crédito e entrada a receber.

## O que ficou para trás
- P1 (Gustavo): com split ativo, o líquido do Asaas inclui a nossa parte. Para mostrar o líquido real é preciso gravar a retenção por cobrança ao criar a cobrança no Asaas (mudança no checkout, fora desta entrega). O mesmo vale para o saldo da conta de recebimento, que nesse caso fica maior pela retenção.
- P2 (deploy seguinte): FK e índice de `lancamento_financeiro.categoria_id/conta_id/serie_id`, `cobranca_aluno.conta_id` e índice único de `lancamento_financeiro.pedido_id` (hoje garantidos pela aplicação, com a trava da consultoria).
- P3: entrada antiga com data futura vira "a pagar", como o texto diz, e fica fora dos totais; entrada a receber não existe nas telas.
