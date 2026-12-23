# Inadimplência: o que faltava (levantamento de 30/11)

Situação: Em andamento (onda final implementada e verificada com testes dirigidos; falta o commit e a suíte completa na CI do PR; marcar Concluída depois dela) · Onde: ondas 1 e 2 na `main` (aeb46756 API, c5ae2d94 app); onda final na worktree `inadimplencia-final`, branch `feat/inadimplencia-onda-final` (base `07479250`, migrations até V140) · Atualizado: 07/12/2026

## Objetivo
O treinador descobre sozinho quando um aluno atrasa (Início, selo na lista, push), vê os inadimplentes agrupados por aluno com a ação de cobrar na linha, e resolve um atraso simples (mudar vencimento, dar desconto) sem montar acordo. A consultoria pode, se quiser, pausar o acesso automaticamente depois de N dias de atraso (desligado por padrão).

Fonte: levantamento de 30/11/2026 (conversa com o Gustavo; base `07ec9d43`/`354eceb5`). Invalida-se se a regra "vencida não bloqueia" (`CobrancaVencidaNaoBloqueiaOAlunoIntegrationTest`) mudar antes do merge.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Vencida = cobrança `ABERTA` com vencimento antes de hoje (Brasília), sem recorte de período; Início e Financeiro usam o mesmo cálculo. O número do período do painel passa a se chamar "Venceu neste período" | decidido | Gustavo, 30/11 |
| D2 | Pausa automática por atraso é OPÇÃO da consultoria, desligada por padrão; dias de 3 a 60 (padrão 10); aviso prévio 3 dias antes (e-mail + pendência no app); exceção por aluno; reativação ao pagar (já existe); push ao treinador quando pausa. Desligada, nada muda | decidido | Gustavo, 30/11 |
| D3 | Regra de atenção "Pagamento atrasado" (N padrão 3, desligada por padrão) e push `COBRANCA_ATRASADA` sem valor no texto, uma vez por cobrança por marco | decidido | Gustavo, 30/11 |
| D4 | Mudar vencimento e dar desconto: `FINANCEIRO_ALTERAR`, com auditoria e motivo opcional; indisponíveis para mensalidade da Kiwify, com o motivo escrito | decidido | Gustavo, 30/11 |
| D5 | Fora desta frente: relatório por faixas de atraso e taxa por aluno; lembrete de WhatsApp automático (depende da Meta) | decidido | Gustavo, 30/11 |
| D7 | A frente de notas no treino e agenda (V199/V200, push com `referencia`) entra na `main` ANTES desta; o push `COBRANCA_ATRASADA`, o push ao treinador na pausa e a regra no ecrã de Regras de atenção ficam por último, em cima dela | decidido | Gustavo, 30/11 |
| D8 | O aviso de atraso (N dias, desligado por padrão) fica em Financeiro › Lembretes, no cartão "Atraso" ao lado da pausa automática; pode ser movido para Regras de atenção depois da outra frente | decidido | Gustavo, 30/11 |
| D6 | Migrations com número provisório alto, renumeradas no merge com a `main` | decidido | Gustavo, 26/11 ([[migration-numero-provisorio]]) |

## Contrato compartilhado (fixado em 30/11; todas as unidades seguem; mudança só pela sessão principal)

Fuso: Brasília. Vencida = `ABERTA` com vencimento < hoje. Dinheiro em centavos. Texto de interface em português, sem `alert()`. Nunca valor em push, log ou auditoria (resumo fixo).

**Migration `V124__inadimplencia.sql`** (a frente de notas no treino e agenda entrou antes com V122 e V123; esta foi a V122 até o rebase de 30/11):
- `lembrete_configuracao`: `atraso_aviso_ligado boolean NOT NULL DEFAULT false`, `atraso_aviso_dias smallint NOT NULL DEFAULT 3 CHECK (1..60)`, `pausa_automatica_ligada boolean NOT NULL DEFAULT false`, `pausa_automatica_dias smallint NOT NULL DEFAULT 10 CHECK (3..60)`.
- `aluno`: `pausa_automatica_nunca boolean NOT NULL DEFAULT false` (só leitura na JPA; update dirigido no `AlunoRepository`, como `acesso_desativado_*`).
- `cobranca_aluno`: `valor_original_centavos bigint NULL CHECK (> 0)`, `vencimento_original date NULL` (preenchidos na primeira mudança).
- `aviso_de_atraso` (registro permanente "uma vez por cobrança por marco"): `id uuid PK`, `consultoria_id`, `cobranca_id`, `aluno_id`, `marco varchar(24)` (`PAUSA_AVISO_PREVIO`, que vence e é refeito, e `PAUSA_APLICADA`; depois `ATRASO_N`, `ULTIMO_LEMBRETE` na onda de push), `criado_em timestamptz`; `UNIQUE (consultoria_id, cobranca_id, marco)`; FKs compostas com `ON DELETE CASCADE`.

**Configuração** `GET/PUT /financeiro/lembretes` ganha `atrasoAvisoLigado`, `atrasoAvisoDias` (1 a 60), `pausaAutomaticaLigada`, `pausaAutomaticaDias` (3 a 60); 422 com `fieldErrors` por campo fora da faixa. Sem linha de configuração = tudo desligado.

**Compatibilidade com o app instalado (decisão do Gustavo, 30/11):** `cartoes.emAtraso` (= `venceuNoPeriodo`), `GET /financeiro/inadimplentes` no formato antigo por cobrança e `GET /financeiro/alunos-em-atraso` seguem, `@Deprecated`; o formato novo está em `/financeiro/inadimplentes/por-aluno`; os 4 campos novos do PUT de lembretes são opcionais (ausente mantém o gravado). Teste `ClienteAntigoDoAppIntegrationTest`. Sair quando não houver APK antigo.

**Painel** `GET /financeiro/painel`: entram `cartoes.vencidas {valorCentavos, cobrancas}` (sem recorte de período, mesma conta de `/inadimplentes`) e `cartoes.venceuNoPeriodo {valorCentavos, cobrancas}` (o recorte do período). O app chama o segundo de "Venceu neste período".

**Inadimplentes por aluno** `GET /financeiro/inadimplentes/por-aluno?meus=&pagina=&ordem=DIAS|VALOR` (padrão `DIAS`, 50 por página) → `{itens:[{alunoId, alunoNome, totalCentavos, cobrancasEmAberto, maiorAtrasoDias, cobrancaMaisAntigaId, ultimoLembreteEm|null}], total (alunos), cobrancas (total de cobranças vencidas), valorTotalCentavos, pagina}`. Convive com o formato antigo por cobrança, que fica em `/financeiro/inadimplentes` (deprecado).

**Lista de alunos** `GET /alunos`: novo `emAtraso=true` (só alunos com cobrança vencida) e `ordem=ATRASO` (mais dias primeiro, depois nome); cada item ganha `diasDeAtraso` (maior atraso; `null` sem `FINANCEIRO_LER` ou sem atraso). Sem `FINANCEIRO_LER`, `emAtraso` e `ordem=ATRASO` dão 403 `PERMISSAO_NEGADA`.

**Pendências de cobrança** `GET /financeiro/pendencias-de-cobranca?meus=` (`FINANCEIRO_LER` + `ALUNO_LER`) → `{itens:[{tipo:"ATRASO"|"SEM_PAGAMENTO_APOS_LEMBRETE", alunoId, alunoNome, cobrancaId, diasDeAtraso, ultimoLembreteEm|null}], total}`, até 50, mais atrasados primeiro, um item por aluno (o `SEM_PAGAMENTO_APOS_LEMBRETE` vence o `ATRASO`). `ATRASO` só com `atrasoAvisoLigado` e `diasDeAtraso >= atrasoAvisoDias`. `SEM_PAGAMENTO_APOS_LEMBRETE`: cobrança vencida cujo último lembrete e-mail foi `ENVIADO` do tipo `DEPOIS` (o último da régua); some ao pagar, cancelar ou renegociar. Calculada na leitura, sem tabela.

**Ajustes de cobrança** (`FINANCEIRO_ALTERAR`, só cobrança `ABERTA`, `versao` obrigatória, auditoria com resumo fixo e motivo opcional até 300 que nunca vai a log nem ao aluno):
- `CobrancaResponse` ganha `valorOriginalCentavos|null`, `vencimentoOriginal|null` e `ajuste {permitido, motivo|null, descontoPermitido, descontoMotivo|null}` (por ação; `motivo` escreve por que não: mensalidade cobrada pela Kiwify, pagamento em andamento no Overtraining Pay, não aberta; o desconto também recusa parcela de contrato fechado e de acordo).
- `POST /cobrancas/{id}/vencimento {vencimento, motivo?, versao}` → `CobrancaResponse`; 422 `AJUSTE_INVALIDO` se a data for anterior a hoje, igual à atual ou além de 1 ano; recalcula a fila `lembrete_cobranca` (apaga os PENDENTES e deixa a rotina regerar pela data nova) e zera o link de pagamento da cobrança.
- `POST /cobrancas/{id}/desconto/previa {valorCentavos?|percentual?}` → `{valorAtualCentavos, descontoCentavos, valorFinalCentavos}` (exatamente um dos dois campos; `percentual` de 0,01 a 100 com 2 casas); só leitura.
- `POST /cobrancas/{id}/desconto {valorCentavos?|percentual?, motivo?, versao}` → `CobrancaResponse`; valor final de pelo menos 1 centavo (senão 422 `AJUSTE_INVALIDO`); guarda `valorOriginalCentavos` na primeira vez; zera o link. Ações de auditoria `COBRANCA_VENCIMENTO_ALTERADO` e `COBRANCA_DESCONTO_DADO`.
- 409 `AJUSTE_INDISPONIVEL` (com a mensagem do `ajuste.motivo`) se a cobrança não puder ser ajustada.

**Pausa automática** (opção da consultoria, desligada por padrão; `pagamentos/`): rotina diária (9h de Brasília) por consultoria com `pausaAutomaticaLigada`. Para cada aluno ativo, com acesso, sem pausa, com `pausa_automatica_nunca = false` e com cobrança vencida há `pausaAutomaticaDias` ou mais (a mais antiga): pausa pelo mesmo caminho da pausa manual (motivo `ATRASO`, auditoria `registrarDoSistema` com ação `ALUNO_ACESSO_PAUSADO_AUTOMATICAMENTE`). Aviso prévio 3 dias antes (quando faltam `<= 3` dias para a pausa): e-mail ao aluno (ou ao responsável financeiro, como os lembretes) e pendência no app, uma vez por cobrança (`aviso_de_atraso`, `PAUSA_AVISO_PREVIO`). `GET /aluno/financeiro` ganha `avisoDePausa {pausaEm (data), diasRestantes, valorCentavos}|null`. Reativação ao pagar já existe. `PUT /alunos/{id}/pausa-automatica {nunca}` (`FINANCEIRO_ALTERAR`; 200 `AlunoDetalhe` com `pausaAutomaticaNunca`; auditoria `ALUNO_PAUSA_AUTOMATICA_ALTERADA`). Com a opção desligada, nada muda (`CobrancaVencidaNaoBloqueiaOAlunoIntegrationTest` segue valendo). A regra do `AGENTS.md` ("atraso nunca bloqueia") ganha a exceção opcional no mesmo lote.

**Contato do aluno**: `GET /eu` (aluno) ganha `emailDaConsultoria|null` (e-mail de contato da consultoria, o de `email_responder_para`) ao lado de `whatsappDaConsultoria`.

## Passos e unidades
Cada unidade trabalha num worktree próprio (`../consultoria-app-w/<id>`), com lista exclusiva de arquivos; a sessão principal integra por patch.

Base (sessão principal): V124 (era V122 antes do rebase), campos das entidades (`ConfiguracaoDeLembretes`, `Aluno`, `CobrancaAluno`), contagens dos testes de migration.

Backend (depois da base): T-002 vencidas único + inadimplentes por aluno + painel; T-003 pendências de cobrança; T-004 lista de alunos (`emAtraso`, `ordem=ATRASO`, `diasDeAtraso`); T-005 mudar vencimento e dar desconto; T-006 configuração (atraso e pausa), pausa automática, aviso prévio, exceção por aluno; T-007 `emailDaConsultoria` no `/eu`.

App (em paralelo, pelo contrato): F-A aba Cobranças (chips e atalhos, "Avulsa", painel renomeado); F-B Visão geral com inadimplentes por aluno; F-C Início (pendências, cartão Vencidas); F-D aluno (acesso pausado com contato, aviso prévio); F-E configuração (Lembretes) e ficha ("Nunca pausar"); F-F lista de alunos (filtro e ordenação); F-G mudar vencimento e dar desconto.

Push e regra de atenção (onda final, depois que a frente de notas no treino e agenda entrar): `COBRANCA_ATRASADA`, push ao treinador na pausa, regra no ecrã de regras de atenção. Ver "Fora do escopo".

- [x] A. Número único de vencidas (Início x painel) — commit/run: aeb46756 (API), c5ae2d94 (app)
- [x] B. Acesso pausado: "Falar com meu treinador" — commit/run: aeb46756 (API), c5ae2d94 (app)
- [x] C. Aba Cobranças: chips e atalhos, "Avulsa" — commit/run: c5ae2d94 (app), aeb46756 (API)
- [x] 1. Aviso ao treinador (pendência no Início + selo) — commit/run: aeb46756 (API), c5ae2d94 (app); o push está na onda final, abaixo
- [x] 2. Inadimplentes por aluno + filtro/ordenação "Em atraso" no servidor — commit/run: aeb46756 (API), c5ae2d94 (app)
- [x] 3. Pendência depois do último lembrete — commit/run: aeb46756 (API), c5ae2d94 (app); o push está na onda final, abaixo
- [x] 5. Mudar vencimento e dar desconto — commit/run: aeb46756 (API), c5ae2d94 (app)
- [x] 4. Pausa automática por atraso — commit/run: aeb46756 (API), c5ae2d94 (app); o push ao treinador está na onda final, abaixo

Onda final (07/12/2026, worktree `inadimplencia-final`):
- [x] F1. `ContratacaoService.reajustar` não desfaz o desconto: a cobrança com `valorOriginalCentavos` guarda o valor e o original; a data segue a regra de antes (`CobrancaAluno.reajustar`; teste `AjusteDeCobrancaIntegrationTest.reajustarDaContratacaoNaoDesfazODescontoEDeixaAVencidaEmpurrada`) — commit: 0c130723
- [x] F2. Destino do e-mail do aviso prévio da pausa = `PreparoDoLembrete.destino` (uma regra só; teste `PausaAutomaticaIntegrationTest.semEmailNoCadastroOAvisoVaiAoDeLoginComoOLembrete`) — commit: 0c130723
- [x] F3. Push `COBRANCA_ATRASADA` ao treinador, da regra "Pagamento atrasado" (decisões do Gustavo, 07/12): rotina diária própria `pagamentos/AvisoDeCobrancaAtrasada` (9h30, `TREINOS_PAGAMENTOS_AVISO_DE_ATRASO_AGENDADA`, desligada nos testes), um push por cobrança e marco (`ATRASO_N` ao chegar aos N dias da regra ou da exceção do aluno; `ULTIMO_LEMBRETE` com o lembrete DEPOIS enviado e a cobrança aberta), marco gravado em `aviso_de_atraso` na mesma transação da fila e só quando alguém recebe, `referencia` por cobrança e marco; fora: Kiwify, saída e renegociada; vai a quem vê o financeiro do aluno (o responsável com `FINANCEIRO_LER`, senão os administradores; preferência `usuario.push_atencao`); corpo com o primeiro nome e os dias, sem valor; toque abre Financeiro › Cobranças vencidas. Teste `PagamentoAtrasadoPushIntegrationTest` — commit: a5268c17
- [x] F4. Push `ACESSO_PAUSADO` quando a pausa automática pausa o aluno, na mesma transação (`PushService.enfileirarAcessoPausado`): mesmo destinatário e preferência do F3, corpo "O acesso de Ana foi pausado por atraso no pagamento.", toque abre Alunos com cobrança vencida. Teste `PagamentoAtrasadoPushIntegrationTest.pausaAutomaticaAvisaQuemVeOFinanceiroComOPrimeiroNome` — commit: a5268c17
- [x] F5. Regra "Pagamento atrasado" (`PAGAMENTO_ATRASADO`) nas Regras de atenção: nasce desligada, ao ligar vem com 3 dias (1 a 60), exceção por aluno como as outras; fora da avaliação da atualização. V141 (`push_envio.tipo` com `COBRANCA_ATRASADA` e `ACESSO_PAUSADO`; `regra_de_atencao.tipo` `varchar(24)` e os CHECKs de tipo e de limite refeitos; faixa 0 a 60 do limite na regra e na exceção). O cartão Atraso de Financeiro › Lembretes continua à parte, sem ligação com a regra (volta ao Gustavo depois). App: `dominio/regrasDeAtencao.ts`, toque do push em `treinador/push/pushDoTreinador.ts`, Ajuda — commit: a5268c17

## Fora do escopo
- Relatório de inadimplência por faixas de atraso e taxa por aluno; lembrete de WhatsApp automático (D5).
- [x] 23/12: a regra "Pagamento atrasado" e o cartão Atraso de Financeiro › Lembretes são a mesma opção (D8; decisão do Gustavo): a fonte é a `regra_de_atencao`, o Início usa a exceção do aluno e ligar o cartão também manda o push. Quem só tinha o cartão ligado precisa ligar de novo (sem migração de dado).

## O que ficou para trás
- ~~Push, push na pausa e regra de atenção (D7).~~ Feitos na onda final (F3 a F5). Fica: o marco do push só é gravado quando alguém o recebe (sem token ou com a preferência desligada, a próxima rodada tenta de novo; quem passa a receber depois recebe também os atrasos antigos ainda abertos); a Kiwify e a saída ficam fora pela regra do código (`CobrancaAutomatica`, `Tipo.SAIDA`), testadas só pela renegociada no teste de integração.
- ~~`ContratacaoService.reajustar` pode sobrescrever o valor de uma cobrança ajustada (desconto dado) ao reajustar o plano.~~ Resolvido na onda final (F1). Fica: com o plano reduzido abaixo do valor descontado, a cobrança mantém o valor descontado (maior); usar o menor dos dois seria decisão do Gustavo.
- Cobrança do Asaas/Kiwify não aceita ajuste (409 `AJUSTE_INDISPONIVEL`); pagamento em andamento no Overtraining Pay também bloqueia.
- O e-mail de aviso prévio da pausa tem uma tentativa só e sai mesmo para o aluno que desligou os lembretes (é aviso de acesso, não lembrete) e leva o valor em R$.
- ~~A lógica de destino do e-mail do aviso prévio repete a de `PreparoDoLembrete.destino`; unificar quando mexer num dos dois.~~ Resolvido na onda final (F2).
- O motivo do ajuste fica em `cobranca_aluno.motivo` (mesma coluna do cancelamento e da renegociação, que já entra na exportação LGPD do próprio aluno); nunca vai a log, provedor ou tela do aluno.
- Migration renumerada de V122 para V124 no rebase de 30/11 (o lote do treino ficou com V122 e V123; contagem 123 nos testes de migration).
- Onda final: V141 `inadimplencia_push_e_regra` (contagem 134 nos testes de migration); se outra frente entrar antes na `main` com V141, renumerar no merge.
- Compatibilidade com o app instalado resolvida na API (rotas e campos deprecados acima); a ordem de publicação não importa, mas remover os deprecados só sem APK antigo.
- `PagamentosDoAluno.reativarSeQuitou` ignora a vencida da Kiwify (ordem O3 do orquestrador, 30/11; teste em `PausaAutomaticaSemKiwifyIntegrationTest`): quem foi pausado e pagou a outra cobrança volta, mesmo com a Kiwify vencida aberta. Efeito colateral: a pausa MANUAL "até quitar" de um aluno cuja única vencida é da Kiwify também sai ao próximo pagamento ou cancelamento de qualquer cobrança dele.
- Revisão independente de 30/11 (backend): corrigidos desconto em parcela de contrato fechado ou de acordo (agora 409, só o vencimento muda), aviso prévio que vence e é refeito (`RegraDaPausaAutomatica.avisoVale`), mudar o vencimento reativa quem só estava pausado por aquela vencida, inativar usa o vencimento original da dívida. Resolvidos na sequência: botão "Dar desconto" escondido por ação e Kiwify fora da pausa automática. Fica: `CobrancaAluno.ajustada` sobrescreve o `motivo` anterior.
- Selo "Atraso de N dias" na lista de alunos aparece sempre (não depende do aviso nem do N configurado).
