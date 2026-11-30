# Adoção por e-mail só do fundador da consultoria

Situação: Implementada na branch `adocao-so-do-fundador` (a partir do `main` com a V120, `60c32c39`), com `mvn verify` e relatório ao Gustavo antes do push; D1 = A e D5 = sim decididos em 29/11 · Onde: branch `adocao-so-do-fundador` (pasta `consultoria-app-adocao-fundador`) · Atualizado: 29/11/2026

## Objetivo
Fechar a brecha do convite de equipe: hoje quem tem conta própria convida `vitima@x` como Administrador, aceita o convite com a senha dele e, quando a vítima contrata pela Central, o `ProvisionamentoService` adota essa consultoria (`VINCULADO`, sem convite) e dá os direitos dela ao atacante. Depois desta frente, o provisionamento só adota quem **fundou** a consultoria. **É condição do passo 8 de `confirmacao-de-email-no-cadastro.md` (reabrir o cadastro), não do push dele.**

## Achado (revisão de 28/11, confirmado no código de `5d9df601`)
- `EquipeService.convidar` (`equipe/EquipeService.java`) devolve `codigo` e `link` a quem convida; `aceitar` cria `Usuario.treinador` com o perfil do convite e **não prova o e-mail**. Administrador só é atribuído por administrador, e o atacante é administrador da consultoria dele.
- `IntegracaoRepositorio.treinadorPorEmail` devolve `administrador = acesso_total do perfil e papel TREINADOR` e `ativo`; `ProvisionamentoService.provisionar` adota qualquer um assim. É o único uso (`ProvisionamentoService:80`).
- O cadastro novo (V120) já prova o e-mail antes de criar conta; a brecha é só o convite de equipe. Variante menor: `PUT /alunos/{id}/acesso` cria usuário ALUNO com qualquer e-mail; não há adoção (o provisionamento recusa aluno com `ADMINISTRADOR_INVALIDO`), só ocupa o e-mail (ver "Caso de suporte").

## Achado 2 (revisão do plano, 29/11, **bloqueante para a opção B**, confirmado em `EquipeService.java:89-95`)
`EquipeService.apagarPerfil` só recusa se há membro no perfil ou convite **pendente**; depois chama `convites.deleteByPerfilId(id)` (`UsuarioConviteRepository.java:14`), que apaga **todos** os convites do perfil, inclusive os já usados. Cenário dentro da própria consultoria do atacante (ele é administrador): cria o perfil P → convida `vitima@x` com P e aceita com a senha dele → promove o membro a Administrador (`alterarUsuario`, administrador pula o teto) → apaga P (ninguém mais está em P e não há convite pendente) → o convite usado some, o critério da opção B passa a dizer "fundador" e a contratação da vítima é adotada. Acontece também sem ataque (membro promovido e perfil antigo apagado). Por isso a opção A (critério positivo, sem depender da linha do convite) é a recomendada.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Regra de fundador | **Duas opções, a decidir.** **(A) recomendada:** fundador = o TREINADOR **mais antigo** da consultoria (`criado_em`, depois `id`); só ele é adotável (`VINCULADO`), os demais `422 ADMINISTRADOR_INVALIDO`; não depende de nenhuma linha apagável. **(B) a proposta original do Gustavo:** fundador = sem linha em `usuario_convite` com `criado_por` e `usado_em` preenchidos para aquele e-mail e consultoria; **só vale junto com a correção do `EquipeService.apagarPerfil`** (que hoje apaga convites já usados e anula o critério, ver Achado 2). Pode-se somar as duas por redundância | **A (Gustavo, 29/11)** |
| D2 | Contrato v1 e versão | Não muda o contrato nem a versão: o status e o código já existem no app; só a lista de erros do documento ganha o código (D5) | Proposta |
| D3 | Quem já está vinculado | Ninguém perde o vínculo (ver "Quem já está vinculado") | Proposta, com conferência antes do deploy |
| D4 | Ocupar o e-mail de terceiro por convite | **Continua possível** e vira caso de suporte; esta frente não o impede | Gustavo (29/11) |
| D5 | Documentar `ADMINISTRADOR_INVALIDO` (422) e `CONSULTORIA_JA_VINCULADA` (409) na tabela de erros do contrato (`central-api-back/docs/contrato-integracao-v1.md`, seção 3, que hoje lista só `SLUG_EM_USO` no 422) | Só texto, no repo da Central, **só com o ok do Gustavo** | **Sim (Gustavo, 29/11)**, por PR à parte na Central |

## Mapa (lido em 29/11)
**consultoria-app**
- `integracao/ProvisionamentoService.provisionar`: operação já gravada (`integracao_operacao`, mesma `Idempotency-Key`) devolve a resposta antiga **antes** de qualquer consulta de e-mail; só depois vem `treinadorPorEmail`. Ordem das recusas hoje: `ADMINISTRADOR_INVALIDO` (inativo ou não administrador), `CONSULTORIA_JA_VINCULADA` (409, outra contratação), `SLUG_EM_USO`.
- `IntegracaoRepositorio.treinadorPorEmail(email)`: `usuario` + `perfil`; é onde entra o novo critério.
- `usuario_convite` (V001): **convites usados SÃO apagados** por `EquipeService.apagarPerfil` (`deleteByPerfilId`, Achado 2); os outros apagadores só pegam pendentes (`deleteByEmailAndUsadoEmIsNull`, `apagarConvitesPendentesDoAdministrador`) e a limpeza única da V059; `criado_por` é nulo no convite do administrador emitido pelo provisionamento (e FK `(consultoria_id, criado_por)` para `usuario`); índice `ix_usuario_convite_consultoria_email (consultoria_id, lower(email))` já existe.
- O e-mail do treinador **não muda** depois da criação (`Usuario.alterarEmail` só é chamado para aluno, `AcessoDoAlunoService`), então a chave (consultoria, e-mail) do critério é estável.
- Quem é fundador na prática: cadastro (`CriacaoDeConta.criarTreinador`, sem convite), administrador do convite do provisionamento (`criado_por` nulo, o link vai à Central, que o envia a ele), `SeedDemo`. Não é fundador: quem aceitou convite de equipe (`criado_por` preenchido), mesmo com perfil Administrador.
- `docs/integracao-central.md` seção 3: já diz que e-mail digitado errado adota a consultoria errada e que `ADMINISTRADOR_INVALIDO` vale para aluno e usuário inativo; ganha uma linha.

**Central** (`central-unificada`, só leitura)
- Contrato v1 seção 5.1: `VINCULADO` = "e-mail já existia, só ganhou acesso". Seção 3 (erros): 422 só `SLUG_EM_USO`; as outras recusas do app não estão na tabela.
- `EntregaIntegracao.concluir`: **qualquer 409 ou 422 não repete** (`falhaDefinitiva`): a contratação vai a `SituacaoProvisionamento.ERRO` e o histórico recebe `PROVISIONAMENTO_ERRO` com o texto `HTTP 422` (o `codigo` do erro **não** é guardado). Depois de 4xx que não seja 409 o operador **pode editar** nome, slug e administrador e reenviar com a mesma chave (`dadosDeProvisionamentoEditaveis`, contrato 5.1 "Idempotency-Key e edição"). Ou seja: a Central já sabe lidar com a recusa, sem mudança de código; o operador vê só "HTTP 422".
- Efeito para o cliente legítimo cujo e-mail foi ocupado por convite: contratação em `ERRO` até o operador corrigir o administrador (outro e-mail) ou o suporte liberar o e-mail (ver abaixo).

## Desenho proposto
1. `IntegracaoRepositorio.treinadorPorEmail` passa a devolver também `fundador`, **na mesma instrução SQL** que acha o usuário (nunca em duas consultas: em READ COMMITTED cada instrução vê um retrato coerente, e o `aceitar` grava o usuário e o `usado_em` na mesma transação). Opção A: `not exists (select 1 from usuario o where o.consultoria_id = u.consultoria_id and o.papel = 'TREINADOR' and (o.criado_em, o.id) < (u.criado_em, u.id))`. Vale porque treinador nunca é apagado (a V059 só apaga ALUNO), `criado_em` não é atualizável (`Usuario.java:77`), o convite de equipe exige alguém já autenticado e, na consultoria do provisionamento, ninguém existe antes do aceite do convite do sistema. Opção B: o `not exists` de `usuario_convite` (com `apagarPerfil` corrigido para não apagar convite usado, por exemplo apontando-o ao perfil Administrador antes de apagar o perfil).
2. `ProvisionamentoService`: a ordem das recusas **não muda para quem já está vinculado**: a conferência `direitos.contratacaoId() != r.contratacaoId()` (409 `CONSULTORIA_JA_VINCULADA`) passa a vir **antes** de `!fundador`; assim uma contratação nova para consultoria já vinculada continua dando 409 (a Central não libera a edição do administrador depois de 409, só de 422: `Contratacao.dadosDeProvisionamentoEditaveis`). `!ativo || !administrador || !fundador` dá `422 ADMINISTRADOR_INVALIDO` com a mesma mensagem fixa de hoje (sem dizer qual motivo).
3. Sem migration e sem coluna nova (A); em B, o ajuste do `apagarPerfil` mexe no convite de equipe. Sem mudança de contrato nem de versão; `ContaLocalRepositorio` e o cadastro não mudam.
4. Mantém a decisão de 13/10 (procurar o administrador pelo e-mail): só fica mais estreita. Efeito a aceitar em A: se o fundador for desativado, a consultoria deixa de ser adotável por outro administrador (conservador; o suporte resolve).

## Quem já está vinculado em produção
- O vínculo vive em `direitos_locais` (consultoria e `contratacao_id`) e na operação gravada em `integracao_operacao`; a regra nova só roda quando **não há operação gravada** para a chave e o e-mail já existe. Repetição da mesma chave devolve a resposta gravada sem olhar o e-mail (`provisionar`, primeira instrução).
- A Idempotency-Key é sempre o `contratacaoId` (o app recusa outra), então a única forma de uma consultoria já vinculada cair na regra nova é uma contratação **diferente** para o mesmo e-mail, que hoje já dá `409 CONSULTORIA_JA_VINCULADA`.
- Atualização de direitos (PUT, webhook e sincronização), reemissão de convite, consumo e abatimento não usam `treinadorPorEmail`.
- **Conferência obrigatória antes do deploy** (só leitura, `begin read only; … rollback;`, Postgres da VPS, **só contagens, nenhuma coluna de e-mail**). Olhar só consultorias com `direitos_locais` não basta: essas já dão 409 numa contratação nova; quem a regra nova recusa de fato é administrador de consultoria **sem** vínculo (vinda do cadastro) que for contratar. Contagens: (1) administradores ativos que **não** seriam fundadores pela regra escolhida, separados por ter ou não `direitos_locais` (esperado: poucos ou zero, e o Gustavo conhece cada um); (2) consultorias com mais de um "fundador" pela opção B (sinal de convite usado apagado, esperado 0); (3) `select count(*) from auditoria where acao = 'PERFIL_APAGADO'` (perfis já apagados, retenção de 1 ano). Com a opção A, trocar (2) por "consultorias cujo treinador mais antigo não é administrador ativo" (deixam de ser adotáveis), e somar (4): consultorias sem `direitos_locais` cujo fundador foi criado pelo cadastro antigo, antes da V120 (e-mail não provado; continuam adotáveis pelo e-mail; só a contagem, sem coluna de e-mail; sugestão do `revisor` de 29/11). Mesmo com resultado maior que 0 ninguém perde o vínculo (acima).
- Teste de regressão: repetir a chamada da operação já gravada de uma consultoria cujo administrador **não** é fundador e esperar 200 com a resposta antiga.

## Caso de suporte (decisão D4, registrado)
Ocupar o e-mail de terceiro continua possível: quem convida `vitima@x` (ou define o acesso de um aluno com esse e-mail) cria a conta dela dentro da consultoria dele; o e-mail é único no sistema todo, então a vítima não consegue se cadastrar (o pedido responde 202 sem enviar) nem ser provisionada (422). O que muda é só que o atacante **não toma** a consultoria nem os direitos. Roteiro do suporte, quando alguém reclamar: achar a conta pelo e-mail (consulta de leitura), confirmar a identidade da pessoa por outro canal, pedir à consultoria que a criou para desativá-la ou apagá-la (ou desativar pelo operador) e só então refazer o cadastro ou reenviar o provisionamento com a mesma chave (a Central permite editar o administrador após o 422). Nada de apagar automaticamente.

## Riscos
- Fundador marcado errado por dado antigo: consultoria cujo administrador entrou por convite de equipe e que hoje seria adotada numa contratação nova passa a receber 422. Aceito (é justamente o caso). Quem já entrou por convite do provisionamento (`criado_por` nulo) continua fundador.
- Convite emitido pelo próprio administrador a si mesmo não existe (e-mail único e `existeEmail` recusa).
- Corrida entre o aceite de um convite de equipe e a adoção no mesmo instante: só se sustenta se o critério e a busca do usuário ficam na **mesma instrução SQL**; o pior caso é uma adoção feita um instante antes do aceite, que já era possível e não aumenta. A trava por e-mail (achado 4 da outra frente) pede mudar o provisionamento e entra aqui se o Gustavo quiser.
- O operador da Central só vê "HTTP 422": aceitável para o volume atual; guardar o `codigo` no histórico seria mudança no repo da Central (fora do escopo, só com ok).

## Testes
- `IntegracaoCentralIntegrationTest` (já tem `adotaAConsultoriaDoAdministradorQueJaExiste` com fundador por cadastro; segue passando sem alteração).
- Novos: (1) o cenário do Achado 2 (convida com perfil P, promove a Administrador, apaga P) termina em `422 ADMINISTRADOR_INVALIDO`, sem consultoria nem convite criados; (2) administrador que entrou por convite de equipe → 422; (3) administrador do convite do provisionamento (`criado_por` nulo) que aceitou → `VINCULADO`; (4) fundador por cadastro → `VINCULADO` (já existe: `IntegracaoCentralIntegrationTest.adotaAConsultoria…` e `CadastroEProvisionamentoIntegrationTest`, que seguem passando); (5) fundador de consultoria com convites de equipe usados de **outros** e-mails continua `VINCULADO` (o critério casa pelo e-mail); (6) não fundador em consultoria **já vinculada** com **outra** contratação → 409 (ordem das recusas); (7) repetição de operação gravada de quem não é fundador → 200 sem consulta; (8) convite de equipe **ainda não aceito** não tira o fundador; (9) e-mail em caixa diferente (a linha tem de ser gravada por SQL: toda gravação já normaliza).
- Verificações: `mvn verify` (toca `api/`), e revisão independente (`revisor`) por mexer em provisionamento e em quem pode ter conta. App: nada muda.

## Passos
- [x] 1. Decisão do Gustavo sobre D1 (e D5): D1 = A, D5 = sim (29/11) — commit/run: —
- [x] 2. Conferência de leitura em produção (só contagens, `begin read only`/`rollback`; fonte: conferência do Gustavo/Claude, 29/11): 1 consultoria, 2 administradores ativos; (1) 1 administrador ativo que não seria fundador pela opção A, **com** `direitos_locais` (já vinculada, dá 409 antes do 422, ninguém perde o vínculo), **0** sem `direitos_locais`; (2A) 0 consultorias cujo treinador mais antigo não é administrador ativo; (3) `PERFIL_APAGADO` = 0. (4) = 0 (1 consultoria só, já com `direitos_locais`) — commit/run: —
- [x] 3. `IntegracaoRepositorio.treinadorPorEmail` (campo `fundador`, mesma instrução SQL) e `ProvisionamentoService` (`422` depois do `409`) + 6 testes novos em `IntegracaoCentralIntegrationTest` (cenário do Achado 2, administrador por convite de equipe, fundador do convite do sistema, fundador com membros e e-mail em caixa alta, `409` antes do `422`, repetição gravada `200`); sem os dois primeiros a guarda desligada, eles falham (verificado) — commit/run: ver o relatório
- [x] 4. `docs/integracao-central.md` (seção 3) e AGENTS.md (a frase da brecha vira "fechada") — commit/run: junto do passo 3
- [x] 5. `mvn verify` e revisão do `revisor`: revisão de 29/11 sem bloqueante; acrescentou o teste do fundador desativado (feito) e a contagem (4) (= 0, passo 2). `mvn verify` completo em `020fd0d3`: 4041 testes, 0 falhas, JaCoCo ok (44 min); depois o teste do fundador desativado: `IntegracaoCentralIntegrationTest` 38/38 — commit/run: local, sem push
- [x] 6. (D5) linha do código na tabela de erros do contrato v1 da Central — PR central#44 (só texto), mesclado em 29/11 (`8a2251f8`, checks obrigatórios verdes)
- [x] 7. Push desta frente (sozinha, sem migration): PR #112 verde (`testar-api` 20 min 52 s, bateria completa), depois push fast-forward no `main` (`53f7ba8a`, mesma árvore do PR, sem commit novo); run 46324155248 (CI do main em `53f7ba8a`, `publicar` ok em 34 s). `TREINOS_CADASTRO_ABERTO` continua `false`; o passo 8 da confirmação de e-mail só com a ordem do Gustavo

## Fora do escopo
- Impedir que o convite de equipe ocupe o e-mail de terceiro (D4): caso de suporte.
- Provar o e-mail no aceite do convite de equipe (mudaria o fluxo de quem convida e o contrato do convite).
- Mudar o `ProvisionamentoService` além do critério de fundador; opção 3 (plano padrão no cadastro) e a trava por e-mail contra a corrida com a confirmação do cadastro.
- Nada no repo da Central sem ok.

## O que ficou para trás
- (nada ainda; cada sobra vai também para "Pendências soltas" no README)
