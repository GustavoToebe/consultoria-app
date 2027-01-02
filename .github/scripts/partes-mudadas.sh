#!/usr/bin/env bash
# Diz quais partes do repositório mudaram desde <base> e pedem teste e publicação: a API (api/) e o app (app/).
#
# Uso: partes-mudadas.sh <base>   (rode dentro do repositório, com o histórico baixado: checkout com fetch-depth 0)
#   <base> = no pull request, o commit base; no push da main, o último commit cujo deploy deu certo.
#
# Saída (para o $GITHUB_OUTPUT): duas linhas, `api=true|false` e `app=true|false`; e uma terceira, `api-so-ajuda=true`, só quando a
# ÚNICA mudança na API é o ajuda-do-assistente.json (gerado do app), que o deploy.yml testa sem os grupos.
# Documentação (.md fora de src/ e tudo em docs/) e a landing (site/ e site-testes/, que vão pelo Cloudflare Pages) não contam; mudar o próprio workflow ou estes scripts conta para as duas.
# NA DÚVIDA É SEMPRE true NAS DUAS (testa e publica tudo, como antes): base vazia, inválida ou que não está no histórico.
set -uo pipefail
base="${1:-}"

tudo() { echo "api=true"; echo "app=true"; echo "partes: tudo ($1)" >&2; exit 0; }

[[ "$base" =~ ^[0-9a-f]{40}$ ]] || tudo "sem base"
git cat-file -e "${base}^{commit}" 2>/dev/null || tudo "base fora do histórico"
# --no-renames: arquivo movido para fora de api/ aparece também no caminho antigo.
arquivos="$(git diff --no-renames --name-only "$base" HEAD 2>/dev/null)" || tudo "diff falhou"

api=false; app=false; ajuda=false; outro_na_api=false
while IFS= read -r f; do
  [ -n "$f" ] || continue
  case "$f" in
    # actions/imagem é a definição de como as imagens são construídas.
    .github/workflows/deploy.yml|.github/scripts/*|.github/actions/imagem/*) api=true; app=true; outro_na_api=true; continue ;;
    docs/*) continue ;;
  esac
  # .md é documentação, menos dentro de src/ (os termos de uso saem no jar).
  if [[ "$f" == *.md && "$f" != */src/* ]]; then continue; fi
  case "$f" in
    api/src/main/resources/ajuda/ajuda-do-assistente.json) api=true; ajuda=true ;;
    api/*) api=true; outro_na_api=true ;;
    # Baixa as dependências dos testes da API: mudança nele passa pelos testes antes de entrar.
    .github/workflows/maven-cache.yml) api=true; outro_na_api=true ;;
    app/*) app=true ;;
    # Fotos dos exercícios do catálogo: o Dockerfile da web baixa por este script e confere o manifesto.
    scripts/catalogo/imagens*|scripts/catalogo/comum.py) app=true ;;
  esac
done <<< "$arquivos"

echo "api=$api"
echo "app=$app"
[ "$ajuda" = true ] && [ "$outro_na_api" = false ] && echo "api-so-ajuda=true"
echo "partes: api=$api app=$app desde ${base:0:12}" >&2
