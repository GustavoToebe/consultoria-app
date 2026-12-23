# Over: ações sensíveis (dinheiro, exclusão, permissões), 22/12

Decisão do Gustavo em 22/12: o Over pode tratar as três áreas **desde que sempre faça dupla checagem** com a pessoa e **deixe isso nos logs**. Publicar continua só pelo botão. Base: branch `assistente-over-22-12`. Plano feito no Opus; alto risco: revisão independente antes de subir.

## Desenho
- O modelo **só propõe**. Quem executa é a **rota comum**, com a permissão da própria pessoa (`@PreAuthorize`, travas e interceptors de sempre).
- Proposta guardada no servidor (`agente_proposta`): id, dono, 15 min, uso único, isolada por consultoria.
- **O modelo não escreve resumo, alvo nem efeito**: o servidor monta a partir do banco, com a permissão atual, sem gravar valor na proposta.
- Trava contra texto injetado fora do prompt: só cria proposta se as 2 últimas mensagens **da pessoa** tiverem o verbo da ação e o alvo for o aluno em foco ou citado pelo nome nelas. No máximo 1 proposta por mensagem.
- A ferramenta chama `AlunosDoEscopo.exigir(alunoId)`. Sessão de suporte da Central não recebe as ferramentas nem confirma.
- Cabeçalho `X-Treinos-Agente-Proposta` inválido = **409, não executa**.

### Conferido antes de codar (22/12, base `234be291c`)
- **A `versao` do plano sobe ao publicar:** sim (`PlanoBase` tem `@Version`; publicar e agendar gravam o plano). `DELETE ...?versao=` basta contra o plano publicado depois do cartão, inclusive depois da 2ª confirmação.
- **Ordem dos interceptors:** todos os comuns têm ordem 0, sem garantia entre si. O da execução ganhou `LOWEST_PRECEDENCE`: roda depois de todos, então trava nenhuma é pulada e proposta nenhuma é gasta por eles.
- **ArchUnit:** fora de `pagamentos` ninguém depende de `CobrancaAluno*`. A leitura do cartão passa por `pagamentos/CobrancaParaOAssistente` (só leitura; a regra ficou como estava).
- **Acrescentado:** a data e a forma também têm de estar no que a pessoa escreveu; nome que serve a dois alunos não escolhe nenhum; a exclusão pede também `TREINO_LER`/`DIETA_LER` e o acesso `ALUNO_LER` (o cartão mostra o que essas permissões leem); o provedor passa a receber a data de hoje, para "dia 20" virar data; o mês da cobrança que o modelo informar também tem de estar no que a pessoa escreveu (bloqueio B1 da revisão).

## Primeira leva (uma por vez, nunca em lote; todas exigem `AGENTE_USAR`)
| Área | Ação | Rota | Permissão | Condição |
| --- | --- | --- | --- | --- |
| Dinheiro | Mudar vencimento | `POST /cobrancas/{id}/vencimento` | `FINANCEIRO_LER`, `ALUNO_LER`, `FINANCEIRO_ALTERAR` | regras de `motivoSemAjuste`; o cartão avisa que o link de pagamento sai |
| Dinheiro | Registrar pagamento recebido | `POST /cobrancas/{id}/baixa-manual` | as mesmas | data e forma ditas pela pessoa |
| Exclusão | Treino ou dieta **nunca publicado** | `DELETE /planos-treino/{id}`, `/planos-dieta/{id}` | `TREINO_ALTERAR` ou `DIETA_ALTERAR`, `ALUNO_LER` | `versaoPublicada == 0`, conferido ao propor e na 2ª confirmação |
| Permissões | Desativar ou reativar o acesso do aluno ao app | `POST /alunos/{id}/acesso/desativar`, `/reativar` | `ALUNO_CONVITE` | o serviço já exige `FINANCEIRO_ALTERAR` se havia pausa por atraso |

**Fora:** estorno, contestar, manter paga, desfazer baixa (estorno nunca é automático); desconto (sem desfazer); cancelar, renegociar, contratar, encerrar, cobrança avulsa; pausar por atraso (a recusa revelaria inadimplência ao modelo); credenciais, taxas e formas de recebimento; anonimizar; plano já publicado e pasta inteira; perfil e membro da equipe (`PUT /usuarios/{id}` sem `versao`); qualquer lote.

## Contrato API ↔ app
- Ferramentas (só para quem tem a permissão): `propor_acao_cobranca {acao, alunoId, mesDoVencimento?, novoVencimento? | data?, forma?}`, `propor_exclusao_plano {alunoId, planoId, tipo}`, `propor_acesso_aluno {alunoId, acao}`. O modelo recebe só "cartão mostrado" ou um texto único de "não achei uma cobrança única" (igual para nenhuma e várias).
- Mensagem e conversa ganham `acoes: AcaoProposta[]` = `{ id, acao, area: DINHEIRO|EXCLUSAO|PERMISSOES, alunoId, titulo, alvo: string|null, efeito: string[], exigeNome, situacao, expiraEm }` (sem a permissão de agora, `alvo` nulo e `efeito` vazio); `acao`: `COBRANCA_VENCIMENTO|COBRANCA_PAGAMENTO|TREINO_EXCLUIR|DIETA_EXCLUIR|ACESSO_DESATIVAR|ACESSO_REATIVAR`; `situacao`: `PROPOSTA|CONFIRMADA|LIBERADA|EXECUTANDO|EXECUTADA|FALHOU|RECUSADA|EXPIRADA` (calculada na leitura).
- Rotas (`AGENTE_USAR`, `no-store`, 404 se não for do dono): `POST /agente/propostas/{id}/confirmar {etapa:1}` devolve a proposta relida (pode repetir até a etapa 2: é o que o app faz depois de um `CONFLITO_EDICAO`); `{etapa:2, nomeDigitado?}` devolve `{ requisicao: { metodo, caminho, corpo } }` já com a `versao` (`corpo` nulo = sem corpo; na exclusão a `versao` vai no `caminho`); `POST .../recusar`; `GET /agente/propostas/{id}`. 409 `PROPOSTA_EXPIRADA|PROPOSTA_JA_USADA|PROPOSTA_FORA_DE_ORDEM|CONFLITO_EDICAO`; 422 `NOME_NAO_CONFERE` (`fieldErrors.nomeDigitado`). `CONFLITO_EDICAO` com a proposta já `FALHOU` (paga, publicada, já desativado): pedir de novo; o app relê com o `GET`. Sem a permissão, 403 e a proposta encerra.
- Execução: interceptor faz `UPDATE` condicional `LIBERADA → EXECUTANDO` (mesmo usuário, no prazo, mesmo método e caminho e, na exclusão, a mesma `versao`; 0 linhas = 409). Cabeçalho desconhecido, de outra pessoa ou para outra rota = 409 `PROPOSTA_INVALIDA`; situação errada, os 409 das confirmações. Roda depois de `TravaDosAlunosProprios` e `PagamentosInterceptor`. 2xx = `EXECUTADA`, resto = `FALHOU`. App nunca repete sozinho.
- Tela: cartão **Continuar** / **Recusar**, depois `PainelConfirmacao` repetindo alvo e efeito, com rótulo próprio; exclusão pede o nome do aluno (reconferido no servidor). "Sim" escrito não vale.

## Auditoria
`AGENTE_ACAO_PROPOSTA` (Over, a pedido de X), `AGENTE_ACAO_CONFIRMADA`, `AGENTE_ACAO_RECONFIRMADA`, `AGENTE_ACAO_RECUSADA`, `AGENTE_ACAO_NAO_EXECUTADA` (X), o evento da própria rota marcado "a pedido de" (`ViaAssistente`), e `PLANO_EXCLUIDO` (novo, vale também fora do Over). Entidade = o alvo; resumo fixo, sem valor nem data.

## Dado enviado ao provedor
Nenhum dado novo do sistema: valor, vencimento, situação de cobrança e de acesso ficam entre servidor e app (o modelo só sabe se o cartão foi mostrado ou lê uma recusa de texto fixo). Vai o que a pessoa escreve, que pode citar valores ou pagamentos. A seção 5 do aviso de privacidade diz isso e a `VERSAO` dos termos subiu para `2026-12-22` (decisão do Gustavo, 22/12): todos aceitam de novo.

## Passos
| Passo | O quê | Estado |
| --- | --- | --- |
| 1 | Auditar exclusão de plano (`PLANO_EXCLUIDO`, `versao` opcional nos 3 controllers) | pronto; `AgenteAcoesSensiveisIntegrationTest` e `ArquiteturaTest` verdes (22/12) |
| 2 | Migration `agente_proposta` (V281, número provisório; sem FK para alvo; cascata da mensagem) e total no teste (179) | pronto; `AgenteAcoesSensiveisIntegrationTest` e `ArquiteturaTest` verdes (22/12); testes de migration não repetidos nesta rodada |
| 3 | Propostas, ferramentas e rotas na API | pronto; `AgenteAcoesSensiveisIntegrationTest` e `ArquiteturaTest` verdes (22/12) |
| 4 | Interceptor de execução e cabeçalho no CORS | pronto; `AgenteAcoesSensiveisIntegrationTest` e `ArquiteturaTest` verdes (22/12) |
| 5 | App: regra em `dominio/agente.ts`, `CartaoAcaoSensivel`, espelhos de auditoria, ajuda | feito na branch (22/12) |
| 6 | Aviso, revisão independente, suíte completa (`docs/regras/api-*` feito nos passos 1 a 4) | aviso (versão `2026-12-22`) e bloqueio B1 feitos; suíte completa pendente |

## Testes da API (`AgenteAcoesSensiveisIntegrationTest`)
Sem a 2ª confirmação nada muda; etapa 2 antes da 1 = 409; expirada, usada, de outra pessoa, de outra consultoria, outro caminho; dois envios simultâneos executam uma vez; texto de aluno mandando "apague o treino" não cria proposta; sem permissão ou só com os próprios alunos; permissão retirada entre as confirmações = 403 e `NAO_EXECUTADA`; plano publicado depois do cartão não é excluído; o que vai ao provedor não tem valor nem situação de cobrança; mês de cobrança que a pessoa não escreveu é recusado; "já estava" (paga ou desativado por outro caminho) não vira executada; pausa por atraso depois do cartão pede nova leitura; sequência de eventos na auditoria.

## Limites conhecidos
- Acesso: uma pausa por atraso criada no instante entre a conferência da execução e a rota ainda passa (milissegundos).
- O corpo da requisição executada não é comparado com o confirmado (só método, caminho e a `versao` da exclusão): quem altera o pedido no meio já podia chamar a rota direto, mas o log diria "a pedido de".
- A trava por palavras não entende negação ("não apague"); quem segura são as duas confirmações.
- Se o processo cair durante a execução, a proposta fica `EXECUTANDO`, sem evento de fim.
- Aluno que sai do alcance da pessoa depois da 2ª confirmação: a trava de sempre dá 404 antes do interceptor, sem `AGENTE_ACAO_NAO_EXECUTADA`; a proposta vence sozinha.
