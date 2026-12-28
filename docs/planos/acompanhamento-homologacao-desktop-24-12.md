# Acompanhamento da Homologação Autônoma — Overtraining Desktop (24/12/2026)

> **Regra de trabalho:** Pasta de trabalho exclusiva `c:\Users\gusta\Documents\consultoria-app-desktop` (branch `desktop-tauri-23-12`, baseada em `origin/main` `2758e29c2`). NUNCA modificar `c:\Users\gusta\Documents\consultoria-app`. Proibido push, deploy, publicação em produção, dados reais, pagamentos reais ou envio real de mensagens. Testes de 1h/2h/4h dispensados.

## Ambiente de Homologação Isolado
- **Banco local:** Docker `treinos-homolog-db` (Postgres 18, `127.0.0.1:5439`, banco `treinos_homolog`, schema `V235` — 204 migrations aplicadas).
- **API local:** `treinos-api-0.1.0-SNAPSHOT.jar` (154 repositórios JPA, perfil `demo`, `http://localhost:8088/api`, contas fictícias `saraiva@demo.local` e `aluno@demo.local` / `12345678`).
- **Executável Desktop:** `c:\Users\gusta\Documents\consultoria-app-desktop\desktop\src-tauri\target\release\overtraining-desktop.exe`.

## Progresso das Etapas
- [x] Ambiente isolado com API V235 + Postgres 18 (`5439`) em execução (`200 UP`).
- [x] **Etapa 1:** Correção estrutural da barra superior frameless (`barraJanelaDesktop.ts`, `BarraJanelaPublicaDesktop.tsx`, `ErrorBoundaryDesktop.tsx`, `ProvedorDesktop.tsx`, `_layout.tsx`).
- [x] **Etapa 2:** Auditoria independente estática identificou 14 achados (C1–C5, A1–A6, M1–M4) — todos corrigidos em Rust e Frontend com testes unitários (`52/52` Rust + `119/119` Desktop/Sessão).
- [x] **Etapa 3:** Bateria real por cliques no executável compilado (`task-648`, `task-680`, `task-702`) — corrigidos D-H02 (bug `setPointerCapture` engolindo clique/fechar nas abas) e D-H03 (barra inferior mobile duplicada no Split View).
- [x] **Etapa 4:** 19/19 telas do Treinador, Ficha do Aluno, Editor de Treino, Tema Claro/Escuro, CRUD fictício com persistência pós-reinício, Logout + 6/6 telas do Aluno + Split View do Aluno **100% aprovados com 0 erros de console e 0 `"Não carregou"`**.
- [x] **Etapa 5:** Matriz completa de homologação gravada em `docs/planos/matriz-homologacao-desktop-24-12.md` e suíte completa (`typecheck`, `lint`, `jest`, `cargo fmt/clippy/test`) em execução.
- [x] **Etapa 6 (concluída):** Instaladores Windows NSIS finais (Produção + Homologação, `8,16 MiB` cada) gerados com SHA-256, benchmark final executado (`703 ms` abertura, `0%` CPU em repouso, `184,82 MB` Private WS, `361,64 MB` Private Bytes) e processos temporários de teste (`task-575` API V235 e container `treinos-homolog-db`) encerrados.

## Instaladores Finais (24/12/2026)
- **Homologação (`http://localhost:8088/api`):** `desktop/src-tauri/target/release/bundle/nsis/Overtraining (Homologação)_0.1.0_x64-setup.exe` (`8,16 MiB`, SHA-256: `AC64EDB75621783BB07FAB05E3221C99F1FC993A581F1DD3EEDFFBC6DA5EF2E6`)
- **Produção (`https://overtraining.app/api`):** `desktop/src-tauri/target/release/bundle/nsis/Overtraining_0.1.0_x64-setup.exe` (`8,16 MiB`, SHA-256: `55534C907C84D690B8FF0168EA227253AFB2A235A5C83A34755BC5FF9BA17D62`)

## Defeitos Encontrados e Corrigidos (16 no total)
- **D-H01:** Barra frameless ausente em telas bloqueantes (Termos, Carregamento, Teste Encerrado, Acesso Pausado, Erro) → Corrigido estruturalmente + retestado.
- **D-H02:** `setPointerCapture` no `pointerdown` da aba impedia clique de seleção e botão `×` no WebView2 → Corrigido (só captura após `> 6px` de arraste + `stopPropagation` no `×`) + retestado.
- **D-H03:** Painel secundário do Split View (`?ovt_painel=1`) exibia barra inferior mobile (`< 768px`) → Corrigido em `Navegacao.tsx` + validado visualmente (`09-split-view.png`).
- **C1–C5, A1–A3, A5–A6, M1–M4:** Todos corrigidos em Rust e Frontend com testes unitários de regressão.
