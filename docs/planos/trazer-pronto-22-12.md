# Trazer conteúdo pronto nos editores (22/12)

Situação: Em andamento · Onde: PR1 na main; PR2 na branch trazer-mobilidade-22-12 (worktree, sem commit) · Atualizado: 22/12/2026

## Objetivo
Um caminho só para trazer treino, dieta e mobilidade que já existem em PDF, Word, print ou texto: "Trazer pronto", com conferência
antes de entrar no editor. Antes havia dois botões no treino, um botão e um item escondido na dieta, e a prévia não deixava corrigir.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Botão e janela | Um botão, três passos (Origem, Conferir, Pronto), iguais nos editores | Pedido de 22/12 |
| 2 | Texto colado | Também passa pela conferência | Pedido de 22/12 |
| 3 | Dúvida | Não bloqueia: dá para trazer e acertar no editor | Execução, a confirmar |
| 4 | Conteúdo que já existe | Sempre acrescenta no fim (a dieta de arquivo antes trocava) | Pedido de 22/12 |
| 5 | Dieta com variações por dia em plano cheio | Entram depois das que existem, sem dia marcado | Execução, a confirmar |
| 6 | Sugestão da TACO | Só o nome do alimento vai à busca do catálogo da própria API | Execução, a confirmar |
| 7 | Arquivo de mobilidade | PDF ou DOCX com texto selecionável, por `POST /importacoes/assistidas/ler-texto`: sem IA, sem sessão, sem guardar | Execução, a confirmar |
| 8 | Arquivo depois de lido | Sessão concluída ou cancelada apaga bytes, nome e hash (os grupos já saíam limpos); vale para toda importação assistida, sem migration | Coordenação (privacidade) |

## Passos
- [x] 0. Levantar o que cada editor já tinha — commit/run: —
- [x] 1. Treino e Dieta (PR1) — commit/run: —
- [x] 2. Mobilidade (PR2): a mesma janela, leitura de arquivo, "Ver como o aluno" e a privacidade do arquivo — commit/run: —

## Fora do escopo
- Print e PDF escaneado de mobilidade: pedem mobilidade no contrato e na instrução da IA.

## O que ficou para trás
- Continuação (IA e Dicionário nos três editores, texto colado incluído): [leitura-com-ia-e-dicionario-22-12.md](leitura-com-ia-e-dicionario-22-12.md).
- Decidido (22/12, D1 do plano acima: a IA completa o que o código não reconhecer). Era: com a IA ligada, o texto de PDF selecionável e de Word também vai ao provedor quando o formato não é conhecido (só
  print e PDF escaneado vão inteiros). Ler sem IA o que tem texto selecionável exige mudança na API.
