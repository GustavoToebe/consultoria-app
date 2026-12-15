# Assinatura pelo app e teste encerrado

Situação: Em andamento · Onde: branch `feat/assinatura-teste-app` (PR #285) · Atualizado: 14/12/2026

## Objetivo
O administrador assina um plano pelo app quando o teste de 7 dias acaba (ou está acabando) e o app bloqueia sozinho o teste vencido, sem esperar a Central. Contrato 6.7 e 6.7.1 da Central; detalhes técnicos em `docs/integracao-central.md` (4.1 e 4.2).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Linha local de teste sem contratação | `direitos_locais.contratacao_id` anulável (V156, número provisório: renumerar no merge com a `main`); a primeira contratação da Central (provisionamento, PUT ou sincronização) adota a linha de forma atômica, e depois de vinculada só a mesma contratação grava | revisão independente de 14/12 |
| D2 | Corte local do teste | Só `TRIAL` do plano `TESTE` vencido expira sozinho no app; `TRIAL` de outro plano (criado pelo operador) segue liberado (contrato 6.7.1); `BLOQUEADA` com `TESTE_ENCERRADO` bloqueia sempre | revisão independente de 14/12 |
| D3 | Quem assina | Só o administrador (acesso total): `POST /minha-conta/assinatura` dá 403 `PERMISSAO_NEGADA` a quem tem só `CONTA_LER`; ver planos e pagar seguem por `CONTA_LER` | revisão independente de 14/12 |
| D4 | Termos no teste encerrado | `GET /termos` e `POST /termos/aceite` entram na lista do administrador (`AcessoSoAssinaturaInterceptor`) | revisão independente de 14/12 |
| D5 | CORS | `Idempotency-Key` em `allowedHeaders` | revisão independente de 14/12 |
| D6 | Repetição da assinatura no app | A chave de idempotência da tentativa é mantida em status 0 e em qualquer 5xx (502 e 503 incluídos) e trocada nas respostas 4xx | revisão independente de 14/12 |

## Passos
- [x] 1. Assinatura pelo app e bloqueio por teste encerrado (API, app, docs) — commit: eb945435
- [x] 2. Correções da revisão independente (D1 a D6) — commit: — (alterações locais, sem commit)
- [ ] 3. CI do PR verde, renumerar a V156 no merge com a `main` e acertar as contagens de migration nos testes — commit/run: —

## Fora do escopo
- Exceção de rotas para `ATRASO_PAGAMENTO` (pendência abaixo).
- Assinatura anual (a Central responde 422 `ANUAL_INDISPONIVEL`).

## O que ficou para trás
- Todas as sobras estão em "Pendências soltas" do README, com origem neste arquivo.

# Teste grátis: cadastro

Situação: Implementado, esperando CI do PR e decisão dos termos · Onde: branch `feat/teste-gratis-app` (a partir da `main` com o #285) · Atualizado: 15/12/2026

## Objetivo
O cadastro de treinador abre sozinho o teste de 7 dias e o registra na Central (contrato 6.8, `docs/integracao-central.md` seção 4.3). O cadastro segue **fechado em produção** (`TREINOS_CADASTRO_ABERTO=false`) e nada foi ligado.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| T1 | Quando age | Só com `TREINOS_INTEGRACAO_ATIVA=true`: sem Central ninguém adotaria a linha nem venderia o plano, e o corte do teste trancaria o administrador | revisão desta unidade (a confirmar) |
| T2 | Atomicidade | Direitos v0 e o pedido `TESTE_REGISTRAR` (`central_saida`, V157) na mesma transação da consultoria: se um falha, a conta não nasce | pedido da Coordenação |
| T3 | Corpo | Congelado no cadastro (a repetição sai idêntica) e apagado ao entregar ou falhar de vez: nenhum nome ou e-mail fica na tabela depois | decisão técnica (idempotência por hash do corpo na Central) |
| T4 | `SLUG_EM_USO` | Repete com `-2` a `-5` no slug enviado; o endereço local não muda; esgotado, falha terminal com alerta | Coordenação, 14/12/2026 |
| T5 | Falha terminal (4xx fora o slug, tentativas esgotadas) | `FALHOU` + alerta de operação (log, contador, relatório de erros da Central); a consultoria **continua** aqui, com o teste local até o dia 8 e sem vínculo | contrato 6.8 ("marcada como aguardando a Central no alerta") |
| T5b | **`SLUG_EM_USO` esgotado no `-5`** | Hoje igual ao T5 (consultoria fica, alerta). **Conflito em aberto**: o 6.8 e o pedido dizem "não cria nada pela metade (nem consultoria nem teste local)", mas o registro é assíncrono e a pessoa já está dentro. Opções: (A) manter + alerta (o que está); (B) registrar na Central de forma síncrona antes de criar a conta (perde a outbox e a resiliência com a Central fora do ar); (C) desfazer a consultoria depois (destrutivo para quem já entrou) | **a decidir pela Coordenação** |
| T6 | Limite de 10 alunos | Sem código novo: v0 leva `alunos_ativos` 10 e o `PlanoDaConsultoria` já barra (`TREINOS_PLANO_APLICAR`, padrão ligado) | pedido da Coordenação |
| T7 | Limites da equipe | A v0 também leva `membros_equipe` 10, como o `TESTE` do catálogo da Central, para nada mudar quando a versão 1 chegar | decisão técnica |

## Passos
- [x] 1. V157 `central_saida`, `TesteGratisNoCadastro`, `EntregadorDeTesteGratis`, `AlertaDeOperacao`, adoção atômica (`ContaLocalRepositorio.adotarContratacaoDoTeste`) — PR #316 (branch `feat/teste-gratis-app`), commit `f62c2f649` + o lote da revisão independente (V157 reescrita para o classificador dar `compativel`, desfecho só sobre `PENDENTE`, reserva de 5 min, falha nossa contada, teto de 7 dias, e-mail até 200 caracteres)
- [x] 2. `TesteGratisNoCadastroIntegrationTest` e docs — PR #316, commit `f62c2f649` + o lote da revisão
- [ ] 3. CI do PR verde — commit/run: —
- [ ] 4. **Pré-condições para abrir o cadastro em produção** (README dos planos, Pendências soltas): aceite real de termos, alerta no `alertas.yml` da Central, reenvio do operador, limpeza, slug local × slug da Central, v0 nunca confirmada × tolerância de 72 h com `TREINOS_INTEGRACAO_BLOQUEIO_ATIVO=true`, e o T5b

## Pendências
- **Termos**: o cadastro não tem passo de aceite; `termosVersao` = `Termos.VERSAO` e `termosAceitosEm` = instante do cadastro (`TesteGratisNoCadastro.termosAceitosEm`, um ponto só). Decidir: aceite no cadastro (checkbox na confirmação) ou avisar a Central de que o campo é o do cadastro.
- **T5b**: ao fim dos 5 slugs o app não consegue mostrar "Tente com outro nome da consultoria" nem desfazer a conta (o registro é assíncrono e a pessoa já está dentro): só o alerta de operação. Decisão da Coordenação (A, B ou C acima).
- Sem tela nem rota para o operador reenviar um pedido `FALHOU`: hoje é SQL (`update central_saida ... situacao = 'PENDENTE'` exige também o corpo, que já foi apagado). Se a Central criar a contratação à mão, o PUT de direitos adota a linha sozinho.
- `central_saida` mantém as linhas `ENTREGUE` e `FALHOU` (sem dado pessoal): sem rotina de limpeza, e também ficam `PENDENTE` as de quem desligar a integração.
- Alerta `treinos_alerta_operacao_total` ainda não está no `alertas.yml` da Central (repo da Central, Plano-mestre): hoje a falha terminal só vira log, contador e erro no relatório.
- Slug local sem sufixo × slug da Central com sufixo (`-2` a `-5`): os dois endereços divergem; nenhuma tela mostra o da Central.
- A v0 que nunca é confirmada pela Central (pedido `FALHOU` ou Central fora por mais de 7 dias) cai na tolerância de 72 h com `TREINOS_INTEGRACAO_BLOQUEIO_ATIVO=true`: o administrador seria barrado sem ter feito nada.
- **Todas as pendências acima são pré-condições para abrir o cadastro em produção** (`TREINOS_CADASTRO_ABERTO=true`); também no P5 de `liberacao-01-12.md`.

