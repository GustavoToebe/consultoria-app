#!/usr/bin/env bash
# Pull request: recusa migration ADICIONADA com número menor ou igual à maior que já existe na base (o Flyway roda sem
# outOfOrder, então ela quebraria a subida em produção). Uso: migrations-em-ordem.sh <sha da base> (compara com HEAD).
set -euo pipefail
base="$1"
pastas=(api/src/main/resources/db/migration api/src/main/java/db/migration)
numeros() { sed -n 's|.*/V\([0-9][0-9]*\)__[^/]*$|\1|p'; }

maior="$(git ls-tree -r --name-only "$base" -- "${pastas[@]}" | numeros | sort -n | tail -1)"
maior="${maior:-0}"
erros=0
# --no-renames: renumerar (V134 -> V137) aparece como arquivo adicionado e também é conferido.
while IFS= read -r arquivo; do
  n="$(printf '%s\n' "$arquivo" | numeros)"
  [ -n "$n" ] || continue
  if [ "$n" -le "$maior" ]; then
    echo "::error file=$arquivo::A migration V$n entra com número menor ou igual ao da maior que já está na main (V$maior). O Flyway roda sem outOfOrder e a subida em produção quebraria. Renumere para V$((maior + 1)) ou maior (e suba o total em FlywayMigrationIntegrationTest e PapeisBancoIntegrationTest)."
    erros=$((erros + 1))
  fi
done < <(git diff --no-renames --diff-filter=A --name-only "$base" HEAD -- "${pastas[@]}")

[ "$erros" = 0 ] && echo "Migrations em ordem (maior na base: V$maior)." || exit 1
