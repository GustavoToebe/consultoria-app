# Overtraining Desktop (Tauri 2 + Rust)

Aplicativo desktop oficial do **Overtraining** para Windows e macOS, construído com **Tauri 2** (backend Rust) e o frontend Expo Web exportado de `../app`.

## Requisitos de desenvolvimento

- **Node.js 24+** (`app/.nvmrc`)
- **Rust / Cargo** (toolchain estável)
- **Windows**: Visual Studio Build Tools (C++) e WebView2 Runtime
- **macOS**: Xcode Command Line Tools (`xcode-select --install`)

## Build local (Windows)

### Produção (`https://overtraining.app/api`)

```bash
cd desktop
npm ci
npm run build:windows
```

Gera o instalador oficial `Overtraining_0.1.0_x64-setup.exe` (`identifier: app.overtraining.desktop`) apontando para `https://overtraining.app/api`.

### Homologação / testes locais (`http://localhost:8088/api`)

```bash
cd desktop
npm run build:windows:local
```

Usa o override `desktop/src-tauri/tauri.homolog.conf.json` (`productName: "Overtraining (Homologação)"`, `identifier: "app.overtraining.desktop.homolog"`, `EXPO_PUBLIC_API_URL=http://localhost:8088/api`, `EXPO_PUBLIC_AMBIENTE_DESKTOP=dev`), permitindo instalar e testar contra a API local com dados fictícios **sem tocar na produção** e sem conflitar com o aplicativo oficial instalado na mesma máquina.

Para exportar apenas o bundle web local (`app/dist-desktop`):

```bash
cd desktop
npm run build:web:local
```

Para executar verificações Rust (em PowerShell no Windows, garanta `~/.cargo/bin` no `PATH`):

```powershell
$env:PATH = "$env:USERPROFILE\.cargo\bin;$env:PATH"
cd desktop/src-tauri
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
```

## Build, assinatura e notarização (macOS)

1. Gere o bundle em um Mac com certificado **Developer ID Application** instalado no Keychain:
   ```bash
   cd desktop
   npm ci
   npm run build:macos
   ```
2. Assine e notarize o `.app` / `.dmg` usando os entitlements mínimos em `desktop/macos/entitlements.plist`:
   ```bash
   export APPLE_SIGNING_IDENTITY="Developer ID Application: Overtraining (TEAMID)"
   export APPLE_ID="dev@overtraining.app"
   export APPLE_TEAM_ID="TEAMID1234"
   export APPLE_APP_PASSWORD="xxxx-xxxx-xxxx-xxxx"

   ./desktop/scripts/notarizar-macos.sh \
     desktop/src-tauri/target/release/bundle/macos/Overtraining.app \
     desktop/src-tauri/target/release/bundle/dmg/Overtraining_0.1.0_aarch64.dmg
   ```

## Chaves do Updater Assinado (Tauri 2)

1. Gere o par de chaves (uma única vez; **nunca** versione a chave privada):
   ```bash
   npx tauri signer generate -w ~/.tauri/overtraining.key
   ```
2. Grave o conteúdo da **chave pública** (`.key.pub`) em `desktop/src-tauri/tauri.conf.json` no campo `plugins.updater.pubkey`.
3. No ambiente de build de release, exporte `TAURI_SIGNING_PRIVATE_KEY` e `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` para que o Tauri gere os arquivos `.sig` junto aos instaladores.

## Distribuição no domínio oficial (`overtraining.app`)

Os canais suportados são **`estavel`** e **`piloto`**:

- Estável: `https://overtraining.app/downloads/desktop/estavel/latest.json`
- Piloto: `https://overtraining.app/downloads/desktop/piloto/latest.json`

Para gerar o manifesto `latest.json` com assinatura `.sig` e SHA-256 por arquitetura:

```bash
node desktop/scripts/gerar-manifesto-updater.mjs \
  --versao 0.1.0 \
  --canal estavel \
  --notas "Primeira versão desktop do Overtraining." \
  --artefato windows-x86_64=caminho/instalador.nsis.zip,https://overtraining.app/downloads/desktop/estavel/Overtraining_0.1.0_x64-setup.nsis.zip,caminho/instalador.nsis.zip.sig \
  --saida dist/latest.json
```

## Segurança e privacidade

- Nenhuma credencial, token ou dado clínico é gravado em log, título de janela ou resumo de diagnóstico.
- A WebView nunca recebe nem envia caminhos livres do sistema de arquivos; todos os arquivos passam por identificadores opacos no backend Rust.
- Atualizações são sempre verificadas por assinatura criptográfica antes da instalação e precedidas de backup pré-migração do banco local.
