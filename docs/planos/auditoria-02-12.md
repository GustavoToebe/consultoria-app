# Auditoria de 02/12: três achados graves

Situação: Entregue · Onde: PR #139, `main` `2fa5da38` · Atualizado: 03/12/2026

## Objetivo
Corrigir os três problemas graves que a auditoria só de leitura de 02/12/2026 achou e conferiu no código: um OTA sem a variável da API deixaria o app nativo chamando localhost; uma falha do Asaas logo depois de criar a subconta perdia a chave da conta; e uma migration de branch paralelo podia quebrar o deploy sem a CI perceber.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Endereço da API no nativo fora do `__DEV__` sem `EXPO_PUBLIC_API_URL` | `https://overtraining.app/api` (o mesmo dos canais `preview` e `production` do `eas.json`); o Expo Go em desenvolvimento segue no host do Metro, porta 8088 | Pedido da auditoria |
| D2 | Marcador de "configuração pendente" da subconta Asaas, sem migration | `subconta_asaas.situacao = NAO_CONFIGURADA` gravada logo depois de criar a subconta (o CHECK da V110 já aceita o valor; é o padrão da coluna). A resposta da API mostra essa linha como `DOCUMENTOS_PENDENTES`, porque o app trata `NAO_CONFIGURADA` como "sem configuração" e mandaria versão nula (409) | Claude, 02/12, a confirmar pelo Gustavo |
| D3 | Quem termina a configuração pendente | o próximo `PUT /financeiro/overtraining-pay` (com a versão; grava os dados e não rotaciona o webhook nesse caso) ou o `POST /financeiro/overtraining-pay/sincronizar-status`: os dois configuram o webhook com o token já gravado e depois consultam o status. Nunca cria outra subconta | Claude, 02/12 |
| D4 | Checagem de migration na CI | passo no job `escopo`, só no pull request: falha se uma migration **adicionada** (`V<n>__` nas pastas SQL e Java) tiver número menor ou igual à maior da base do PR. Renumerar conta como adicionar (`--no-renames`) | Pedido da auditoria |

## Passos
- [x] 1. OTA sem a variável da API: `app/src/api/cliente.ts` (`resolverApiUrl`) e três casos em `app/src/api/cliente.test.ts` (variável presente, release sem variável, desenvolvimento). Com o `if (!__DEV__)` tirado, o caso "release sem variável" falha (conferido) — commit: `2fa5da38`
- [x] 2. Subconta Asaas órfã: `OvertrainingPayService.criarSubconta` grava a linha (apiKey, tokens, documento cifrados) numa transação própria logo depois de criar e só então chama webhook e status pelo `sincronizarStatus`; `salvar` e `sincronizarStatus` terminam a pendência. Testes novos em `OvertrainingPayIntegrationTest` (`webhookQueFalhaDepoisDeCriar...` e `sincronizarStatusRefazOWebhookPendente`) com `AsaasFalsa.falharProximosWebhooks`; os dois falham com o service antigo (conferido: 1 falha e 1 erro) e passam com o novo — commit: `2fa5da38`
- [x] 3. CI: `.github/scripts/migrations-em-ordem.sh` e o teste `migrations-em-ordem.test.sh` (repositório git de mentira, nove casos: sem migration, maior que a da base vinda do Java, Java maior, igual, menor, V99 contra V100, renumerar para baixo, mexer em migration antiga, callback do Flyway); o passo novo no `deploy.yml` e o teste junto dos outros scripts. Rodado também no repositório real contra `origin/main`: passa ("maior na base: V131"). O rótulo do rollback (`br.plataforma.migration-ultima`) agora lista as duas pastas e pega a maior pelo número (`sort -t_ -k1.2,1n`; conferido com V130 Java e V131 SQL) — commit: `2fa5da38`
- [x] 4. Verificações: jest, typecheck, lint, `mvn verify` — ver "Verificações"
- [x] 5. Revisão independente do item 2 (agente `revisor`) e as correções dela — ver "Revisão"

## Verificações
- ✅ jest inteiro (672 suítes, 17.206 testes); typecheck sem erro; lint sem erro (10 avisos antigos, nenhum nos arquivos mexidos).
- ✅ `OvertrainingPayIntegrationTest` (7 testes, com o do M1) e `ArquiteturaTest` depois das correções da revisão.
- `mvn verify` completo no código final (03/12): 4.324 testes, 1 falha, em `AjusteDeCobrancaIntegrationTest.parcelaDeContratoFechadoEDeAcordo...` (401 depois de 1.145 s parado num teste só: o token de 15 min venceu com a máquina lenta, sem relação com o diff). A classe sozinha passa (11 testes) e o gate de cobertura (`jacoco:check@minimo`) sobre o `jacoco.exec` da rodada completa passa ("All coverage checks have been met"). Na rodada anterior (antes da revisão) as falhas foram outras, em `KiwifyDesligadaIntegrationTest` e `KiwifyMigrationTest` (Hikari sem conexão), e também passam sozinhas: intermitência do ambiente local; a CI do PR repete.
- ✅ `bash .github/scripts/migrations-em-ordem.test.sh` (9 casos) e o script contra `origin/main`; ✅ `partes-mudadas.test.sh`. ❌ local `arvore-ja-testada.test.sh` e `limpar-ghcr.test.sh`: não mudaram e falham aqui por falta do `jq` na máquina (rodam na CI). Os dois `.sh` novos estão com LF no índice (`git ls-files --eol`).

- CI do PR #139 (03/12): `testar-app` e `escopo` verdes; `testar-api` cancelado no limite de 30 min com os testes ainda rodando (as execuções verdes anteriores levaram 23, 24 e 28 min). Limite do job subido para 40 min no `deploy.yml`.

## Entrega (03/12/2026, com o ok do Gustavo)
- PR #139 mesclado em `2fa5da38` (squash). A CI do PR passou depois de subir o limite do `testar-api` de 30 para 40 min (a suíte levou 29m10s).
- Deploy da `main` `5d467f08` (que leva também o #140), run 47129333425: testes, imagens e publicar verdes; `https://overtraining.app/api/actuator/health` 200.
- OTA de `5d467f08` com `EXPO_PUBLIC_API_URL=https://overtraining.app/api`, runtime `6d0f4ab7e08f3164e4082b8edb8d50ebe78b415c`: preview `ff404cdf-750e-43a1-b94a-b98b0d5735ff` e production `423b1e7e-1e26-4b92-85cb-e06a42b788eb`. Antes de publicar: typecheck, lint e jest (672 suítes, 17.209 testes) verdes nessa árvore. Não conferido num aparelho; o APK de preview instalado é de outro runtime (`b8deba91…`) e não recebe a OTA de preview.

## Revisão
Revisor independente (só leitura) em 02/12: nada grave; a correção resolve a conta órfã. Achados e o que foi feito:
- **M1 (médio), corrigido:** com o webhook feito e o status falhando, a linha seguia `NAO_CONFIGURADA` e cada nova tentativa fazia outro `POST /webhooks` (não é idempotente). Agora, logo depois do webhook, uma transação curta passa a linha a `DOCUMENTOS_PENDENTES`; teste `statusQueFalhaDepoisDoWebhookNaoFazANovaTentativaCriarOutroWebhook` (`AsaasFalsa.falharProximosStatus`).
- **B2 (baixo), feito:** o teste confere que a nova tentativa usa a mesma apiKey, o mesmo `authToken` e a url com o `token_caminho` gravado.
- **B1 (baixo, já existia), mitigado:** duas criações ao mesmo tempo ainda deixam a segunda subconta no Asaas sem apiKey; agora um `log.warn` grava só o `contaId` (não é segredo) para o suporte achar a conta.
- **B3 (baixo, tela), em aberto:** depois do 503 da criação o app segue com `versao` nula e o próximo "Salvar" leva 409 "Outra pessoa ou aba alterou…"; recarregar resolve e a tela mostra "Já enviei, atualizar situação", que termina a configuração.
- **B4 (cosmético), em aberto:** salvar com a linha pendente registra outro `OVERTRAINING_PAY_CONFIGURADO`.
- **Fora deste diff:** a rotação do webhook também usa `POST /webhooks` e provavelmente deixa o webhook antigo ativo, com um token que passa a dar 401 depois de 24 h.

## Fora do escopo
- `outOfOrder` do Flyway continua desligado (a CI agora barra o caso).
- **Limite da checagem de migration:** ela roda só no pull request. Não pega o push direto na `main` (o fluxo padrão do `AGENTS.md`, que publica) nem o PR que ficou verde antes de outro branch tomar o número. Estender é pequeno: o mesmo script no push da `main`, com a base do último deploy verde que o passo `p` já calcula, parando o deploy. Fica para o Gustavo decidir.
- Duas chamadas simultâneas de "sincronizar" com a pendência podem configurar dois webhooks no Asaas (o `POST /webhooks` não é idempotente). Raro; anotado.
- Corrida antiga de duas criações ao mesmo tempo (a segunda recebe 409 e a subconta dela fica no Asaas) não mudou.

## O que ficou para trás
- B3 (o app recarregar depois do 503 do primeiro salvar) e B4 (auditoria repetida), da revisão.
- Rotação do webhook do Asaas deixa o webhook antigo ativo (conferir na documentação do Asaas e apagar o antigo).
- Limite de webhooks por subconta no Asaas não conferido.
