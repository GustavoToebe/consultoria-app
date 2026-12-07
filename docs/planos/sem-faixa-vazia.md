# Painel do treinador sem faixa vazia (monitor 16:9 e 21:9)

Situação: Em andamento · Onde: branch `front/sem-faixa-vazia-07-12` (worktree `consultoria-app-sem-faixa-vazia`, base `origin/main` 4a70104e) · Atualizado: 07/12/2026

## Objetivo
Nenhuma tela do painel do treinador (tudo o que tem o menu lateral) deixa faixa vazia ao lado do conteúdo em 1920×1080, 2560×1080 e 3440×1440 (e 1366×768 e 1280×720). O problema voltou três vezes (editores de questionário, anamnese, inscrição, modelo de metodologia, Configurações) porque cada tela resolvia a largura por conta própria. Agora a regra mora na base comum e um teste-guarda falha se voltar.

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
| D5 | Teste-guarda `e2e/sem-faixa-vazia.spec.ts`: toda rota do painel, 3 resoluções × menu aberto e fechado, mede a sobra à esquerda e à direita; falha acima de respiro + 16 px; rota nova sem entrada falha; exceções numa lista com o motivo | pedido de 07/12 | Gustavo |
| D6 | Só layout: nenhuma regra, API ou dado muda | pedido de 07/12 | Gustavo |
| D7 | A preferência "Largura do conteúdo" é por usuário e fica só no navegador (`AsyncStorage`, `treinos:<usuarioId>:preferencias`); o código não permite saber qual está ligada na conta do Gustavo. O padrão é Automática | sessão | Claude |
| D8 | Execução: no máximo 2 agentes ao mesmo tempo, e2e com `--workers=1`, jest só dos arquivos tocados (CPU da máquina dividida com outras sessões, pedido de 07/12) | Gustavo (via coordenação) | Gustavo |

## Passos
- [ ] 1. Teste-guarda e tabela "antes" (nenhuma tela alterada) — commit: —
- [ ] 2. Base comum: `Tela`, `TelaDoEditor`, `larguraDoConteudo`, tokens e blocos compartilhados sem teto — commit: —
- [ ] 3. Editores de questionário (3 colunas por proporção, barra até a borda) — commit: —
- [ ] 4. Modelo de metodologia — commit: —
- [ ] 5. Configurações (Aviso, Regras, Marca, Contato, Recebimento, Lembretes, Padrões) — commit: —
- [ ] 6. Varredura das demais rotas do painel — commit: —
- [ ] 7. Specs antigas que mediam tetos atualizadas; AGENTS.md e `docs/design-e-front.md` — commit: —
- [ ] 8. tsc, lint, jest dos tocados, e2e das telas tocadas e o teste-guarda completo; tabela "depois" — evidência: —

## Fora do escopo
- App do aluno (`aluno/`) e telas públicas sem menu: ficam como estão (regra 4).
- Push e PR: só quando o Gustavo mandar.

## O que ficou para trás
- (a preencher na entrega; cada sobra também vai para "Pendências soltas" no README)
