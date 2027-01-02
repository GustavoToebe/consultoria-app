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

Gera o instalador oficial `Overtraining_0.2.0_x64-setup.exe` (`identifier: app.overtraining.desktop`) apontando para `https://overtraining.app/api`.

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

## Build, assinatura e notarização (macOS, para quando houver conta da Apple)

Hoje o piloto do Mac sai pelo workflow, com assinatura ad-hoc e sem conta da Apple (ver "Publicação"). O roteiro abaixo é o caminho pago: até lá, o Mac vai ao estável com o aviso de primeira abertura.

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
     desktop/src-tauri/target/release/bundle/dmg/Overtraining_0.2.0_aarch64.dmg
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
3. No GitHub, crie dois environments, os dois restritos à branch `main`:
   - `desktop-release`, **sem** aprovador: cadastre **nele** (não no repositório) `TAURI_SIGNING_PRIVATE_KEY` (o conteúdo do
     arquivo) e `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. Usado para assinar (publicar no piloto) e testar a chave.
   - `desktop-estavel`, **com aprovador obrigatório** e sem segredos: é a aprovação do "promover".

   **Ordem da mudança** (hoje a aprovação está no `desktop-release`): (a) crie o `desktop-estavel` com aprovador e a branch
   `main`; (b) leve o workflow novo para a `main`; (c) cancele as execuções de "promover" que estejam esperando aprovação e apague
   as antigas de versão maior que a do estável ("Re-run" usa o workflow antigo, que aponta para `desktop-release`); (d) só então
   tire o aprovador do `desktop-release`, mantendo a restrição à `main`. **Não rode "promover" antes de (a):** o GitHub cria sozinho,
   sem proteção, um environment que não existe; o workflow novo se recusa a promover sem o aprovador obrigatório.
4. Publique os redirecionamentos abaixo no proxy.
5. **Vídeo:** crie o segredo **do repositório** (não do environment: quem compila não passa por ele)
   `DESKTOP_ARMAZENAMENTO_URL` com o endereço `https` do servidor de onde os links de vídeo da API saem. Só a origem entra na
   CSP do aplicativo (`scripts/config-armazenamento.mjs`). No armazenamento, o CORS precisa aceitar `PUT` e `GET` das origens
   `http://tauri.localhost` (Windows) e `tauri://localhost` (macOS). Sem o segredo a versão sai, mas não toca nem envia vídeo.

Nem o build local nem o do workflow precisam da chave privada: quem compila não recebe segredo de assinatura, e o job `assinar` (runner
limpo, só com o CLI do Tauri) assina o instalador pronto com `tauri signer sign --app-version`.

### Cada versão

"Publicar" e "promover" só rodam a partir da `main`.

1. Suba o `version` do `tauri.conf.json` (única fonte da versão) e leve para a `main`.
2. **Publicar** (só canal piloto): compila, assina, confere a assinatura contra a chave pública, cria o release
   `desktop-vX.Y.Z` e aponta o piloto para ele. Com `macos=true`, o mesmo manifesto leva também o Mac. Versão pronta e verde
   vai para o piloto sem perguntar ao Gustavo, avisando depois o que mudou.
3. Depois de homologar no piloto, **promover** a mesma versão, **só quando o Gustavo disser "pode promover"**: pede a
   aprovação do `desktop-estavel`, copia o manifesto para o estável, sem recompilar, com o Mac quando o piloto o levou, e
   atualiza os instaladores de nome fixo. É o único caminho para o estável.

```bash
gh workflow run desktop.yml --ref main -f versao=0.2.0 -f macos=true -f notas="O que mudou."
gh workflow run desktop.yml --ref main -f versao=0.2.0 -f modo=promover
```

### macOS no piloto, sem conta da Apple

- Um pacote universal (Apple Silicon e Intel, macOS 12 ou mais novo) com assinatura **ad-hoc**. Nenhum segredo da Apple.
- `compilar-macos` (sem segredo) gera o `.dmg` (primeira instalação) e o `.app.tar.gz` (atualização); o job `assinar` assina
  o `.app.tar.gz` com a mesma chave do atualizador. É um job só para assinar Windows e Mac.
- No manifesto, `darwin-aarch64` e `darwin-x86_64` apontam para o mesmo pacote. Com o Mac pedido e qualquer artefato dele
  faltando, **nada** é publicado, nem o Windows.
- **Marque `macos=true` em toda versão que o Mac deva receber.** Versão publicada sem ele não quebra o Mac instalado: ele
  continua na versão que tem, sem erro (a busca diz que não há versão nova), e volta a atualizar na próxima versão com Mac.
  Não ponha `TREINOS_DESKTOP_VERSAO_MINIMA` acima da última versão com Mac.
- "promover" leva o Mac ao estável junto com o Windows (decisão de 29/12/2026), mesmo sem conta da Apple.
- Link da primeira instalação: `https://overtraining.app/downloads/desktop/vX.Y.Z/Overtraining_X.Y.Z_universal.dmg`.

### Como abrir no Mac pela primeira vez

Para quem vai usar. O Overtraining de teste ainda não é registrado na Apple, por isso o Mac avisa na primeira vez.

1. Baixe o arquivo `.dmg` pelo link que você recebeu e abra-o.
2. Arraste o **Overtraining** para a pasta **Aplicativos**. Depois ejete o disco que apareceu.
3. Abra o Overtraining pela pasta Aplicativos. O Mac avisa que não conseguiu verificar o app. Feche o aviso em
   **OK** ou **Concluído** (não em "Mover para o Lixo").
4. Abra o menu Apple > **Ajustes do Sistema** > **Privacidade e Segurança**, role até **Segurança** e clique em
   **Abrir Mesmo Assim**. O botão fica disponível por cerca de uma hora depois da tentativa. (No macOS 12:
   Preferências do Sistema > Segurança e Privacidade.)
5. Confirme e digite a senha do Mac. Das próximas vezes é só abrir normalmente.
6. Entre na sua conta, abra o menu **Ajuda** > **Sobre e diagnóstico** e ligue **Receber versões de teste** só se o link que você
   recebeu for de uma versão de teste.

Isso libera **só este aplicativo**. Não desligue a proteção do Mac (Gatekeeper). Se o aviso disser que o app está
**danificado**, não insista: avise o suporte.

**Depois de cada atualização**, o Mac pode pedir a senha para o Overtraining usar o **Chaveiro** (onde ficam a sua sessão e
a chave dos dados deste computador), mais de uma vez seguida. Digite a senha do Mac e escolha a opção de **permitir
sempre**, em todos os avisos.

Se tiver negado algum, **não feche o aplicativo**: deixe-o aberto, com a internet ligada, e escolha permitir sempre no
próximo aviso. Se você já fechou, abra o Overtraining de novo com a internet ligada. Se o problema continuar, avise o
suporte.

Para conferir a chave e a senha sem compilar nem publicar (assina um arquivo de teste e confere com a chave pública):

```bash
gh workflow run desktop.yml --ref main -f versao=0.0.0 -f modo=testar-chave
```

São recusados: chave pública vazia, versão diferente da do `tauri.conf.json` (ao publicar), versão que não seja maior que a do
canal, release já existente, publicação direta no estável e promoção de versão que não passou pelo piloto.

Se a publicação falhar **depois** de criar o release, corrija a causa, suba o número da versão e publique de novo. Para
reverter uma versão ruim, publique o código anterior com número **maior**.

Canal **sem** `latest.json` (envio que falhou no meio): publicar e promover ficam recusados e os aplicativos só deixam de achar
atualização. Restaure baixando o `piloto.json` da última versão válida daquele canal e reenviando-o como `latest.json` ao release
`desktop-canal-{canal}` (no estável, antes troque o campo `canal` para `estavel`).

### Instalador do Windows (uma janela só)

Aberto à mão, o instalador não tem páginas: mostra a marca e a barra, instala em `%LOCALAPPDATA%\Overtraining` e abre o
aplicativo. A única pergunta é a de fechar o aplicativo aberto antes de uma versão nova.

- Nunca desinstala antes de instalar (atalhos, "abrir com o Windows" e dados ficam). Por cima, o atalho que a pessoa apagou não volta.
- Aplicativo aberto nunca é fechado calado: para instalar a versão nova há uma pergunta OK/Cancelar; na mesma versão, só abre.
- Mesma versão fechada: recopia os arquivos, já com "Tudo certo. Abrindo…". Instalada **mais nova**: não volta a versão, só abre.
- Executável preso: falha em vez de pular o arquivo.
- O atualizador (`/P /R /UPDATE`) usa a mesma janela; `/S` não mostra nada. Desinstalar continua como antes.

O desenho está em `src-tauri/instalador/janela.nsh`. O `modelo.nsi` é a cópia do `installer.nsi` do tauri-bundler com as
mudanças marcadas com `OT:`. **Ao trocar a versão do `@tauri-apps/cli`**, compare o `modelo.nsi` com o `installer.nsi` da tag
nova (`crates/tauri-bundler/src/bundle/windows/nsis/`) e traga o que mudou: os arquivos que ele inclui vêm do CLI.

O teste (computador limpo, mesma versão, anterior publicada, aplicativo aberto, atualizador e desinstalação) é o workflow
**Instalador do Windows (teste)**. `scripts/testar-instalador.ps1` só roda na CI: ele desinstala o aplicativo.

### Imagens da marca no instalador

`src-tauri/instalador/*.bmp` saem de `node desktop/scripts/gerar-imagens-do-instalador.mjs`. A página pública de download é
`site/baixar.html`.

### Links fixos de download

Sempre entregam a versão do estável, sem editar o site a cada versão, e não passam pelo proxy:

- Windows: `https://github.com/<dono>/consultoria-app/releases/download/desktop-canal-estavel/OvertrainingSetup.exe`
- Mac: `https://github.com/<dono>/consultoria-app/releases/download/desktop-canal-estavel/Overtraining.dmg`

São cópias que o "promover" anexa ao release do canal estável; o atualizador continua nos arquivos com a versão no nome.
Eles só existem a partir da primeira promoção feita com este roteiro. Promover uma versão sem Mac mantém o `.dmg` anterior
(a última estável com Mac). Durante a troca o link fica fora do ar por instantes; se a promoção falhar no meio, rode-a de
novo (se o canal tiver ficado sem `latest.json`, restaure-o antes, como em "Cada versão").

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

## Segurança e privacidade

- Nenhuma credencial, token ou dado clínico é gravado em log, título de janela ou resumo de diagnóstico.
- A WebView nunca recebe nem envia caminhos livres do sistema de arquivos; todos os arquivos passam por identificadores opacos no backend Rust.
- Atualizações são sempre verificadas por assinatura criptográfica antes da instalação e precedidas de backup pré-migração do banco local.

### Criar a chave do atualizador (uma vez)

Num terminal seu, na raiz do repositório: `node desktop/scripts/criar-chave-atualizador.mjs`. Pede a senha, guarda a chave em
`%USERPROFILE%\.overtraining-desktop`, grava a pública no `tauri.conf.json` e envia os dois segredos ao environment
`desktop-release` (já criado: só a `main`). Guarde cópia da chave e da senha fora do computador.
