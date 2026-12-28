# Overtraining Desktop — Auditoria de Desempenho e Estabilidade

Situação: Em andamento · Onde: `consultoria-app-desktop` · Atualizado: 23/12/2026

## Objetivo
Auditar o desempenho do Overtraining Desktop 2.0 (Tauri v2 + WebView2), reduzir tamanho de binário/instalador, tempo de abertura e pegada de memória com múltiplas abas/janelas, e manter infraestrutura reproduzível para medições pontuais e testes curtos de estabilidade.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Edição e perfil de compilação Rust | Rust Edition 2024 + `[profile.release]` (`lto = "thin"`, `codegen-units = 1`, `opt-level = "s"`, `strip = true`, `panic = "abort"`) | Engenharia Desktop |
| 2 | Arquitetura de abas | 1 única WebView por janela gerenciando múltiplas abas | Engenharia Desktop |
| 3 | Hibernação de abas | Adaptativa; nunca hiberna abas com edições pendentes/não salvas nem abas fixadas; preserva rota, histórico, scroll e contexto | Engenharia Desktop |
| 4 | Visibilidade na bandeja | Evento `overtraining:janela-visibilidade` pausa animações e polling em repouso, sem limpeza artificial de Working Set | Engenharia Desktop |
| 5 | Compartilhamento entre janelas | Handoff efêmero em RAM no Rust (UUID single-use, TTL 30s) centralizando sessão, SQLite, cache e locks | Engenharia Desktop |
| 6 | Política de medição | Apenas medições reais coletadas pelos scripts em `desktop/scripts/`; nunca simular tempo nem inventar números | Engenharia Desktop |

---

## Baseline real coletado em 23/12/2026 (Desktop v1)

Ambiente de referência: build release v1 em **Rust Edition 2021**, sem LTO e sem `strip`.

| Métrica | Valor medido (v1) | Observações |
| --- | --- | --- |
| Executável Rust (`overtraining-desktop.exe`) | `22.770.176 bytes` (`21,72 MiB`) | Release sem LTO/strip |
| Instalador NSIS | `8.367.822 bytes` (`7,98 MiB`) | Pacote NSIS padrão |
| Abertura da janela (`MainWindowHandle`) | `1.252 ms` | Do disparo do processo até janela válida |
| Processos em repouso | `7` | `1` `overtraining-desktop.exe` + `6` `msedgewebview2.exe` |
| Working Set — processo Rust (`overtraining-desktop.exe`) | `35,51 MB` | `7,7%` do total |
| Working Set — processos WebView2 (`6 × msedgewebview2.exe`) | `426,92 MB` | `92,3%` do total |
| **Working Set total em repouso** | **`462,43 MB`** | Soma exata da árvore de processos do app |

---

## Metas de engenharia (Desktop 2.0)

### 1. Recursos, binário e estabilidade
| Métrica | Meta alvo | Critério de aceite |
| --- | --- | --- |
| Executável Rust (`overtraining-desktop.exe`) | `≤ 14 MiB` | Redução expressiva via Edition 2024 + LTO thin + `opt-level = "s"` + `strip` |
| Instalador NSIS | `≤ 6 MiB` | Pacote release otimizado |
| Abertura da janela (`MainWindowHandle`) | `≤ 1.000 ms` | Sem regressão frente ao baseline de `1.252 ms` |
| Working Set em repouso (1 janela, 1 aba) | `≤ 350 MB` | Medido após estabilização (`8 s` de repouso) |
| Private Working Set em repouso | `≤ 250 MB` | Memória exclusiva do app (`WorkingSetPrivate`) |
| Multiplicação de processos WebView2 com 5 / 10 / 20 abas | `0 processos extras` | Mesma contagem de processos de 1 aba (1 WebView por janela) |
| CPU média em repouso / minimizado na bandeja | `≤ 0,5%` | Animações e polling pausados via `overtraining:janela-visibilidade` |

### 2. Troca e restauração de abas
| Estado da aba | Meta de latência | Requisito visual |
| --- | --- | --- |
| Aba ativa | `≤ 50 ms` | Zero tela branca ou piscada |
| Aba recente (em memória) | `≤ 100 ms` | Zero tela branca ou piscada |
| Aba hibernada (restauração) | `≤ 500 ms` | Restaura rota, histórico, scroll e contexto sem tela branca/piscada |

---

## Otimizações já implementadas nesta rodada

1. **Rust Edition 2024 e `[profile.release]` otimizado (`desktop/src-tauri/Cargo.toml`)**
   - `edition = "2024"`
   - `lto = "thin"`, `codegen-units = 1`, `opt-level = "s"`, `strip = true`, `panic = "abort"`.
   - Reduz tamanho de código gerado, elimina símbolos de depuração e unwind tables desnecessárias em release.

2. **Arquitetura de 1 única WebView por janela para múltiplas abas**
   - Todas as abas de uma janela compartilham a mesma instância WebView2, evitando multiplicar processos `msedgewebview2.exe` ao abrir 5, 10 ou 20 abas simultâneas.

3. **Hibernação adaptativa de abas**
   - Libera árvores pesadas de abas inativas mantendo o estado essencial (rota, histórico, posição de scroll e contexto).
   - **Proteções obrigatórias:** nunca hiberna abas com edições pendentes/não salvas nem abas fixadas pelo treinador.

4. **Evento `overtraining:janela-visibilidade` ao ocultar na bandeja**
   - Ao ocultar a janela na bandeja do sistema, o host Rust emite `overtraining:janela-visibilidade` para o frontend pausar animações, temporizadores visuais e polling em repouso.
   - Não força limpeza artificial de Working Set (`EmptyWorkingSet`), evitando page faults artificiais na restauração.

5. **Handoff efêmero em RAM no Rust (UUID single-use, TTL 30s)**
   - Abertura de nova janela transfere contexto por token UUID de uso único com validade de `30 s` mantido exclusivamente em RAM no processo Rust.
   - Centraliza sessão, banco SQLite, cache e locks no núcleo Rust sem duplicar serviços nem conexões entre janelas.

---

## Infraestrutura de coleta real

Os scripts abaixo operam em Windows PowerShell 5.1, coletam apenas a árvore exata de processos descendentes do PID do Overtraining (sem incluir outros apps nem outros `msedgewebview2.exe` do sistema) e nunca simulam medições:

- **Benchmark pontual:** `desktop/scripts/benchmark-desktop.ps1`
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\desktop\scripts\benchmark-desktop.ps1 `
    -Executavel .\desktop\src-tauri\target\release\overtraining-desktop.exe `
    -TempoRepousoSegundos 8 `
    -SaidaDir .\desktop\benchmarks
  ```
  Gera `benchmark-resultado.json`, `benchmark-processos.csv` e imprime a tabela resumo no stdout.

- Monitoramento opcional de estabilidade com `desktop/scripts/monitorar-estabilidade.ps1`.
  Cenários suportados: `repouso`, `continuo`, `minimizado`, `multiplas-janelas`. Grava CSV linha a linha em tempo real e resumo JSON ao final com mediana, p95, pico e taxa de crescimento em `MB/hora`.

---

## Comparativo Antes × Depois (aguardando coleta real v2)

> Preencher exclusivamente com a saída de `desktop/scripts/benchmark-desktop.ps1` após o build release do Desktop 2.0.

| Métrica | Baseline v1 (23/12/2026) | Pós-otimização v2 | Delta | Meta | Situação |
| --- | --- | --- | --- | --- | --- |
| Executável Rust (bytes / MiB) | `22.770.176` (`21,72 MiB`) | — *(aguardando coleta real)* | — | `≤ 14 MiB` | Pendente |
| Instalador NSIS (bytes / MiB) | `8.367.822` (`7,98 MiB`) | — *(aguardando coleta real)* | — | `≤ 6 MiB` | Pendente |
| Abertura da janela (ms) | `1.252 ms` | — *(aguardando coleta real)* | — | `≤ 1.000 ms` | Pendente |
| Processos em repouso | `7` (`1` Rust + `6` WebView2) | — *(aguardando coleta real)* | — | Sem aumento com N abas | Pendente |
| Working Set — processo Rust (MB) | `35,51 MB` | — *(aguardando coleta real)* | — | — | Pendente |
| Working Set — processos WebView2 (MB) | `426,92 MB` | — *(aguardando coleta real)* | — | — | Pendente |
| Working Set total em repouso (MB) | `462,43 MB` | — *(aguardando coleta real)* | — | `≤ 350 MB` | Pendente |
| Private Working Set total (MB) | — *(não coletado na v1)* | — *(aguardando coleta real)* | — | `≤ 250 MB` | Pendente |
| Private Bytes total (MB) | — *(não coletado na v1)* | — *(aguardando coleta real)* | — | — | Pendente |
| CPU total em repouso (%) | — *(não coletado na v1)* | — *(aguardando coleta real)* | — | `≤ 0,5%` | Pendente |
| Handles totais | — *(não coletado na v1)* | — *(aguardando coleta real)* | — | Estável | Pendente |
| Threads totais | — *(não coletado na v1)* | — *(aguardando coleta real)* | — | Estável | Pendente |

---

## Passos
- [x] 1. Registrar baseline real de 23/12/2026, metas de engenharia e otimizações implementadas neste plano — commit/run: —
- [x] 2. Criar `desktop/scripts/benchmark-desktop.ps1` e `desktop/scripts/monitorar-estabilidade.ps1` validados em PowerShell 5.1 — commit/run: —
- [ ] 3. Executar `benchmark-desktop.ps1` no build release do Desktop 2.0 e preencher a tabela Antes × Depois — commit/run: —

## Fora do escopo
- Alterações de UI/abas em `app/` (conduzidas em frente paralela).
- Microbenchmarks artificiais ou medições simuladas.

## O que ficou para trás
- Coleta dos números pós-otimização no build release final do Desktop 2.0 (Passo 3).
