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

## Publicação

Pelo workflow **Desktop (testar e publicar)** (`.github/workflows/desktop.yml`). Nenhum push publica: pull request só roda
testes e clippy.

### Uma vez só

1. Gere o par de chaves do atualizador e guarde uma cópia segura (perder a chave privada impede atualizar quem já instalou).
   **Nunca** a versione:
   ```bash
   npx tauri signer generate -w ~/.tauri/overtraining.key
   ```
2. Grave a **chave pública** (`.key.pub`) em `plugins.updater.pubkey` do `src-tauri/tauri.conf.json`.
3. No GitHub, crie o environment `desktop-release` com aprovador obrigatório e restrito à branch `main`, e cadastre **nele**
   (não no repositório) `TAURI_SIGNING_PRIVATE_KEY` (o conteúdo do arquivo) e `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
4. Publique os redirecionamentos abaixo no proxy.

Nem o build local nem o do workflow precisam da chave privada: quem compila não recebe segredo, e o job `assinar` (runner
limpo, só com o CLI do Tauri) assina o instalador pronto com `tauri signer sign --app-version`. A aprovação do environment é
pedida nesse job.

### Cada versão

1. Suba o `version` do `tauri.conf.json` (única fonte da versão) e leve para a `main`.
2. **Publicar** (canal piloto): compila, assina (depois da aprovação), confere a assinatura contra a chave pública, cria o
   release `desktop-vX.Y.Z` e aponta o piloto para ele.
3. Depois de homologar no piloto, **promover** a mesma versão: copia o manifesto para o estável, sem recompilar.

```bash
gh workflow run desktop.yml --ref main -f versao=0.2.0 -f notas="O que mudou."
gh workflow run desktop.yml --ref main -f versao=0.2.0 -f modo=promover
```

Para conferir a chave e a senha sem compilar nem publicar (assina um arquivo de teste e confere com a chave pública; pede aprovação):

```bash
gh workflow run desktop.yml --ref main -f versao=0.0.0 -f modo=testar-chave
```

São recusados: chave pública vazia, versão diferente da do `tauri.conf.json` (ao publicar), versão que não seja maior que a do
canal, release já existente, publicação direta no estável e promoção de versão que não passou pelo piloto.

Se a publicação falhar **depois** de criar o release, corrija a causa, suba o número da versão e publique de novo. Para
reverter uma versão ruim, publique o código anterior com número **maior**.

Canal **sem** `latest.json` (envio que falhou no meio): publicar e promover ficam recusados e os aplicativos só deixam de achar
atualização. Restaure baixando o `piloto.json` da última versão válida daquele canal e reenviando-o como `latest.json` ao release
`desktop-canal-{canal}` (no estável, troque antes o campo `canal` para `estavel`).

### Endereços e redirecionamentos

| O que | Endereço que o aplicativo usa | Destino no GitHub Releases |
| --- | --- | --- |
| Manifesto do canal (`estavel`, `piloto`) | `https://overtraining.app/downloads/desktop/{canal}/latest.json` | release fixo `desktop-canal-{canal}` |
| Instalador de uma versão | `https://overtraining.app/downloads/desktop/vX.Y.Z/{arquivo}` | release `desktop-vX.Y.Z` |

No Caddy da VPS, dentro do site `overtraining.app` (302, e não 301, para poder trocar de hospedagem sem novo instalador):

```caddy
@manifestoDesktop path_regexp manifesto ^/downloads/desktop/(estavel|piloto)/latest\.json$
redir @manifestoDesktop https://github.com/<dono>/consultoria-app/releases/download/desktop-canal-{re.manifesto.1}/latest.json 302

@arquivoDesktop path_regexp arquivo ^/downloads/desktop/v(\d+\.\d+\.\d+)/([A-Za-z0-9][A-Za-z0-9._-]*)$
redir @arquivoDesktop https://github.com/<dono>/consultoria-app/releases/download/desktop-v{re.arquivo.1}/{re.arquivo.2} 302
```

Não apague os releases `desktop-canal-*` nem o de uma versão apontada por um canal: os aplicativos instalados baixam deles.
O macOS fica desligado (input `macos`) até existirem as credenciais da Apple; mesmo ligado, só gera o `.dmg` para teste.

## Segurança e privacidade

- Nenhuma credencial, token ou dado clínico é gravado em log, título de janela ou resumo de diagnóstico.
- A WebView nunca recebe nem envia caminhos livres do sistema de arquivos; todos os arquivos passam por identificadores opacos no backend Rust.
- Atualizações são sempre verificadas por assinatura criptográfica antes da instalação e precedidas de backup pré-migração do banco local.

### Criar a chave do atualizador (uma vez)

Num terminal seu, na raiz do repositório: `node desktop/scripts/criar-chave-atualizador.mjs`. Pede a senha, guarda a chave em
`%USERPROFILE%\.overtraining-desktop`, grava a pública no `tauri.conf.json` e envia os dois segredos ao environment
`desktop-release` (já criado: só a `main`, com aprovação). Guarde cópia da chave e da senha fora do computador.
