# Interessados: evolução do mini CRM (v2)

Situação: Em andamento (Lotes 1 a 5B implementados) · Onde: branches `interessados-manual-22-12` (Lote 1), `interessados-lote2-22-12` (Lote 2) e `crm5a-23-12` (Lote 5A) · Atualizado: 23/12/2026

## Objetivo
Evoluir o mini CRM de Interessados em cinco lotes completos — sem atalhos — cobrindo captura manual de leads, velocidade no atendimento diário, controle de pipeline e leads esfriando, indicadores comerciais acionáveis e integração real com Agenda e recebimento online (link de pagamento pré-aceite com baixa automática por webhook). O atendimento segue humano (nenhuma mensagem é enviada e nenhum aluno é cadastrado sem clique explícito).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Cadastro manual (`origem_cadastro` e `criada_por`) | Fazer com migration (próximo número livre no momento do merge): adicionar `origem_cadastro` (`LINK_PUBLICO` \| `MANUAL`, default `LINK_PUBLICO`) e `criada_por` (`uuid` nullable, FK para `usuario`) em `inscricao`. Assim a tela mostra claramente quem cadastrou e os Indicadores separam conversão de link público vs. cadastro manual. | Gustavo, 21/12/2026 |
| D2 | Regra de "lead esfriando" (alerta por etapa) | Regra diferente por etapa, em vez de número único: `NOVA` sem atividade há **mais de 24 horas** → alerta *"Sem 1º contato há Xh/Xd"*; `EM_CONTATO` ou `EM_NEGOCIACAO` sem atividade há **mais de 3 dias** e sem retorno futuro pendente → alerta *"Parado há X dias"*. | Gustavo, 21/12/2026 |
| D3 | Link de pagamento na negociação (Lote 5B) | Fazer **cobrança pré-aceite real**, em lote/PR isolado (por tocar em pagamentos, webhooks e migration): gerar link InfinitePay/Asaas direto na inscrição (`EM_NEGOCIACAO` / proposta), disponibilizar variável `{link_pagamento}` nas Respostas prontas, baixa automática via webhook marcando `pagamento = PAGO_ONLINE` (com evento no histórico) e, no Aceite, criar a contratação já vinculando a 1ª parcela como paga (sem duplicar cobrança). | Gustavo, 21/12/2026 |
| D4 | Concluir retorno no topo e na folha | **1 clique conclui imediatamente**, e abre barra/atalho inline com botões rápidos **`+ Amanhã` · `+ 3 dias` · `+ 7 dias` · `Outra data`** (mais `Dispensar`) para marcar o próximo passo sem abrir a folha inteira. | Gustavo, 21/12/2026 |
| D5 | Compatibilidade com legado | Até o primeiro cliente real, nada precisa ser compatível com formatos antigos (`AGENTS.md`). Pode refatorar a `FolhaDaInscricao` em abas e expandir contratos de DTO/API diretamente. | Regra do projeto |

## Regras obrigatórias para a execução (para a IA implementadora)
Antes de editar qualquer módulo, ler:
- `AGENTS.md` (núcleo)
- `docs/regras/api-crm-e-comunidade.md` (item "CRM de interessados")
- `docs/regras/api-migrations.md` (regras de numeração e total nos testes `FlywayMigrationIntegrationTest` e `PapeisBancoIntegrationTest`)
- `docs/regras/app-agenda.md` (no Lote 5A)
- `docs/regras/api-pagamentos-e-financeiro.md` (no Lote 5B — leitura obrigatória de InfinitePay, Overtraining Pay/Asaas, webhooks, retenção e contratação)

Invariantes que **não** podem ser quebradas:
1. **Multi-tenant:** `@TenantId` em todas as entidades; toda consulta nativa filtra `consultoria_id` explicitamente; recurso de outra consultoria responde `404` uniforme.
2. **Autorização:** `@PreAuthorize` em toda rota nova; nunca confiar em `consultoriaId` ou `alunoId` vindos do cliente.
3. **LGPD:** nome, WhatsApp, e-mail, Instagram, objetivo, notas e texto de mensagem **nunca** vão para log nem para o resumo de auditoria (resumo fixo).
4. **Concorrência:** operações de escrita em lote ou pagamento pré-aceite respeitam ordem de travas (`PESSIMISTIC_WRITE` quando necessário) e `@Version` (retornando `409 CONFLITO_EDICAO`).
5. **UI:** nunca usar `alert()`, `confirm()` ou `Alert.alert`; usar `PainelConfirmacao`, `Folha`, `Abas`, `Selo` e tokens de `app/src/tema/tokens.ts`. Idioma de código, erros, UI e commits: **português**.
6. **Sem dados inventados:** ausência de métrica nos Indicadores é `null` na API e `"—"` na tela (nunca `0` inventado).
7. **Verificações por lote:** `mvn verify` em `api/` (quando tocar na API), `npm run typecheck`, `npm run lint` e `npm test` em `app/`. E2E completo nos lotes que alteram contrato da API (Lotes 1, 3, 4 e 5); specs da área no Lote 2.

---

## Passos
- [ ] 1. **Lote 1 — Cadastro manual de interessado** (migration `V200` + API `POST /inscricoes`, idempotente por `pedidoId` + `FolhaNovoInteressado` + testes) — implementado em 22/12; verificado sem commit (base `origin/main` com `V183`): typecheck, eslint e jest dos tocados; `mvn` das classes de inscrição, migration e arquitetura; e2e `interessado*` e `tela-larga-interessados*` (134 de 134, depois a spec do cadastro 6 de 6); falta commit, `mvn verify` e a e2e completa — commit/run: —
- [ ] 2. **Lote 2 — Velocidade no atendimento** (abas na `FolhaDaInscricao`, atalhos de retorno + concluir inline, `{plano}` fallback e `{valor}` nos modelos, WhatsApp rápido no Kanban/Lista) — implementado em 22/12, só `app/`; e2e em `interessados-velocidade.spec.ts` — commit/run: —
- [ ] 3. **Lote 3 — Leads esfriando, ordenação, soma no Kanban e ações em lote** (filtros `semRetorno`/`esfriando`, `ordem`, `valorPropostasPorSituacao` nas contagens, endpoints de lote + UI) — implementado em 22/12 (branch `interessados-lote3-22-12`, sem migration); o resumo ganhou `temRetornoEmDia` para o selo bater com o filtro — commit/run: —
- [ ] 4. **Lote 4 — Indicadores comerciais avançados** (tempo até 1º contato, funil das entradas, por responsável, link vs. manual, valor negociado vs. fechado) — implementado em 22/12 na branch `interessados-lote4-22-12`, sem migration; falta commit, `mvn verify` e a e2e completa — commit/run: —
- [ ] 5. **Lote 5A — Retornos de interessados na Agenda do treinador** (filtro de janela nos retornos + integração no `useCalendario` e `PainelDeAgendas`) — implementado em 23/12 na branch `crm5a-23-12` (base com o Lote 4 e a Agenda etapa 4), sem migration; classes de inscrição e arquitetura no `mvn` (85 testes), typecheck, lint, jest da área e e2e da agenda e do CRM (nova `agenda-retornos.spec.ts`); vermelhos só 2 testes do "Mural do treinador" em `tela-larga-agenda-comunidade-vitrine` (2560 e 3440 px), fora deste lote; falta commit, `mvn verify` e a e2e completa — commit/run: —
- [ ] 6. **Lote 5B — Link de pagamento pré-aceite com baixa automática via webhook** *(PR/lote isolado)* (migration, checkout pré-aceite InfinitePay/Asaas, `{link_pagamento}`, webhook atualizando inscrição e vínculo no aceite) — implementado em 22/12 na branch `interessados-lote5b-22-12`, migration provisória `V212`; falta commit, `mvn verify`, e2e completa e a revisão dedicada de segurança — commit/run: —
- [ ] 7. **Documentação final** (atualizar `docs/regras/api-crm-e-comunidade.md`, `docs/regras/api-migrations.md`, `docs/regras/app-agenda.md`, `docs/regras/api-pagamentos-e-financeiro.md` e guias se necessário) — commit/run: —

---

## Detalhamento técnico por lote

### Lote 1 — Cadastro manual de interessado ("+ Novo interessado")

**Objetivo:** Permitir cadastrar leads que chegam fora do link público (Direct do Instagram, WhatsApp direto, indicação presencial), mantendo detecção de duplicidade, histórico e separação nos indicadores.

#### 1.1 Migration (próximo número livre, ex.: `V121__inscricao_cadastro_manual.sql`)
- Adicionar em `inscricao`:
  - `origem_cadastro varchar(16) NOT NULL DEFAULT 'LINK_PUBLICO'` com `CHECK (origem_cadastro IN ('LINK_PUBLICO', 'MANUAL'))` (`ck_inscricao_origem_cadastro`).
  - `criada_por uuid` (nullable), com FK composta `(consultoria_id, criada_por)` → `usuario(consultoria_id, id)` (`ON DELETE SET NULL (criada_por)`) ou FK conforme o padrão já usado em `encerrada_por` / `pagamento_confirmado_por` (conferir na `V045__crm_interessados.sql` para seguir exatamente o mesmo padrão).
- Criar teste de migration (padrão `*MigrationTest`) e atualizar a contagem em `FlywayMigrationIntegrationTest` e `PapeisBancoIntegrationTest`.

#### 1.2 Backend (`api/src/main/java/br/com/treinos/api/inscricoes/`)
- **Enum `Crm.OrigemCadastro`:** `LINK_PUBLICO`, `MANUAL`.
- **Entidade `Inscricao`:** mapear `origemCadastro` (`updatable = false`) e `criadaPor` (`updatable = false`).
- **Rota em `InscricaoController`:**
  - `@PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR')")`
  - `@PostMapping` (`@ResponseStatus(HttpStatus.CREATED)`)
  - Recebe `@Valid CriarInscricaoManualRequest`:
    - `nome`: obrigatório, 2–120 chars (mesma normalização do envio público).
    - `whatsapp`: obrigatório, mesma validação/normalização do envio público.
    - `email`: opcional, formato de e-mail se preenchido.
    - `instagram`: opcional, normalizado por `RedesSociais` (só o usuário, sem `@`).
    - `origem`: `Crm.Origem` opcional (ex.: `INSTAGRAM`, `INDICACAO`, `OUTRA`).
    - `responsavelId`: `UUID` opcional (se omitido, assume `eu.usuarioId()`; se informado, validar que é membro ativo da consultoria via `MembrosDoFiltro` / `ResponsaveisDaInscricao`, senão `404`).
    - `situacaoInicial`: opcional (`NOVA` ou `EM_CONTATO`, padrão `NOVA`; qualquer outro valor = `422`).
    - `objetivo`: opcional, até 500 chars.
    - `notaInicial`: opcional, até 1000 chars.
- **Serviço `InscricaoService.criarManual(CriarInscricaoManualRequest, UsuarioAutenticado)` (`@Transactional`):**
  - Cria `Inscricao` com `origemCadastro = MANUAL`, `criadaPor = eu.usuarioId()`, `questionarioId = null`, `cienciaEm = null`.
  - Se `origem != null`, grava `inscricao.alterarOrigem(origem)` antes de persistir (sem gerar evento extra de alteração).
  - Grava evento `CRIADA` em `HistoricoDaInscricao` com `autorId = eu.usuarioId()` e resumo `"Cadastrado manualmente"`.
  - Se `notaInicial` não for vazia, cria `InscricaoNota` na mesma transação.
  - Grava auditoria `INSCRICAO_CRIADA_MANUAL` com resumo fixo (sem dados pessoais).
  - Retorna `InscricaoDetalhe` completo (via `DetalheDaInscricao`), incluindo `origemCadastro`, `criadaPorNome` e `semelhantes` (para a tela já alertar se o número/e-mail já existe).
- **DTOs (`InscricaoDtos`):** expor `origemCadastro` no `InscricaoResumo` e `origemCadastro` + `criadaPorNome` no `InscricaoDetalhe`.

#### 1.3 Frontend (`app/src/treinador/interessados/`)
- **`app/src/api/inscricoesTipos.ts` e `app/src/api/rotas.ts`:** adicionar `OrigemCadastro` e função `criarInscricaoManual(corpo)`.
- **`TelaInteressados.tsx`:** no `Cabecalho`, adicionar botão primário **Novo interessado** (com `pode('INSCRICAO_ALTERAR')`), mantendo **Respostas prontas** como secundário.
- **Novo componente `FolhaNovoInteressado.tsx`:**
  - Campos: Nome, WhatsApp, E-mail (opcional), Instagram (opcional), Origem (`EscolhaSuspensa`), Etapa inicial (`Nova` / `Em contato`), Responsável (`EscolhaEmFolha`, padrão = usuário logado), Objetivo (opcional) e Nota inicial (opcional).
  - Ao salvar: fecha `FolhaNovoInteressado`, chama `recarregar()` na fila e abre automaticamente a `FolhaDaInscricao` da inscrição recém-criada.
- **`FolhaDaInscricao.tsx`:** no cartão "Contato" (ou cabeçalho de metadados), exibir *"Cadastrado manualmente por {nome} em {data}"* quando `origemCadastro === 'MANUAL'`, e ocultar o bloco "Ciência do texto da consultoria" / "Respostas às perguntas da página" quando não aplicáveis.

#### 1.4 Testes do Lote 1
- `InscricoesCrmIntegrationTest`: criar manual completo e mínimo, responsável de outra consultoria = 404, validação 422, nota inicial criada, auditoria sem PII, duplicidade detectada.
- Jest + e2e `interessados-crm.spec.ts` + suíte e2e completa (mudança de contrato/migration).

---

### Lote 2 — Velocidade no atendimento (somente `app/`)

**Objetivo:** Reduzir drasticamente rolagem e número de cliques no atendimento diário (celular e desktop). Não exige mudança na API.

#### 2.1 `FolhaDaInscricao.tsx` organizada em 3 abas internas
- Manter fixos no topo da folha: selos (situação, pagamento, ciclo, cortesia) e `SemelhantesDaInscricao` (alerta de duplicidade, se existir).
- Manter fixo no rodapé da folha: ações de decisão (`Encerrar`, `Reabrir`, `Aceitar sem cobrança`, `Confirmar pagamento`, `Aceitar`).
- Dividir o conteúdo com `ui/Abas`:
  1. **Atendimento** *(aba padrão)*:
     - `Cartao` **Contato** (WhatsApp, Responder com modelo, Copiar, Instagram)
     - `Cartao` **Andamento** (Etapa, Pagamento, Responsável, Origem + Salvar)
     - `RetornosDaInscricao`
     - Bloco de **Nova nota** (campo + botão acrescentar) e as 3 últimas notas/eventos recentes com link *"Ver histórico completo"* (troca para a 3ª aba).
  2. **Inscrição** *(exibir só se houver dados do formulário ou objetivo; em cadastro manual mínimo ainda mostra objetivo/origem)*:
     - `Cartao` **O que a pessoa escreveu**
     - `QuestionarioAtualizacao` (**Respostas às perguntas da página**), quando presente.
  3. **Proposta e histórico**:
     - `PropostaDaInscricao`
     - `HistoricoDaInscricao` completo (todos os eventos + notas).
     - `Cartao` **Aluno cadastrado** / **Inscrição encerrada** (quando aplicável — ou manter no topo da aba Atendimento para visibilidade imediata).
- Rótulos das abas com contagem discreta quando útil (ex.: `Atendimento` com selo se há retorno atrasado/hoje; `Proposta e histórico` mostrando se há proposta).

#### 2.2 Atalhos de retorno + Concluir inline (`RetornosDaInscricao.tsx` e `CartaoRetornos.tsx`)
- **Regra pura em `app/src/dominio/inscricoes.ts`:** `somarDiasDataIso(hojeIso, dias)` (sem problema de fuso horário, operando em `YYYY-MM-DD`).
- **`RetornosDaInscricao.tsx` (`FormularioDoRetorno`):**
  - Acima de `CampoData`, linha de chips/botões rápidos de 1 toque: **Hoje**, **Amanhã**, **+ 3 dias**, **+ 7 dias**. Tocar preenche `data` no formato `dd/mm/aaaa`.
- **`CartaoRetornos.tsx` e `RetornosDaInscricao.tsx` (Decisão D4):**
  - No `CartaoRetornos` (topo de `TelaInteressados`): adicionar botão **Concluir** (para quem tem `INSCRICAO_ALTERAR`, usando `concluirRetorno(r.id, r.versao)`).
  - Ao concluir um retorno (tanto no `CartaoRetornos` quanto dentro de `RetornosDaInscricao`), manter o feedback imediato de conclusão e exibir uma **barra inline de próximo passo** naquele item (até dispensar ou escolher):
    - *"Retorno concluído. Marcar próximo?"*
    - Botões rápidos: **`+ Amanhã`** · **`+ 3 dias`** · **`+ 7 dias`** · **`Outra data`** · **`Dispensar`**.
    - Tocar em `+ Amanhã` / `+ 3 dias` / `+ 7 dias` chama `marcarRetorno(inscricaoId, { descricao: retornoAnterior.descricao, data: ..., responsavelId: retornoAnterior.responsavelId })` (ou pré-preenche e confirma em 1 toque); `Outra data` abre o formulário completo.
  - Garantir proteção contra clique duplo (`ocupado`) e recarga da fila/contagens (`aoMudou`).

#### 2.3 `RespostaComModelo.tsx` e `dominio/inscricoes.ts`
- **Fallback de `{plano}`:** `plano: dados.proposta.planoNome ?? planoEscolhidoNaPagina(dados)`.
- **Nova variável `{valor}`:** adicionar `{ chave: '{valor}', descricao: 'valor da proposta' }` em `VARIAVEIS_DA_MENSAGEM`. Preencher com `centavosParaTela(dados.proposta.valorCentavos ?? dados.proposta.valorReferenciaCentavos)` quando diferente de `null` (nulo mantém a variável pendente para aviso, igual `{plano}`).
- Atualizar `FolhaModelosDeMensagem.tsx` para listar `{valor}` na dica de variáveis.

#### 2.4 WhatsApp rápido na Lista e no Kanban
- **`QuadroKanban.tsx` (`DestinosDoCartao`):**
  - Adicionar grupo **"Contato"** no topo da folha do `⋯` do cartão:
    - `Abrir WhatsApp` (se `linkDoWhatsApp(item.whatsapp)` válido — obs.: conferir se `InscricaoResumo` já traz `whatsapp`; se não trouxer, adicionar `whatsapp` em `InscricaoResumo` no Lote 1 ou abrir via `PedidoDaFolha`).
    - `Responder com modelo` (abre a `FolhaDaInscricao` já com `pedidoInicial: { tipo: 'responder_modelo' }`, abrindo `RespostaComModelo` imediatamente).
- **`TelaInteressados.tsx`:** na visão Lista (telas largas `>= 760`), oferecer botão discreto de ação rápida (ou manter simples sem quebrar acessibilidade da linha).

#### 2.5 Testes do Lote 2
- Unitários em `dominio/inscricoes.test.ts` (datas rápidas, fallback `{plano}`, variável `{valor}`).
- E2E: `interessados-crm.spec.ts`, `interessados-estabilidade.spec.ts`, `interessados-composicao.spec.ts` (ajustar seletores que antes esperavam todos os cartões empilhados sem abas na `FolhaDaInscricao`).

---

### Lote 3 — Leads esfriando, ordenação, soma no Kanban e ações em lote

**Objetivo:** Dar controle operacional para filas médias/grandes, destacando quem está esfriando, quanto há na mesa em cada coluna e permitindo agir em lote.

#### 3.1 Alerta inteligente de "lead esfriando" (Decisão D2) + filtros
- **Regra compartilhada (API + `dominio/inscricoes.ts`):**
  - Um interessado está **esfriando** quando está em etapa aberta (`NOVA`, `EM_CONTATO`, `EM_NEGOCIACAO`) **e**:
    - Se `situacao == NOVA`: `ultimaAtividadeEm` há **mais de 24 horas** (e sem retorno pendente futuro).
    - Se `situacao == EM_CONTATO` ou `EM_NEGOCIACAO`: `ultimaAtividadeEm` há **mais de 3 dias (72 horas)** e sem retorno pendente com `data >= hoje` (Brasília).
- **Backend (`FiltrosDaFila.java`, `FilaDeInscricoesService.java`, `InscricaoController.java`):**
  - Novos parâmetros opcionais em `GET /inscricoes` e `GET /inscricoes/contagens`:
    - `semRetorno` (`Boolean`): subquery `NOT EXISTS (SELECT 1 FROM InscricaoRetorno r WHERE r.inscricaoId = root.id AND r.concluidoEm IS NULL)` (mantendo `@TenantId`).
    - `esfriando` (`Boolean`): aplica a regra D2 em Criteria (`(situacao = NOVA AND ultimaAtividadeEm < agora - 24h) OR (situacao IN (EM_CONTATO, EM_NEGOCIACAO) AND ultimaAtividadeEm < agora - 72h)` combinado com `NOT EXISTS` retorno pendente com `data >= hojeBrasilia`).
- **Frontend (`TelaInteressados.tsx`, `QuadroKanban.tsx`, `dominio/filtrosDeInteressados.ts`):**
  - Novos filtros no painel lateral (salvos no endereço `?semRetorno=true&esfriando=true`):
    - **"Sem retorno marcado"**
    - **"Esfriando (sem atividade)"**
  - Selo discreto (`tipo="atencao"`) na Lista e no cartão do Kanban quando a regra D2 dispara:
    - Em `NOVA`: *"Sem 1º contato há Xh"* (ou *Xd*).
    - Em `EM_CONTATO`/`EM_NEGOCIACAO`: *"Parado há Xd"*.

#### 3.2 Ordenação da Lista
- **Backend (`FilaDeInscricoesService.java` / `InscricaoController.java`):**
  - Novo parâmetro opcional `ordem` em `GET /inscricoes` (enum `OrdemDaFila`, 400 `FILTRO_INVALIDO` para valor desconhecido):
    - `FILA` *(padrão)*: `naFilaDesde DESC, id ASC`
    - `SEM_ATIVIDADE`: `ultimaAtividadeEm ASC, id ASC`
    - `ENTRADA`: `criadaEm DESC, id ASC`
    - `RETORNO`: ordena pelo menor `data` de retorno pendente (`ASC NULLS LAST`), desempate `naFilaDesde DESC, id ASC` (fazer via Criteria/JPQL mantendo `Specification` e `@TenantId`).
- **Frontend (`TelaInteressados.tsx`):**
  - Seletor compacto **"Ordenar por"** na visão Lista (salvo no endereço `?ordem=`).

#### 3.3 Soma das propostas por coluna no Kanban
- **Backend (`FilaDeInscricoesService.contar` / `InscricaoDtos.Contagens`):**
  - Estender `Contagens` com `Map<SituacaoInscricao, Long> valorPropostasPorSituacao` (soma em centavos de `propostaValorCentavos` por situação, respeitando exatamente os mesmos filtros da fila e `@TenantId`; zero quando não há propostas com valor).
- **Frontend (`QuadroKanban.tsx`):**
  - No cabeçalho da coluna: quando `valorPropostas > 0`, exibir junto da contagem (ex.: `6 · R$ 2.400,00` ou subtítulo discreto no cabeçalho para não quebrar em 390/760 px).

#### 3.4 Ações em lote na Lista
- **Backend (`InscricaoController.java` / `AtendimentoService.java`):**
  - `PUT /inscricoes/lote/responsavel` (`PERM_INSCRICAO_ALTERAR`):
    - Corpo: `{ ids: List<UUID> (1..100, sem duplicatas), responsavelId: UUID|null }`.
    - Valida `responsavelId` na consultoria (404 se fora). Carrega todas as inscrições pelos `ids` dentro do tenant; se a quantidade encontrada != `ids.size()`, responde `404` (não vaza existência em outro tenant).
    - Atualiza `responsavelId`, grava evento `RESPONSAVEL` no histórico de cada alterada, atualiza `ultimaAtividadeEm`, grava auditoria de lote `INSCRICAO_RESPONSAVEL_LOTE` (só contagem, sem PII).
    - Retorna `{ alteradas: int }`.
  - `POST /inscricoes/lote/encerrar` (`PERM_INSCRICAO_ALTERAR`):
    - Corpo: `{ ids: List<UUID> (1..100), situacao: RECUSADA|DESISTIU, motivo: MotivoEncerramento, detalhe?: String (<= 300) }`.
    - Mesma validação de tenant (404 se algum id não pertence à consultoria).
    - Se alguma já estiver `ACEITA` ou encerrada, retorna `409` (`INSCRICAO_JA_ACEITA` ou `INSCRICAO_ENCERRADA`) sem alterar nenhuma (transação atômica).
    - Grava evento `ENCERRADA` em cada uma, atualiza `ultimaAtividadeEm`, auditoria `INSCRICAO_ENCERRADA_LOTE`.
- **Frontend (`TelaInteressados.tsx`):**
  - Modo **Selecionar** na visão Lista (mesmo padrão de `app/src/treinador/alunos` e `ListaDosVideos`): checkboxes por linha, "Selecionar página", barra fixa de ações em lote com **Trocar responsável** e **Encerrar selecionadas** (abre `PainelConfirmacao` pedindo tipo + motivo + detalhe opcional).

#### 3.5 Testes do Lote 3
- `InscricoesCrmIntegrationTest`: filtros `semRetorno` e `esfriando` (testando fronteiras de 24h em `NOVA` e 72h em `EM_CONTATO` com e sem retorno futuro), todas as 4 ordenações, `valorPropostasPorSituacao`, lote de responsável e lote de encerramento (incluindo cross-tenant = 404 e atomicidade em 409).
- Jest + suíte e2e completa.

---

### Lote 4 — Indicadores comerciais avançados

**Objetivo:** Dar visibilidade real de velocidade de resposta, eficiência por canal (link vs. manual), desempenho por membro da equipe e receita do funil.

#### 4.1 Backend (`IndicadoresDeInscricoes.java`, `InscricaoRepository.java`, `InscricaoEventoRepository.java`, `InscricaoDtos.Indicadores`)
Manter todos os cálculos em JPQL/Java sobre a consultoria da sessão (`@TenantId`), sem SQL nativo sem filtro, e retornando `null` quando não há base (nunca `0` inventado):
- **`horasAtePrimeiroContato` (`{ mediana: Double, media: Double }`):**
  - Para entradas do período que tiveram pelo menos um evento de primeiro contato no ciclo 1 (`TipoEvento.MENSAGEM_PREPARADA` ou `TipoEvento.ETAPA` com `de == NOVA` e `para IN (EM_CONTATO, EM_NEGOCIACAO)`), calcula a diferença em horas entre `inscricao.criadaEm` e `min(evento.criadaEm)`. Mediana e média arredondadas para 1 casa decimal (`null` sem base).
- **`funil` (`{ novas, emContato, emNegociacao, aceitas, recusadas, desistencias }`):**
  - Situação **atual** das inscrições criadas no período (permite visualizar onde o lote de entradas daquele período está hoje).
- **`porOrigemCadastro` (`List<{ origemCadastro, entradas, aceites }>`):**
  - Quebra das entradas do período entre `LINK_PUBLICO` e `MANUAL` (viabilizado pela Decisão D1).
- **`porResponsavel` (`List<{ responsavelId, responsavelNome, entradas, aceites, conversao }>`):**
  - Agrupamento das entradas do período pelo `responsavelId` atual (incluindo linha `responsavelId = null` para "Sem responsável"). Ordenado por `entradas DESC`.
- **`propostas` (`{ abertasCentavos, abertasQuantidade, aceitasCentavos, aceitasQuantidade }`):**
  - `abertas*`: soma de `propostaValorCentavos` das inscrições atualmente em etapa aberta (`NOVA`, `EM_CONTATO`, `EM_NEGOCIACAO`) com proposta preenchida.
  - `aceitas*`: soma de `propostaValorCentavos` das inscrições aceitas no período com proposta preenchida.

#### 4.2 Frontend (`app/src/treinador/interessados/Indicadores.tsx`)
- Adicionar cartões de indicador (seguindo `CartaoDeIndicador` e cores neutras/sucesso de `docs/planos/cores-de-destaque.md`):
  - **1º contato (mediana):** formatado de forma legível (`< 1h` em minutos, `1h–48h` em horas, `> 48h` em dias) com detalhe da média.
  - **Em negociação (propostas):** valor em R$ + quantidade de propostas abertas.
  - **Aceitas com proposta:** valor em R$ + quantidade.
- Novo cartão **Funil das entradas do período:** barras horizontais proporcionais em `View` com contagem e `%` sobre o total de entradas.
- Novo cartão **Por responsável** (tabela com Responsável, Entradas, Aceites, Conversão — exibido quando há mais de 1 linha).
- Novo cartão ou linhas em **Origem** separando **Link público vs. Cadastro manual**.
- Atualizar **Como contamos** e **Limites dos dados** com as definições exatas de todas as novas métricas (inclusive explicando o que conta como "1º contato").

#### 4.3 Testes do Lote 4
- `InscricoesCrmIntegrationTest`: testar mediana/média do 1º contato (com `MENSAGEM_PREPARADA` e com `ETAPA`), funil, `porOrigemCadastro`, `porResponsavel`, `propostas` e retorno `null` sem base.
- `e2e/interessados-indicadores.spec.ts` + suíte e2e completa.

---

### Lote 5A — Retornos de interessados na Agenda do treinador

**Objetivo:** Centralizar a rotina do treinador exibindo os retornos pendentes de interessados junto com compromissos e atualizações na Agenda.

#### 5A.1 Backend (`RetornosController.java` / `RetornosService.java`)
- Estender `GET /inscricoes/retornos` com parâmetros opcionais `de` e `ate` (`LocalDate`, janela inclusiva de Brasília; validada por `FiltrosDeLista.exigirPeriodoNaFaixa`, máximo 366 dias):
  - Sem `de`/`ate`: comportamento atual (todos os pendentes das abertas).
  - Com `de`/`ate`: retorna os retornos pendentes das inscrições abertas cuja `data` esteja em `[de, ate]`.
  - Mantém `@PreAuthorize("hasAuthority('PERM_INSCRICAO_LER')")` e o filtro opcional `meus`.

#### 5A.2 Frontend (`app/src/treinador/agenda/` e `app/src/treinador/interessados/`)
- **`useCalendario.ts`:**
  - Quando `pode('INSCRICAO_LER')` e o filtro **"Retornos de interessados"** estiver ativo, carregar `retornosPendentes(meus, de, ate)` em paralelo às outras fontes do calendário.
  - Mapear cada retorno como item de dia inteiro (tipo próprio `RETORNO_INTERESSADO`, título `"Retorno: {inscricaoNome}"`, subtítulo com `descricao`, sem expor dados sensíveis além do nome/descrição já visíveis com `INSCRICAO_LER`).
- **`PainelDeAgendas.tsx`:** adicionar toggle **"Retornos de interessados"** (visível apenas com `pode('INSCRICAO_LER')`, ligado por padrão).
- **Interação ao tocar no retorno na Agenda:**
  - Abrir folha/detalhe compacto com nome do interessado, descrição do retorno, data e dois botões: **Concluir retorno** (chama `concluirRetorno` e atualiza o calendário) e **Abrir em Interessados** (navega para `/treinador/interessados?abrir=<inscricaoId>`).
- **`TelaInteressados.tsx`:** suportar o parâmetro `?abrir=<inscricaoId>` no endereço (abre automaticamente a `FolhaDaInscricao` correspondente e limpa o parâmetro com `setParams`, sem empilhar histórico).

#### 5A.3 Testes do Lote 5A
- `InscricoesCrmIntegrationTest`: janela `de`/`ate` em `GET /inscricoes/retornos` e erro 400 em período inválido.
- E2E: `agenda-calendario.spec.ts` + `interessados-crm.spec.ts`.

---

### Lote 5B — Link de pagamento pré-aceite com baixa automática via webhook *(PR/lote isolado)*

> **Atenção:** Este lote toca em pagamentos, webhooks e migration. Conforme a regra do `AGENTS.md`, deve ser entregue em **PR/commit isolado** dos demais lotes, com revisão dedicada de segurança (assinatura de webhook, idempotência, concorrência e isolamento multi-tenant).

**Objetivo:** Fechar o ciclo comercial de ponta a ponta: gerar link de pagamento (InfinitePay ou Overtraining Pay/Asaas) ainda na negociação, receber baixa automática via webhook na inscrição e vincular a cobrança paga à contratação do aluno no momento do aceite sem duplicar cobranças.

#### 5B.1 Pré-requisito de leitura
Antes de escrever código neste lote, ler inteiramente `docs/regras/api-pagamentos-e-financeiro.md` e os fluxos atuais de:
- InfinitePay (`CheckoutInfinitePay*`, webhook e `AvisoDePagamento`)
- Overtraining Pay / Asaas (`CheckoutOvertrainingPay*`, `AsaasWebhook*`)
- Contratação e cobrança (`ContratacaoService`, `CobrancaAluno`)

#### 5B.2 Migration (próximo número livre, ex.: `V122__cobranca_pre_aceite_inscricao.sql`)
- Criar tabela `inscricao_cobranca` (ou estender conforme arquitetura de `cobranca_aluno` — preferir tabela dedicada `inscricao_cobranca` para não relaxar `NOT NULL` de `aluno_id` em `cobranca_aluno`, preservando todos os invariantes e relatórios do Financeiro até o aceite!):
  - `id uuid PRIMARY KEY`
  - `consultoria_id uuid NOT NULL`
  - `inscricao_id uuid NOT NULL` — FK composta `(consultoria_id, inscricao_id)` → `inscricao(consultoria_id, id)` (`ON DELETE CASCADE`)
  - `plano_comercial_id uuid` — FK composta `(consultoria_id, plano_comercial_id)` → `plano_comercial(consultoria_id, id)` (`ON DELETE SET NULL`)
  - `provedor varchar(20) NOT NULL` (`INFINITEPAY` | `ASAAS`)
  - `referencia_externa varchar(120) NOT NULL` (order_nsu / asaas_cobranca_id, `UNIQUE (consultoria_id, provedor, referencia_externa)`)
  - `url_pagamento varchar(500) NOT NULL`
  - `valor_centavos bigint NOT NULL CHECK (valor_centavos > 0)`
  - `valor_liquido_centavos bigint` (quando informado pelo provedor)
  - `situacao varchar(16) NOT NULL` (`ABERTA` | `PAGA` | `CANCELADA` | `EXPIRADA`)
  - `paga_em timestamptz`
  - `cobranca_aluno_id uuid` (preenchido no momento do aceite quando vinculada à 1ª cobrança do aluno; FK composta opcional)
  - `criada_por uuid`, `criada_em timestamptz NOT NULL`, `atualizada_em timestamptz NOT NULL`, `versao bigint NOT NULL DEFAULT 0`
  - Índice único parcial: no máximo **uma** cobrança `ABERTA` por `(consultoria_id, inscricao_id)`.
- Em `inscricao`:
  - Permitir novo valor em `pagamento`: `PAGO_ONLINE` (refazer `CHECK` de `pagamento` com `NOT VALID` + `VALIDATE`, se existir).
- Atualizar `FlywayMigrationIntegrationTest` e `PapeisBancoIntegrationTest` + criar `*MigrationTest`.

#### 5B.3 Backend
- **Novo enum `PagamentoInscricao.PAGO_ONLINE`:**
  - Libera o botão **Aceitar** (igual a `CONFIRMADO_MANUAL`), mas é **somente leitura** para a equipe (nunca pode ser marcado nem desmarcado manualmente em `PUT /inscricoes/{id}`).
- **Geração do link (`POST /inscricoes/{id}/cobranca-online`):**
  - `@PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR') and hasAuthority('PERM_FINANCEIRO_ALTERAR')")`
  - Exige recebimento online habilitado e configurado na consultoria (InfinitePay ou Overtraining Pay/Asaas), inscrição em etapa aberta e valor válido (da proposta ou do plano comercial escolhido na página/proposta).
  - Usa o mesmo cliente de checkout do provedor já existente, gera `url_pagamento` e `referencia_externa`, grava `inscricao_cobranca` (`ABERTA`), muda `inscricao.pagamento` para `AGUARDANDO` (se estava `NAO_CONTROLADO`), grava evento `COBRANCA_ONLINE_GERADA` no histórico e auditoria sem PII.
  - Cancelar/substituir link aberto: `DELETE /inscricoes/{id}/cobranca-online/{cobrancaId}` (marca `CANCELADA`, permite gerar novo link se o valor da proposta mudar).
- **Webhook (InfinitePay e Asaas):**
  - Quando o webhook autenticado (assinatura/token conferido) não encontrar `cobranca_aluno` com aquela `referencia_externa`, consultar `inscricao_cobranca` pela `referencia_externa` (com trava `PESSIMISTIC_WRITE`, idempotente: se já `PAGA`, responde `200` sem duplicar).
  - Marcar `inscricao_cobranca.situacao = PAGA`, `paga_em = now()`, `valor_liquido_centavos` (se houver).
  - Atualizar `inscricao.pagamento = PAGO_ONLINE`, `ultimaAtividadeEm = now()`, gravar evento `PAGAMENTO_ONLINE_CONFIRMADO` no histórico.
  - **Nunca** faz estorno automático nem cria aluno sozinho (o aceite continua sendo decisão explícita do treinador).
  - **Retenção de 180 dias (`InscricaoRetencao`):** nunca apagar inscrição que possua `inscricao_cobranca` com `situacao = PAGA` (registro financeiro).
- **Aceite (`InscricaoService.aceitar`):**
  - Quando a inscrição tiver `inscricao_cobranca` com `situacao = PAGA` e `plano_comercial_id` válido (e o treinador aceitar):
    - Opcionalmente (padrão marcado no painel de aceite quando há pagamento online): já cria a contratação do plano para o aluno novo com o 1º período nascendo **PAGO** (reaproveitando o registro/forma/valor líquido da `inscricao_cobranca` e gravando `cobranca_aluno_id` na `inscricao_cobranca` para rastreabilidade e para impedir geração duplicada em `GerarCobrancaDoInteressado`).
- **DTOs:** expor `cobrancaOnline` (`{ id, provedor, urlPagamento, valorCentavos, situacao, pagaEm }`) em `InscricaoDetalhe`.

#### 5B.4 Frontend (`app/src/treinador/interessados/`)
- **`PropostaDaInscricao.tsx` / `FolhaDaInscricao.tsx`:**
  - Quando recebimento online estiver habilitado e a inscrição estiver aberta com valor definido: botão **"Gerar link de pagamento"** (e, quando gerado, caixa com o link, botão **Copiar link**, selo `Aguardando pagamento online` / `Pago online` e botão **Cancelar link** enquanto aberto).
- **`RespostaComModelo.tsx`:**
  - Nova variável **`{link_pagamento}`** preenchida automaticamente com `dados.cobrancaOnline?.urlPagamento` quando houver cobrança aberta.
- **`FolhaDaInscricao.tsx` (Aceite):**
  - Com `pagamento === 'PAGO_ONLINE'`, liberar o botão **Aceitar** diretamente, mostrar selo verde `Pago online` no resumo de conferência e avisar que o 1º período da contratação já será vinculado como pago (sem precisar passar pelo `GerarCobrancaDoInteressado`).

#### 5B.5 Testes do Lote 5B
- Testes de integração dedicados (`CobrancaPreAceiteIntegrationTest`): geração de link (InfinitePay e Asaas mockados/stubbed como nos testes existentes), webhook idempotente (2 chamadas não duplicam), tentativa manual de setar `PAGO_ONLINE` recusada com 422, retenção preservando inscrição paga, aceite vinculando 1ª parcela paga sem duplicar, isolamento multi-tenant (404).
- Revisão de segurança (assinatura de webhook, SSRF/URL segura, travas de concorrência, LGPD).
- `mvn verify` completo + `typecheck` + `lint` + Jest + suíte e2e completa.

---

## Fora do escopo
- Envio automático de mensagens pelo WhatsApp sem ação do usuário (atendimento permanece humano).
- Cadastro automático de aluno no webhook de pagamento (o aceite continua sendo clique explícito do treinador).
- Notificação push para retornos atrasados (pode entrar depois pela frente `central-de-notificacoes-21-12.md`).

## O que ficou para trás
- **Lote 5A (23/12), diferenças do texto acima:** o período exige `de` e `ate` juntos (400 `PERIODO_INVALIDO`) e não tem o teto de 100, para a Agenda nunca omitir; a rota só conhece `meus`, então o filtro por outro membro é feito no app; os retornos contam também no Ano, nos pontinhos e na busca; no 409 o balão pede para fechar e abrir de novo.
- **Lote 5A (23/12), a decidir pelo Gustavo:** concluir pela Agenda não pergunta "Marcar próximo?" (o plano define só dois botões; a pergunta da D4 segue em Interessados); retorno atrasado de dia passado fica no dia em que venceu, então não aparece na visão Lista, que começa hoje (quem conta os atrasados é o Início e o cartão Retornos).
- **Lote 5B (22/12), diferenças do texto acima:** o webhook segue só gatilho (o da InfinitePay não é assinado) e a baixa vem da consulta do conciliador, com dúvida em "Para conferir"; `/aceitar` recusa a paga online (409 `PAGAMENTO_ONLINE_USE_APROVAR`), porque só o Aprovar contrata e vincula; `paga_em` é dia, como em `cobranca_aluno`; o Overtraining Pay exige o CPF do pagador; o detalhe traz também `paraConferir` e `provedoresDoLink`.
- **Lote 5B (22/12), a decidir ou conferir antes de usar com dinheiro real:** nenhum provedor real foi chamado (só stubs); o dinheiro pago antes do aceite não aparece no Financeiro até aprovar; link da InfinitePay sem API Key não vence e continua pagável depois de cancelado (cai em conferir); quem pagou e foi recusado fica guardado sem prazo, só com identificação e pagamento depois de 180 dias; o contrato recorrente nasce pelo valor pago. A `V212` refaz dois CHECKs e sai `quebra` (a API para antes no deploy).
- **Lote 5B (22/12), revisão de segurança:** corrigidos estorno antes do aceite, proposta mudada com link aberto, remoção de conta com link aberto, e-mail de aluno antes do link, retenção de quem pagou, encerrar com ciência e transação única.
- **Lote 5B (22/12), pendência:** pagamento de um link antigo da InfinitePay depois de trocar a InfiniteTag termina `IGNORADO` (a consulta usa a conta nova): o app não mostra esse dinheiro em lugar nenhum. Hoje só há o aviso na tela antes da troca. Origem: segunda revisão do 5B; quem faz: a decidir pelo Gustavo.
- **Lote 1 (22/12):** a `V200` sai como `quebra` no `classificar-migrations.sh` (CHECK e FK em tabela que já existe): o deploy para a API antes, cerca de 1 min fora do ar. A `V184` está reservada a outra frente: como o Flyway roda sem `outOfOrder`, ela precisa ser renumerada acima da `V200` se entrar depois.
- **Lote 1 (22/12):** o teto diário do link público passou a contar só as inscrições do link (o cadastro manual não consome a cota).
- **Lote 2 (22/12), diferenças do texto acima:** no PC as decisões ficam no cabeçalho do modal (decisão de 14/12) e só no celular no rodapé; "Aceitar" e "Confirmar pagamento" já eram "Aprovar aluno"; a `FolhaModelosDeMensagem` não existe mais, e a dica de `{valor}` ficou no `RespostaComModelo`; usado o `somarDias` que já existia no lugar de `somarDiasDataIso`; concluir não mostra aviso embaixo (cobria a pergunta no celular): a própria barra diz "Retorno concluído. Marcar próximo?".
- **Lote 2 (22/12), sobras de desenho:** a faixa de título do `ui/Cartao` fica ~22 px mais alta com o ⓘ, então cartões lado a lado desalinham; em 390 px a barra das etapas corta "Nova" e "Em contato" (já era assim).
- **Lote 1 (22/12):** nos indicadores, as entradas somam link e cadastro manual até o Lote 4 separar.
- **Lote 4 (22/12), diferenças do texto:** os três cartões novos formam o grupo "Comercial"; com 15 números, em 3440 px são duas linhas (Funil + Comercial e Saídas + Pagamento) no lugar dos doze numa linha.
