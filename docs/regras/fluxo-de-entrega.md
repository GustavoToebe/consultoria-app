# Verificações, push, CI e lote de integração

Trecho do `AGENTS.md` movido em 21/12/2026. Três trechos foram atualizados na mudança: push na `main`, leitura das instruções e minutos do Actions. Vale como parte do `AGENTS.md`: leia ao mexer neste módulo; ao mudar o módulo, atualize aqui (e o índice no `AGENTS.md`, se criar ou remover um item).

- A Central não é multi-tenant, mas **esta API é**: não transportar para cá consultas
  sem isolamento. Revisar autorização no servidor, filtros de SQL nativo, cache
  por usuário, limpeza no logout e reenvio idempotente quando a mudança os afetar.
- Integração com a Central: ler `docs/integracao-central.md` e
  `../central-unificada/central-api-back/docs/contrato-integracao-v1.md`, mais as instruções
  do outro repo. Mapear ambos os lados antes de editar; revisão Astra para HMAC,
  provisionamento, direitos, convites e pagamento. Deploy de produção vive em
  `../central-unificada/central-api-back/deploy/`; não executar scripts de produção como teste.
  Acesso ao outro repo não autoriza mudanças fora do escopo solicitado.
- VPS: as regras de acesso do Claude estão no `AGENTS.md` da Central, item "Acesso do Claude à VPS" (`../central-unificada/AGENTS.md`).
- **Qualidade ao programar (30/12) vale sobre tudo abaixo:** `docs/regras/qualidade-ao-programar.md`.
- **Fila de lotes e níveis de teste (Gustavo, 23/12, ajustada em 30/12; vale sobre o item "Verificações locais" onde conflitar).** Quem
  desenvolve roda o que `node scripts/testes-afetados.mjs` listar, inclusive a e2e de todas as telas que usam o que mudou. Cada entrega
  abre PR em rascunho e a CI inteira roda nela sozinha; só entra no lote o que ficou verde. Equipe: 1 coordenador, 4 a 6
  desenvolvedores, 1 ou 2 revisores. Entrega pronta: `sh ~/.claude/scripts/fila.sh por <branch>` (`urgente` passa na frente); o integrador
  roda `fila.sh rodar`, que fecha o lote sobre a `main`, abre um PR e mescla com tudo verde: **até 5 entregas ou 20 minutos, nunca duas na mesma tela**. Um lote pesado de
  front na CI por vez, um só de back pode ir junto; nada entra num lote em teste; lote vermelho tem a entrega culpada retirada. Migration,
  auth, pagamento, LGPD e integração sensível só entram depois de revisão separada. CI pelo `ci-mesclar.sh` (saída 8 do `gh pr checks` é
  pendente, não falha); teste pesado no PC pelo `pesado.sh` (memória livre decide). Passos e tempos em `docs/planos/produtividade-23-12.md`.
- **E2e: rascunho, lote e falha (Gustavo, 30/12; vale sobre o resto deste arquivo onde conflitar).**
  - **PR em rascunho** roda só os specs que a mudança alcança, em poucas partes (`e2e.yml` + `scripts/testes-afetados.mjs`). Roda a
    suíte inteira: arquivo global (`package.json`, `global.css`, `playwright.config.ts`, os workflows da e2e, o próprio script), peça que
    alcança todos os specs, arquivo de `app/` que o script não mapeia, diff vazio ou erro do script.
  - **Suíte inteira só no lote** (e no PR que vai sozinho): junte o que estiver pronto junto (até 5) e rode uma vez. Fora de rascunho ela roda no
    mesmo commit (`ready_for_review`) e a cada push; só uma por vez no repositório (ou o número da variável `E2E_SUITES`), as outras esperam na fila.
  - **Só o check `suite-inteira` verde libera o merge**, no commit que será mesclado. Verde de rascunho não vale.
  - Migration, login e permissão, contrato da API e deploy seguem em PR separado, com bateria completa.
  - **Fora de rascunho só PR com conteúdo fechado (31/12):** revisão feita, testes afetados verdes, novidade e número da PR
    preenchidos. PR que espera ajuste, decisão ou outra PR fica em rascunho, sem rodada na fila.
  - **`main` que só ganhou documentação** (`docs/` e `*.md` da raiz) não pede trazer a `main` para a PR: a suíte rodaria de novo
    à toa, e o `ci-mesclar.sh` aceita. `app/novidades/*.md` entra no build e não conta como documentação.
  - **Medição (31/12), nos próximos dez lotes:** anotar em `docs/planos/tempos-de-entrega.md` a espera na fila, a suíte e o tempo
    do merge até a produção.
  - **Falhou:** veja a lista inteira de falhas (todas as partes), corrija todas e rode só esses testes. Antes do push, volte o PR para
    rascunho (`gh pr ready <n> --undo`), senão o push já dispara a suíte inteira; rode os que falharam com
    `gh workflow run e2e.yml --ref <branch> -f specs="..."`. Passaram: `gh pr ready <n>`. Culpa de um PR: tire-o do lote e siga com os
    outros. Teste que falha sem relação com a mudança: registre em "Erro que escapou" e corrija a causa em PR própria, sem mexer na asserção
    só para passar.
  - **Ninguém espera a CI parado:** quem subiu pega o próximo item, em worktree próprio. Não aumente o número de agentes de edição enquanto
    a CI for o gargalo.
- Verificações locais: `mvn verify` em `api/` (JDK 25, Docker/Testcontainers);
  `npm run typecheck`, `npm run lint` e `npm test` em `app/`. Dependências Expo
  seguem `npx expo install`; preservar a exceção documentada de `@plataforma/web`.
  E2E, testes de importação e demais verificações são escolhidos pelo impacto,
  usando dados fictícios; nenhum importador real ou workflow remoto para testar.
  **Regra dos testes (Gustavo, 14/12; substitui a de 24/11):** cada lote roda só o que mexeu: `typecheck`, `lint` e `jest` sempre, as specs e2e das áreas tocadas (e as que abrem folha e mostram toast, quando o lote mexe nelas) e, se tocou em `api/`, as classes de teste da área (`mvn verify -Dit.test=... -Dtest=...`). A e2e inteira e o `mvn verify` inteiro rodam **uma vez por subida**, no lote de integração que junta os lotes prontos (e na CI), não em cada lote. **Desde 22/12 a e2e inteira é check de pull request** (`.github/workflows/e2e.yml`, todo PR para a `main` que mexe em `app/`, fora de rascunho, cerca de 20 a 30 minutos): ela tem de estar verde antes do merge (ver "E2e: rascunho, lote e falha"). Não é obrigatório na proteção de branch, e push direto na `main` não a dispara. Continuam com bateria completa no próprio lote: migration, auth/sessão/permissões/tenant, contrato da API (endpoint, DTO), deploy/CI, atualização de dependências e build para as lojas. Mudança só de docs não roda e2e. Spec que falha e passa isolada vai para o relatório como intermitência e não trava o push. **Pasta de trabalho separada (`git worktree`, 26/11):** precisa do próprio `npm ci` em `app/`. Um `node_modules` que é atalho de diretório (junction) para o da pasta principal faz o `expo export` sair sem rotas ("No routes found", build de cerca de 1,2 MB, tela em branco) e o e2e falha em massa. Nunca apague uma pasta de trabalho com recursão sem antes desfazer esse atalho (`rmdir` no `node_modules`, que remove só o atalho), senão o `node_modules` da pasta principal vai junto.
- Trabalhar na `main`, conforme a decisão registrada abaixo; não criar branch
  automaticamente por copiar o fluxo da Central. Push na `main` publica produção:
  pronto e verde sobe sem pedir, avisando depois (Gustavo, 21/12); subagente nunca faz push.
- O coordenador lê o núcleo (`AGENTS.md`) e o arquivo do módulo e envia aos subagentes o escopo e as regras pertinentes. Não tratar
  uma saída truncada como leitura completa; relatar comando, resultado e lacunas.
- **Atalho do JSON da ajuda (31/12):** se a única mudança em `api/` for `ajuda/ajuda-do-assistente.json`, o `testar-api` roda só os
  testes que leem o arquivo, sem os grupos nem a cobertura, e registra a árvore como `testar-api-ajuda`, aceita no push só se lá a mudança também for só o JSON.
- **Imagens montadas na suíte (31/12):** só com a variável `IMAGENS_NA_SUITE` = `true` (desligada até a mudança para a organização). O PR fora do rascunho monta e varre como `arvore-<árvore>` (`e2e.yml`) e o push na `main` publica pelo digest sem construir só com a mesma árvore, testes e suíte verdes, até 1 dia e, na API, nenhuma migration desde a última publicação; na dúvida constrói (`.github/scripts/imagem-pronta.sh`). A construção mora em `.github/actions/imagem`.
- **Memória dos testes da API na CI (23/12, PR #505):** o `testar-api-grupo` roda as classes em grupos (variável `API_GRUPOS`, vazia = 4; `.github/scripts/api-grupos.sh`, divididas pelo tempo de `api-tempos.txt`; o `testar-api` junta a cobertura e fecha), cada grupo com 2 JVMs, cada uma com o seu Postgres em tmpfs, num runner de 16 GB. Sem teto, os contextos fechados do Spring ficam em cache "soft" (e os de `@MockitoSpyBean` podem ficar presos de vez), o heap vai a 4 GB por JVM e o runner para de responder: o job estoura 1 h, sem passos finais no log. Por isso o `deploy.yml` passa `-Xmx2500m`, `SoftRefLRUPolicyMSPerMB=50` e `ExitOnOutOfMemoryError`; não aumente `forkCount` nem o heap sem refazer a conta. `.github/scripts/vigia-dos-testes.sh` mostra a memória a cada minuto (`[vigia` no log) e, aos 15 min, pilhas e travas.
**O repositório é público, sem cobrança de minutos do GitHub Actions, mas cada push na `main` refaz teste e deploy:** rode os testes afetados antes de
subir (no PR em rascunho, a CI roda a bateria e a e2e dos afetados), junte os commits e faça **um push por
lote**, não um por commit; não dispare workflow à mão nem reexecute job que falhou sem antes corrigir a causa. Push só de
documentação (`*.md`, `docs/`) ou só da landing (`site/`, publicada pelo Cloudflare Pages no www, e `site-testes/`; `docs/site.md`) não roda a CI. A tag `demo-parte-a` é o plano B da demonstração.
**Lote de integração (Gustavo, 04/11):** o merge na `main` refaz teste, imagem, Trivy e deploy sempre que a árvore difere da
testada no PR, então vários PRs mesclados em sequência pagam um deploy completo cada. Com **3 ou mais PRs prontos** ao mesmo
tempo (revisados, CI verde; até 5 por lote, nunca duas na mesma tela), da **mesma parte** (só `app/` ou só `api/`), sem migration e sem mexer em auth, pagamentos,
integração com a Central, LGPD, `.github/` ou `deploy/`, junte-os numa branch `lote-DD-MM` saída da `main` (merge das branches,
nunca rebase), gere os guias em PDF uma vez no fim, rode os testes locais (e os e2e das telas mexidas), abra **um** PR que lista
os PRs de origem e feche cada um com o link do lote. Fica separado: PR com migration ou mudança sensível da API (para acompanhar
e desfazer sozinho), correção urgente de produção e PR com CI vermelha ou revisão aberta. Quem entrega várias pendências do mesmo
dia (Grok, Claude local) entrega numa branch só, para o lote já nascer junto.

## Cópias de trabalho e disco (Gustavo, 31/12)

- **Depois de mesclar e conferir a publicação, remova a cópia daquela tarefa** (`git worktree remove`). Se `app/node_modules` for
  atalho, desfaça antes com `rmdir`, como no `AGENTS.md`. Cópia com alteração sem commit ou commit que não subiu **não sai**: mostre a
  lista ao Gustavo.
- **Antes de criar uma cópia nova, confira o disco.** Com menos de 30 GB livres, limpe antes; se não der, avise o Gustavo.
- Cópia antiga, já mesclada e sem nada pendente, só sai com a aprovação dele sobre a lista.
