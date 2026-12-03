#!/usr/bin/env bash
# Testes do migrations-em-ordem.sh num repositório git de mentira (sem rede). Rodam na CI, no job `escopo` do pull request.
set -uo pipefail
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRIPT="$AQUI/migrations-em-ordem.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
cd "$TMP" && git init -q && git config user.email t@example.com && git config user.name t
SQL=api/src/main/resources/db/migration; JAVA=api/src/main/java/db/migration
mkdir -p "$SQL" "$JAVA"
echo a > "$SQL/V9__a.sql"; echo b > "$SQL/V100__b.sql"; echo c > "$JAVA/V120__c.java"
echo d > "$SQL/afterMigrate__x.sql"
git add -A && git commit -qm base
BASE="$(git rev-parse HEAD)"

falhas=0
caso() { # caso <nome> <saída esperada: 0 passa, 1 falha> <comando que monta o PR>
  local nome="$1" esperado="$2" montar="$3"
  git checkout -q --detach "$BASE" 2>/dev/null
  eval "$montar"; git add -A; git commit -qm pr --allow-empty
  bash "$SCRIPT" "$BASE" >/dev/null 2>&1; local obtido=$?
  [ "$obtido" -ne 0 ] && obtido=1
  if [ "$obtido" = "$esperado" ]; then echo "ok   $nome"; else echo "FALHA $nome: esperado $esperado, veio $obtido"; falhas=$((falhas+1)); fi
}

caso "sem migration nova passa" 0 "echo x > README.md"
caso "número maior que a maior da base (vinda do Java) passa" 0 "echo n > $SQL/V121__nova.sql"
caso "Java com número maior passa" 0 "echo n > $JAVA/V121__Nova.java"
caso "número igual à maior da base falha" 1 "echo n > $SQL/V120__repetida.sql"
caso "número menor que a maior (a maior está no Java) falha" 1 "echo n > $SQL/V101__atrasada.sql"
caso "ordem numérica, não alfabética (V99 < V100)" 1 "echo n > $SQL/V99__z.sql"
caso "renumerar para baixo também é conferido" 1 "git mv $JAVA/V120__c.java $JAVA/V110__c.java"
caso "mexer numa migration que já existe não é migration nova" 0 "echo y >> $SQL/V9__a.sql"
caso "callback do Flyway não conta" 0 "echo y > $SQL/afterMigrate__y.sql"

[ "$falhas" = 0 ] && echo "migrations-em-ordem: tudo certo" || { echo "migrations-em-ordem: $falhas falha(s)"; exit 1; }
