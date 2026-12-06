# Reengajamento automático (push de volta ao treino) e constância do aluno

Situação: Em produção (main `f11955fc`, PR #159, 05/12/2026) · Correções pós-revisão: branch `fix/reengajamento-pasta-sem-fim` · Atualizado: 05/12/2026

Fonte: pedido do Gustavo de 05/12/2026 (anúncio da Master Training) e as respostas dele na rodada de perguntas do mesmo dia. Validade: vale enquanto a `main` não ganhar outra migration `V140` nem mudar `PainelService.alunosSemRegistro`; conferir antes de retomar.

## Objetivo
Quem sumiu do treino por N dias recebe, uma vez por sumiço, um push de volta ao treino, ligado e configurado pelo treinador (padrão desligado). O cartão "Seu ano de treinos" do aluno ganha um número de constância em semanas seguidas.

## O que já existe (reaproveitado)
- Cartão "Sem registro há N dias" e folha: `PainelService.alunosSemRegistro` (fonte: último `ExecucaoSerie.data`; só aluno com `usuario_id`), `folhaSemRegistro` em `dominio/painelDoInicio.ts`, preferência `diasSemRegistro` (3, 7, 14, 30; padrão 7).
- Envio: `PushDoExpo` (`TREINOS_PUSH_HABILITADO`), tokens em `push_token`. Padrão de rotina: `LembretesDeCobranca` e `AvisosDeCompromissoRetencao`.
- Mapa do aluno: `MapaDeTreinos.tsx`, `useMapaDeTreinos.ts`, `dominio/mapaDeTreinos.ts` (API de 12 meses + conclusões só no aparelho).
- Não existe opt-out geral de lembretes do aluno (só `lembretes_cobranca_desligados_em`, da cobrança, que NÃO se reaproveita aqui).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| R1 | Métrica de constância | Semanas seguidas com treino (segunda a domingo, como o mapa); a semana em andamento não quebra a sequência | Gustavo, 05/12 |
| R2 | Dias padrão sem registro | 7 (editável por consultoria: só 3, 7 ou 14; o 30 saiu em 05/12 porque o token de push some com 30 dias; API, CHECK da V140 e app) | Gustavo, 05/12 |
| R3 | Horário do envio | 10h de Brasília, uma rotina por dia | Gustavo, 05/12 |
| R4 | Opt-out do aluno | Primeira versão sem chave nova para o aluno; o controle fica com o treinador (ligado/desligado, dias, texto; nasce desligado); no máximo 1 push por sumiço. Chave do aluno "Aviso de volta ao treino" fica em Pendências soltas ("se alguém reclamar") | Gustavo, 05/12 |
| R5 | Texto padrão | "Oi, {primeiro_nome}! Faz alguns dias que você não registra um treino. Que tal voltar hoje? Seu treino na {consultoria} está esperando." (placeholders `{primeiro_nome}` e `{consultoria}`, máx. 300 caracteres, editável com prévia "Como o aluno vê") | Claude, proposta (editável na tela) |
| R6 | Aluno que nunca registrou | Fica de fora: é onboarding, não sumiço; o aviso exige um último registro anterior ao limite | Claude, proposta; a confirmar |
| R7 | Permissão | `PERM_MARCA_ALTERAR` + administrador (configuração da consultoria), não FINANCEIRO; sem permissão nova no catálogo | Gustavo, 05/12 |
| R8 | Canal | Só push. WhatsApp entra depois, quando o roteiro da Meta (`whatsapp-roteiro-meta.md`) rodar | Gustavo, 05/12 |
| R9 | Idempotência | Tabela `reengajamento_aviso` com `UNIQUE (aluno_id, ultimo_registro)`: reserva antes de enviar; se nenhum token receber, apaga a reserva | Claude, proposta |

## Contrato (back ↔ app)
- Migration `V140__reengajamento_automatico.sql` (a última em `origin/main` é V139): `reengajamento_configuracao` (por consultoria: `ligado` padrão false, `dias` padrão 7, `texto`, `versao`) e `reengajamento_aviso` (`aluno_id`, `ultimo_registro`, `enviado_em`), ambas com `consultoria_id` e `@TenantId`.
- `GET` e `PUT /reengajamento/configuracao` → `{ ligado, dias, texto, versao }`; 409 `CONFLITO_EDICAO` por versão; auditoria da mudança.
- Rotina `@Scheduled(cron "0 0 10 * * *", zone Fuso.ID)` com chave `TREINOS_REENGAJAMENTO_AGENDADO`; só consultoria com `ligado`; elegível = aluno ativo, não anonimizado, com `usuario_id`, acesso ativo, pasta vigente, token de push e último registro anterior a hoje − dias.
- `PainelService.AlunoSemRegistro` ganha `avisoEnviadoEm` (nulo se nunca); a folha "Sem registro" mostra "Aviso enviado em dd/mm".

## Passos
- [x] 1. Plano e perguntas (este arquivo) — commit: pendente (ramo `reengajamento-automatico`, sem commit em 05/12)
- [x] 2. API: migration V140, configuração, rotina, `avisoEnviadoEm` no painel, testes — evidência: `ReengajamentoAutomaticoIntegrationTest` 13/13; `mvn verify` completo no `pre-merge/05-12`: 4481 testes verdes (05/12)
- [x] 3. Regra pura `dominio/reengajamento.ts` com teste (prévia, validação, frases) — commit: —
- [x] 4. Tela de configuração do treinador e folha "Sem registro" com o aviso, e2e — commit: —
- [x] 5. Constância: `dominio/constanciaDeTreinos.ts` com teste, linha no cartão "Seu ano de treinos", e2e — commit: —
- [x] 6. Testes da API da frente (56, incluindo ArquiteturaTest, Flyway, papéis do banco e os três do reengajamento), typecheck, lint (0 erros), jest (710 suítes) e e2e `reengajamento.spec.ts` (163 passando com a suíte das telas); capturas em 390 e 1280 px nos temas claro, escuro e areia e em contraste alto (05/12, só as telas novas) — o `mvn verify` completo roda uma vez só no ramo `pre-merge/05-12`, com as demais frentes (decisão de 05/12) — evidência: log local desta sessão, sem commit ainda
- [~] 7. Revisão independente (migration e envio ao aluno) antes do merge — revisor independente leu o diff da API em 05/12: sem bloqueio de isolamento ou migration; corrigidos a reserva não liberada em exceção e os ids no log; o restante está em "O que ficou para trás". Falta reconferir depois do `mvn verify`.

## Aceitação
- Desligado por padrão: nenhuma consultoria envia nada sem o treinador ligar.
- Um aluno elegível recebe 1 push no 10h; rodar de novo no mesmo dia ou no dia seguinte não repete; depois de novo registro e novo sumiço, volta a avisar.
- Inativo, anonimizado, sem app, acesso desativado, sem pasta vigente, sem token e outra consultoria: nada enviado.
- Mudança de configuração auditada; sem permissão, 403; isolamento por `consultoria_id`.
- Constância conta as conclusões que ainda estão só no aparelho; semana corrente vazia não zera a sequência.
- Nada de dado pessoal em log, teste ou plano.

## Merge e deploy (atenção)
- Pode conflitar com a frente da lista de espera: `application.yml`, `docs/planos/README.md`; a migration V140 é só desta frente; contagens de migrations nos testes (`FlywayMigrationIntegrationTest`, `PapeisBancoIntegrationTest`) são só desta frente.
- Revisão independente obrigatória (migration e envio ao aluno). Merge só com o ok do Gustavo; sem deploy e sem OTA nesta sessão.

## Fora do escopo
- WhatsApp (R8); chave do aluno (R4); dias seguidos (R1); reengajar quem nunca registrou (R6).

## O que ficou para trás
- Chave do aluno "Aviso de volta ao treino", se alguém reclamar (R4).
- [decidido 05/12] Permissão: `MARCA_ALTERAR` + perfil Administrador, para ler e para salvar (a regra da Marca; o texto vai a todos os alunos e não é assunto do Financeiro). Sem permissão nova; tela e cartão seguem a guarda da Marca (`rotasDasConfiguracoes`).
- [feito 05/12] `dias` só 3, 7 ou 14 (API `DIAS_PERMITIDOS`, CHECK da V140, app `OPCOES_DIAS_DO_REENGAJAMENTO`).
- [aceito, Gustavo 05/12] Timeout ambíguo do Expo libera a reserva e pode repetir o push no dia seguinte (risco baixo com uma instância).
- [feito 05/12] Corpo montado cortado em 300 caracteres (`TextoDoReengajamento.MAXIMO_DO_CORPO`, por ponto de código, termina em "…").
- [feito 05/12] Consultoria suspensa (`direitos_locais`: acesso não liberado, `BLOQUEADA` ou `CANCELADA`, a mesma regra da vitrine em `DireitosLocais.suspensa()`) não envia; sem linha, não é suspensa; erro ao ler = não envia.
- [aceito, Gustavo 05/12] `acesso_desativado_em` não é reconferido na hora do envio (janela de segundos).
- [aceito, Gustavo 05/12] N+1 no planejamento e uma chamada ao Expo por aluno, em sequência; aceitável por enquanto.
- [feito 05/12, pós-deploy] `ObjectOptimisticLockingFailureException` na edição concorrente da configuração vira 409 `CONFLITO_EDICAO` (os lembretes de cobrança ainda têm a mesma brecha).
- LGPD: `reengajamento_aviso` não entra na exportação do aluno nem tem retenção (só ids e datas; cascata com o aluno).
- [feito 05/12] Pasta vencida não recebe: só pasta vigente com `fim >= hoje` (o dia do fim ainda vale). Desvio: o Gustavo disse "ou sem fim", mas a regra única `PastaVigente` já exige `fim`, então pasta sem fim nunca é vigente (nem aqui nem na atualização); não mudei a regra compartilhada. [corrigido 05/12, pós-deploy] A rotina usa `PastaVigente.ativa` (mesma regra sem exigir fim): pasta sem fim recebe; teste `pastaSemFimRecebe`.
- Contraste alto e tema areia: uma captura da tela nova por tema em `app/capturas/reengajamento/` (decisão de 05/12: só as telas novas).
