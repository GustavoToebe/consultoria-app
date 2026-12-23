#!/usr/bin/env bash
# Roda o comando dos testes da API com um vigia do lado (PR #505, 23/12: o testar-api ficou mudo até o limite de 1 h e o runner nem
# respondeu ao cancelamento). Uma linha de memória por minuto: se a máquina morrer, o log guarda a curva. Passado o tempo normal da
# suíte, mostra uma vez as pilhas das JVMs e as travas dos Postgres de teste. Sem dado: nada de argumentos de processo nem texto de SQL.
# Uso: vigia-dos-testes.sh <comando...>   (VIGIA_INTERVALO e VIGIA_PILHAS_APOS em segundos)
set -uo pipefail
INTERVALO="${VIGIA_INTERVALO:-60}"
PILHAS_APOS="${VIGIA_PILHAS_APOS:-2100}" # 35 min; a suíte leva cerca de 20

amostra() {
  echo "[vigia ${SECONDS}s] $(free -m 2>/dev/null | awk '/^Mem/{printf "mem usada=%sM disp=%sM ", $3, $7} /^Swap/{printf "swap=%sM", $3}')" \
    "carga=$(cut -d' ' -f1 /proc/loadavg 2>/dev/null)" \
    "| $(ps -eo rss=,comm= --sort=-rss 2>/dev/null | head -5 | awk '{printf "%s=%dM ", $2, $1/1024}')" \
    "| $(timeout 20 docker stats --no-stream --format '{{.Name}}={{.MemUsage}}' 2>/dev/null | awk -F' / ' '{printf "%s ", $1}')"
}

pilhas() {
  echo "[vigia] ===== a suíte passou de ${PILHAS_APOS}s: pilhas das JVMs e travas do Postgres ====="
  for pid in $(pgrep -x java); do
    echo "[vigia] ----- java $pid"
    timeout 60 jstack -l "$pid"
  done
  timeout 20 docker ps --format '{{.Names}} {{.ID}} {{.Image}}'
  for c in $(timeout 20 docker ps --format '{{.ID}} {{.Image}}' | awk '/postgres/{print $1}'); do
    timeout 30 docker exec "$c" sh -c 'psql -U treinos_test -d treinos_test -X \
      -c "select pid, state, wait_event_type, wait_event, pg_blocking_pids(pid) as presa_por, now() - xact_start as transacao,
            now() - state_change as no_estado from pg_stat_activity where datname = current_database()" \
      -c "select pid, locktype, mode, relation::regclass as relacao from pg_locks where not granted"'
  done
  echo "[vigia] ===== fim das pilhas ====="
}

(
  feito=
  while sleep "$INTERVALO"; do
    amostra
    if [ -z "$feito" ] && [ "$SECONDS" -ge "$PILHAS_APOS" ]; then feito=1; pilhas; fi
  done
) &
vigia=$!
trap 'kill "$vigia" 2>/dev/null; pkill -P "$vigia" 2>/dev/null' EXIT

"$@"
