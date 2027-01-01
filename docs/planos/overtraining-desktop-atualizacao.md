# Atualização automática do Desktop

Situação: Em andamento · Onde: branch desktop-inicio-e-seta (sem commit, base a73a5d138) · Atualizado: 29/12/2026 (janela de início e seta na barra, versão 0.2.0)

## Objetivo

O treinador instala o Overtraining Desktop uma vez. As versões seguintes chegam pelo próprio app, assinadas, sem interromper o
trabalho e sem perder dados locais.

## Ponto de partida (conferido em 28/12, commit 60f592c0f)

Há um esboço em `desktop/src-tauri/src/atualizacao.rs` e `desktop/scripts/gerar-manifesto-updater.mjs`, que ainda não faz uma
atualização real: chave pública vazia, sem `createUpdaterArtifacts`, instalação sem coordenar janelas e canal escolhido na
compilação. Instalador 0.1.0 não se distribui.

## Decisões

| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Canais | Piloto e estável são o **mesmo binário**. Promover é publicar no estável o arquivo já homologado, sem recompilar. O canal fica guardado no Rust (padrão estável; piloto só por adesão confirmada na tela "Sobre"). Versão simples (`0.2.0`), sem `-beta` | Sessão, a confirmar |
| 2 | Endereço dos manifestos | `https://overtraining.app/downloads/desktop/{estavel\|piloto}/latest.json`, fixo no binário | Sessão, a confirmar |
| 3 | Hospedagem dos arquivos | GitHub Releases (repositório público, sem custo), com o endereço da decisão 2 redirecionando para lá no proxy. Trocar de hospedagem não exige novo instalador | Sessão, a confirmar |
| 4 | Fonte única da versão | `version` do `tauri.conf.json` (`app.package_info().version` no Rust) | Sessão |
| 5 | Endereço de teste | Só em build de homologação. O binário de produção ignora variáveis de ambiente e recusa HTTP e localhost | Sessão |
| 6 | Assinatura | `require_signed_version`; `download_url` só `https`; `sha256` e `canal` do manifesto são informativos, não proteção | Sessão |
| 7 | Reversão | Código anterior republicado com número **maior**. Binário antigo diante de banco mais novo recusa abrir o banco sem alterar | Sessão |
| 8 | macOS no piloto | Universal, assinatura **ad-hoc** (`APPLE_SIGNING_IDENTITY=-`), sem conta paga da Apple; `.app.tar.gz` assinado com a chave do atualizador; mesmo `latest.json` | Gustavo (29/12) |
| 9 | macOS no estável | Vai junto: "promover" leva o Mac que passou pelo piloto, mesmo com assinatura ad-hoc (29/12/2026) | Gustavo |
| 10 | Janela de início | Ao abrir o programa, uma janela pequena procura, baixa e **instala sem perguntar**; a principal carrega **ao lado**, encoberta, e não renova a sessão, não chama a API e não abre o banco até a decisão (portão no Rust). Nunca impede de usar: a busca é esperada até a principal carregar (no máximo 6 s) e segue por trás; o download tem "Abrir agora" depois de 5 s | Gustavo (29/12 e 30/12); o meio, Sessão |
| 11 | Versão que falhou | Fica guardada (`versaoQueFalhou` em `atualizacao.json`): a janela de início não a instala de novo sozinha. A pessoa pode, pela seta; versão maior volta a entrar sozinha | Sessão |
| 13 | Primeiro quadro | No Windows, uma capa nativa com a marca (`capa.rs`, imagem de `desktop/scripts/gerar-capa.mjs`) entra antes de tudo e cobre a janelinha até a página desenhar (`inicio_primeiro_desenho`; seguro de 30 s). A principal é revelada já desenhada (`DWMWA_CLOAK`); só então a janelinha e a capa saem | Gustavo (30/12, "nunca preta" e abrir rápido); o meio, Sessão |
| 14 | Carregamento da janelinha | Os 5 do navegador (copiados do `index.html`, sem as versões de festa), um por abertura sem repetir o anterior, pela regra do `abertura-inicial.js` com chave própria. No download, a barra | Gustavo (30/12) |
| 15 | Vídeo | Origem do armazenamento no segredo `DESKTOP_ARMAZENAMENTO_URL` do repositório, só em `connect-src` e `media-src`; sem o segredo, sai sem vídeo (31/12). Com o nome do bucket no fim do segredo, a CSP libera só o bucket (01/01) | Gustavo (segredo); o meio, Sessão |
| 16 | Início guardado | Banco cifrado por conta; sai no "Sair" e na sessão recusada; "Atualizado às 14h05" (31/12) | Gustavo (pedido); sessão recusada, Sessão |
| 17 | Download | `overtraining.app/baixar` aponta para uma versão já publicada no estável; o app se atualiza ao abrir (31/12) | Sessão |
| 12 | Aviso com o app aberto | Seta na barra de cima (baixando, pronta). A faixa do pé fica só para falha, alteração não salva, versão mínima e banco mais novo | Gustavo (29/12) |

## Contrato (Rust ↔ tela)

O portão do início segura `sessao_renovar`, `sessao_requisicao_api` e `banco_apagar_conta` (esperam) e `banco_abrir_conta` (recusa); o primeiro pedido
segurado é o sinal de que a principal carregou. Antes da decisão ela também não entra na pergunta "salve antes de instalar".

Comandos, só na janela principal: `atualizacao_estado`, `atualizacao_verificar`, `atualizacao_instalar_agora`, `atualizacao_adiar`,
`atualizacao_instalar_ao_sair(ligado)`, `atualizacao_definir_canal(canal)`. Toda janela: `atualizacao_janela_pronta(pendencias)`.
A permissão `updater:default` sai de `principal.json`: o JS não fala direto com o plugin. A janela `inicio` só lê
(`atualizacao_estado`), pede `inicio_abrir_agora` e avisa que desenhou com `inicio_primeiro_desenho`; a principal avisa que
carregou com `inicio_principal_pronta`.

Evento `overtraining:atualizacao-estado` com `{ fase, versaoAtual, novaVersao?, notas?, progresso?: {baixado, total?}, canal,
instalarAoSair, erro?: {codigo}, adiadaPor?: [título da janela], versaoMinima?, abrindo? (só a janela de início usa) }`; `fase` = `ociosa | verificando | baixando |
pronta | preparando | instalando | erro`. Evento `overtraining:atualizacao-preparar` pede a cada janela que salve e responda.

Início (`inicio.rs`, página local `app/public/inicio-desktop.html`, capability `inicio.json` só com escutar eventos): a janela
`inicio` (300 × 340, sem borda) abre e a busca começa na hora. Versão nova: baixa e instala pelo mesmo `instalar` abaixo. Sem
novidade, sem internet, erro, prazo vencido, "Abrir agora" ou última instalação não concluída: cria a principal escondida
(`create: false` no `tauri.conf.json` e no de homologação), espera o aviso dela (até 10 s), mostra e só então destrói a `inicio`.
Fechar a `inicio` encerra o aplicativo, menos durante a instalação. Instância única, bandeja e Dock focam a `inicio` enquanto ela
existe. Reabrir pela bandeja não a mostra; abrir com o Windows segue igual a abrir na mão.

Fluxo: verifica ao abrir e a cada 6 h, ou 10 min depois de faltar rede (e no botão) → baixa em segundo plano, guardando em memória os bytes já
verificados → **pronta** → ao instalar: todas as janelas respondem em 10 s (sem resposta ou com alteração não salva = adia e diz
qual janela; nunca força) → espera até 5 s por uma renovação de sessão em andamento e impede novas até instalar (não
conseguiu = volta a `pronta` com `INSTALACAO_FALHOU`) → `instalando`, daqui em diante "Adiar" não cancela → backup do banco quando há conta aberta (falhou = aborta) → grava "versão esperada" → instala (o
processo encerra). Na abertura seguinte, versão diferente da esperada vira aviso "a atualização não foi concluída".

Sair e fechar: `sistema_encerrar_app` (menu) e o "Sair" da bandeja passam pela mesma função do Rust. Ela emite
`overtraining:saida-preparar` (cada janela responde por `atualizacao_janela_pronta`, sem bloquear a edição) e devolve os títulos
das janelas com alteração não salva; vazio, instala se for "instalar ao sair" e fecha. Janela sem resposta não segura a saída (só
a instalação). No app (menu, ou bandeja por `overtraining:saida-impedida`), a pergunta de saída da tela só aparece quando a
própria janela é a única que segura; havendo outra, a faixa diz quais. X e Ctrl+W da janela auxiliar conferem painel, folha e
gravação, depois perguntam; na principal o X só oculta.
Computador compartilhado (banco em memória): abrir a mesma conta noutra janela devolve o banco já aberto, e "Sair sem salvar"
descarta o rascunho local.

Banco local: `PRAGMA user_version`; backup antes de migrar na primeira abertura da versão nova.

Versão mínima: campo opcional `desktopVersaoMinima` em `GET /publico/configuracao` (variável `TREINOS_DESKTOP_VERSAO_MINIMA`, vazia
por padrão). Abaixo dela, o app avisa e força a busca, sem apagar rascunho nem fila. A API muda só de forma aditiva nas rotas que o
Desktop usa.

## Publicação (GitHub Actions)

`.github/workflows/desktop.yml`, separado do deploy da web e da API. Pull request que mexe em `desktop/**`: testes e clippy, sem
segredo. Build e publicação só por execução manual, informando versão, canal e notas. Quem compila não tem segredo nem
environment; a assinatura é feita em outro job, em runner limpo, no environment com aprovação. Publica
release `desktop-vX.Y.Z` (instalador, assinatura) e atualiza o `latest.json` do release do canal. "Promover" copia o manifesto da
versão para o estável. Falha se a chave pública estiver vazia ou a versão não for maior que a publicada.

macOS (input `macos`, só piloto): job sem segredo em `macos-15` gera o `.app` universal ad-hoc, o `.dmg` e o `.app.tar.gz`; o mesmo
job `assinar` assina. Pedido o Mac e faltando artefato, nada é publicado. Versão sem Mac: o Mac instalado fica onde está e volta a
atualizar na próxima com Mac, sem erro. O menu nativo tem "Editar" e o clique no Dock reabre a janela principal. Aberto do `.dmg` ou de Downloads, o app pede para mover
para Aplicativos (aviso nativo). Passo a passo de quem instala e efeito no Chaveiro: `desktop/README.md`.

## Passos

- [ ] 1. Rust: estados, download, coordenação das janelas, backup, marcador, canal, permissões e versão do banco — commit/run: —
- [x] 2. Tela: aviso discreto, progresso, novidades, adiar, reiniciar, instalar ao sair, canal — commit/run: b45a8f65a
- [ ] 3. API: `desktopVersaoMinima` — commit/run: —
- [ ] 4. Pipeline, manifesto e build de release assinado — escrito e provado no PC (8 testes); falta executar no GitHub
- [x] 5. Prova real em ambiente isolado (0.2.0 → 0.3.0 instalado, chave descartável): normal, queda no meio, arquivo truncado, um byte trocado, outra chave, várias abas, alteração não salva, fila offline pendente, instalador que falha e recuperação — feita em 28/12 no Windows: negativos e atualização normal sobre 372050000; a correção das abas (f8607145d) entrou só na 0.2.0 da repetição do caso "várias abas". Repetida em 28/12 sobre 1529a7629: "Reiniciar e atualizar", "instalar ao sair", Sair pela janela e pela bandeja com alteração não salva (principal e auxiliar) e depois de salvar, todos passaram. Terceira rodada sobre 1d1aacce2 (inclui a2669552e): os mesmos casos, mais X na auxiliar, "Fechando…" com janela muda e transferência de aba com três janelas, todos passaram
- [ ] 7. macOS ad-hoc no piloto — escrito em 29/12; testes dos scripts 11/11 e Rust de sessão, atualização e sistema 29/29 no Windows; falta a CI compilar no macOS, publicar e ensaiar
  num Mac real: liberar o app, Chaveiro, atualizar sozinho (0.1.0 → próxima), rascunho e fila depois da atualização — commit/run: —
- [ ] 8. Chaveiro que recusa gravar não perde rascunho nem fila — `sessao.rs`: grava antes do `/auth/refresh` (negado, nada sai) e
  guarda em memória o refresh novo se a gravação seguinte for negada; 2 testes; falta revisão independente — commit/run: —
  - Sobra: negou a segunda gravação, fechou o app antes de gravar, reabriu **sem rede** e a rede voltou: o token usado é
    reenviado e o banco é apagado. Reabrindo com rede, só pede login (banco ainda fechado).
  - Sobra em qualquer sistema: resposta do `/auth/refresh` perdida na rede depois de o servidor trocar o token. Não conferido
    se a biblioteca de autenticação tolera o reuso.
- [ ] 9. Janela de início e seta na barra (0.2.0) — escrito em 29/12; Rust 90/90, clippy limpo e e2e 26/26. App de prova isolado no Windows (build de depuração,
  escala 100%, identificador, cofre e chave descartáveis): sem versão nova, sem internet, servidor mudo (abre na versão atual depois do prazo de 6 s),
  download cortado, assinatura inválida, download lento com "Abrir agora", fechar durante a procura, segunda instância e instalador que
  falha (a abertura seguinte avisa e não reinstala). A principal já aparece com o login pintado. Falta no app instalado: instalar de
  verdade a partir da janela de início, 125% e 150%, dois monitores e Mac — commit/run: —
  - Sobra: o app de prova saiu 3 vezes com código 1 logo ao abrir, com processos do WebView2 órfãos da execução derrubada antes. Em 12
    tentativas de repetir (derrubar e reabrir na hora) abriu sempre; causa não confirmada
- [ ] 10. Item 11 do plano de 31/12 (0.2.2): capa e principal carregando ao lado da busca, Ctrl+F, Início guardado, vídeo, marca no
  instalador, página de download — commit/run: —
  - Provado no Windows em 31/12, com identidade, executável, cofre e chave de prova: instalar, abrir, atualizar **a partir da
    janela de início** (12 de 13) e desinstalar; as instalações do dono ficaram iguais. Rust 99/99, clippy e fmt limpos.
  - Abertura até a principal, mediana, já aquecida, sem login e com API de mentira: sem busca 1,56 s → 1,36 s; busca de 4 s
    5,02 s → 1,71 s. Há execuções acima de 2 s (até 2,9 s), e a primeira de um executável novo passou de 4 s nas duas versões.
    Partida do computador e abertura já logado não foram medidas.
  - Antes a janelinha ficava preta até pelo menos 0,9 s; depois a marca aparece em 0,1 s. A principal, fotografada a cada 250 ms
    em 10 aberturas, não ficou em branco depois de revelada (uma foto em branco, com a janela talvez ainda encoberta, não se repetiu).
  - A atualização que falhou: o NSIS abortou ("Permissões insuficientes para fechar") porque o app ainda saía. Mitigação em
    `instalador/ganchos.nsh` (folga de 2 s na atualização); 8 de 8 depois. A falha não se repete sob demanda.
  - Falta: Mac, 125% e 150%, dois monitores, vídeo contra o armazenamento de verdade e revisão independente.
- [ ] 6. Revisão independente do updater e do workflow — os 8 achados de perda de dado corrigidos em 28/12; falta o resto — commit/run: 1529a7629

## Depende do Gustavo

| Item | O que fazer | Custo |
| --- | --- | --- |
| Chave do atualizador | Gerar (`npx tauri signer generate`), guardar cópia segura e cadastrar `TAURI_SIGNING_PRIVATE_KEY` e `_PASSWORD` no environment do GitHub. Perder a chave impede atualizar quem já instalou | Grátis |
| Chave pública | Colocar no `tauri.conf.json` antes do primeiro instalador distribuído | Grátis |
| Environment `desktop-release` | Criar no GitHub, com você como aprovador | Grátis (repositório público) |
| Redirecionamento `/downloads/desktop/*` | Aprovar a mudança no proxy da VPS | Grátis |
| Assinatura do Windows | Certificado de assinatura de código; sem ele o Windows avisa "editor desconhecido" na instalação | Pago por ano; cotar |
| Mac do piloto | Confirmar o chip (o pacote é universal) e seguir o passo a passo do `desktop/README.md` no Mac | Grátis |
| macOS no estável | Apple Developer Program e Developer ID | US$ 99 por ano; só depois do piloto |

## Fora do escopo

- Instalador MSI, Linux e atualização diferencial.

## O que ficou para trás

- Prova de 28/12: relatório em `Documents/handoff-relatorios/desktop-28-12/prova-atualizacao.md`. Refazer se mudar
  `atualizacao.rs`, `banco.rs`, o plugin do atualizador ou o instalador NSIS.
- Recusa de HTTP provada num build de homologação sem a exceção; o binário de produção segue coberto só por teste unitário.
- Fila offline no modo normal não segura a instalação: fica no banco e no backup (desenho atual). Só segura quando o dado
  está apenas na memória (computador compartilhado).
- Na tela de login (sem a barra completa) não há seta: versão que fica pronta ali entra na próxima abertura.
- Instalador que falha depois de fechar o app não o reabre: a pessoa abre de novo e vê "a última atualização não terminou".
- Alt+F4 ou fechar pela barra de tarefas numa janela auxiliar não passa pelo X e segue sem pergunta.
- Sem prova: visualização dividida ligada com formulário alterado; macOS; Windows SmartScreen com instalador baixado.
