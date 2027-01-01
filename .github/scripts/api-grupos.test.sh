#!/usr/bin/env bash
# Testa api-grupos.sh com uma árvore de fontes de mentira: nada fica de fora, classe nova entra e a falta é acusada.
set -euo pipefail
script="$(cd "$(dirname "$0")" && pwd)/api-grupos.sh"
t="$(mktemp -d)"
trap 'rm -rf "$t"' EXIT
export API_FONTES="$t/java" API_TEMPOS="$t/tempos.txt"
mkdir -p "$API_FONTES/br/x" "$t/saida"
for c in LentoTest MedioTest CurtoTest NovoTest; do printf 'class %s {\n  @Test void a() {}\n}\n' "$c" > "$API_FONTES/br/x/$c.java"; done
printf 'abstract class BaseTest {\n  @Test void a() {}\n}\n' > "$API_FONTES/br/x/BaseTest.java"
echo 'class Ajuda {}' > "$API_FONTES/br/x/Ajuda.java"
printf '# comentário\nbr.x.LentoTest 100\nbr.x.MedioTest 60\nbr.x.CurtoTest 30\n' > "$API_TEMPOS"

falha() { echo "FALHOU: $1" >&2; exit 1; }

[ "$(bash "$script" selecionar 1 2 "$t/g1" 2>/dev/null)" = "-Dsurefire.includesFile=$t/g1" ] || falha "opção do grupo 1"
[ "$(bash "$script" selecionar 2 2 "$t/g2" 2>/dev/null)" = "-Dsurefire.excludesFile=$t/g2" ] || falha "opção do último grupo"
[ "$(cat "$t/g1")" = "br/x/LentoTest.java" ] || falha "includes do grupo 1: $(cat "$t/g1")"
[ "$(cat "$t/g2")" = $'**/*$*\nbr/x/LentoTest.java' ] || falha "o último exclui só o que os outros levam: $(cat "$t/g2")"

printf 'br.x.LentoTest\n' > "$t/saida/classes-1.txt"
printf 'br.x.CurtoTest\nbr.x.MedioTest\nbr.x.NovoTest\n' > "$t/saida/classes-2.txt"
bash "$script" conferir "$t/saida" >/dev/null || falha "conferir completo"
printf 'br.x.CurtoTest\nbr.x.MedioTest\n' > "$t/saida/classes-2.txt"
if bash "$script" conferir "$t/saida" >/dev/null 2>"$t/erro"; then falha "conferir devia acusar a falta"; fi
grep -qx 'br.x.NovoTest' "$t/erro" || falha "nome da classe que faltou"

printf 'br.x.CurtoTest\nbr.x.MedioTest\nbr.x.NovoTest\n' > "$t/saida/classes-2.txt"
printf 'class Verifica {\n  @Test void a() {}\n}\n' > "$API_FONTES/br/x/Verifica.java"
if bash "$script" conferir "$t/saida" >/dev/null 2>&1; then falha "conferir devia acusar teste com nome fora do padrão"; fi

# Com qualquer quantidade de grupos (API_GRUPOS), cada classe cai em um só: as listas dos primeiros não se repetem e são exatamente
# o que o último exclui.
rm "$API_FONTES/br/x"/*; for i in $(seq 1 80); do echo "class C${i}Test {}" > "$API_FONTES/br/x/C${i}Test.java"; done
for total in 1 4 64 72; do
  : > "$t/outros"
  for g in $(seq 1 "$total"); do bash "$script" selecionar "$g" "$total" "$t/g$g" >/dev/null 2>&1 || falha "grupo $g de $total"; done
  for g in $(seq 1 $((total - 1))); do cat "$t/g$g" >> "$t/outros"; done
  [ -z "$(sort "$t/outros" | uniq -d)" ] || falha "classe repetida com $total grupos"
  [ "$(tail -n +2 "$t/g$total" | sort)" = "$(sort "$t/outros")" ] || falha "o último grupo de $total deixa classe de fora"
  [ "$(wc -l < "$t/outros")" -lt 80 ] || falha "o último grupo de $total ficou sem classes"
done

echo "api-grupos.test.sh: ok"
