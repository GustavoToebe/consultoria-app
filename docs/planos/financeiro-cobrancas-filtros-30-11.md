# Financeiro › Cobranças: filtro de situação e visão de inadimplência (30/11)

Situação: Em andamento · Onde: `main` (sem commit; árvore de trabalho de 30/11) · Atualizado: 30/11/2026

## Objetivo
"Situação: Ativas" mostrava cobrança paga, e para quem usa "ativa" é "falta pagar". A situação vira chips com as situações
reais, com atalhos acima da lista (A receber, o padrão; Inadimplentes; Pagas; Todas), um cartão de alunos inadimplentes e o
lembrete pelo WhatsApp em lote, um por vez. A Competência sem mês diz "Avulsa" ou "Contrato" no lugar do "—"; a parcela de acordo fica com "—" (decisão do Gustavo, 30/11: só o selo "Acordo" diz que é acordo).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| C1 | Situações do painel | Chips de seleção múltipla, na ordem do pedido e no plural dos filtros do app (o mesmo "Pagas" do atalho): A vencer, Vencidas, Pagas, Canceladas, Estornadas, Renegociadas, Contestadas (`SITUACOES_DO_FILTRO` em `dominio/filtrosDoFinanceiro.ts`). O chip da página diz as situações por extenso ("Situação: A vencer, Vencidas"); o atalho fica marcado acima da lista. Sem "Ativas" e sem "Todas, menos canceladas" (não fez falta com os atalhos) | Gustavo (pedido); plural e o "menos canceladas" fora pelo Claude, a confirmar |
| C2 | Sem sobreposição | O chip "Em aberto" virou "A vencer" (`A_VENCER` na API: ABERTA com vencimento de hoje em diante, Brasília); "Vencidas" segue antes de hoje. `ABERTA` não mudou (inclui as vencidas); A_VENCER + VENCIDA = A_VENCER + ABERTA = ABERTA; valor desconhecido segue 400 `FILTRO_INVALIDO` (`web/FiltrosDeLista.CODIGO`). Painel: "A vencer: ainda não venceram. Vencidas: venceram antes de hoje." O cartão de totais continua "Em aberto (inclui as vencidas)". `situacao=ABERTA` de link antigo (e do Vencendo do Início) abre como A vencer + Vencidas | Gustavo (30/11) |
| C3 | Atalhos | Escolha única, lida das situações (conjunto exato), sem chave no endereço: A receber = A_VENCER + VENCIDA; Inadimplentes = VENCIDA; Pagas = PAGA; Todas = nenhuma. Outra combinação do painel deixa nenhum marcado (`dominio/atalhosDeCobrancas.ts`) | Gustavo (pedido) |
| C4 | Padrão ao abrir | A receber + Mês de vencimento atual (o mês do padrão de 19/11 fica); a persistência é a de antes (`filtro=nenhum`) | Claude (leitura literal), a confirmar |
| C5 | Inadimplentes e o mês | Escolher Inadimplentes tira o Mês de vencimento (senão a vencida de um mês anterior sumiria da lista, da ordem e da contagem) e os "próximos 7 dias" do Vencendo do Início (de hoje em diante nunca há vencida); período escolhido à mão fica; os outros atalhos mantêm os outros filtros. Vazio próprio: "Nenhuma cobrança vencida" | Claude |
| C6 | Ordem por atraso | Com só ABERTA, A_VENCER e/ou VENCIDA a API ordena por vencimento crescente em todas as páginas, e `diasDeAtraso = hoje − vencimento` | Claude, conferido em `CobrancaService.listar` e `Respostas.diasDeAtraso` |
| C7 | Cartão "Inadimplentes" | Só no atalho Inadimplentes: "N alunos" (distintos, do servidor, `totais.alunosInadimplentes`) e o valor vencido somado (`vencidoCentavos`); sem o campo da API, o cartão não aparece (nunca conta a página) | Gustavo (pedido) e coordenador |
| C8 | WhatsApp em lote | Item "Enviar lembrete pelo WhatsApp" no "Mais ações" do lote (em qualquer atalho), confirmação em painel e folha de progresso que abre UM por vez, na ordem da lista (vencimento e id, como a API); a mensagem é a de `GET /cobrancas/{id}/lembretes`; sem telefone ou sem mensagem é pulada com o motivo; nada fica registrado | Gustavo (pedido) |
| C9 | Competência sem mês | "Avulsa" (AVULSA), "—" para a parcela de acordo (RENEGOCIACAO sem contratação; só o selo "Acordo" a identifica, decisão de 30/11), "Contrato" (as duas com contratação: contrato fechado), na lista e na folha (`dominio/competenciaNaLista.ts`) | Gustavo (Avulsa) e Claude (os outros) |

## Achado da competência (item 3)
- Mensalidade e saída nunca ficam sem competência: o CHECK `ck_cobranca_contratacao_so_avulsa` (V087, refeito na V094 e na V098) só deixa `competencia` nula em AVULSA e RENEGOCIACAO.
- Nenhuma cobrança nasce da importação nem do seed demo (`importacao/` só consulta se o aluno tem cobrança; `demo/` não cria nenhuma). Elas vêm do `GeradorDeCobrancas`, da avulsa, da renegociação, do contrato fechado e da saída.
- Então a cobrança paga com "—" é avulsa, parcela de acordo ou do contrato fechado. Não é defeito de dado; o "—" vinha de `competenciaDaCobranca` (`dominio/financeiro.ts`), que agora não é usada pela tela.

## Passos
- [x] 1. Regras puras e jest: atalhos, situações, totais, fila do WhatsApp e competência — commit/run: —
- [x] 2. Tela: atalhos (`FaixaDeChips` + `ChipsDeUmaOpcao`), chips no painel, cartão Inadimplentes, fila do WhatsApp, Competência — commit/run: —
- [x] 3. API: `alunosInadimplentes` em `CobrancaAlunoRepository.TOTAIS` e o teste `InadimplentesNaListaDeCobrancasIntegrationTest` — commit/run: —
- [x] 4. Coordenador: aplicar as duas linhas fora da lista (`PagamentosDtos.Totais` e `TotaisDeCobrancas.calcular`) e rodar o `mvn verify` — commit/run: sem commit; `mvn verify` completo numa cópia da árvore de 30/11 17:20, exit=0 às 18:25 (4141 testes, 0 falhas, 4 pulados, JaCoCo ok); o verify final no snapshot confirma
- [x] 5. e2e `financeiro-cobrancas-atalhos.spec.ts` e os ajustados, com as capturas em 1920 escuro e claro (`capturas/30-11-financeiro/`) — commit/run: sem commit; as 4 specs (atalhos, filtro-padrão, filtros-do-endereço, filtros-laterais) passam (10 + 67 testes); defeito achado e corrigido: a frase "por vencimento" da lista não aparecia (`AbaCobrancas.tsx`, o `Cartao` sem título esconde a descrição); sobras em Pendências soltas
- [ ] 6. Ajuda (seção Financeiro) e `AGENTS.md` com os textos do relatório — commit/run: — (os trechos do A vencer já entraram no passo 7)
- [ ] 7. "A vencer" no lugar de "Em aberto" (C2): `A_VENCER` em `CobrancaService.listar`/`CobrancaAlunoRepository.FILTRO_DA_LISTA` (+ `soAVencer` em `filtrarCrescente`/`filtrarDecrescente`/`totais`), teste `AVencerNaListaDeCobrancasIntegrationTest`; app: chip, atalho A receber, leitura do ABERTA antigo, jest e specs do financeiro; Ajuda e `AGENTS.md`. Feito na árvore (tsc, lint e jest verdes nos arquivos da unidade); falta o coordenador aplicar `TotaisDeCobrancas.calcular` (um parâmetro, sem ele a API não compila), o mock `e2e/financeiro-falso.ts`, `painelDeFiltros.test.ts`, `filtros-do-endereco.spec.ts` e `filtros-laterais.spec.ts`, e rodar `mvn verify` e os e2e — commit/run: —

## Fora do escopo
- "Todas, menos canceladas" (C1).

## O que ficou para trás
- O cartão Vencendo do Início (`dominio/painelDoInicio.ts`) ainda manda `situacao=ABERTA&vencimento=PROXIMOS_7_DIAS`; abre como A vencer + Vencidas (mesma lista). Trocar para `A_VENCER` é opcional.
- `FILTROS_DE_SITUACAO` em `dominio/financeiro.ts` (com "Em aberto"/ABERTA) só é usado no teste; apagar junto quando alguém mexer no arquivo.
- Publicar a API antes ou junto do app: o app novo manda `A_VENCER`, que a API antiga recusa com 400.
- `competenciaDaCobranca` em `dominio/financeiro.ts` ficou sem uso na tela (o teste dela segue); apagar junto quando alguém mexer no arquivo.
