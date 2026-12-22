# Trazer conteúdo pronto nos editores (22/12)

Situação: Em andamento · Onde: branch trazer-pronto-22-12 · Atualizado: 22/12/2026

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

## Passos
- [x] 0. Levantar o que cada editor já tinha — commit/run: —
- [x] 1. Treino e Dieta (PR1) — commit/run: —
- [ ] 2. Mobilidade (PR2): a mesma janela, leitura de arquivo e barra de cima — commit/run: —

## Fora do escopo
- Ler a mobilidade de arquivo: o servidor não tem esse tipo na leitura (contrato e instrução da IA). Entra no PR2.

## O que ficou para trás
- Decidir (Gustavo): a sessão descartável é cancelada logo depois da leitura, mas `importacao_arquivo` ainda guarda nome, hash, tamanho e o
  texto extraído até a limpeza de 7 dias (`ImportacaoAssistidaRetencao`). Apagar no cancelamento exige mudança na API.
- Decidir (Gustavo): com a IA ligada, o texto de PDF selecionável e de Word também vai ao provedor quando o formato não é conhecido (só
  print e PDF escaneado vão inteiros). Ler sem IA o que tem texto selecionável exige mudança na API.
