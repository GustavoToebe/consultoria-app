# Painel do treinador sem faixa vazia (monitor 16:9 e 21:9)

Situação: Entregue (push e PR autorizados em 07/12) · Onde: branch `front/sem-faixa-vazia-07-12` (worktree `consultoria-app-sem-faixa-vazia`, base `origin/main` 4a70104e) · Atualizado: 07/12/2026

## Objetivo
Nenhuma tela do painel do treinador (tudo o que tem o menu lateral) deixa faixa vazia ao lado do conteúdo em 1920×1080, 2560×1080 e 3440×1440, e o guarda também mede 1366×768 e 1280×720. O problema voltou três vezes (editores de questionário, anamnese, inscrição, modelo de metodologia, Configurações) porque cada tela resolvia a largura por conta própria. Agora a regra mora na base comum e um teste-guarda falha se voltar.

## Regra única (Gustavo, 07/12; vale no AGENTS.md e no `docs/design-e-front.md`, no lugar dos tetos de 06/12 e 07/12)
1. No painel o conteúdo ocupa a largura toda da área ao lado do(s) menu(s), só com o respiro lateral padrão do tema. Nada de `maxWidth`/teto que deixe sobra, nem bloco centralizado com faixa dos lados.
2. Largura se resolve por **proporção entre colunas**, não por máximo. Campo de texto pode ficar largo: a legibilidade se resolve dentro do campo (quebra de linha).
3. Área larga demais para uma coluna: a tela ganha colunas (prévia, índice, lista + detalhe, grade de cartões), em vez de esticar uma coluna estreita ou deixar sobra.
4. Exceções (podem ser centralizadas): telas públicas sem menu (entrar, convite, inscrição), modais, folhas e diálogos.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Regra única acima; substitui o teto de ~1000 do formulário do editor (D9 de `telas-painel-07-12.md`), a "sobra à direita aceita" do Aviso (D6) e os tetos 1800/1040/640 do painel | pedido de 07/12 | Gustavo |
| D2 | "Largura do conteúdo: Limitada" continua existindo, só vale para quem escolheu; o padrão é ocupar tudo | pedido de 07/12 | Gustavo |
| D3 | Editores de questionário (Atualização, Anamnese, Perguntas da inscrição): três colunas por proporção, índice ~240 fixo, formulário flex ~1,2, prévia flex 1 (mínimo 420); a barra Salvar/Publicar vai até a borda direita | pedido de 07/12 | Gustavo |
| D4 | Modelo de metodologia: padrão do editor de treino (lista à esquerda, detalhe à direita) ou Tipos e Técnicas lado a lado; a escolha e o porquê vão ao relatório | pedido de 07/12 | Gustavo |
| D5 | Teste-guarda `e2e/sem-faixa-vazia.spec.ts`: toda rota do painel, 5 resoluções (1280×720, 1366×768, 1920×1080, 2560×1080, 3440×1440) × menu aberto e fechado, mede a sobra e confere que nada vaza para o lado à esquerda e à direita; falha acima de respiro + 16 px; rota nova sem entrada falha; exceções numa lista com o motivo | pedido de 07/12 | Gustavo |
| D6 | Só layout: nenhuma regra, API ou dado muda | pedido de 07/12 | Gustavo |
| D7 | A preferência "Largura do conteúdo" é por usuário e fica só no navegador (`AsyncStorage`, `treinos:<usuarioId>:preferencias`); o código não permite saber qual está ligada na conta do Gustavo. O padrão é Automática | sessão | Claude |
| D9 | Metodologia usa colunas empilhadas pela `Alvenaria` (Tipos, Técnicas e demais blocos lado a lado, 1 a 3 colunas pela largura): é a mesma base das Configurações, não exige seleção de item e nunca deixa sobra | sessão (proposta ao Gustavo no relatório) | Claude |
| D10 | Auditoria: o painel de detalhe passa a abrir a partir de 1280 px de largura útil (era a faixa larga, 1600): dentro de Configurações a área tem ~1364 px em 1920 e a tabela deixava ~390 px vazios depois do Resumo | sessão | Claude |
| D11 | Termos (e Config · Termos): texto corrido de leitura mantém largura de leitura (~80 caracteres por linha, texto ≤ 760); é exceção só da sobra, com o motivo na entrada do guarda; a checagem de nada vazar para o lado continua valendo | pedido de 07/12 (revisão) | Gustavo |
| D12 | Início desde ~900 px de área em 2 colunas (`colunasDaGrade`, travado em `grade.test.ts`); 1 coluna só no estreito. O "1 coluna" visto em 1366 e 1280 era o tamanho do bloco, não o número de colunas | pedido de 07/12 (revisão) | Gustavo |
| D13 | Lista de exceções do guarda: só redirecionamentos (Receitas; hub de Configurações, Link de inscrição e Importar planilha completa, que levam a telas medidas na própria entrada), telas públicas e modais, mais Termos (leitura, só da sobra). "Regras de atenção (rota inteira)" voltou ao guarda | pedido de 07/12 (revisão) | Gustavo |
| D8 | Execução: no máximo 2 agentes ao mesmo tempo, e2e com `--workers=1`, jest só dos arquivos tocados (CPU da máquina dividida com outras sessões, pedido de 07/12) | Gustavo (via coordenação) | Gustavo |

## Passos
- [x] 1. Teste-guarda e tabela "antes" (nenhuma tela alterada) — commit: 8f724bf3; a métrica final (`medida.ts`, que soma o padding e a borda de cartão largo) foi refeita depois e o "antes" regerado com ela sobre o código de `4a70104e`
- [x] 2. Base comum: `Tela`, `TelaDoEditor`, `larguraDoConteudo`, tokens e blocos compartilhados sem teto; Início em colunas independentes (masonry) — commits: 959afa33, 25286ca2
- [x] 3. Editores de questionário (3 colunas por proporção, barra até a borda) — commit: 67a405b2
- [x] 4. Modelo de metodologia (colunas empilhadas via `Alvenaria`, 1 a 3 colunas; ver Decisão D9) — commit: bb1e781e
- [x] 5. Configurações (itens ao lado da lista ocupam a área toda) — commit: bb1e781e
- [x] 6. Varredura das demais rotas do painel (dieta, termos, revisão, auditoria, importação, segurança, ...) — commits: bb1e781e e o commit de Auditoria desta entrega
- [x] 7. Specs antigas que mediam tetos atualizadas; AGENTS.md e `docs/design-e-front.md` — commits desta entrega
- [x] 8. tsc, lint, jest dos tocados, e2e das telas tocadas e o teste-guarda completo; tabela "depois" — evidência: guarda 587 casos (567 passaram, 20 puladas = redirecionamentos), 0 células acima do respiro + 16 px e nada vaza para o lado nas cinco resoluções; tabela em [sem-faixa-vazia-tabelas.md](sem-faixa-vazia-tabelas.md)
- [x] 9. Revisão de 07/12: Regras de atenção de volta ao guarda, Termos em largura de leitura, 1366×768 e 1280×720 no guarda, Auditoria com painel desde 1280 e seta no fim da linha, e-mail da prévia do Contato sem teto, Satisfação (tela nova da `main`) sem o teto de 1440 e com entrada no guarda

Tabelas completas (antes e depois, rota × resolução): [sem-faixa-vazia-tabelas.md](sem-faixa-vazia-tabelas.md).

## Fora do escopo
- App do aluno (`aluno/`) e telas públicas sem menu: ficam como estão (regra 4).

## O que ficou para trás
- Vazios **internos** de prévias (Config Marca e Contato) não entram na métrica do guarda (ela mede texto e caixas com borda ou fundo, não o vazio dentro de uma prévia).
- Início: `EdicaoDoInicio` ainda arruma em linhas; a ordem de DOM é por coluna (a de tabulação segue as colunas, não a prioridade).
- Termos: com a área muito larga o texto fica à direita de uma faixa vazia, por decisão (largura de leitura, D11).
- Rotas puladas por exceção (regra 4): só redirecionamentos (Receitas, hub de Configurações, Link de inscrição e Importar planilha completa). O "antes" da tabela só existe nas três resoluções do pedido original.
- Preferência "Largura do conteúdo" da conta do Gustavo: não dá para ler (fica só no navegador); o padrão é Automática, que ocupa tudo. Quem escolheu "Limitada" continua vendo o teto de 1800.
- `aniversarios.spec` é intermitente (já era antes desta frente).
