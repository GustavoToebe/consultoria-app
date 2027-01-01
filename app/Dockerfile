# Web: exporta o app Expo para a web e serve com o Caddy.
# O Caddyfile vem de deploy-local/ (montado pelo docker-compose).
#
# Fotos dos exercícios do catálogo (free-exercise-db, commit fixo em scripts/catalogo/imagens_exercicios.py): o estágio
# `imagens` as baixa, reduz e confere o sha256 de cada uma contra scripts/catalogo/imagens-exercicios.json. Sem rede ou com
# hash diferente a construção FALHA (nada de imagem pela metade). O contexto `catalogo` é a pasta scripts/catalogo e vem de
# fora de app/: `additional_contexts` no docker-compose.yml e `build-contexts` em .github/actions/imagem. As imagens não ficam no git.
# Mesma imagem do Python e mesmo Pillow de quem gerou o manifesto (os hashes são dos bytes reduzidos).
FROM python:3.13.16-alpine@sha256:2d9aefe2fef018a7eb2c13064c89c71929800fd2e5dccdbf52ea5da5bb8d929a AS imagens
RUN pip install --no-cache-dir --root-user-action=ignore --only-binary=:all: pillow==13.0.0
# Dois níveis acima do script, como no repositório (comum.py acha a raiz por ali).
COPY --from=catalogo . /repo/scripts/catalogo
RUN python -I /repo/scripts/catalogo/imagens_exercicios.py baixar --saida /imagens

FROM node:24.21.0-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Sem EXPO_PUBLIC_API_URL: na web servida pelo Caddy a API é a mesma origem (/api).
RUN npm run export:web && node scripts/pos-export-pwa.mjs

FROM caddy:2-alpine
# A imagem base ainda traz brotli-libs 1.2.0-r0 (CVE-2026-111497), curl/libcurl 8.22.0-r0 (CVE-2026-92392) e libcrypto3/libssl3
# 3.5.9-r0 (CVE-2026-124709, HIGH, corrigida na 3.5.9-r2; o Alpine 3.24 já tem a 3.5.10-r0) e busybox, busybox-binsh e ssl_client
# 1.37.0-r31 (CVE-2026-140044, HIGH, corrigida na 1.37.0-r32). A correção já está no Alpine.
# A camada do upgrade fica no cache do build (GHA) e perde as correções novas do Alpine: em 18/12 a imagem saiu com busybox r32
# (6 HIGH, corrigidos na r35) mesmo com o upgrade aqui. Troque a data para refazer a camada quando o Trivy acusar o que o apk já corrige.
ARG ALPINE_ATUALIZADO_EM=2026-12-18
RUN : "${ALPINE_ATUALIZADO_EM}" && apk upgrade --no-cache brotli-libs curl libcurl libcrypto3 libssl3 busybox busybox-binsh ssl_client
COPY --from=build /app/dist /srv
COPY --from=imagens /imagens /srv/catalogo/exercicios
