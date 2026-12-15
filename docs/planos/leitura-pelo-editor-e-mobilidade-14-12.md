# Visualização = editor em modo leitura, e mobilidade na estrutura do treino

Situação: Em andamento · Onde: branch `front/leitura-e-mobilidade-14-12` (base `origin/main` `ad8ca710`) · Atualizado: 14/12/2026

## Objetivo
A visualização (somente leitura) de cada plano deixa de ser uma tela própria e passa a ser o próprio editor com uma flag
de leitura: o mesmo layout e os mesmos componentes, sem campos nem ações de escrita. Assim toda melhoria do editor aparece
na visualização. A mobilidade é refeita na estrutura do editor de treino (seções em abas, lista de itens com trilho, item
aberto no centro, painel Resumo | Como o aluno vê), e a visualização dela é esse editor em leitura.

Pedido do Gustavo (14/12, duas frentes, commits separados). Nenhuma regra, dado ou permissão muda; o formato da mobilidade
não muda (seções e itens).

Supera, do `modo-somente-leitura.md` (Frente 4), a ideia de um corpo de leitura próprio por plano (`TreinoEmLeitura`,
`ExercicioEmLeitura`, `SecoesEmLeitura`, `MobilidadeSomenteLeitura`). Continuam valendo D10 (a visualização mostra o
rascunho), R1 (o PDF nunca salva) e R2 (os "Outros" da dieta só para quem pode ver), e a casca `TelaDaVisualizacao`
(selo "Somente leitura", "Ver como o aluno", PDF e "Editar" só para quem pode).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | A visualização é o editor com `leitura` | `EditorDeTreino` e o editor novo da mobilidade recebem a casca da visualização; a escrita é neutralizada na raiz (`alterarConteudo` sem efeito, sem atalhos de desfazer, sem folhas) e cada peça esconde as próprias ações | Gustavo (pedido) |
| D2 | Treino em leitura: sempre o modo Avançado, sem marcas de validação nem pontos para revisar | o Simples é forma de editar; a leitura não corrige | sessão |
| D3 | Linha de série aberta em leitura | o arranjo das linhas da edição (`LinhaDoFormulario`) com valores; a linha crua do `descreverGrupo` sai | Gustavo (pedido) |
| D4 | Mobilidade: nada de "editor genérico" extraído do `EditorDeTreino` | reaproveitar as peças já genéricas (`ItemDaListaDoEditor`, `PainelRecolhivel`, `TrilhoDoPainel`, `FixoAbaixoDaBarra`, `BlocoAdicionar`, `ArrasteDaLista`, `CabecalhoDeGrupo`, `TelaDoEditor`); o editor de treino não muda de comportamento | sessão (o pedido diz "se for preciso") |
| D5 | Abas das seções da mobilidade | faixa própria em `treinador/mobilidade/`, no desenho do chip do `SeletorDeSessoes` (que a Coordenação pode extrair) | sessão, avisado à Coordenação |

## Passos
- [x] 1. Frente 1: treino em leitura pelo `EditorDeTreino` (plano do aluno e modelos de semana e de dia); sai a grade de cartões — commits e5145787 e b732700b (branch `front/leitura-do-treino-14-12`)
- [ ] 2. Dieta em leitura: ainda é a tela à parte `DietaEmLeitura`; vai num PR próprio depois do PR #291 (combinado com a Coordenação em 15/12) — commit: —
- [ ] 3. Frente 2: mobilidade na estrutura do treino (plano do aluno, modelo e visualização) — commit: —
- [ ] 4. e2e da área, `sem-faixa-vazia` e AGENTS.md — commit: —

## Fora do escopo
- Push e PR (só com ordem do Gustavo).

## O que ficou para trás
- (preenchido na entrega)
