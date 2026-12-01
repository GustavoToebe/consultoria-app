# Financeiro: contratação e importação de cobranças (01/12)

Situação: Em andamento · Onde: branch `financeiro-contratacao` (saída da `main` be46ab01) · Atualizado: 01/12/2026

## Objetivo
Frente F5 do lote de 01/12. Esta seção é a parte "Importação de cobranças" (R1128-C54): o treinador importa cobranças por
planilha, cada uma ligada a um aluno que já existe (casado pelo e-mail e, sem ele, pelo CPF), com prévia do que casou e do que
não casou; nada é gravado sem confirmar. A parte da folha de contratação é de outro agente e tem a própria seção.

## Importação de cobranças

### Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| IC1 | Permissão | `FINANCEIRO_ALTERAR` (que já implica `FINANCEIRO_LER` e `ALUNO_LER`) e o financeiro ligado: desligado, 503 `FINANCEIRO_INDISPONIVEL` antes do 403. O destino só aparece na tela para quem tem `FINANCEIRO_ALTERAR`, com `pagamentosHabilitados`. `PERM_FINANCEIRO_ALTERAR` entrou no `@PreAuthorize` do `ImportacaoController` (sem isso o 403 vinha antes do service). | Gustavo (pedido) |
| IC2 | O que cada linha vira | Cobrança `AVULSA` de uma parcela, sem contratação nem competência (como a avulsa digitada), gravada por `pagamentos/CobrancasImportadas` (a importação não toca `CobrancaAluno*`, regra do `ArquiteturaTest`). | Gustavo (pedido) |
| IC3 | Idempotência (revista em 01/12 pela coordenação, opção conservadora; o Gustavo confirma) | Pelo CONTEÚDO da linha: `pedido_id` = `UUID.nameUUIDFromBytes("importacao-cobrancas:" + alunoId + ":" + valorCentavos + ":" + vencimento + ":" + k)`, k = posição da linha entre as iguais (mesmo aluno, valor e vencimento) do mesmo arquivo; descrição, situação e número da linha ficam fora. Reenviar a planilha corrigida (outros bytes, outra aba, outro mapeamento) não repete as já gravadas, nem a baixa das pagas; duas linhas iguais no mesmo arquivo são duas cobranças. Efeito aceito: a mesma cobrança vinda de outro arquivo aparece como "já importada". Parcela 1 (CHECK da V090); o índice `ux_cobranca_avulsa_pedido` é a rede; a confirmação trava a consultoria. (A primeira versão usava o hash da prévia + a linha e duplicava ao reenviar o arquivo corrigido.) | coordenação (revisão) |
| IC4 | Colunas | `email`, `cpf` (ao menos uma), `valor`, `vencimento` (obrigatórias), `descricao`, `situacao`, `pagamento` (data), `forma`. Sugestão automática pelos títulos em `SugestaoDeColunas`. Chave fixa `email_cpf`, regra fixa `IGNORAR`. | Gustavo (pedido) |
| IC5 | Valor | Reais → centavos no servidor (`ValoresDeCelula.centavos`, sem ponto flutuante): aceita "R$ 1.234,56", "1234,56", "1234.56" e a célula numérica; no máximo duas casas; de R$ 0,01 a R$ 10.000.000,00 (`PagamentosDtos.VALOR_MAXIMO`). "R$ 1.500" é recusado como ambíguo (regra de toda a importação): use "1.500,00". | Gustavo (pedido) + regra existente |
| IC6 | Vencimento | dd/mm/aaaa, aaaa-mm-dd ou data do Excel (`ValoresDeCelula.data`), na faixa `PLANEJAMENTO` (2000 até cinco anos à frente), como a avulsa. | Gustavo (pedido) |
| IC7 | Descrição | Opcional; vazia = "Cobrança importada". **Desvio:** até 120 (`CobrancaAvulsaService.MAXIMO_DA_DESCRICAO`), não 150: a regra é reaproveitada da avulsa (a coluna tem 150 por causa do sufixo de parcela). | executor (registrado) |
| IC8 | Situação | Vazia ou "aberta" = ABERTA; "paga" = PAGA, que exige data do pagamento (2000 até hoje) e forma (dinheiro, Pix = Pix direto, transferência ou outro: `FormaDePagamento.MANUAIS`). A baixa passa por `BaixaManualDeUma` (o `BaixaDeCobranca` e a auditoria `PAGAMENTO_MANUAL_REGISTRADO`). Em ABERTA, data e forma são ignoradas. Nenhuma linha altera cobrança existente. | Gustavo (pedido) |
| IC9 | Casamento | E-mail normalizado e, sem achado por ele, CPF (`Formatos.cpf`), só entre alunos ativos e não anonimizados (índice por `findAll` com `@TenantId`, sem SQL nativo). Recusa com motivo fixo: não encontrado, inativo/anonimizado, mais de um ativo com o dado, CPF inválido e (a mais) e-mail e CPF de alunos diferentes. Nenhum motivo repete e-mail, CPF ou valor. | Gustavo (pedido) + executor (o caso "alunos diferentes") |
| IC10 | CPF e permissão | Casar pelo CPF pede `ALUNO_SENSIVEL_LER` (só lê); coluna CPF mapeada sem ela = 403, como o destino alunos faz com `ALUNO_SENSIVEL_ALTERAR`. No app, sem a permissão, o CPF não aparece na lista do mapeamento. | Gustavo (pedido) |
| IC11 | Gravação parcial | Como os outros destinos: a confirmação grava só as linhas boas; as recusadas ficam no CSV de erros. | regra existente |
| IC12 | Prévia | Três contagens: casaram (`linhas - comErro`), não casaram (`naoCasaram`, campo novo e aditivo da `Previa`; 0 nos outros destinos) e com outro erro; mais a lista de erros agrupada por motivo. | executor (contrato aditivo) |
| IC13 | Migration | Nenhuma: `importacao.destino` é `varchar(20)` sem CHECK (V031; nenhuma `ck_importacao*` cobre o destino). A V127 não foi usada. | executor |
| IC14 | Situação vazia com pagamento | Situação vazia COM data do pagamento ou forma preenchidas recusa a linha ("Informe a situação."); não adivinha se pagou. | coordenação (revisão) |
| IC15 | Valor digitado | Além da IC5: célula com formato de data, texto com unidade ("10 mil", "50 USD") e mais de duas casas em texto (mesmo "10,5000") são recusados; "1,500" (vírgula e três dígitos) é ambíguo como "1.500". A tolerância de resíduo vale só para a célula numérica. | coordenação (revisão) |
| IC16 | Prévia: lembretes e pausa | A prévia traz `abertas`, `pagas`, `abertasVencidas`, `abertasNaJanelaDeLembrete` (vencimento de hoje-32 a hoje+15) e `pausaAutomaticaLigada` (campos aditivos da `Previa`, 0 e falso nos outros destinos). O app diz quantas abertas e pagas serão criadas e, com abertas vencidas ou na janela, que podem gerar lembrete; com a pausa ligada, o aviso em âmbar diz que podem pausar o acesso. | coordenação (revisão) |
| IC17 | Trava e auditoria por aluno | `CobrancasImportadas.gravar` trava os alunos em ordem de id (`buscarParaAlterarVarios`) e reconfere ativo e não anonimizado, como a avulsa digitada; aluno que saiu entre a leitura e a trava tem as linhas recusadas ("O aluno ficou inativo ou foi anonimizado durante a importação."). Um `COBRANCAS_AVULSAS_GERADAS` por aluno cobrado (ação que já existe, resumo fixo), além do `IMPORTACAO_CONCLUIDA`. | coordenação (revisão) |
| IC18 | CPF gravado diferente | Aluno achado (pelo e-mail) com CPF gravado diferente do CPF da linha = `ALUNOS_DIFERENTES`. | coordenação (revisão) |

### Passos
- [x] 1. API: destino `cobrancas` (`ImportacaoService`, `GravadorDeCobrancas`, `ValoresDeCelula.centavos`, `SugestaoDeColunas`, `pagamentos/CobrancasImportadas`, `@PreAuthorize`) — commit/run: — (sem commit; testes dirigidos)
- [x] 2. App: destino "Cobranças" no assistente, prévia com as três contagens, resultado com o atalho ao Financeiro › Cobranças, modelos CSV e XLSX pelo `gerar-modelos.mjs` — commit/run: —
- [x] 3. Testes: `ValoresDeCelulaTest`, `ImportacaoDeCobrancasIntegrationTest`, `ImportacaoDeCobrancasDesligadaIntegrationTest`, `importacaoDeCobrancas.test.ts`, `e2e/importacao-cobrancas.spec.ts` e `e2e/capturas-importacao-cobrancas-01-12.spec.ts` (só com `CAPTURAS_PASTA`) — commit/run: — (01/12, local: mvn dirigido com 8 classes (`ValoresDeCelulaTest`, `SugestaoDeColunasTest`, `ReconhecimentoDoArquivoTest`, `GravadorDaImportacaoTest`, `ArquiteturaTest`, `ImportacaoIntegrationTest` e as duas novas) = 100 testes, 99 verdes e 1 falha no teste novo (asserção do próprio teste); depois da correção e da regra de casamento (e-mail e CPF precisam apontar a mesma pessoa) só `ImportacaoDeCobrancasIntegrationTest` foi rodada de novo, 2/2 verdes; jest 34; tsc e lint limpos; e2e 6/6 em 390 e 1280, claro e escuro, antes da última mudança só de API; capturas não rodadas)
- [x] 3b. Revisão de 01/12 (IC3 por conteúdo, IC14 a IC18) — commit/run: — (local: mvn dirigido `ValoresDeCelulaTest` 9, `GravadorDaImportacaoTest` 5, `ImportacaoDeCobrancasIntegrationTest` 4, `ImportacaoDeCobrancasDesligadaIntegrationTest` 1, `ImportacaoIntegrationTest` 44, `ArquiteturaTest` 22, `ContratoFechadoIntegrationTest` 21, todos verdes; jest 11; tsc e eslint limpos; e2e 6/6 na segunda tentativa (na primeira o servidor web caiu na exportação, 0xC0000005, antes de a spec rodar); medição: 2.000 linhas pagas de 20 alunos confirmadas em 57 s, acima dos 30 s, sem otimizar)
- [ ] 4. Integração: os campos novos da `Previa` em `PreviaDeImportacao` e `naoCasaram: number` em `PreviaDeImportacao` (`app/src/api/tipos.ts`), texto do AGENTS.md e da Ajuda (sugeridos no relatório) — responsável: sessão principal

### Fora do escopo
- Exportação e anonimização: nada novo (a cobrança importada é uma avulsa comum; o arquivo não fica guardado e o histórico guarda só destino, contagens, configuração e erros com motivo fixo).

### O que ficou para trás
- Idempotência por conteúdo (IC3): duas cobranças legítimas iguais (mesmo aluno, valor e vencimento) em arquivos diferentes viram "já importada" na segunda; para lançar, use a cobrança avulsa ou mude o vencimento.
- Cobrança ABERTA importada com vencimento passado já nasce vencida: entra nos lembretes por e-mail e, com a pausa automática ligada, conta para pausar o aluno.

## Folha de contratação (R1128-C47, C50 e C51)

Na contratação (ex.: total 2.997,00, entrada 350,00) o "Restante" aparece ao lado da Entrada, vindo do servidor, e as
parcelas dizem que são do valor restante; o Resumo vira um recibo com o Total embaixo. Escolher o plano preenche o valor.

### Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| FC1 | De onde vem o Restante | Campo aditivo `restanteCentavos` na resposta de `POST /contratacoes/previa-do-contrato` = total − entrada (sem entrada, o total), igual nos dois modos fechados e sem depender das parcelas editadas (`ContaDoContrato.restante`). O app só o mostra (`dominio/contratoFechado.textoDoRestante`: "Calculando…" / "—" / o valor da prévia em dia). | Gustavo (Q1) |
| FC2 | Entrada igual ao total | Saldo livre: aceita, restante 0. Parcelas fixas (divisão pelo servidor): já era 422; agora no campo `entrada.valorCentavos` com o texto "A entrada já é o valor total: não sobra nada para parcelar. Use Entrada + saldo livre ou um plano de parcela única." (antes caía em `valorTotalCentavos` com "precisa cobrir a entrada…"). Entrada acima do total segue 422 em `entrada.valorCentavos` nos dois modos. | Gustavo (Q2) + executor-front |
| FC3 | Responsável financeiro de menor | Não entra na folha; continua no cartão. | Gustavo (Q3) |
| FC4 | Ordem da folha | Plano + Início na mesma linha → Como cobrar → "Valor do contrato" (Total; Entrada \| Restante lado a lado também em 390; "Sem entrada") → "Pagamento da entrada" (Data da entrada, "A entrada já foi paga", "Como a entrada foi paga") → "Parcelas" ("Parcelas do valor restante" com a divisão na ajuda) ou "Saldo" → Resumo-recibo (Plano, Como cobrar, Entrada, Restante com a divisão como nota, divisória, Total em destaque, Cobranças criadas). Sem entrada, a coluna da Entrada vira "Sem entrada" (o Restante não pula). | Gustavo (Q4) + plano-front |
| FC5 | C50 ("Pix e outros somem") | Não é defeito: a forma só aparece com "A entrada já foi paga" ligado (revelação progressiva; sem forma o servidor grava "Outro"). O rótulo "Como a entrada foi paga", dentro de "Pagamento da entrada", deixa claro que a forma é só da entrada (resolve também o C49). | executor-front |
| FC6 | C51 | Escolher o plano preenche o Valor (recorrente) e o Total (fechado); trocar de plano só sobrescreve o campo vazio ou ainda igual ao do plano anterior (`valorAoTrocarDePlano`). No recorrente o rótulo vira "Valor" e o corpo igual ao plano continua mandando `null`. | Gustavo (Q5) |
| FC7 | Largura | Sem mudança: o Resumo fica ao lado a partir de 820 px de corpo (já vale em 1280); o "1366" do plano-front não bate com a regra atual e ficou como está. | executor-front |

### Passos
- [x] 1. API: `restanteCentavos` em `PreviaDoContrato` (`PagamentosDtos`), `ContaDoContrato.restante`, 422 da entrada igual ao total nas parcelas fixas; testes `ContaDoContratoTest` e `ContratoFechadoIntegrationTest` — commit/run: — (sem commit)
- [x] 2. App: `FolhaDeContratacao`, `BlocoDoContrato`, `api/financeiroContrato.ts`, regras `textoDoRestante`, `ajudaDasParcelas`, `valorAoTrocarDePlano` com jest — commit/run: —
- [x] 3. e2e: `financeiro-contrato-fechado.spec.ts` (rótulos novos e casos C47/C51 em 390 e 1280), mock da prévia em `e2e/financeiro-falso.ts` (só `previaDoContratoFalsa`), `capturas-contratacao-01-12.spec.ts` (só com `CAPTURAS_PASTA`) — commit/run: —
- [ ] 4. Integração: linha do contrato fechado no AGENTS.md (o Restante na prévia; texto sugerido no relatório) — responsável: sessão principal

### Fora do escopo
- Forma de pagamento das parcelas (C49): o aluno escolhe no link; nenhum campo novo.
- Responsável financeiro na folha (C46/Q3).
