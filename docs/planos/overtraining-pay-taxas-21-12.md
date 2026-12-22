# Overtraining Pay — prazos e taxas claros para o treinador

Situação: Em andamento (T1 na main da Central, T2 e T3 feitos neste worktree sem commit; T4 e T5 feitos no worktree `taxas-tela-21-12`, sem commit) · Onde: main (app) e Central (`central-api-back`) · Atualizado: 21/12/2026, conferido na `origin/main` do app (20/12, `7d2f40c8b`) e da Central (15/12, `38470d4`)

## Objetivo

Mostrar ao treinador, antes e depois de ativar o Overtraining Pay, quanto cada forma de pagamento custa e quando o dinheiro cai, com simulação ("o aluno paga R$ 100,00, você recebe R$ X"). Referência: a tela "Prazos e taxas" de um concorrente, enviada em 21/12. **Os valores do concorrente não entram**: a tabela é a do Asaas.

## O que já existe

**No app (main):**
- Overtraining Pay na main desde 27/11 (V110), chave `TREINOS_PAGAMENTOS_ASAAS_HABILITADO` desligada por padrão. Parcelas e juros foram removidos do app em 27/11 (cartão pela página do Asaas).
- A ativação já tem trilha de 4 passos (titular, conta de repasse, documentos, cobrança de teste: `HomologacaoOvertrainingPay.tsx`, `AbaRecebimentoOnline.tsx`). **Não precisa de assistente novo.**
- Split por consultoria já aplicado (`CalculadorDeSplitAsaas`; modos `ISENTO`, `ABATER_MENSALIDADE`, `TAXA_PLATAFORMA` vindos dos direitos da Central; sem modo vale `ISENTO`).
- Não há tela de taxas: só `VisaoGeral.tsx` diz que o líquido fica "indisponível".

**Na Central (main, 14/12 — descoberta de hoje):**
- Já existe a tabela `taxa_asaas` (V015), uma linha por taxa (Pix, boleto, débito, crédito 1x / 2 a 6 / 7 a 12, notificação, Pix de saída com 30 grátis, TED, antecipação), com valor fixo e percentual **editáveis no painel** (`GET/PUT /taxas-asaas`, auditoria `TAXA_ASAAS_ALTERADA`) e nascida com a página de preços do Asaas para CNPJ. Também existe a simulação `GET /taxas-asaas/simulacao` e a conta `AcrescimoDoParcelamento`, usadas para o anual parcelado do próprio treinador.
- Falta nela: o **prazo** de cada forma (em quantos dias cai) e um caminho para o app ler a tabela (o contrato de integração v1 não tem rota de taxas).

## Split

Fato observado no sandbox em 07/12: o percentual do split incide sobre o valor **líquido** (R$ 5,00 → líquido 4,01 → 35% = 1,40), não sobre o cheio. A simulação usa a mesma regra do `CalculadorDeSplitAsaas` e nunca recalcula por conta própria. `ISENTO` mostra só a taxa do Asaas; `TAXA_PLATAFORMA` soma a retenção como linha própria; `ABATER_MENSALIDADE` mostra uma nota, porque o desconto depende da fatura do mês. A confirmação de que o combinado com o sócio é sobre o líquido continua pendente do Gustavo (`overtraining-pay-asaas/ligacao-passo-a-passo.md`, item 4).

## Decisões

| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Origem dos valores | **A tabela `taxa_asaas` da Central é a fonte única.** O app a lê pela integração; nada de lista nova no `application.yml` do app. O Gustavo ajusta no painel da Central quando o contrato com o Asaas mudar | Decidido pelo que já existe na main da Central |
| 2 | Prazo | Nova coluna `prazo_dias` (e texto curto) na mesma tabela, editável no mesmo painel; o Gustavo informa os prazos depois | Proposta |
| 3 | Onde aparece | Folha "Prazos e taxas" aberta de Financeiro › Recebimento online e do passo 1 da trilha de ativação | Proposta |
| 4 | O aluno vê taxa? | Não. O aluno vê só o valor que paga | Proposta |
| 5 | Texto | Linguagem simples sobre como o Asaas funciona: quem recebe, em quantos dias, quando pode sacar | Proposta |
| 6 | Formas mostradas | Pix, boleto, cartão (1x e as faixas que a cobrança aceitar) e transferência (Pix de saída e TED); notificação e antecipação ficam fora da folha | Proposta |

## Passos

- [x] T1. Central: coluna `prazo_dias` em `taxa_asaas` (migration compatível com o blue-green), campo na tela de taxas do painel e rota HMAC de leitura (seção nova do contrato de integração v1, app → Central, só leitura, sem dado de cliente; contrato 6.9) — commit/run: `f89586947` na main da Central; run: já publicado (back da Central no ar)
- [x] T2. App, API: cliente da rota nova, com cache curto e falha graciosa ("—" quando a Central não responde), e rota `GET /financeiro/overtraining-pay/taxas` para `FINANCEIRO_LER`; guardas escolhidas lendo `OvertrainingPayController` (a folha deve abrir antes de ativar: só `@ExigePagamentos`, sem `@ExigeAsaas`) — feito no worktree `taxas-app-21-12` (`TaxasAsaasService`, `TaxasOvertrainingPayController` novo no pacote `financeiro`, `OvertrainingPayController` intacto; `TaxasOvertrainingPayIntegrationTest`, `TaxasAsaasServiceTest`); commit: pendente da coordenadora; run da CI: pendente
- [x] T3. Regra pura em `dominio/` que simula "aluno paga → você recebe" por forma, com teste, reutilizando a conta do split — feito: `app/src/dominio/simulacaoDeTaxasAsaas.ts` + teste (espelha o `CalculadorDeSplitAsaas`, com os mesmos casos); commit: pendente da coordenadora; run da CI: pendente
- [x] T4. Folha "Prazos e taxas" no padrão de acordeão da referência (Cartão, Pix, Boleto, Transferência), com a simulação — feito: `treinador/financeiro/FolhaPrazosETaxas.tsx` (o cartão mostra só o crédito à vista, decisão 6: a cobrança do app não tem parcelas), aberta por "Ver prazos e taxas" no cartão de homologação, que fica em Financeiro › Recebimento e em Configurações; e2e `prazos-e-taxas.spec.ts`; commit: pendente
- [x] T5. Texto explicativo do Asaas na ativação (passo 1) — feito: `treinador/financeiro/ComoFuncionaOAsaas.tsx` (quem recebe, quando cai, quando pode sacar; some com a conta ativa e fica só o botão); commit: pendente

T1 é do repositório da Central: ler `AGENTS.md` dela e `docs/integracao-central.md` antes, mapear os dois lados e levar a mudança de HMAC e contrato à revisão (regra "Integração com a Central"). Ordem de entrega: a Central sobe primeiro (migration e rota), depois o app. T1 e T2 com o `executor`; T3 também; T4 com o `executor-front`; T5 é texto. Revisão de segurança do dinheiro já prevista na onda 6 do plano de 24/11.

**Aceite.** Com as taxas da Central, R$ 100,00 por Pix mostra o líquido pela taxa dela (hoje R$ 1,99 fixos); com a Central fora do ar a folha mostra "—" e avisa que as taxas não puderam ser lidas; mudar a taxa no painel da Central muda a folha sem novo deploy do app. Nenhum valor de taxa no código do app.

## Contrato da rota do app (T2)

`GET /financeiro/overtraining-pay/taxas`, `FINANCEIRO_LER`, `no-store`: `{disponivel, aviso, atualizadoEm, taxas[{codigo, descricao, valorFixoCentavos, percentualMilesimos, unidade, franquiaMensal, prazoDias}], split{modo, percentualBps}}`. Central fora do ar = 200 com `disponivel=false`, `taxas=[]` e o aviso fixo (o app mostra "—"). O `split` é o da consultoria (`direitos_locais`; sem linha, `ISENTO` e 0).

**Divergência a decidir (Gustavo):** a seção "Split" acima diz que o percentual incide sobre o líquido (observação do sandbox em 07/12), mas o `CalculadorDeSplitAsaas` de hoje calcula sobre o valor cheio e manda valor fixo em centavos ao Asaas. T3 espelha o código (cheio). Se o combinado com o sócio for sobre o líquido, a regra muda no Java primeiro e depois no espelho (`dominio/simulacaoDeTaxasAsaas.ts`).

## Fora do escopo

- Calcular imposto, comparar com outros provedores, mostrar taxa ao aluno, ligar o parcelado (a Central ainda valida no sandbox).

## O que ficou para trás

- A frase "quando for abrir subconta no Asaas" (item 5 da lista) segue sem fim; ficou como lembrete do Gustavo.
- Prazos de cada forma: dado do Gustavo (decisão 2).
- Repasse Pix diário automático: a opção é gravada na subconta (`repasse_automatico`), mas em 21/12 nada na API lê o campo para transferir. Por isso o texto do passo 1 não promete repasse automático. Conferir antes de ligar o Overtraining Pay.
- Ajuda (`ajuda/conteudo.ts`): ainda não fala da folha; entra com os PDFs dos guias (`scripts/guias/gerar.mjs`).
