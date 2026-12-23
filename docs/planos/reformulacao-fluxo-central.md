# Reformulação e Simplificação do Fluxo Comercial da Central (Central ↔ Overtraining)

Situação: Planejando · Onde: `GustavoToebe/central` (branches curtas) + `consultoria-app` (`main`) · Atualizado: 21/12/2026

## Objetivo

Eliminar os atritos, duplicações de cadastro e remendos criados entre os fluxos de CRM, Teste Grátis de 7 dias, Atendimento via WhatsApp e Cobrança Asaas na Central, transformando a jornada **"Interessado / Treinador em Teste → Ativação de Plano → Cobrança Mensal/Anual por Aluno → Adicionais (Equipe e Créditos de IA)"** em uma operação de 1 clique e preparando uma base limpa para religar o autoatendimento no app.

## Diagnóstico do que está ruim hoje (base `origin/main` da Central em PR #82 / `V019` e app em PR #424)

1. **Clones locais desalinhados na máquina de desenvolvimento:**
   - `C:\Users\gusta\Documents\central` é o repositório antigo pré-unificação (congelado no PR #24/#33).
   - `C:\Users\gusta\Documents\central-unificada` aponta para o monorepo real (`GustavoToebe/central.git`), porém a `main` local está 153 commits atrás da `origin/main`.
2. **Colisão entre "Cliente escondido do Teste" (`V016`/`V018`) e "Contratar pelo WhatsApp" (PR #390 do app):**
   - O cadastro de treinador no Overtraining cria um `Cliente` escondido (`em_teste = true`, **sem CPF/CNPJ**), uma `Contratacao` `TRIAL` já vinculada à `consultoriaId` e um `Interessado` na etapa `EM_TESTE` (onde fica guardado o CPF/CNPJ).
   - Com a assinatura self-service desligada no app (`TREINOS_CONTA_CONTRATAR_E_PAGAR_NO_APP=false`), o treinador fecha pelo WhatsApp com o operador.
   - Na ficha do Interessado na Central, o botão principal **`[Converter em cliente]`** chama `ConversaoInteressadoService.converter`, que **ignora o cliente escondido existente e cria um 2º `Cliente` duplicado** — levando a `409 CONSULTORIA_JA_VINCULADA` ao tentar provisionar. E, se o operador abrir a Contratação `TRIAL` original para cobrar, o Asaas recusa com `422 DOCUMENTO_OBRIGATORIO` porque o CPF ficou preso no `Interessado`.
3. **Bug `R16` na saída de plano gratuito/teste pelo painel:**
   - `BillingService.refazerCicloDaAssinatura` limpa cobranças futuras `ISENTA` ("Valor zero"), mas `recalcularAbertasNaoVencidas` e `removerAbertasAPartirDe` (usados pelas ações do operador no painel) usam `refazivel()`, que **ignora cobranças isentas por valor zero** — deixando meses seguintes de graça após ativar um plano pago pelo painel.
4. **Três motores concorrentes de troca de plano e Plano Anual bloqueado:**
   - Coexistem `alterarPlano` (agendada), `TrocaImediataService` (gera boleto proporcional de ajuste e **só libera o limite novo após pagar**) e `AssinaturaService` (muda na hora, mas recusa `ANUAL` com `422 ANUAL_INDISPONIVEL`).
   - `Plano.exigirPeriodicidadeCompativel` proíbe `Periodicidade.ANUAL` em qualquer plano com `preco_por_aluno`, travando a oferta da landing (base anual + alunos cobrados mês a mês).
5. **Tripla duplicação de dados cadastrais e 4 telas para 1 treinador:**
   - Nome, consultoria, documento, WhatsApp e endereço estão espalhados entre `Interessado`, `Cliente` (`V019` com `if (TREINOS)`) e `consultoria-app` (`V159`).
   - O operador precisa saltar entre **Interessados**, **Clientes**, **Contratações** e **Instâncias/Cobranças** num menu lateral com 21 itens (misturando operação diária de vendas com DRE, plano de contas contábil, parceiros e infraestrutura).

## Decisões

| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Prioridade antes da Etapa 5 da IA | Limpar e unificar o fluxo comercial da Central antes de plugar venda/adicionais de `creditos_ia` | Gustavo (21/12/2026) |
| 2 | Conversão de quem já está em teste | Nunca criar um 2º `Cliente`; promover sempre o `Cliente` e a `Contratacao` `TRIAL` já vinculados à `consultoriaId` num único passo **`Ativar assinatura`** | Proposta |
| 3 | Regra única de troca de plano (`TREINOS`) | Upgrade libera o plano e os limites **na hora** e cobra o novo valor na fatura seguinte (sem boleto picado de ajuste proporcional); downgrade agenda para o próximo ciclo | Decisão comercial de 14/12 |
| 4 | Plano Anual com alunos mensais | Contratação `ANUAL` gera cobrança `PERIODO` anual para a base (R$ 797 / 997 / 1.897) e cobrança mensal `USO_MENSAL` no dia 1 (pico de alunos de N-1 + adicionais mensais) | Proposta sobre regra de 14/12 |
| 5 | Organização do painel da Central | Ficha 360° da Consultoria (juntando CRM + Cliente + Contratação + Consumo + Faturas) e menu lateral enxuto focado na operação diária (módulos contábeis/avançados recolhidos) | Proposta |
| 6 | Asaas sem custo surpresa e Split flexível | Garantir `notificationDisabled = true` nos clientes Asaas da Central e só exigir `CENTRAL_ASAAS_SOCIO_WALLET_ID` quando `CENTRAL_ASAAS_SOCIO_PERCENTUAL > 0` | Decisões de 12–14/12 |
| 7 | Padrão da 1ª fatura na ativação | **Proporcional só da base até o fim do mês corrente (sem cobrar alunos)** como padrão do modal (alinhado ao ciclo fechado do dia 1), mantendo opção de escolher *Base cheia* ou *Cortesia até o dia 1* | Gustavo (21/12/2026) |
| 8 | E-mail de boas-vindas ao virar cliente | Disparar automaticamente 1 única vez (idempotente, pós-commit via Resend no `consultoria-app`, visual escuro da marca igual à `ConfirmacaoDaListaDeEspera`) na primeira entrada em `situacao = ATIVA` (seja `TRIAL → ATIVA`, ativação pelo painel ou adoção `VINCULADO` como a do Saraiva) | Gustavo (21/12/2026) |

## Passos

- [ ] 0. Alinhar repositórios locais (`central-unificada` em `origin/main` e arquivamento do clone antigo `central`) — commit/run: —
- [ ] 1. Fluxo atômico **"Ativar assinatura"** a partir do Teste + correção do bug `R16` + **E-mail de boas-vindas de cliente ativo** — commit/run: —
  - [x] E-mail de boas-vindas (`consultoria-app`, item 5, 22/12): `BoasVindasClienteEmail` + `V290` (número provisório) — commit/run: —
  - [ ] Parte da Central (itens 1 a 4) — commit/run: —
- [ ] 2. Fonte única de documento/endereço no `Cliente` em teste e ajustes Asaas (`notificationDisabled`, carteira de sócio opcional com split 0) — commit/run: —
- [ ] 3. Unificação da troca de plano (upgrade imediato sem ajuste picado) + suporte a **Anual com `USO_MENSAL` de alunos** — commit/run: —
- [ ] 4. Painel da Central enxuto: **Ficha 360° da Consultoria** e menu lateral focado em operação — commit/run: —
- [ ] 5. Religação limpa do autoatendimento no app (`TREINOS_CONTA_CONTRATAR_E_PAGAR_NO_APP`) + suporte pronto a Adicionais (Equipe Extra e Créditos de IA) — commit/run: —

Na Central, cada passo de código sai em **branch curta a partir de `origin/main`**, com `contrato-api.json` e tipos do Angular regenerados no mesmo commit quando mexer em API + painel, e revisão crítica (HMAC, cobrança, concorrência e migrations) antes do PR.

---

### 0. Higiene e alinhamento dos repositórios locais

1. Renomear ou arquivar `C:\Users\gusta\Documents\central` (ex.: `central-antigo-arquivado`) para evitar edições acidentais nos repositórios separados descontinuados.
2. Em `C:\Users\gusta\Documents\central-unificada`: mover os rascunhos locais não rastreados de `docs/planos/` já superados pela `origin/main` para backup local, descartar o diff sujo em `docs/planos/README.md` (após conferir) e avançar a `main` local com `git pull --ff-only origin main` até o topo atual (`38470d4`, PR #82 / `V019`).
3. Conferir catálogo vigente na VPS (somente leitura, com aprovação do Gustavo se necessário) para saber se os planos `TESTE`, `STARTER`, `PREMIUM`, `PRO` e `SARAIVA_TEAM` já substituíram `GRATUITO`/`PAGO`/`BRONZE`.

---

### 1. Destravar `Em teste → Assinante` em 1 clique ("Ativar assinatura") + Correção do `R16` + E-mail de Boas-Vindas

**Experiência.** Quando um treinador em teste chama no WhatsApp para fechar, o operador abre o card dele no Kanban/ficha de Interessados (ou na Contratação `TRIAL`) e clica em **`[Ativar assinatura]`** (não existe mais `[Converter em cliente]` para quem já tem instância de teste!). Num único modal já pré-preenchido com CPF/CNPJ, endereço e nome vindos do cadastro do app, o operador escolhe o plano (`Starter`, `Premium`, `Pro` ou `Cortesia/Gratuito`), periodicidade, dia de vencimento e a 1ª cobrança (**padrão: Proporcional só da base até o fim do mês, sem cobrar alunos**; alternativas no seletor: *Base cheia hoje* ou *Cortesia até o próximo dia 1*). Ao confirmar, a tela já exibe **[Copiar Pix / Link de pagamento]** e, assim que a consultoria fica **`ATIVA`** (na hora em cortesia/adoção, ou na confirmação da baixa do pagamento), o treinador recebe automaticamente o **E-mail Oficial de Boas-Vindas do Overtraining**.

**Implementação (`central-api-back`, `central-api-front` e `consultoria-app`).**

1. **Bloquear duplicação acidental em `ConversaoInteressadoService.converter`:**
   - Se `interessado.getClienteId() != null`, recusar com `409 CLIENTE_DO_TESTE_JA_EXISTE` ("Este interessado já possui consultoria em teste; use Ativar assinatura para aproveitar a instância existente.").
2. **Criar `AtivacaoDeTesteService` (`POST /interessados/{id}/ativar-assinatura` e `POST /contratacoes/{id}/ativar-assinatura`):**
   - Ordem de trava pessimista: `Contratacao` → `Cliente` → `Interessado` (respeitando `docs/concorrencia-comercial.md`);
   - Copia/atualiza no `Cliente` existente o documento (`CPF`/`CNPJ` validado e conferido contra `existsByDocumentoAndIdNot` → `409 DOCUMENTO_JA_CADASTRADO`), tipo `PF`/`PJ`, nome de cobrança, WhatsApp e endereço, e marca `cliente.setEmTeste(false)`;
   - Troca o plano da `Contratacao` existente (mantendo `id_externo = consultoriaId` intacto!), limpa isenção de teste se aplicável, zera/preserva pico conforme regra do 1º mês (1º mês cobra apenas a base, sem linha de alunos), gera a 1ª cobrança com **Proporcional da base até o fim do mês** por padrão (ou base cheia / cortesia conforme escolha);
   - Marca o `Interessado` como `CONVERTIDO` (`Conversao.CRIADO`), grava nova versão de direitos + `EventoSaida` (outbox) na mesma transação.
3. **Corrigir o bug `R16` na raiz em `BillingService`:**
   - Atualizar `removerAbertasAPartirDe`, `recalcularAbertasNaoVencidas` e `cancelarAbertasAPartirDe` para tratar `isentaPorValorZero(cobranca)` da mesma forma que `refazerCicloDaAssinatura` (reabrindo ou substituindo cobranças futuras de R$ 0,00 geradas durante o `TESTE` ou plano `GRATUITO`, sem jamais tocar em isenções manuais concedidas com motivo pelo operador).
4. **Ajustar UI (`interessado-detalhe.component.ts` e `contratacao-detalhe.component.ts`):**
   - Quando `interessado.clienteId` existir (veio do teste), esconder `[Converter em cliente]` e exibir **`[Ativar assinatura]`** + link direto **"Ver consultoria / consumo"**; abrir o mesmo modal de ativação a partir da ficha da Contratação `TRIAL`.
5. **E-mail Oficial de Boas-Vindas ao virar Cliente (`consultoria-app`, `integracao/BoasVindasClienteEmail.java`):**
   - Hoje o `ProvisionamentoService` só envia e-mail quando cria conta nova sem senha (`CONVIDADO`); na adoção de conta existente (`VINCULADO`, caso do Saraiva) e na transição `TRIAL → ATIVA` **nenhum e-mail era enviado**;
   - Adicionar marca idempotente `boas_vindas_cliente_em timestamptz` em `direitos_locais` (migration aditiva no `consultoria-app`);
   - Em `DireitosService` e `ProvisionamentoService`: na **primeira vez** que a consultoria recebe `situacao = "ATIVA"` (com administrador já ativo e `boas_vindas_cliente_em IS NULL`), marcar o timestamp na transação e agendar no `afterCommit` o envio via `EnviadorDeEmail` (Resend já configurado em produção);
   - **Visual e conteúdo do e-mail:** mesmo padrão visual escuro da marca já aprovado em `ConfirmacaoDaListaDeEspera.java` (`#070707` / `#0F0F0F` / vermelho `#F2050B`, logo das três barras em HTML inline + versão texto puro, `replyTo = contato@overtraining.app`), saudando o fundador pelo primeiro nome, confirmando o **nome da consultoria** e o **plano ativado**, listando os 3 passos rápidos para começar (Marca/PDF, Importação ou 1º ciclo de alunos e App do aluno) e botão **`Acessar meu painel`** (`APP_URL/treinador`). Falha do provedor de e-mail nunca desfaz a ativação dos direitos (apenas registra classe do erro no log, sem e-mail nem nome).
   - **Feito (22/12):** consultoria que já era `ATIVA` antes da `V290` não recebe (nem a do treinador já em produção, `ATIVA` desde antes de 28/11: a marca só é gravada em quem passa a `ATIVA`, sem preenchimento retroativo). Consultoria nova criada pela Central (`CONVIDADO`) não tem administrador ativo nesse momento e fica só com o convite. Se o provedor falhar, não há reenvio.

**Aceite.** Cadastrar treinador no teste via contrato 6.8 (com CPF no cadastro), clicar em `[Ativar assinatura]` escolhendo `Starter` (padrão proporcional da base), confirmar e liquidar: nenhum segundo cliente é criado, o `Cliente` original passa a `em_teste = false` com o CPF gravado, o `Interessado` vira `CONVERTIDO`, as faturas futuras de R$ 0,00 do teste somem, os direitos `ATIVA` chegam à `consultoriaId` e o fundador recebe **exatamente 1 e-mail de boas-vindas** (reenviar a mesma versão ou trocar de `Starter` para `Premium` depois não dispara segundo e-mail de boas-vindas; provisionar direto como `ATIVA` adotando conta existente — caso Saraiva — também dispara 1 única vez).

---

### 2. Fonte única de dados fiscais no Teste + Higiene do Asaas na Central

**Experiência.** Nunca mais perder CPF/CNPJ ou endereço no meio do caminho entre `Interessado` e `Cliente`, permitir filtrar clientes "Em teste" na tela de Clientes quando necessário e garantir que o Asaas da Central suba com ou sem split de sócio e sem taxas ocultas de mensageria.

**Implementação.**

1. **Unificar guarda de documento/endereço no `Cliente` desde o cadastro do teste:**
   - Adicionar coluna opcional `documento_pendente` / `tipo_pendente` em `cliente` (sem entrar no índice `UNIQUE (documento)` definitivo enquanto `em_teste = true`, evitando que alguém bloqueie o CPF de terceiro num cadastro falso sem pagamento, mas mantendo o dado **na própria entidade `Cliente`** junto com o endereço);
   - `DadosCobrancaService` (contrato 6.8.2) e `TesteAutoatendimentoService` passam a atualizar diretamente o `Cliente` (mantendo espelho de leitura no CRM sem duplicar regra); na primeira ativação ou pagamento, `documento_pendente` é promovido a `documento` oficial.
2. **Higiene do provedor Asaas (`central-api-back/.../pagamento/`):**
   - Em `AsaasPropriedades`: só exigir `CENTRAL_ASAAS_SOCIO_WALLET_ID` na subida quando `CENTRAL_ASAAS_SOCIO_PERCENTUAL > 0` (permitindo rodar 100% na conta matriz ou ligar 60/40 apenas por variável de ambiente, igual documentado em `mensalidade-por-aluno.md` T-006);
   - Em `ProvedorAsaas` / criação e atualização de `customer` no Asaas: enviar explicitamente `"notificationDisabled": true` (evitando cobrança de taxa extra do Asaas por SMS/WhatsApp/voz em cada mensalidade, já que os avisos são do próprio ecossistema).

**Aceite.** API da Central sobe normalmente com Asaas habilitado e `CENTRAL_ASAAS_SOCIO_PERCENTUAL=0` sem carteira de sócio; com `40.00` e sem carteira, falha fechado na subida. Payload enviado ao `POST /v3/customers` da `AsaasFalsa` contém `notificationDisabled: true`.

---

### 3. Motor único de Troca de Plano + Plano Anual com `USO_MENSAL` de alunos

**Experiência.** Mudar uma consultoria de `Starter` para `Premium` ou `Pro` (pelo painel ou, no Passo 5, pelo app) libera o novo limite de alunos/equipe/IA **na hora**, sem gerar boleto quebrado de centavos proporcionais, aplicando o novo preço na fatura seguinte do dia 1. E quem fecha o **Plano Anual** paga a base anual (à vista ou em até 12× com juros configuráveis `TREINADOR` | `PLATAFORMA`) e recebe todo dia 1 apenas a cobrança mensal dos alunos ativos (`pico do mês anterior × valor por aluno`) e eventuais adicionais mensais.

**Implementação.**

1. **Simplificar e unificar a Troca de Plano no produto `TREINOS`:**
   - Criar operação clara `trocarPlanoSemProporcional` para upgrades de `TREINOS` (e oferecer como padrão no painel da Central ao trocar plano de consultoria ativa): atualiza `plano`, `valor`, `precoPorAluno` e publica `DireitosInstancia` **imediatamente**, recalculando as cobranças abertas não vencidas do próximo ciclo (sem criar `TrocaImediata` pendente de pagamento);
   - Para downgrade (`Pro → Premium → Starter`), agendar para o dia 1 do próximo ciclo (`alterarPlano` existente), avisando se o número atual de alunos ativos ou membros da equipe excede o teto do plano menor (que no app só barra novos cadastros, sem apagar dados).
2. **Destravar `Periodicidade.ANUAL` com `Cobranca.Tipo.USO_MENSAL`:**
   - Migration adicionando `USO_MENSAL` ao check de `cobranca.tipo` (e índice único parcial de competência mensal para `USO_MENSAL` separado do `PERIODO` anual);
   - Remover o bloqueio de `ANUAL` em `Plano.exigirPeriodicidadeCompativel` (mantendo bloqueio apenas para `TRIMESTRAL`/`SEMESTRAL` se não usados);
   - Ajustar `BillingService`:
     - Na contratação `ANUAL`, a cobrança `PERIODO` (competência de 12 meses) leva **somente** `CobrancaItem.plano` com a base anual (`R$ 797`, `R$ 997` ou `R$ 1.897`), permitindo parcelamento no checkout Asaas conforme `contratacao.getJurosDoParcelamento()`;
     - No dia 1 de cada mês (a partir do mês seguinte ao início da contratação — preservando a regra de 1º mês sem cobrar alunos), `BillingJob` / `gerarCobrancas` gera uma cobrança `USO_MENSAL` daquele mês contendo o item `ALUNOS` (`pico de N-1 × precoPorAluno`) + `ContratacaoAdicional` mensais ativos (`Pessoa extra na equipe`, futuros `Pacotes de IA`). Se a soma dos itens mensais for `R$ 0,00` (ex.: 0 alunos no mês anterior e nenhum adicional), não emite cobrança vazia.

**Aceite.** Contratar `Starter Anual` (R$ 797) gera 1 cobrança `PERIODO` de R$ 797,00 (sem linha de alunos); no dia 1 do 2º mês, com pico medido de 20 alunos em N-1, nasce automaticamente 1 cobrança `USO_MENSAL` de `20 × R$ 1,50 = R$ 30,00`. Fazer upgrade de `Starter` para `Premium` no dia 18 libera limite de 150 alunos no outbox no mesmo segundo sem gerar boleto proporcional de 12 dias.

---

### 4. Ficha 360° da Consultoria e Enxugamento do Painel da Central (`central-api-front`)

**Experiência.** O operador resolve 95% da rotina comercial sem sair de duas telas: o **Funil & Testes** (quem ainda não fechou) e a **Lista / Ficha 360° de Consultorias** (visão única com tudo da consultoria numa página só). O menu lateral deixa de exibir 21 itens de ERP e passa a destacar apenas as 5 áreas operacionais do dia a dia.

**Implementação (`central-api-back` leitura agregada + `central-api-front`).**

1. **Endpoint agregado de leitura `GET /consultorias-visao` e `GET /contratacoes/{id}/visao-360` (ou enriquecimento de `FichaClienteService`):**
   - Retorna numa chamada só: dados do cliente/consultoria + contatos/WhatsApp + estado da contratação e dias restantes de teste + consumo atual (`alunos_ativos`, `membros_equipe`, futuro `creditos_ia` e saúde do último sync HMAC) + últimas cobranças com atalho de link/Pix + notas/retornos do CRM vinculados.
2. **Tela Ficha 360° no painel Angular:**
   - Substitui a peregrinação entre `/interessados/:id`, `/clientes/:id`, `/contratacoes/:id` e `/contratacoes/:id/consumo`:
     - **Topo:** Nome da consultoria + Nome do treinador + botão WhatsApp 1-clique + selo claro (*Teste: faltam 4 dias*, *Ativa · Starter*, *Inadimplente há 3 dias*);
     - **Barra de ações rápidas:** `[Ativar assinatura]` (se em teste) ou `[Mudar plano]`, `[+ Adicional / Créditos]`, `[Prorrogar teste / Isentar]`, `[Código de suporte]`;
     - **Grade principal (2 colunas):** à esquerda, **Plano, Limites & Consumo ao vivo** + **Faturas (com botão Copiar Pix / Link Asaas direto na linha)**; à direita, **Cadastro fiscal editável inline** + **Linha do tempo / Notas e Retornos do CRM**.
3. **Reorganização do menu lateral (`navegacao.ts`):**
   - **Menu principal (sempre visível):**
     1. `Hoje` (testes vencendo em 48h, retornos do dia, inadimplentes e falhas de entrega)
     2. `Funil & Testes` (Kanban de Interessados + coluna `Em teste` com botão direto de Ativar)
     3. `Assinaturas` (tabela unificada das consultorias em teste, ativas, inadimplentes e canceladas → abre a Ficha 360°)
     4. `Cobranças`
     5. `Planos e adicionais`
   - **Seção recolhida `Mais / Administração`** (fechada por padrão, acessível também pelo `Ctrl+K`): *Clientes (cadastro bruto), Instâncias, Parceiros, Financeiro interno / Contas bancárias / Relatórios DRE, Indicadores, Pagamentos e Split, Link de inscrição, Respostas prontas, Infraestrutura & Storage e Logs*.

**Aceite.** A partir da tela `Hoje` ou de `Assinaturas`, o operador abre uma consultoria em teste, confere quantos alunos ela já cadastrou no Overtraining, ativa o plano `Premium`, copia o link de pagamento Asaas e registra uma nota de atendimento **sem trocar de rota nenhuma vez**. `npm run lint`, `format:check`, `npm test`, `build:prod` e Playwright E2E do painel passam verdes.

---

### 5. Religação do Autoatendimento no App + Suporte limpo a Adicionais (Equipe e Créditos de IA)

**Experiência.** Com o motor comercial da Central limpo e consistente entre WhatsApp e API, você pode manter o botão de WhatsApp como apoio consultivo **e** religar quando quiser a contratação/upgrade em 1 clique direto na tela *Assinatura e faturas* do Overtraining — já preparada para somar adicionais mensais (`Pessoa extra na equipe` por R$ 19,90/mês e `Pacotes de Créditos de IA` do plano [assistente-operacional-ia.md](assistente-operacional-ia.md)) e recargas avulsas.

**Implementação.**

1. Alinhar `AssinaturaService` (contrato v1, seção 6.7) ao motor único do Passo 3: aceitar também `Periodicidade.ANUAL`, permitir troca/upgrade de plano para consultoria já `ATIVA` (`POST /integracao/v1/produtos/{produto}/instancias/{idExterno}/troca-plano`, aplicando o novo limite na hora e cobrando na próxima fatura) e contratação/remoção de adicionais recorrentes (`membros_equipe`, `creditos_ia`).
2. No `consultoria-app` (`TelaMinhaConta` / `CartaoAssinarOnline` + `useAvisoDoPlano`):
   - No aviso de `409 LIMITE_DO_PLANO` (alunos, equipe ou `CREDITOS_IA_ESGOTADOS`), oferecer upgrade de plano ou adicional em 1 clique (quando `TREINOS_CONTA_CONTRATAR_E_PAGAR_NO_APP=true` e `pagarPermitidoNaPlataforma`, mantendo atalho secundário "Falar no WhatsApp" e modo somente informativo nas lojas mobile com chave desligada).

**Aceite.** Treinador em `TRIAL` assina `Starter` (Mensal ou Anual) sozinho pelo app, paga no Pix transparente Asaas e vira `ATIVA` + `CONVERTIDO` no CRM automaticamente; ao bater 30 alunos, faz upgrade para `Premium` em 1 clique, cadastra o 31º aluno na mesma hora e a fatura do dia 1 seguinte já reflete a base e o preço por aluno do `Premium`.

---

## Validação de cada entrega

- Seguir estritamente o `AGENTS.md` de `GustavoToebe/central` (branches curtas + PR, nunca `--force` nem rebase, um commit único quando alterar API + `contrato-api.json` + tipos gerados do Angular, `mvn clean verify` em `central-api-back/` e `lint` + `format:check` + `test` + `build:prod` + Playwright em `central-api-front/`).
- No `consultoria-app`, manter `mvn verify` + `typecheck` + `lint` + `jest` + e2e de `assinatura-e-faturas` e `minha-conta-asaas` verdes.
- Garantir em todos os fluxos que toda mudança em `Contratacao` publique `DireitosInstancia` + `EventoSaida` na mesma transação e que nenhum CPF/CNPJ, e-mail, WhatsApp ou endereço apareça em logs ou mensagens de erro (`ErroDoBancoSemDetalheIntegrationTest`).

## Fora do escopo

- Alterar o motor de cobrança dos alunos do treinador dentro do `consultoria-app` (`pagamentos/` do treinador continua intocado).
- Apagar tabelas dos módulos contábeis/parceiros da Central (eles apenas saem do caminho principal da UI no Passo 4, sem risco de regressão em migrations já aplicadas em produção).

## O que ficou para trás

- Nenhuma entrega iniciada. Antes de executar o Passo 0, aguardar autorização do Gustavo para arquivar a pasta antiga `C:\Users\gusta\Documents\central` e avançar `C:\Users\gusta\Documents\central-unificada` para a `origin/main`.
