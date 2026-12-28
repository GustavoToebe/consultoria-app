#!/usr/bin/env bash
# Script de assinatura (codesign), notarização (notarytool) e grampeamento (stapler)
# do Overtraining Desktop para distribuição fora da Mac App Store (Developer ID).
#
# Pré-requisitos (executar exclusivamente em macOS com Xcode Command Line Tools):
#   - APPLE_SIGNING_IDENTITY : Ex. "Developer ID Application: Overtraining LTDA (TEAMID1234)"
#   - APPLE_ID               : E-mail da conta Apple Developer
#   - APPLE_TEAM_ID          : Team ID de 10 caracteres
#   - APPLE_APP_PASSWORD     : Senha específica de app (ou perfil do notarytool no Keychain)
#
# Uso:
#   ./desktop/scripts/notarizar-macos.sh \
#     desktop/src-tauri/target/universal-apple-darwin/release/bundle/macos/Overtraining.app \
#     desktop/src-tauri/target/universal-apple-darwin/release/bundle/dmg/Overtraining_0.1.0_universal.dmg

set -euo pipefail

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "Erro: este script deve ser executado em macOS." >&2
  exit 1
fi

APP_BUNDLE="${1:-}"
DMG_PATH="${2:-}"
ENTITLEMENTS="desktop/macos/entitlements.plist"

if [[ -z "${APP_BUNDLE}" || ! -d "${APP_BUNDLE}" ]]; then
  echo "Uso: $0 <caminho/para/Overtraining.app> [caminho/para/Overtraining.dmg]" >&2
  exit 1
fi

: "${APPLE_SIGNING_IDENTITY:?Defina APPLE_SIGNING_IDENTITY com o certificado Developer ID Application.}"
: "${APPLE_ID:?Defina APPLE_ID com o e-mail da conta Apple Developer.}"
: "${APPLE_TEAM_ID:?Defina APPLE_TEAM_ID com o Team ID da Apple.}"
: "${APPLE_APP_PASSWORD:?Defina APPLE_APP_PASSWORD com a senha específica de app.}"

echo "1/5 Assinando bundle com Hardened Runtime e entitlements mínimos..."
codesign \
  --force \
  --deep \
  --options runtime \
  --timestamp \
  --entitlements "${ENTITLEMENTS}" \
  --sign "${APPLE_SIGNING_IDENTITY}" \
  "${APP_BUNDLE}"

echo "2/5 Verificando assinatura do bundle..."
codesign --verify --deep --strict --verbose=2 "${APP_BUNDLE}"

ALVO_NOTARIZACAO=""
ZIP_TEMPORARIO=""

if [[ -n "${DMG_PATH}" && -f "${DMG_PATH}" ]]; then
  echo "3/5 Assinando imagem DMG..."
  codesign --force --timestamp --sign "${APPLE_SIGNING_IDENTITY}" "${DMG_PATH}"
  ALVO_NOTARIZACAO="${DMG_PATH}"
else
  ZIP_TEMPORARIO="$(mktemp -t overtraining-notary).zip"
  echo "3/5 Compactando .app para envio ao notarytool..."
  ditto -c -k --keepParent "${APP_BUNDLE}" "${ZIP_TEMPORARIO}"
  ALVO_NOTARIZACAO="${ZIP_TEMPORARIO}"
fi

limpar_temporario() {
  if [[ -n "${ZIP_TEMPORARIO}" && -f "${ZIP_TEMPORARIO}" ]]; then
    rm -f "${ZIP_TEMPORARIO}"
  fi
}
trap limpar_temporario EXIT

echo "4/5 Enviando artefato para notarização da Apple (xcrun notarytool submit --wait)..."
xcrun notarytool submit "${ALVO_NOTARIZACAO}" \
  --apple-id "${APPLE_ID}" \
  --team-id "${APPLE_TEAM_ID}" \
  --password "${APPLE_APP_PASSWORD}" \
  --wait

echo "5/5 Grampeando tíquete de notarização (stapler)..."
xcrun stapler staple "${APP_BUNDLE}"
xcrun stapler validate "${APP_BUNDLE}"

if [[ -n "${DMG_PATH}" && -f "${DMG_PATH}" ]]; then
  xcrun stapler staple "${DMG_PATH}"
  xcrun stapler validate "${DMG_PATH}"
fi

echo "Notarização concluída com sucesso."
