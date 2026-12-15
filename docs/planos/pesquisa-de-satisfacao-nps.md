# Pesquisa de satisfação da consultoria (NPS)

Situação: Entregue no branch (07/12/2026), integrada com a `main` · Onde: branch `feat/pesquisa-satisfacao` (worktree própria, sem push) · Prioridade: baixa · Atualizado: 07/12/2026

## Objetivo
Dar à consultoria um radar de retenção dentro do app: um fluxo de 3 passos (< 1 minuto) para o aluno, e para o treinador o NPS do período, a média por área e a lista de alunos que relataram atrito. Nunca bloqueia o treino do aluno.

## Limites desta sessão (modo leve, 07/12)
- Um agente por vez; sem ondas. Durante o trabalho só rodam `mvn -Dtest=<classes da frente>` e um spec e2e por vez com `--workers=1`. `mvn verify` e jest completos rodam UMA vez no fim, e só com a outra sessão sem `mvn`/e2e rodando.
- Sem push, PR nem merge (a sessão Handoff sobe). A ligação com o Início do treinador, o `AGENTS.md` e o `docs/planos/README.md` ficaram para depois da integração com a `main` e foram feitas no passo 6 (07/12).
- Migration única, número provisório **V142** (a V141 e a V142 já estão tomadas por outras frentes; a maior da `main` hoje é a V140). Renumerar no merge e subir o total em `FlywayMigrationIntegrationTest` e `PapeisBancoIntegrationTest`.

## Decisões

| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | **Três passos** | **Passo 1:** nota `0..10` obrigatória + motivo (texto opcional, até 1.000 caracteres) + "Você nos autoriza a entrar em contato por conta da sua resposta?" (`Sim`/`Não` obrigatório). **Passo 2:** nota `0..10` ou `N/A` para cada área ativa. **Passo 3:** "Você teve algum problema com a gente?" (`Sim`/`Não` obrigatório); o campo "Conte o que aconteceu" (até 1.000 caracteres, opcional) **só aparece com `Sim`**, e trocar para `Não` limpa o relato. | Gustavo, 07/12 |
| D2 | **Áreas fixas, com liga/desliga** | 5 áreas padrão **fixas** (código estável): `MONTAGEM_TREINOS` "Montagem dos treinos", `DIETA` "Dieta e alimentação", `ATENDIMENTO` "Atendimento e suporte", `PRAZO_ATUALIZACOES` "Prazo das atualizações", `APLICATIVO` "Uso do aplicativo". O treinador só liga/desliga cada uma. Todas desligadas = o Passo 2 é pulado (fluxo de 2 passos). A resposta **guarda o nome da área** (e o código) no envio, então mudar o texto depois não distorce o histórico. Criar, renomear, reordenar e o teto de 12 áreas ficam para **depois**. | Gustavo, 07/12 |
| D3 | **Chave por consultoria, desligada por padrão** | `satisfacao_configuracao.ligada` (padrão `false`; sem linha = desligada), ligada só pelo Administrador (`SATISFACAO_ALTERAR`), no padrão do reengajamento (V140). Sem variável de ambiente global nova. Desligada: o aluno não vê convite, `Pedir` responde `409 SATISFACAO_DESLIGADA`, e o treinador ainda lê o histórico e vê o interruptor. | Gustavo, 07/12 |
| D4 | **Convite, prazo e anti-spam** | A pesquisa só nasce por convite: o botão "Pedir avaliação" (todos os alunos ativos; filtro por tags fica para depois) cria um `satisfacao_convite` por aluno, **um push único** ao aluno (tipo `SATISFACAO`, enviado **depois do commit**, com os tokens em lote por chamada ao Expo; "respeitar a preferência de notificações" = só quem ligou "Avisar no celular" no app, isto é, tem token registrado: o aluno não tem preferência por tipo de aviso e esta versão não cria uma; vale `TREINOS_PUSH_HABILITADO`) e o cartão no Início. O convite **expira em 14 dias** sem resposta. "Agora não" esconde o cartão por **3 dias** e ele volta até expirar. **Anti-spam de 30 dias:** nunca convida aluno inativo, anonimizado, sem conta no app, com o acesso desativado (`MANUAL` ou pausado por `ATRASO`, que a API barraria) ou que recebeu convite (aberto, respondido ou expirado) nos últimos 30 dias; o endpoint devolve `{convidados, ignorados}`. Convite expirado conta como não respondido na taxa. O disparo automático por tempo de casa fica para **depois**. | Gustavo, 07/12 |
| D5 | **Identificado, com transparência (LGPD)** | Pesquisa identificada, não anônima. A primeira tela mostra "Sua resposta chega à consultoria com o seu nome." (texto trocado em 15/12, decisão do Gustavo) Permissões novas e sensíveis em `CatalogoPermissoes` (módulo `Satisfação`): `SATISFACAO_LER` (depende de `ALUNO_LER`) e `SATISFACAO_ALTERAR` (depende de `SATISFACAO_LER`); nenhum perfil padrão da equipe as recebe, só o Administrador. | Gustavo, 07/12 |
| D6 | **Resultado do treinador** | NPS do período = `round(%promotores(9–10) − %detratores(0–6))`, mais a contagem por faixa (promotores, neutros 7–8, detratores) e a **taxa de resposta** = respondidas ÷ convidadas no período (expirado e em aberto contam como não respondido). **Média por área** ignorando `N/A`. Lista com nota, motivo e "teve problema", filtros **"Autorizou contato"** e **"Teve problema"** (e "Precisam de atenção") e **botão de WhatsApp só com `autorizaContato = true`** (o telefone só sai na API nesse caso). Com **menos de 5 respostas** no período os números aparecem com o aviso "poucas respostas". Sem respostas: `nps` e médias `null` ("—"), nunca `0`. | Gustavo, 07/12 |
| D7 | **Ligação com a Atenção (sem motor novo)** | Tipo novo `NOTA_BAIXA` (rótulo "Avaliação baixa"; `AVALIACAO_BAIXA` tem 15 caracteres e `regra_de_atencao.tipo` é `varchar(14)`) em `TipoDeRegra`, no molde da `NOTA_NO_TREINO` (sem pergunta nem limite; CHECK de `regra_de_atencao.tipo` refeito na V142). Ao ligar a pesquisa, a regra "Avaliação baixa" é criada **ativa** se ainda não existir (depois o Administrador pode desligá-la nas Regras de atenção, e a exceção por aluno da V114 vale). Resposta com nota 0–6 **ou** "teve problema = Sim", com a regra ligada e a chave `TREINOS_REGRAS_ATENCAO_HABILITADO` ligada, grava `atencao = true` e o aluno entra na lista "Precisam de atenção" da Satisfação. **Onde está a "lista de Atenção" hoje:** só as Atualizações (`comAtencao`, presa a uma atualização) e o cartão "Notas para ver" do Início do treinador (bloqueado nesta sessão); como a avaliação não é atualização, a superfície desta versão é o filtro da Satisfação, e o cartão do Início é o passo 6. O editor de Regras de atenção (`dominio/regrasDeAtencao.ts`) ganha o tipo, e salvar a lista de regras mantém a regra criada (teste). **Push ao treinador: depois** (exigiria tipo novo na fila e no job do Expo; não é trivial). A ligação com o cartão do Início do treinador fica para o fim, depois do rebase. | Gustavo, 07/12 |
| D8 | **Zero escrita em `GET`, sem job novo** | Elegibilidade do aluno em leitura pura (`GET /aluno/satisfacao/pendente`). Expiração é calculada na leitura (`expira_em`), sem rotina. Sem exceção nova em `SQL_NATIVO_PERMITIDO`, exceto a limpeza na anonimização. | Sessão, 07/12 |
| D9 | **LGPD** | `motivo` e `relato_problema` são dados sensíveis: nunca em log, auditoria, erro ou `toString()`. Anonimizar e "Excluir minha conta" limpam `motivo`, `relato_problema` e `autoriza_contato` e preservam os números (vale com a pesquisa desligada). A exportação do aluno ganha a seção `satisfacao` (mesma permissão de leitura do aluno sensível). | Regra do repositório |

## Fora desta versão (registrado)
- NPS de todas as consultorias na Central; comparação entre períodos.
- Áreas personalizadas (criar, renomear, reordenar, teto de 12) e a tabela de áreas.
- Pesquisa anônima; link público fora do app.
- Disparo automático por tempo de casa; filtro de convite por tags; "marcar como visto".
- Push ao treinador na avaliação baixa.

## Modelo de dados (`V142__pesquisa_de_satisfacao.sql`, renumerada da V190 no merge com a main)
1. `satisfacao_configuracao` (`@TenantId`, uma por consultoria, criada sob demanda): `ligada boolean DEFAULT false`, `areas_desligadas text[] DEFAULT '{}'` com CHECK de que só tem códigos das 5 áreas, `versao`, datas, `UNIQUE (consultoria_id)`.
2. `satisfacao_convite`: `id`, `consultoria_id`, `aluno_id` (FK composta com `ON DELETE CASCADE`), `criado_em`, `expira_em` (= criado + 14 dias), `adiado_ate` (nulo ou até quando o cartão fica escondido), `respondido_em`. Índices `(consultoria_id, criado_em)` e `(consultoria_id, aluno_id, criado_em DESC)`.
3. `satisfacao_resposta`: `id`, `consultoria_id`, `aluno_id`, `convite_id` (único), `nota_geral 0..10`, `motivo varchar(1000)`, `autoriza_contato`, `teve_problema`, `relato_problema varchar(1000)` (`CHECK (teve_problema OR relato_problema IS NULL)`), `atencao boolean`, `criado_em`.
4. `satisfacao_resposta_area`: `resposta_id` (cascade), `area_codigo`, `area_nome`, `ordem`, `nao_se_aplica`, `nota` (`CHECK` de coerência com `N/A`), `UNIQUE (resposta_id, area_codigo)`.
5. `regra_de_atencao.tipo` ganha `NOTA_BAIXA`; `push_envio` não muda. GRANT para o papel do app como nas outras migrations.

## Contratos da API (`br.com.treinos.api.satisfacao`)
Isolamento por `@TenantId` (outra consultoria = 404).
- Aluno (`hasRole('ALUNO')`): `GET /aluno/satisfacao/pendente` → `{disponivel, conviteId, areas:[{codigo,nome}]}`; `POST /aluno/satisfacao/adiar` → 204 (esconde 3 dias, idempotente); `POST /aluno/satisfacao/responder` → 201/200 idempotente por convite, `404 SEM_CONVITE`, `422 SATISFACAO_INVALIDA` com `fieldErrors` (nunca repete texto do aluno).
- Equipe: `GET /satisfacao/painel?de=&ate=` e `GET /satisfacao/respostas?filtro=TODAS|ATENCAO|CONTATO|PROBLEMA&de=&ate=&pagina=` (`PERM_SATISFACAO_LER`); `GET|PUT /satisfacao/configuracao` (`LER` / `ALTERAR`, versão e `409 CONFLITO_EDICAO`, auditoria `SATISFACAO_CONFIGURADA` de resumo fixo); `POST /satisfacao/pedir` (`ALTERAR`) → `{convidados, ignorados}`, auditoria `SATISFACAO_PEDIDA`.

## App
- Aluno: `CartaoSatisfacao` no Início (só online, cartão neutro, "Avaliar agora" / "Agora não"), tela `/aluno/satisfacao` em 3 passos com `ReguaDeNota` acessível (alvo 44 px, `radio`, "Nota 8 de 10", "Não se aplica"), `dominio/satisfacao.ts` com a regra pura e Jest.
- Treinador: entrada "Satisfação" no grupo Negócio do menu (permissão `SATISFACAO_LER`), tela `/treinador/satisfacao` (interruptor e áreas, resumo, taxa de resposta, média por área, lista e filtros, "poucas respostas", WhatsApp), `ⓘ` do cabeçalho, seção na Ajuda + `node scripts/guias/gerar.mjs`, espelhos de permissões e auditoria.

## Passos de implementação
- [x] 1. Migration V142, permissões, pacote `satisfacao`, `NOTA_BAIXA`, LGPD, `ArquiteturaTest`, contagens — **feito**, commit `f108dbba`
- [x] 2. `SatisfacaoIntegrationTest` (anti-spam de 30 dias, expiração, adiar, `autorizaContato`/telefone, isolamento, 403 sem `SATISFACAO_*`, atenção, desligada) e privacidade (exportação e anonimização) — **feito**: `SatisfacaoIntegrationTest` 12/12 em `f108dbba`; caso de `NOTA_BAIXA` mantida ao salvar a lista em `32f99679` (`RegrasDeAtencaoIntegrationTest` 12/12)
- [x] 3. `dominio/satisfacao.ts` + testes, App do aluno (cartão, régua, 3 passos) — **feito**: `cc12298b` (contrato e domínio), `a4eda848` (`NOTA_BAIXA` nas Regras de atenção), `81d7d3ae` (aluno + toque no push; e2e `satisfacao-do-aluno` 8/8)
- [x] 4. App do treinador, Ajuda e guias, espelhos, e2e da área (um spec, `--workers=1`) — **feito**: `d164c882` (menu, permissões, auditoria, busca, Ajuda e guia do treinador), `a3b92740` (tela; `satisfacao.spec` 12/12, `ajuda-do-cabecalho` 108/108, `menu-do-treinador` 30/30)
- [ ] 5. Verificação final única (`mvn verify`, `tsc`, lint, jest) — **parcial, por pedido da Handoff (07/12)**: sem `mvn verify` nem jest completos (ficam com a CI); só classes e specs da área. `tsc` e eslint dos arquivos tocados limpos
- [x] 6. Bloco `satisfacao` no Início do treinador (`BLOCOS_DO_PAINEL`, `blocoSatisfacao`, vaga `satisfacao:todos|meus` em `useFontesDoPainel`; o bloco ignora "Meus" e não tem funil), entrada no `AGENTS.md` e em `docs/planos/README.md` — **feito** (07/12/2026), commit do passo 6 no branch; `e2e/inicio-satisfacao.spec.ts` 4/4 (390 e 1280, sem `SATISFACAO_LER`, zero respostas), `painelDoInicio.test` e `preferencias.test` verdes

## Decisões do Gustavo depois da entrega (07/12/2026, "Pode fazer por gentileza")
| # | Decisão |
|---|---|
| E1 | **Régua de nota do aluno neutra**: sem o fio colorido de situação embaixo do número; a seleção e os números usam o estilo de seleção que já existe (`SeletorDeNota`). Cor só do lado do treinador, nos resultados, onde for sinal de situação. |
| E2 | **Período padrão de 90 dias** na tela do treinador: mantido. |
| E3 | **Textos mantidos**: "Podemos entrar em contato com você sobre esta resposta?" e o botão "Avaliar". |
| E4 | **O envio nunca devolve 409**: resposta repetida ou fora do prazo vira 404 `SEM_CONVITE`, sem erro na tela. Mantido. |
| E5 | **Guia do aluno em PDF sem seção da pesquisa**: mantido. |

## Integração com a main (07/12/2026)
- Merge de `origin/main` (306a0c3f, com a inadimplência #172 e a V141). Migration renumerada para a **V142** (`git mv`); o `ck_regra_atencao_tipo` mantém `PAGAMENTO_ATRASADO` e soma `NOTA_BAIXA`. `NOTA_BAIXA` não tem número, então fica fora do `ck_regra_atencao_limite` e a faixa 0..60 da V141 não a afeta.
- `NOTA_BAIXA` entra no grupo "No app" das Regras de atenção (GRUPOS_DE_REGRA); a contagem passou a "de 9" nos testes e e2e.

## O que ficou para trás
- Verificado só por classe e spec (modo leve): o `mvn verify` e o jest completos ficam para a CI do PR.
- Não verificado: celular nativo, toque real no push, 1920 px e ultralarga, temas areia e contraste alto, página 2 da paginação, motivo ou relato muito longo sem espaços.
- `BarraDeSalvar` é importada de `financeiro/AjustesDaAba`; poderia ir para `ui/`.
