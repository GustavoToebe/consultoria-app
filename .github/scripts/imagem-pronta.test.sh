#!/usr/bin/env bash
# Testes do imagem-pronta.sh com `gh` e `docker` falsos (sem rede, sem token, sem Docker). Rodam na CI, no job `escopo` do pull request.
# Tudo o que não for o caso bom tem de responder `nao`, que no deploy.yml é o caminho de sempre: construir na main.
set -uo pipefail
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRIPT="$AQUI/imagem-pronta.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

REPO="dono/repo"
SHA="1111111111111111111111111111111111111111"
ARVORE="2222222222222222222222222222222222222222"
OUTRA="3333333333333333333333333333333333333333"
DIGEST="sha256:$(printf 'a%.0s' {1..64})"
MONTADA=1000000
ULTIMA="V9__x.sql+plataforma-1.10.0"

cat > "$TMP/gh" <<'FALSO'
#!/usr/bin/env bash
[ "${FALHA_API:-}" = 1 ] && exit 1
if [ "$1 $2" = "run download" ]; then
  [ "${FALHA_DOWNLOAD:-}" = 1 ] && exit 1
  # run download <execução> -R <repo> -n <nome> -D <pasta>
  [ -f "$FIX/conteudo/$3/$7" ] || exit 1
  mkdir -p "$9" && cp "$FIX/conteudo/$3/$7" "$9/aprovado.txt"
  exit 0
fi
caminho="$2"; expr=""
[ "${3:-}" = "--jq" ] && expr="$4"
case "$caminho" in
  repos/*/git/commits/*) arq="$FIX/commit.json" ;;
  repos/*/actions/artifacts\?name=*)
    nome="${caminho#*name=}"; nome="${nome%%&*}"
    arq="$FIX/artefatos/$nome.json"
    [ -f "$arq" ] || { echo '{"total_count":0,"artifacts":[]}'; exit 0; } ;;
  repos/*/actions/runs/*) arq="$FIX/runs/${caminho##*/}.json" ;;
  *) exit 1 ;;
esac
[ -f "$arq" ] || exit 1
if [ -n "$expr" ]; then jq -r "$expr" "$arq"; else cat "$arq"; fi
FALSO

cat > "$TMP/docker" <<'FALSO'
#!/usr/bin/env bash
echo "$*" >> "$FIX/docker.log"
case "$1" in
  pull) grep -qxF "$3" "$FIX/registro" ;;
  image) # image inspect --format '{{index .Config.Labels "nome"}}' <referência>
    nome="${4#*\"}"; nome="${nome%\"*}"
    sed -n "s/^$nome=//p" "$FIX/rotulos" ;;
  tag) exit 0 ;;
  push)
    [ "${FALHA_PUSH:-}" = 1 ] && exit 1
    echo "${2##*:}: digest: $(cat "$FIX/digest-do-push") size: 123" ;;
  *) exit 1 ;;
esac
FALSO
chmod +x "$TMP/gh" "$TMP/docker"

artefato() { # artefato <nome sem árvore> <árvore> <execução>
  echo "{\"total_count\":1,\"artifacts\":[{\"name\":\"aprovado-$1-$2\",\"expired\":false,\"workflow_run\":{\"id\":$3}}]}" \
    > "$TMP/fix/artefatos/aprovado-$1-$2.json"
}
execucao() { # execucao <id> <repositório de origem>
  echo "{\"id\":$1,\"event\":\"pull_request\",\"path\":\".github/workflows/e2e.yml\",\"repository\":{\"full_name\":\"$REPO\"},\"head_repository\":{\"full_name\":\"$2\"}}" \
    > "$TMP/fix/runs/$1.json"
}
# Cenário bom: suíte aprovada e as duas imagens montadas (execução 77) para a árvore do commit; nenhuma migration pendente.
cenario() {
  rm -rf "$TMP/fix"; mkdir -p "$TMP/fix/artefatos" "$TMP/fix/runs" "$TMP/fix/conteudo/77"
  echo "{\"sha\":\"$SHA\",\"tree\":{\"sha\":\"$ARVORE\"}}" > "$TMP/fix/commit.json"
  artefato suite-inteira "$ARVORE" 77
  execucao 77 "$REPO"
  : > "$TMP/fix/registro"
  for parte in api web; do
    artefato "imagem-$parte" "$ARVORE" 77
    printf 'digest=%s\nmontada=%s\n' "$DIGEST" "$MONTADA" > "$TMP/fix/conteudo/77/aprovado-imagem-$parte-$ARVORE"
    echo "ghcr.io/dono/consultoria-$parte@$DIGEST" >> "$TMP/fix/registro"
  done
  printf 'br.plataforma.migration-%s\n' "ultima=$ULTIMA" "compat=nenhuma" "compat-base=$ULTIMA" > "$TMP/fix/rotulos"
  echo "$DIGEST" > "$TMP/fix/digest-do-push"
}

falhas=0
caso() { # caso <nome> <esperado> <parte> [VAR=valor...]
  local nome="$1" esperado="$2" parte="$3" obtido; shift 3
  obtido="$(env GH="$TMP/gh" DOCKER="$TMP/docker" FIX="$TMP/fix" GITHUB_REPOSITORY="$REPO" GITHUB_SHA="$SHA" REGISTRO=ghcr.io/dono \
    TESTADA=true MIGRACAO="$ULTIMA" MIGRACAO_COMPAT=nenhuma MIGRACAO_BASE="$ULTIMA" AGORA=$((MONTADA + 3600)) "$@" \
    bash "$SCRIPT" "$parte" 2>"$TMP/erro.txt")"
  if [ "$obtido" = "$esperado" ]; then echo "ok   - $nome"; else
    echo "ERRO - $nome (esperado '$esperado', veio '$obtido')"; cat "$TMP/erro.txt"; falhas=$((falhas + 1))
  fi
}
confere() { # confere <nome> <condição em bash>
  if eval "$2"; then echo "ok   - $1"; else echo "ERRO - $1"; falhas=$((falhas + 1)); fi
}
sem_push() { confere "$1: nada publicado" '! grep -q "^push " "$TMP/fix/docker.log" 2>/dev/null'; }

cenario
caso "caso bom, API: publica sem construir" sim api
confere "baixa pelo digest conferido" 'grep -qxF "pull -q ghcr.io/dono/consultoria-api@$DIGEST" "$TMP/fix/docker.log"'
confere "etiqueta do commit sai do digest, não do nome arvore-" \
  'grep -qxF "tag ghcr.io/dono/consultoria-api@$DIGEST ghcr.io/dono/consultoria-api:${SHA:0:12}" "$TMP/fix/docker.log" && ! grep -q "arvore-" "$TMP/fix/docker.log"'
confere "publica a etiqueta do commit" 'grep -qxF "push ghcr.io/dono/consultoria-api:${SHA:0:12}" "$TMP/fix/docker.log"'
cenario
caso "caso bom, web: publica sem construir" sim web

cenario; echo "{\"sha\":\"$SHA\",\"tree\":{\"sha\":\"$OUTRA\"}}" > "$TMP/fix/commit.json"
caso "main andou (árvore diferente): constrói" nao api
sem_push "main andou"

cenario; rm "$TMP/fix/artefatos/aprovado-suite-inteira-$ARVORE.json"
caso "suíte vermelha (sem aprovação): constrói" nao web
sem_push "suíte vermelha"

cenario
caso "migration pendente, compatível: API constrói" nao api MIGRACAO_COMPAT=compativel
caso "migration pendente, quebra (ou base desconhecida): API constrói" nao api MIGRACAO_COMPAT=quebra
caso "compatibilidade vazia: API constrói" nao api MIGRACAO_COMPAT=
sem_push "migration pendente"
caso "migration pendente não segura a web" sim web MIGRACAO_COMPAT=quebra

cenario; rm "$TMP/fix/artefatos/aprovado-imagem-api-$ARVORE.json"
caso "imagem nunca montada: constrói" nao api
cenario; : > "$TMP/fix/registro"
caso "imagem ausente do registro: constrói" nao web
sem_push "imagem ausente"

cenario
caso "falha de consulta à API do GitHub: constrói" nao api FALHA_API=1
caso "falha ao baixar a aprovação da montagem: constrói" nao api FALHA_DOWNLOAD=1
sem_push "falha de consulta"

cenario
caso "montada há exatamente 1 dia: ainda vale" sim web AGORA=$((MONTADA + 86400))
cenario
caso "montada há mais de 1 dia: constrói e varre de novo" nao web AGORA=$((MONTADA + 86401))
caso "data no futuro: constrói" nao web AGORA=$((MONTADA - 1))
sem_push "imagem velha"

cenario
caso "testes sem aprovação para a árvore: constrói" nao api TESTADA=false
caso "rótulo de migration diferente do que a main daria: constrói" nao api MIGRACAO_BASE=V8__y.sql+plataforma-1.10.0
sem_push "rótulo diferente"

cenario; printf 'digest=latest\nmontada=%s\n' "$MONTADA" > "$TMP/fix/conteudo/77/aprovado-imagem-web-$ARVORE"
caso "aprovação sem digest válido: constrói" nao web
cenario; execucao 77 "fork/repo"
caso "aprovação vinda de fork: constrói" nao web
sem_push "fork"

cenario
caso "publicação que falha: constrói" nao web FALHA_PUSH=1
cenario; echo "sha256:$(printf 'b%.0s' {1..64})" > "$TMP/fix/digest-do-push"
caso "etiqueta sai com outro digest: constrói por cima" nao web

if [ "$falhas" -gt 0 ]; then echo "$falhas caso(s) falharam."; exit 1; fi
echo "Todos os casos passaram."
