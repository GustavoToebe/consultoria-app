#!/usr/bin/env bash
# Testes do partes-mudadas.sh num repositório git de mentira (sem rede). Rodam na CI, no job `escopo` do pull request.
set -uo pipefail
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRIPT="$AQUI/partes-mudadas.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
cd "$TMP" && git init -q && git config user.email t@example.com && git config user.name t
mkdir -p api/src/main/resources/termos api/src/main/resources/ajuda app/src docs .github/workflows .github/actions/imagem scripts/catalogo site/lp/js site-testes
echo a > api/A.java; echo b > app/src/b.ts; echo c > docs/c.md; echo d > README.md; echo e > scripts/e.mjs
echo i > scripts/catalogo/imagens-exercicios.json; echo j > scripts/catalogo/gerar_taco.py
echo k > site/index.html; echo l > site/lp/js/config.js; echo m > site-testes/testes.mjs
echo n > api/src/main/resources/ajuda/ajuda-do-assistente.json
echo f > api/src/main/resources/termos/uso.md; echo g > .github/workflows/deploy.yml; echo h > .github/actions/imagem/action.yml; echo o > .github/workflows/maven-cache.yml
git add -A && git commit -qm base
BASE="$(git rev-parse HEAD)"

falhas=0
caso() { # caso <nome> <esperado> <base> <arquivo mudado...>
  local nome="$1" esperado="$2" base="$3"; shift 3
  git checkout -q "$BASE" 2>/dev/null
  for f in "$@"; do echo "x$RANDOM" >> "$f"; done
  [ "$#" -gt 0 ] && git commit -qam teste
  local obtido; obtido="$(bash "$SCRIPT" "$base" 2>/dev/null | tr '\n' ' ')"
  if [ "$obtido" = "$esperado" ]; then echo "ok   $nome"; else echo "FALHA $nome: esperado '$esperado', veio '$obtido'"; falhas=$((falhas+1)); fi
}

caso "só a API" "api=true app=false " "$BASE" api/A.java
caso "só o app" "api=false app=true " "$BASE" app/src/b.ts
caso "só documentação não pede nada" "api=false app=false " "$BASE" docs/c.md README.md
caso "script fora das imagens não pede nada" "api=false app=false " "$BASE" scripts/e.mjs
caso "o manifesto das fotos dos exercícios pede a web" "api=false app=true " "$BASE" scripts/catalogo/imagens-exercicios.json
caso "outro gerador do catálogo não pede nada" "api=false app=false " "$BASE" scripts/catalogo/gerar_taco.py
caso "só a landing (site/) não pede nada" "api=false app=false " "$BASE" site/index.html site/lp/js/config.js
caso "só os testes da landing não pedem nada" "api=false app=false " "$BASE" site-testes/testes.mjs
caso "landing junto com o app ainda pede o app" "api=false app=true " "$BASE" site/index.html app/src/b.ts
caso ".md dentro de src/ é código" "api=true app=false " "$BASE" api/src/main/resources/termos/uso.md
caso "o workflow pede as duas" "api=true app=true " "$BASE" .github/workflows/deploy.yml
caso "a definição das imagens pede as duas" "api=true app=true " "$BASE" .github/actions/imagem/action.yml
caso "só o cache do Maven pede a API" "api=true app=false " "$BASE" .github/workflows/maven-cache.yml
J=api/src/main/resources/ajuda/ajuda-do-assistente.json
caso "só o JSON da ajuda" "api=true app=false api-so-ajuda=true " "$BASE" "$J"
caso "o JSON da ajuda com o app ainda é atalho na API" "api=true app=true api-so-ajuda=true " "$BASE" "$J" app/src/b.ts
caso "o JSON da ajuda com outro arquivo da API: tudo da API" "api=true app=false " "$BASE" "$J" api/A.java
caso "o JSON da ajuda com o workflow: sem atalho" "api=true app=true " "$BASE" "$J" .github/workflows/deploy.yml
caso "o JSON da ajuda com o cache do Maven: sem atalho" "api=true app=false " "$BASE" "$J" .github/workflows/maven-cache.yml
caso "o JSON da ajuda sem base: sem atalho" "api=true app=true " "" "$J"
# Arquivo da API movido para fora dela junto com o JSON: o caminho antigo conta.
git checkout -q "$BASE" && git mv api/A.java scripts/A.java && echo x >> "$J" && git commit -qam move
obtido="$(bash "$SCRIPT" "$BASE" 2>/dev/null | tr '\n' ' ')"
if [ "$obtido" = "api=true app=false " ]; then echo "ok   mover para fora da API não vira atalho"; else echo "FALHA mover para fora da API: veio '$obtido'"; falhas=$((falhas+1)); fi
caso "sem base: tudo" "api=true app=true " "" app/src/b.ts
caso "base que não existe: tudo" "api=true app=true " "0123456789012345678901234567890123456789" app/src/b.ts
caso "base inválida: tudo" "api=true app=true " "main" app/src/b.ts

[ "$falhas" = 0 ] && echo "partes-mudadas: tudo certo" || { echo "partes-mudadas: $falhas falha(s)"; exit 1; }
