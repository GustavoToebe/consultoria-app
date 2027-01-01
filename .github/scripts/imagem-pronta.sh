#!/usr/bin/env bash
# No push da main: publica, com a etiqueta do commit, a imagem que o pull request já montou e varreu, em vez de construir de novo.
#
# Uso: imagem-pronta.sh <api|web>   (rode na raiz do repositório, já autenticado no registro)
# Ambiente: GITHUB_REPOSITORY, GITHUB_SHA, REGISTRO, GH_TOKEN
#   TESTADA           `true` só se toda parte que mudou tem a aprovação dos testes para esta árvore (deploy.yml)
#   MIGRACAO, MIGRACAO_COMPAT, MIGRACAO_BASE   só para a API: o que a main calcula desde a ÚLTIMA publicação
#   GH, DOCKER, AGORA os testes trocam
#
# Só vale se, para a MESMA árvore: a suíte e2e inteira passou em pull request deste repositório e a montagem gravou o digest
# (artefato aprovado-imagem-<parte>-<árvore>) há no máximo 1 dia. API: sem migration nem versão da plataforma nova desde a última
# publicação, e a imagem com os mesmos rótulos que a main daria. A etiqueta é trocada pelo DIGEST conferido, nunca pelo nome arvore-...
#
# Saída: uma linha em stdout, `sim` (publicada) ou `nao`; o motivo vai para stderr. NA DÚVIDA É SEMPRE `nao` (constrói, como antes).
set -uo pipefail
GH="${GH:-gh}"
DOCKER="${DOCKER:-docker}"
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

nao() { echo "nao"; echo "constrói a imagem: $1" >&2; exit 0; }

parte="${1:-}"
[[ "$parte" =~ ^(api|web)$ ]] || nao "parte inválida"
repo="${GITHUB_REPOSITORY:-}"; sha="${GITHUB_SHA:-}"; registro="${REGISTRO:-}"
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || nao "commit inválido"
[[ "$registro" =~ ^ghcr\.io/[a-z0-9-]+$ ]] || nao "registro inválido"
[ "${TESTADA:-}" = true ] || nao "falta a aprovação dos testes para esta árvore"
# `nenhuma` só sai com a base conhecida, a mesma versão da plataforma e nenhuma migration diferente (classificar-migrations.sh).
if [ "$parte" = api ]; then
  [ "${MIGRACAO_COMPAT:-}" = nenhuma ] || nao "há migration ou plataforma nova desde a última publicação (ou a base é desconhecida)"
  [ -n "${MIGRACAO:-}" ] && [ -n "${MIGRACAO_BASE:-}" ] || nao "rótulo de migration vazio"
fi

tmp="$(mktemp -d)" || nao "sem pasta temporária"
trap 'rm -rf "$tmp"' EXIT

suite="$(bash "$AQUI/arvore-ja-testada.sh" "$repo" "$sha" e2e.yml suite-inteira)"
[ "$suite" = sim ] || nao "sem suíte inteira aprovada para esta árvore"
montada_no_pr="$(EXECUCAO_EM="$tmp/execucao" bash "$AQUI/arvore-ja-testada.sh" "$repo" "$sha" e2e.yml "imagem-$parte")"
[ "$montada_no_pr" = sim ] || nao "sem imagem montada para esta árvore"
read -r execucao arvore < "$tmp/execucao" || nao "execução da montagem ilegível"

$GH run download "$execucao" -R "$repo" -n "aprovado-imagem-$parte-$arvore" -D "$tmp/aprovado" >/dev/null 2>&1 \
  || nao "não baixei a aprovação da montagem"
digest="$(sed -n 's/^digest=//p' "$tmp/aprovado/aprovado.txt" 2>/dev/null)"
montada="$(sed -n 's/^montada=//p' "$tmp/aprovado/aprovado.txt" 2>/dev/null)"
[[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]] || nao "digest ilegível"
[[ "$montada" =~ ^[0-9]{1,12}$ ]] || nao "data da montagem ilegível"
idade=$(( ${AGORA:-$(date +%s)} - montada ))
[ "$idade" -ge 0 ] && [ "$idade" -le 86400 ] || nao "montada há mais de 1 dia (${idade}s)"

imagem="$registro/consultoria-$parte"
$DOCKER pull -q "$imagem@$digest" >&2 || nao "a imagem $digest não está no registro"
if [ "$parte" = api ]; then
  # O atualizar.sh e o rollback.sh da Central leem estes rótulos: precisam ser os que a main daria.
  for par in "ultima=$MIGRACAO" "compat=$MIGRACAO_COMPAT" "compat-base=$MIGRACAO_BASE"; do
    rotulo="br.plataforma.migration-${par%%=*}"
    valor="$($DOCKER image inspect --format "{{index .Config.Labels \"$rotulo\"}}" "$imagem@$digest" 2>/dev/null)" \
      || nao "não li o rótulo $rotulo"
    [ "$valor" = "${par#*=}" ] || nao "rótulo $rotulo diferente (imagem '$valor', main '${par#*=}')"
  done
fi

final="$imagem:${sha:0:12}"
$DOCKER tag "$imagem@$digest" "$final" || nao "não troquei a etiqueta"
saida="$($DOCKER push "$final")" || nao "não publiquei $final"
printf '%s\n' "$saida" >&2
[[ "$saida" == *"digest: $digest "* ]] || nao "a etiqueta do commit saiu com outro digest"

echo "sim"
echo "publicada sem construir: $final = $digest (árvore $arvore)" >&2
