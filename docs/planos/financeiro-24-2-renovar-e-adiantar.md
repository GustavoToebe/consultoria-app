# Financeiro, item 24 parte 2: renovar em um clique e adiantar mensalidade

Situação: Pronto, em PR · Onde: branch financeiro-24-2 · Atualizado: 01/01/2027

## Objetivo
O treinador renova a parcela única e gera as próximas mensalidades antes da hora, sempre vendo o antes e o depois.

Antes de mexer: duas rotas novas com prévia e um campo em "Encerraram sem renovar". Não muda cobrança paga, vencida ou com
desconto, nem a geração mensal, e nada é cobrado nem enviado. Pode quebrar: mensalidade em dobro (toque repetido ou rotina),
competência pulada e dois ciclos cobrados ao renovar duas vezes.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| R1 | O que se renova | Só parcela única `ATIVA`. A recorrente se renova sozinha; contrato fechado exigiria parcelas novas (encerrar e contratar) | Execução, **a confirmar** (o ramo `financeiro-21-12` citava o fechado) |
| R2 | Início do ciclo novo | Dia seguinte ao término; se já passou, hoje. Não nasce cobrança atrasada nem se cobra o intervalo. Deslocado para hoje, quem vencia no dia do início vence hoje (com o dia antigo venceria só no fim do ciclo); dia de vencimento diferente do início é mantido | Execução, **a confirmar** |
| R3 | Valor | Com valor combinado (motivo), mantém valor e motivo; sem, vale o preço atual do plano. A confirmação manda o valor visto | Execução, **a confirmar** |
| R4 | Ciclo que começa hoje ou depois | Não se renova (`CICLO_ACABOU_DE_COMECAR`): é o que a renovação acabou de criar | Execução |
| R5 | Toque repetido na renovação | A antiga está `ENCERRADA`: 409, como na troca de plano (sem migration) | Execução, **a confirmar** |
| R6 | Cobranças da antiga | Ficam como no "Encerrar" sem cobrança de saída | Execução |
| R7 | Quem já pagou a parcela única | Renova pela contratação encerrada pelo pagamento, se for a última do aluno. A lista "Encerraram sem renovar" segue só com quem não pagou (como já era) | Execução, **a confirmar** |
| R8 | Plano editado para recorrente | Não se renova (`PLANO_NAO_E_MAIS_PARCELA_UNICA`): a nova cobraria todo período | Revisão |
| A1 | Quem adianta | Recorrente `ATIVA`, sem contrato fechado e fora da Kiwify automática; 1 a 6 por pedido | Ramo `financeiro-21-12` e execução |
| A2 | Quais competências | As próximas da grade, pela mesma conta da rotina; cancelada à mão continua perdoada. Vencimento e valor de sempre | Execução |
| A3 | Toque repetido no adiantamento | A confirmação manda a primeira competência da prévia: se já existem, 200 sem criar; se mudou, 409 `ADIANTAMENTO_MUDOU` (sem migration) | Execução |
| A4 | Geração atrasada | Se a próxima já nasceria vencida, 409 `GERACAO_PENDENTE` (a rotina da madrugada a cria) | Execução, **a confirmar** |

## Passos
- [x] 1. API: prévia e execução das duas ações, `renovavel` em "Encerraram sem renovar" — commit/run: 4e490bdea
- [x] 2. App: tipos, rotas e `dominio/renovarEAdiantar.ts` — commit/run: sem commit
- [x] 3. Telas: "Adiantar mensalidade" e "Renovar" no cartão do plano contratado e "Renovar" nas linhas de "Encerraram sem
  renovar"; guia, ajuda, novidade e e2e — commit/run: 01/01/2027, e2e das telas mexidas no PC

## Achados da revisão a confirmar
- Adiantar e depois pausar mantém as adiantadas em aberto, inclusive as do período parado (a tela avisa).
- Cancelar uma adiantada dispensa o mês para sempre (a tela avisa); não há "desfazer adiantamento".

## Fora do escopo
- Renovar contrato fechado (R1).
- Contrato digital: a renovação não gera nem leva contrato; o assinado continua na contratação encerrada.

## O que ficou para trás
- Encerrar a contratação sem cobrança de saída mantém em aberto as mensalidades adiantadas (regra já existente do "Encerrar").
- Mensalidade adiantada e paga recusa mudar a periodicidade (409 `CONTRATACAO_COM_COBRANCA_ADIANTADA`, parte 1).
- Não há teto para pedidos seguidos de adiantamento: o limite é de 6 por pedido.
- Renovar não aceita outro valor, dia ou início: ajusta-se depois no "Alterar".
