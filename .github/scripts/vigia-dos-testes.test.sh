#!/usr/bin/env bash
# Testes do vigia-dos-testes.sh com ferramentas de mentira (sem Docker nem Java). Rodam na CI, no job `escopo` do pull request.
set -uo pipefail
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRIPT="$AQUI/vigia-dos-testes.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

falso() { printf '#!/usr/bin/env bash\n%s\n' "$2" > "$TMP/$1"; chmod +x "$TMP/$1"; }
falso free 'echo "Mem: 100 40 10 0 50 60"; echo "Swap: 10 1 9"'
falso ps 'echo "2048 java"'
falso pgrep 'echo 123'
falso jstack 'echo "PILHA-DE-MENTIRA $2"'
falso docker 'case "$1" in stats) echo "postgres=10MiB / 1GiB";; ps) echo "c1 postgres:18-alpine";; exec) echo "TRAVAS-DE-MENTIRA";; esac'
export PATH="$TMP:$PATH"

falhas=0
confere() { # confere <nome> <comando de teste>
  if eval "$2" >/dev/null 2>&1; then echo "ok   $1"; else echo "FALHA $1"; falhas=$((falhas+1)); fi
}

saida="$(VIGIA_INTERVALO=1 VIGIA_PILHAS_APOS=2 bash "$SCRIPT" sh -c 'sleep 5; exit 7' 2>&1)"; codigo=$?
confere "devolve o código de saída do comando" '[ "$codigo" = 7 ]'
confere "amostra de memória" 'grep -q "mem usada=40M disp=60M swap=1M" <<< "$saida"'
confere "amostra dos processos e contêineres" 'grep -q "java=2M .*postgres=10MiB" <<< "$saida"'
confere "pilhas e travas depois do prazo" 'grep -q "PILHA-DE-MENTIRA 123" <<< "$saida" && grep -q "TRAVAS-DE-MENTIRA" <<< "$saida"'
confere "pilhas uma vez só" '[ "$(grep -c PILHA-DE-MENTIRA <<< "$saida")" = 1 ]'

saida="$(VIGIA_INTERVALO=1 bash "$SCRIPT" true 2>&1)"; codigo=$?
confere "comando rápido termina limpo, sem pilhas" '[ "$codigo" = 0 ] && ! grep -q PILHA <<< "$saida"'

[ "$falhas" = 0 ] && echo "vigia-dos-testes: tudo certo" || { echo "vigia-dos-testes: $falhas falha(s)"; exit 1; }
