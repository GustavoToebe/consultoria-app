# Financeiro, item 24 parte 3: desconto por N cobranças e pagamento parcial

Situação: Pronto no PC, em revisão (PR #683, rascunho) · Onde: branch financeiro-24-3 · Atualizado: 02/01/2027

## Objetivo
O treinador dá desconto nas próximas N mensalidades e registra um pagamento que cobriu só parte de uma cobrança, sempre
vendo o antes e o depois.

Antes de mexer: duas operações novas com prévia e colunas anuláveis (V631). Não muda cobrança paga,
vencida no desconto, nem o valor total combinado. Pode quebrar: total em dobro entre parcial e resto, desconto aplicado
duas vezes, link antigo baixando o valor errado e a geração mensal.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| P1 | Como o parcial grava | A cobrança original fica aberta, mesmo id, competência e vencimento, com o resto; nasce uma linha paga com o que entrou (`AVULSA` com `parcial_de_id`, descrição "Pagamento parcial (MM/aaaa)"). Os totais fecham sem consulta nova | Execução |
| P2 | Quem aceita parcial | Mensalidade e avulsa abertas. Recusa saída, contrato fechado, acordo, Kiwify e pagamento em andamento no Overtraining Pay | Execução, **a confirmar** |
| P3 | Link já gerado | Sai da cobrança; se o aluno pagar o link antigo, o valor não bate e o pagamento vai para "Para conferir" | Execução |
| P4 | Desfazer | "Desfazer baixa" na linha paga devolve o valor à original (aberta) e cancela a linha. Com a original aberta, estornar e contestar a linha são recusados | Execução, **a confirmar** |
| P5 | Estorno depois de quitada | Estornar a linha paga segue a regra de hoje: não recria dívida. Com a original fora de aberto (paga, cancelada, estornada, renegociada) a linha oferece Marcar estorno e Marcar contestação; aberta, só Desfazer baixa. O estorno abate a parte do `recebidoEmParteCentavos` da original, sem voltar ao valor em aberto; a contestação não abate (o banco ainda decide) | Execução, **a confirmar** |
| P6 | Cancelar o resto | Permitido: perdoa o que falta; o que entrou continua pago. O período conta como coberto (também se o resto pago for estornado): retomar não o cobra de novo e a saída não oferece "Mês vigente" pelo valor cheio. Se a parte for estornada depois, nada ficou com o treinador e o período deixa de contar | Execução, **a confirmar** |
| P7 | Estornar a parte com o resto em acordo aberto | Segue a P5, e a dívida cai: de 100, pagos 40 e o resto (60) em acordo, estornar os 40 deixa só os 60 a receber | Execução, **a confirmar** |
| P8 | Link próprio do plano | É fixo no preço do plano: a API só o oferece na mensalidade com esse valor exato (`aceitaLinkProprio`); com parcial, desconto ou valor combinado, some | Execução, **a confirmar** |
| D1 | O que são as "próximas N" | As mensalidades abertas que não venceram, sem desconto nem parcial, e depois as que ainda vão ser geradas (fica pendente na contratação). A vencida com a data empurrada e a que nasce já vencida não recebem nem gastam. N de 1 a 12 | Execução, **a confirmar** |
| D2 | Quem aceita desconto por N | Recorrente `ATIVA`, fora da Kiwify automática. Contrato fechado, acordo e parcela única não | Execução, **a confirmar** |
| D3 | Enquanto há pendente | Um por vez; troca de plano recusada; alterar o valor para menos que o desconto é recusado | Execução, **a confirmar** |
| D4 | Cancelar o desconto | Só o pendente; o que já recebeu desconto continua | Execução, **a confirmar** |
| D5 | Cancelada à mão depois do desconto | Conta como uma das N (não volta para o pendente) | Execução, **a confirmar** |
| D6 | Saída com "meses que faltam" e desconto pendente | Os meses ainda não gerados saem pelo valor cheio (a regra da saída não mudou) | Execução, **a confirmar** |

## Contrato da tela
Todas com `FINANCEIRO_ALTERAR` (as da contratação também `FINANCEIRO_LER` e `ALUNO_LER`).

### Pagamento parcial (na cobrança)
- Mostrar o botão quando `ajuste.parcialPermitido`; senão, `ajuste.parcialMotivo`.
- `POST /cobrancas/{id}/pagamento-parcial/previa` `{valorCentavos}` → `{valorAtualCentavos, recebidoCentavos,
  restanteCentavos, vencimento, jaRecebidoCentavos, linkDeixaDeValer}`.
- `POST /cobrancas/{id}/pagamento-parcial` `{pedidoId, versao, valorCentavos, data, forma, observacao?, contaId?}` →
  201 (repetido: 200) `{cobranca, recebimento}` (as duas `CobrancaResponse`). `pedidoId` nasce ao abrir a folha.
- `CobrancaResponse.recebidoEmParteCentavos` (na original: "R$ X já recebidos") e `parcialDeId` (na linha paga: rótulo
  "Pagamento parcial"; `parcialDeSituacao` `ABERTA`: só Desfazer baixa; nas demais: só Marcar contestação e Marcar estorno). `valorOriginalCentavos` é o de antes do desconto e das partes.
- Erros: 422 `PARCIAL_INVALIDO` (`valorCentavos`) e `COBRANCA_INVALIDA` (`data`, `forma`, como na baixa); 409 `AJUSTE_INDISPONIVEL` (inclui a que não está aberta),
  `CONFLITO_EDICAO`, `PEDIDO_JA_USADO`; ao desfazer, `PARCIAL_NAO_DESFAZIVEL` e `COBRANCA_NAO_PAGA`; ao estornar ou contestar a
  linha, `PAGAMENTO_PARCIAL`.

### Desconto nas próximas N (na contratação)
- `POST /contratacoes/{id}/desconto/previa` `{quantidade, valorCentavos?|percentual?, versao}` →
  `{contratacao: null, cobrancas: [{cobrancaId, versao, competencia, vencimento, valorAntesCentavos, valorDepoisCentavos,
  mantida, pagamentoGeradoDeixaDeValer}], pendentes, totalAntesCentavos, totalDepoisCentavos, repetido: false}`.
  `cobrancaId` nulo = ainda vai ser gerada; `mantida` (`COM_DESCONTO`, `PAGA_EM_PARTE`, `PAGAMENTO_EM_ANDAMENTO`) =
  não muda e não conta.
- `POST /contratacoes/{id}/desconto` com mais `pedidoId`, `motivo?` e `vistas: [{cobrancaId, versao}]` (as linhas da
  prévia que têm `cobrancaId` e não são mantidas) → 201 (repetido: 200), mesma forma, com `contratacao`.
- `POST /contratacoes/{id}/desconto/cancelar` `{pedidoId}` → `ContratacaoResponse`.
- Toque repetido responde 200 com `cobrancas` vazia e a `contratacao` atual.
- `ContratacaoResponse.desconto` (nulo sem pendente): `{pedidoId, valorCentavos, percentual, quantidade, restantes}`.
- Erros: 400 `quantidade` fora de 1 a 12; 422 `AJUSTE_INVALIDO` (`valorCentavos`, `percentual`); 409 `DESCONTO_JA_EM_ANDAMENTO`,
  `DESCONTO_MUDOU`, `DESCONTO_PENDENTE` (trocar plano ou alterar), `PEDIDO_JA_USADO`, `CONFLITO_EDICAO`,
  `CONTRATACAO_NAO_ATIVA`, `CONTRATACAO_NAO_RECORRENTE`, `CONTRATACAO_ENCERRADA`, `CONTRATO_FECHADO_NAO_ALTERA`,
  `COBRANCA_AUTOMATICA`.

### Textos e estados
Os textos de aviso ficam em `app/src/dominio/descontoEParcial.ts`. Estados: formulário → prévia (com espera de 400 ms) →
confirmar → resultado; 409 recarrega e pede para conferir de novo; toque repetido mostra o resultado, sem erro.

## Passos
- [ ] 1. API, regra do app, tipos e rotas — commit/run:
- [x] 2. Telas: "Dar desconto" e o desconto pendente no cartão do plano contratado (`FolhaDescontoPorCobrancas`), "Pagamento parcial" no ⋯
  da cobrança (`FolhaPagamentoParcial`); guia, ajuda, novidade e e2e `financeiro-desconto-e-parcial` — commit/run: falta o commit

## Fora do escopo
- Parcial em contrato fechado, acordo e saída; remover desconto já aplicado; desconto em parcela única.

## O que ficou para trás
- Relatório de percentual por contagem de cobranças passa a contar também a linha do parcial.
