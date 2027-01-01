# CI do consultoria-app: como economiza minutos do Actions

Aqui se trabalha direto na `main` (sem pull request), e todo push na `main` publica em produção. A regra não muda: nada vai para
produção sem os testes terem passado sobre aquele código.

- **Só documentação não roda nada.** O push ignora `.md` e `docs/**`. Exceção: `.md` dentro de `src/` é lido pelo aplicativo (os termos
  de uso e o aviso de privacidade em `api/src/main/resources/termos/`), então mudar um deles publica. Antes só `**/*.md` era ignorado, e
  uma mudança nesses termos nunca chegava à produção.
- **Cancelamento.** Pull request e disparo manual têm o grupo `producao` sem cancelar; só um pull request (que o fluxo normal não usa)
  cancela a execução anterior, em grupo próprio. Um deploy em andamento nunca é cancelado.
- **Cache.** Maven (`actions/cache`; só o `maven-cache.yml` grava), npm (`setup-node`) e imagem Docker (`cache-from`/`cache-to` `type=gha`, escopos `api` e `web`).
  O do Maven é gravado pelo `maven-cache.yml` (na `main` e antes dos grupos de teste), que leva o `verify` até o fim para os plugins
  de empacotamento virem junto. Não há Playwright aqui.
- **Limpeza de imagens antigas (GHCR).** `limpar-ghcr.yml`, semanal, mantém as 20 versões com tag mais recentes de `consultoria-api` e
  `consultoria-web`. Começa em **simulação** (só lista no log). Para apagar: rodar à mão com "apagar" marcado, ou criar a variável de
  repositório `GHCR_LIMPEZA_APAGAR=true`. Nunca apaga versão sem tag nem tag que não seja de commit, salvo `arvore-*` com mais de 7 dias ou, depois de cada publicação, as montadas antes do merge. A VPS só usa a release atual e a
  anterior (`releases/consultoria/atual.env` e `anterior.env`), ambas entre as últimas publicadas.
- **Sem proteção de branch** na `main`: decisão do Gustavo (o fluxo é direto na `main`).
- **Actions fixadas pelo commit** (com a versão em comentário): uma tag mexida no repositório de origem não leva o `gh_token`, o
  `GITHUB_TOKEN` com `packages: write` nem o PAT. O Dependabot (`.github/dependabot.yml`, mensal) abre o PR que sobe o commit. O
  token de limpeza do GHCR não vai para pull request (o script ali vem do próprio PR).
- **Quantidade de máquinas:** as variáveis de repositório `E2E_PARTES` (partes da suíte de tela; vazia = 32) e `API_GRUPOS` (grupos dos
  testes da API; vazia = 4) aceitam um inteiro de 1 a 256; `E2E_SUITES` (suítes inteiras ao mesmo tempo; vazia = 1), de 1 a 9.
  Para voltar ao padrão, apague a variável; não precisa de PR.
- **`testar-app`** só fecha o resultado: os testes rodam em `testar-app-passo` (tipos, lint, jest) e `testar-app-trivy`.
