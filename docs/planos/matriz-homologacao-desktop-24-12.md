# Matriz de Homologação — Overtraining Desktop (24/12/2026, reclassificada em 28/12/2026)

> **Escopo do produto (decisão de 27/12):** o Desktop é exclusivo para treinadores e equipe. Web, Android e iOS seguem atendendo alunos e treinadores. "Ver como o aluno" continua.
> **Instaladores atuais (0.1.0, não distribuíveis; ver D):**
> - Homologação (`http://localhost:8088/api`): SHA-256 `d57ab4a61bb050b4dd8ad8f17eb3c797147470add06f4942b524070cac27a297`, 8.737.474 bytes.
> - Produção (`https://overtraining.app/api`): SHA-256 `635e0d138554b4b56f79f195df2e7d53111a7350ecbd485b28f6c33212ba1a6d`, 8.736.626 bytes.
>
> **01/01/2027 (item 33):** a seção E separa o que foi testado, simulado e não testado em escala, dois monitores, duas consultorias e cópia sem uso. Nada nela rodou no aplicativo instalado.
>
> **As evidências abaixo são de builds anteriores (24/12 e 27/12). Nenhuma linha foi revalidada nos instaladores atuais.** Ambiente: API local e PostgreSQL com dados exclusivamente fictícios. Capturas e resultados (`*.png`, `*.json`, `task-N`) são artefatos locais das baterias, fora do repositório.

## Como ler
- **A — Abertura de tela:** a tela ou o painel abre. Não prova gravação nem fluxo.
- **B — Funcional completo:** ação feita no aplicativo, do começo ao fim, com resultado conferido.
- **C — Persistência, offline e segurança:** C1 foi conferido no aplicativo; C2 só em teste automatizado ou medição.
- **D — Fora de escopo, bloqueios externos e não executado.**
- Situação: ✅ comprovado · 🧪 só teste automatizado ou medição · ⚪ não executado · 🔴 bloqueado · N/A fora de escopo.

## Resumo quantitativo
| Seção | ✅ | 🧪 | ⚪ | 🔴 | N/A | Total |
|---|---:|---:|---:|---:|---:|---:|
| A | 23 | 0 | 0 | 0 | 0 | 23 |
| B | 7 | 0 | 0 | 0 | 0 | 7 |
| C | 3 | 10 | 0 | 0 | 0 | 13 |
| D | 0 | 0 | 5 | 5 | 11 | 21 |
| E | 0 | 7 | 5 | 0 | 0 | 12 |
| Total | 33 | 17 | 10 | 5 | 11 | 76 |

## A. Abertura de tela

| ID | Tela | O que foi visto e evidência | Situação |
|---|---|---|---|
| A01 | Barra de janela pública no login | Selo `HOMOLOG` e botões de janela (WebView2, 24/12) | ✅ |
| A02 | Termos (`GuardaDeTermos`) | Defeito D-H01 (faltava a barra) corrigido; `00b-termos-treinador.png`, `00c-termos-aluno.png` | ✅ |
| A03 | Atalhos, Busca Global, Sobre | `Ctrl+/`, `Ctrl+K`, menu e `Esc` abrem e fecham (`homologacao-resultado.json`). Fallback `Ctrl+P` e `Cmd+K`: só teste unitário | ✅ |
| A04 | Início | `01-inicio.png` | ✅ |
| A05 | Ficha do aluno e pasta | `10-ficha-aluno.png`. As abas internas não foram clicadas (`abasClicadas` vazio) | ✅ |
| A06 | Editor de Treino | `11-editor-treino.png`, botão de PDF presente. Salvar, publicar e gravar o PDF pelo diálogo do Windows não comprovados (em 27/12 o HTML do PDF foi renderizado fora do aplicativo) | ✅ |
| A07 | Editor de Dieta | `e2e-04-editor-dieta.png`. Salvar e publicar não comprovados | ✅ |
| A08 | Atualizações | Clique no menu, sem erro (`task-680`) | ✅ |
| A09 | Sem registro | Clique no menu, sem erro (`task-680`) | ✅ |
| A10 | Agenda | A tela abre. **A criação de compromisso não está comprovada:** `e2e-08-agenda-criada.png` mostra "Nada com" o título buscado e o banco não tem o compromisso; o "ok" do script leu o texto da própria busca | ✅ |
| A11 | Comunidade | `04-comunidade.png`. Desafio: só validação do formulário, nada gravado | ✅ |
| A12 | Satisfação | Clique no menu, sem erro (`task-680`) | ✅ |
| A13 | Automações | Clique no menu, sem erro (`task-680`) | ✅ |
| A14 | Planejamento | `05-planejamento.png` | ✅ |
| A15 | Biblioteca | `06-biblioteca.png` | ✅ |
| A16 | Interessados | Clique no menu, sem erro (`task-680`) | ✅ |
| A17 | Vitrine | Clique no menu, sem erro (`task-680`) | ✅ |
| A18 | Contratos | Clique no menu, sem erro (`task-680`) | ✅ |
| A19 | Números | Clique no menu, sem erro (`task-680`) | ✅ |
| A20 | Configurações e Aparência | `08-configuracoes.png`, `12-tema-claro.png`. Persistência da preferência não conferida | ✅ |
| A21 | Importação | Abre "Nova importação" pelo menu (`e2e-01-importacao.png`). O anexo do arquivo não passou na bateria de 27/12 (`vf-03` e `vf-07` param no passo 1). Os alunos `Lucas Importado QA` e `Carla Importada QA` do banco foram importados por chamada direta à API, fora da tela | ✅ |
| A22 | Ajuda | Clique no menu, sem erro (`task-680`) | ✅ |
| A23 | Novidades | Clique no menu, sem erro (`task-680`) | ✅ |

## B. Funcionais completos ponta a ponta

| ID | Funcionalidade | Resultado e evidência | Situação |
|---|---|---|---|
| B01 | Instalação silenciosa e execução | Instala com `/S` em pasta isolada, abre e autentica na API local (`task-747`, `task-762`) | ✅ |
| B02 | Login do treinador | Conta válida entra em `/treinador` (`login_ok`). A recusa de senha errada não ficou registrada no resultado | ✅ |
| B03 | Abas: nova, trocar, fechar, `Ctrl+Shift+T` | Contagem 1, 2, 1, 2 (`homologacao-resultado.json`). Inclui a correção D-H02 | ✅ |
| B04 | Dois alunos em duas abas | Cada aba preserva sua URL (`task-762`) | ✅ |
| B05 | Visualização dividida | Abrir, alternar e fechar, sem barra duplicada (`09-split-view.png` e JSON). Inclui C3 e D-H03 | ✅ |
| B06 | Cadastro de aluno (criação) | `QA Persistencia Desktop` continua na lista após reiniciar (`homologacao-fase2-aluno.json`) e está no banco. Editar e desativar pela tela não comprovados (o `Aluno CRUD QA Editado` do banco foi criado e editado por chamada direta à API) | ✅ |
| B07 | Criação de plano comercial | `Plano Mensal QA`, `R$ 199,90`, aviso "Plano criado." (`e2e-09-financeiro-planos.png`) e registro no banco | ✅ |

## C. Persistência, offline e segurança

### C1. Conferido no aplicativo

| ID | Cenário | Resultado e evidência | Situação |
|---|---|---|---|
| C01 | Sessão após reiniciar | Volta autenticada (`homologacao-fase2-aluno.json`) | ✅ |
| C02 | Saída do treinador | Volta a `/treinador/entrar` com a barra pública. A limpeza de arquivos e janelas auxiliares (defeito A2) é coberta por teste Rust | ✅ |
| C03 | Equipe limitada | Menu reduzido (Início, Alunos, Números) e `/treinador/financeiro` mostra "Sem acesso a esta tela" (`vf-01`, `vf-02`, 27/12). O script marcou falha por esperar também a ausência de Números | ✅ |

### C2. Só teste automatizado ou medição

| ID | Cenário | Evidência | Situação |
|---|---|---|---|
| C04 | Prazo offline de 8h e relógio retrocedido | `SessaoProvider.desktop.test.tsx` (defeito C4) | 🧪 |
| C05 | Modo computador compartilhado | Teste unitário (defeito A1) | 🧪 |
| C06 | Comandos do host Rust, symlink, limites e backups | Testes Rust (A3, M1, M4) | 🧪 |
| C07 | `Idempotency-Key` e retomada da fila após queda | Testes Rust e TS (C1, C2) | 🧪 |
| C08 | Barra preservada em erro de renderização | `BarraJanelaPublicaDesktop.test.tsx` | 🧪 |
| C09 | "Sair do Overtraining" encerra o processo | Teste (defeito C5) | 🧪 |
| C10 | Limpeza de listeners no arraste | Teste unitário (A6) | 🧪 |
| C11 | Bandeja e botão de atualização | Teste unitário (A5). Nenhuma atualização real: ver D13 | 🧪 |
| C12 | Regressão `typecheck`, `lint`, `jest`, `cargo` | `task-710`, códigos 0 e `cargo test` 52/52, na árvore de 24/12 | 🧪 |
| C13 | Desempenho do binário release | `task-728`: 703 ms, 0% CPU em repouso, 184,82 MB Private WS (binário de 24/12) | 🧪 |

## D. Fora de escopo, bloqueios externos e não executado

| ID | Item | Motivo | Situação |
|---|---|---|---|
| D01 | Login e Termos do aluno no Desktop | Fora de escopo desde 27/12. Funcionava na build de 24/12 | N/A |
| D02 | Início do aluno no Desktop | Idem | N/A |
| D03 | Treino do aluno no Desktop | Idem | N/A |
| D04 | Execução de treino no Desktop | Idem. O "offline" de 24/12 usou só `setOffline` da WebView, que não corta o HTTP feito pelo Rust | N/A |
| D05 | Dieta do aluno no Desktop | Fora de escopo desde 27/12 | N/A |
| D06 | Comunidade do aluno no Desktop | Idem | N/A |
| D07 | Histórico do aluno no Desktop | Idem | N/A |
| D08 | Conta do aluno no Desktop | Idem | N/A |
| D09 | Visualização dividida do aluno no Desktop | Idem | N/A |
| D10 | Testes de 1h, 2h e 4h | Dispensados pelo Gustavo | N/A |
| D11 | Linux e relógios | Fora de escopo | N/A |
| D12 | Login em produção | Bloqueado pelo Turnstile em `tauri.localhost`; correção em andamento em outra frente | 🔴 |
| D13 | Distribuição dos instaladores 0.1.0 | **Não distribuíveis:** o updater está sem chave pública, então nunca se atualizariam sozinhos | 🔴 |
| D14 | macOS `.app`/`.dmg` e notarização | Falta Mac e Apple Developer ID | 🔴 |
| D15 | Assinatura digital Windows | Falta certificado Code Signing | 🔴 |
| D16 | Integrações reais (agenda, pagamentos, WhatsApp) | Envio e cobrança reais proibidos na homologação | 🔴 |
| D17 | Multi-monitor físico e escala real do Windows | Detalhado em E08 a E12 (01/01): não executado | ⚪ |
| D18 | Login do Desktop sem link de aluno | Não executado em 28/12 (ver plano) | ⚪ |
| D19 | Aviso de app exclusivo ao entrar como aluno | Não executado em 28/12 | ⚪ |
| D20 | "Ver como o aluno" no Desktop exclusivo | Não executado em 28/12 | ⚪ |
| D21 | Rascunho offline do treinador: editar, matar, reabrir, sincronizar sem duplicar | Não executado em 28/12 | ⚪ |

## E. Escala, dois monitores, duas consultorias e cópia sem uso (item 33, 01/01/2027)
Estado local do ramo `desktop-provas-33`, sem commit na data. Não se instalou nem se abriu o aplicativo na tela, e a configuração do Windows não mudou. Este PC tem dois monitores (consulta somente leitura), mas nenhum foi usado nas provas.

### E1. Testado (a peça de verdade, em teste automatizado)

| ID | Cenário | Evidência | Situação |
|---|---|---|---|
| E01 | Regra dos 90 dias: nada sai com envio esperando, sem ler as pendências, sem hora do servidor ou só com o relógio do PC adiantado | `dominio/copiaSemUso.test.ts` (passou em 02/01) | 🧪 |
| E02 | Cópia sem uso em SQLite real no disco: linha na fila e rascunho não enviado seguram; a conta aberta não sai; apagar uma não toca na outra; arquivo ilegível fica | Rust `copia_sem_uso_so_sai_sem_nada_por_enviar_e_sem_tocar_na_conta_aberta` (cofre em memória) | 🧪 |
| E03 | Duas consultorias: arquivo e chave separados no disco | Rust `isolamento_fisico_e_criptografico_entre_contas_e_consultorias` | 🧪 |

### E2. Simulado

| ID | Cenário | O que foi simulado | Situação |
|---|---|---|---|
| E04 | Abertura do app apaga a cópia sem uso e a marca dela; mantém nos casos de dúvida | Comandos do Rust e hora do servidor falsos (`SessaoProvider.desktop.test.tsx`, passou em 02/01) | 🧪 |
| E05 | Escala 125% e 150% (1920×1080) e parte visível de 1366×768 a 125%: Início, Alunos, Configurações e menu; barra superior e botões da janela dentro da tela, sem rolagem lateral | Web no Chromium com Tauri falso, pixels do CSS e `deviceScaleFactor` (`e2e/desktop-escala-e-consultorias.spec.ts`; passou 5 vezes seguidas no PC em 02/01) | 🧪 |
| E06 | Duas consultorias no mesmo computador: cada uma abre o banco dela, o Início guardado de uma não aparece na outra e volta para a dona | Mesmo spec (passou 5 vezes seguidas no PC em 02/01); o banco por conta é falso (o isolamento real é o E03) e a troca é sem "Sair", sessão recusada ou outra conta por cima, que apagariam a cópia | 🧪 |
| E07 | Dois monitores: janela volta para a área visível quando o monitor some, e fica onde estava quando continua | Áreas de monitor inventadas (testes Rust `ajusta_geometria_quando_monitor_secundario_foi_desconectado` e `preserva_geometria_quando_monitor_secundario_continua_ativo`) | 🧪 |

### E3. Não testado

| ID | Item | Motivo e risco | Situação |
|---|---|---|---|
| E08 | Aplicativo instalado com o Windows em 125%, 150% e 200% (capa de abertura, diálogos de arquivo, bandeja, PDF, zoom do app) | Exigiria instalar, abrir na tela e mudar a configuração do Windows | ⚪ |
| E09 | Janela mínima de 1024×680 em tela pequena | Pela conta, não pelo teste: a 150% em 1920×1080 a área útil é de cerca de 1280×672, 8 px menor que o mínimo; em 1366×768 é de cerca de 1093×566 a 125% e 911×464 a 150%, menor que o mínimo | ⚪ |
| E10 | Dois monitores físicos com escalas diferentes: arrastar, janela auxiliar, desligar um | Exige abrir o aplicativo na tela | ⚪ |
| E11 | Duas consultorias no aplicativo instalado | Não executado | ⚪ |
| E12 | Cópia sem uso no aplicativo instalado, com o cabeçalho `Date` do servidor real | Não executado | ⚪ |
