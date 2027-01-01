# Financeiro de 21/12, primeira entrega: troca de plano e "Avulsas e acordos"

Situação: Em andamento (API, regras e telas prontas; falta a revisão das telas e o lote) · Onde: branch financeiro-24-1 · Atualizado: 01/01/2027

## Objetivo
Trazer para a main o que o ramo local `financeiro-21-12` tinha e ainda faltava: trocar o plano comercial sem encerrar a
contratação e fechar o "Recebido por plano" com o "Recebido".

Antes de mexer: muda o painel (linha sem plano) e a contratação (plano e periodicidade passam a ser editáveis pela rota de
troca). Não muda cobrança paga, vencida ou com desconto, nem a conta do líquido, do extrato e do saldo. Pode quebrar a
geração mensal (buraco ou período em dobro ao mudar a periodicidade), a vigência e quem lia `planoId` sempre preenchido.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| T1 | Líquido | Fica o da main (M1 de [financeiro-movimentacoes.md](financeiro-movimentacoes.md)): a baixa manual não vira taxa zero. O ramo contava como taxa zero | **A confirmar** |
| T2 | Totais do filtro | Já existem no extrato das Movimentações; os do ramo (`/financeiro/lancamentos`) não foram portados | Execução |
| T3 | Troca de plano | Só recorrente ativa, fora da Kiwify automática e do contrato fechado; refaz só as mensalidades abertas que não venceram; com desconto, não muda | Ramo `financeiro-21-12` |
| T4 | Prévia | `POST .../trocar-plano/previa` roda a troca e desfaz a transação: mesmas recusas e mesmo resultado, sem gravar | Execução |
| T5 | Cobrança do Overtraining Pay já criada | É refeita como no "Alterar" da contratação (a antiga vai para a fila de cancelamento); o ramo a deixava como estava | Execução, **a confirmar** |
| T6 | Tempo mínimo | Não é recalculado; fica o da contratação e só em plano mensal (mensal → trimestral → mensal volta sem mínimo; dá para repor no "Alterar") | Ramo `financeiro-21-12`, **a confirmar** |
| T7 | Periodicidade nova | Cada vaga da grade nova até a maior competência é cobrada (refeita, criada ou reaberta, se foi uma troca que a cancelou): o ramo só cancelava e deixava mês de graça ao trocar e voltar | Execução |
| T8 | "Alterar" depois da troca | Só muda o valor das abertas que tinham o valor antigo da contratação; nas outras, só o vencimento | Revisão de dinheiro |
| T9 | Cobrança anterior à âncora | Cobre até a âncora, não pela periodicidade nova | Revisão de dinheiro |
| T10 | Mês (ou período) cancelado à mão na grade nova | Sem cobrança a refazer, continua perdoado: a grade nova começa depois dele (num plano anual cancelado à mão, é o ano inteiro). Havendo cobrança a refazer, só a competência cancelada é pulada | Revisão de dinheiro, **a confirmar** o caso anual |
| T11 | Estornada na data em que a grade nova começaria | A grade começa no dia seguinte (a data é única no banco; estornada não cobre período) | Revisão de dinheiro |

## Passos
- [x] 1. API: linha "Avulsas e acordos" no painel — commit/run: sem commit
- [x] 2. API: troca de plano e prévia — commit/run: sem commit
- [x] 3. App: tipos, rotas e `dominio/trocaDePlano.ts` — commit/run: sem commit
- [x] 4. Telas: trocar plano (antes e depois, confirmar) e total sob "Por plano" — commit/run: sem commit (e2e `financeiro-trocar-plano.spec.ts`)

## Fora do escopo
- Fases F4 a F10 de [financeiro-em-fases.md](financeiro-em-fases.md) e do plano do ramo.

## O que ficou para trás
- Mensalidade cancelada à mão continua ocupando a competência, também na grade nova (regra já existente do projeto).
- "Recebido por plano" e o filtro de cobranças por plano usam o plano **atual** da contratação: depois da troca, o que já foi
  pago passa para a linha do plano novo (o total não muda). Guardar o plano na cobrança pede coluna e migration.
- Se a última cobrança coberta for estornada depois da troca e sobrar uma mais antiga, ela é lida como cobrindo até a âncora.
- Aberta antiga mantida numa pausa e retomada fica fora da grade: trocar para outro plano da mesma periodicidade recomeça a
  grade nela e, com um período à frente já pago, responde 409 `CONTRATACAO_COM_COBRANCA_ADIANTADA`.
- O mesmo 409 vale para "mantida no ciclo em curso, período seguinte já pago, outra troca `IMEDIATO`" na mesma periodicidade;
  `PROXIMO_CICLO` continua funcionando. A mensagem fala em "mudar a periodicidade": a tela precisa saber.
- O "Alterar" reconhece a mantida pelo valor: se ela tiver o mesmo preço da contratação, é reajustada junto.
