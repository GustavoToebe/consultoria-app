#!/usr/bin/env bash
# Divide as classes de teste da API em grupos para a CI e confere que todas rodaram. Rode da raiz do repositório.
#
# Uso: api-grupos.sh selecionar <grupo> <total> <arquivo>   escreve a lista no arquivo e imprime a opção do Surefire
#      api-grupos.sh conferir <pasta>                       falha se faltar alguma classe nos classes-*.txt da pasta
#
# Os grupos 1 a total-1 levam a lista das suas classes (includes); o último leva a exclusão das listas dos outros
# (excludes), então tudo o que o Surefire acharia sozinho e não está em outro grupo roda nele. O equilíbrio vem de
# api-tempos.txt (guloso: a classe mais demorada vai para o grupo mais leve); classe sem tempo pesa 5.
# O cache de contexto do Spring não entra na conta: o contexto comum (AbstractIntegrationTest) sobe uma vez por JVM em
# qualquer divisão e os demais têm configuração própria da classe.
set -euo pipefail
export LC_ALL=C
FONTES="${API_FONTES:-api/src/test/java}"
TEMPOS="${API_TEMPOS:-$(dirname "$0")/api-tempos.txt}"

falhar() { echo "api-grupos: $1" >&2; exit 1; }

# Classes que o Surefire roda: os nomes dos padrões de fábrica dele, menos as abstratas.
classes() {
  local abstratas
  abstratas="$(grep -rlE 'abstract +class +(Test[A-Za-z0-9_]*|[A-Za-z0-9_]*(Test|Tests|TestCase))\b' "$FONTES" || true)"
  find "$FONTES" -type f \( -name 'Test*.java' -o -name '*Test.java' -o -name '*Tests.java' -o -name '*TestCase.java' \) \
    | grep -vxF -e "${abstratas:-nenhuma}" | sed "s|^$FONTES/||; s|\.java$||; s|/|.|g" | sort
}

# "<grupo> <classe>" para cada classe.
dividir() {
  local lista
  lista="$(classes)"
  [ -n "$lista" ] || falhar "nenhuma classe de teste em $FONTES"
  printf '%s\n' "$lista" \
    | awk -v tempos="$TEMPOS" 'BEGIN { while ((getline l < tempos) > 0) { split(l, c, " "); if (c[1] !~ /^#/) t[c[1]] = c[2] } }
        { print (($1 in t) ? t[$1] : 5), $1 }' \
    | sort -k1,1nr -k2,2 \
    | awk -v total="$1" '{ g = 1; for (i = 2; i <= total; i++) if (soma[i] < soma[g]) g = i; soma[g] += $1; print g, $2 }'
}

case "${1:-}" in
  selecionar)
    [ "$#" = 4 ] || falhar "uso: selecionar <grupo> <total> <arquivo>"
    grupo="$2"; total="$3"; arquivo="$4"
    [[ "$grupo" =~ ^[0-9]+$ && "$total" =~ ^[0-9]+$ ]] && [ "$grupo" -ge 1 ] && [ "$grupo" -le "$total" ] || falhar "grupo $grupo de $total"
    divisao="$(dividir "$total")"
    if [ "$grupo" -lt "$total" ]; then
      printf '%s\n' "$divisao" | awk -v g="$grupo" '$1 == g { gsub(/\./, "/", $2); print $2 ".java" }' > "$arquivo"
      opcao=includesFile
    else
      # Informar exclusões derruba a de fábrica do Surefire (classes internas), por isso ela volta na primeira linha.
      { echo '**/*$*'; printf '%s\n' "$divisao" | awk -v g="$grupo" '$1 != g { gsub(/\./, "/", $2); print $2 ".java" }'; } > "$arquivo"
      opcao=excludesFile
    fi
    [ -s "$arquivo" ] || falhar "grupo $grupo ficou vazio"
    echo "api-grupos: grupo $grupo de $total com $(printf '%s\n' "$divisao" | awk -v g="$grupo" '$1 == g' | wc -l) classes" >&2
    echo "-Dsurefire.$opcao=$arquivo"
    ;;
  conferir)
    [ "$#" = 2 ] || falhar "uso: conferir <pasta>"
    rodaram="$(cat "$2"/classes-*.txt | sort -u)"
    esperadas="$(classes)"
    [ -n "$esperadas" ] || falhar "nenhuma classe de teste em $FONTES"
    faltam="$(comm -23 <(printf '%s\n' "$esperadas") <(printf '%s\n' "$rodaram"))"
    [ -z "$faltam" ] || falhar "classes de teste que não rodaram em nenhum grupo:
$faltam"
    # Arquivo com teste e nome fora do padrão nunca rodaria, em grupo nenhum nem no mvn verify.
    fora="$(grep -rlE '^\s*@(Test|ParameterizedTest|RepeatedTest|TestFactory|ArchTest)\b' "$FONTES" \
      | grep -vE '/(Test[^/]*|[^/]*(Test|Tests|TestCase))\.java$' || true)"
    fora="$(printf '%s\n' "$fora" | while read -r f; do
      [ -z "$f" ] || grep -qE 'abstract +class' "$f" || echo "$f"
    done)"
    [ -z "$fora" ] || falhar "testes em arquivo que o Surefire não roda (renomeie para *Test.java):
$fora"
    echo "api-grupos: as $(printf '%s\n' "$esperadas" | wc -l) classes de teste rodaram"
    ;;
  *) falhar "uso: selecionar | conferir" ;;
esac
