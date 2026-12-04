# Mobilidade do aluno: redesenho no padrão do treino e da dieta

Situação: Em revisão · Onde: branch `feat/mobilidade-aluno-redesenho` (sem push nem PR até o Gustavo mandar) · Atualizado: 04/12/2026

## Objetivo
A tela de Mobilidade do aluno passa a seguir o padrão visual do treino do dia e da dieta: progresso do dia com barra, cabeçalho de bloco com contagem e estado de concluído, linhas com mais respiro e estado de feito, Orientações recolhível e chips de dia com o feito e o hoje. Só visual e organização: regra, API, dados e o que é salvo ao marcar não mudam.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Escopo | Só visual. Nada de endpoint: a contagem do dia (`contagemDoDia`), os dias com algo feito (`comAlgoFeito`) e os itens por bloco já estão na tela | Gustavo (pedido de 04/12) |
| D2 | Peças compartilhadas | `CartaoDaSecaoDaMobilidade` e `CartaoDasOrientacoesDaMobilidade` (`aluno/PecasDaMobilidade`) também servem a prévia ao vivo e a leitura do treinador: continuam funcionando sem `marcar` e sem progresso | Claude |
| D3 | Regra pura nova | Contagem e conclusão por bloco em `dominio/mobilidadeFeita.ts`, com teste, antes da tela | Gustavo (padrão do projeto) |
| D4 | ✓ do item (substituída pela D9) | `BotaoMarcar` com `agora={feito}` (vazio sem ✓; feito em verde: fundo `sucessoSuave`, borda e ✓ `sucesso`), não o `MarcarSerie`: o estado "pronta" do `MarcarSerie` é a caixa cheia (`texto`) com ✓, que lê como feito em todo item ainda não marcado (capturas `impasse-marcarserie-390-claro/escuro.png`). Verde fixo no feito contraria a regra de 11/11 ("verde só no recém-marcado") por pedido do Gustavo, como o exercício feito do treino (`coresDoFeito`) | Claude (04/12), impasse reportado |
| D5 | Cor do cabeçalho do bloco | Sem a marca: a faixa neutra do `CabecalhoDeGrupo` com o resumo "N de M feitos"; o bloco completo ganha a borda `sucesso` e o selo "Concluído" (sucesso, com o ✓). A marca fica só na barra de progresso do dia, como no cartão do dia do treino | Claude (04/12), pela 4.5 |
| D6 | Colunas | A grade das seções decide pela própria largura (`colunasDaGradeDoAluno`, no máximo uma coluna por seção) em qualquer largura, não só com `largo`: sem treino, no PC, a mobilidade também ganha colunas. Cartão do dia e Orientações lado a lado quando cabem duas colunas | Claude (04/12) |
| D7 | Orientações | 3 linhas e "Ver mais"/"Ver menos" só quando passa (duas cópias invisíveis medem, só enquanto medem); vale também na prévia e na leitura do treinador, onde o botão fica inerte | Claude (04/12) |
| D8 | Datas | No padrão das "Outras datas" do treino (`DatasDaDivisao`, limpeza de 04/12), por correção do Gustavo sobre o print de 390 escuro: uma fileira só de chips de 44 px, rolagem lateral com o esmaecido da `FaixaDeChips` e abrindo no dia aberto, sem calendário, "Hoje · dd/mm" como chip igual aos outros e ✓ de 14 px só no dia com algo feito. O dia aberto é preenchido na cor de ação (`acaoSuave`, contorno `acao` e halo), exceção à seleção neutra como o `SeletorDeSessoes`. Continua grupo de rádio. A água usa os mesmos chips; no arranjo `linha` (PC) o "Hoje · dd/mm" segue fixo à direita, fora da rolagem | Gustavo (04/12) |
| D9 | ✓ e linha do item feito (substitui o verde fixo da D4) | Regra de 11/11 (`docs/design-e-front.md` 4.5, "Feito e recém-marcado"): o item que já estava feito tem o ✓ neutro (`superficie3`, `bordaCampo`, ✓ `textoSuave`) e a linha sem fundo, como a série feita do treino (`CartaoDaSerie`); só o item marcado pelo toque nesta abertura e neste dia ganha o ✓ verde (`BotaoMarcar` com `agora`) e a linha `sucessoSuave`. O "agora" vem do toque (estado local da tela, `marcadosAgora`), não da passagem de não feito a feito, para a marca que chega do servidor depois não acender; trocar de dia ou de versão e sair da tela zeram. O que se grava, a contagem, a barra e o selo "Concluído" por bloco (borda verde) não mudam | Gustavo (04/12) |

## Passos
- [x] 1. Regra pura por bloco (`contagemDaSecao`, `secaoCompleta`) e teste — commit: — (sem commit; o coordenador commita)
- [x] 2. Tela: progresso do dia, blocos, linhas, marcar, Orientações recolhível, chips — commit: — (sem commit; `app/src/app/aluno/mobilidade.tsx`, `app/src/aluno/PecasDaMobilidade.tsx` com teste, `app/src/aluno/DatasDaMobilidade.tsx`)
- [x] 3. E2E da mobilidade do aluno (marcar, desmarcar, progresso, Orientações) e capturas — commit: — (sem commit; `app/e2e/mobilidade-aluno.spec.ts`, `app/e2e/capturas-mobilidade-aluno-redesenho.spec.ts`; capturas antes e depois em `capturas/mobilidade-aluno-redesenho/` na raiz do worktree, fora do git)
- [x] 4. D9: ✓ neutro no feito de antes e verde só no recém-marcado — commit: — (sem commit; `app/src/app/aluno/mobilidade.tsx`, `app/src/aluno/PecasDaMobilidade.tsx` com teste, `app/e2e/mobilidade-aluno.spec.ts`; capturas `7-mobilidade-depois-*` em `capturas/aluno-limpeza/`)

## Fora do escopo
- Mudar o que é gravado ao marcar, a fila offline ou qualquer API.

## O que ficou para trás
- O bloco concluído com itens feitos de antes fica com a borda verde e o selo "Concluído" e o ✓ neutro nos itens (D9 não mexeu no bloco); se destoar, decidir se a borda do bloco também segue a regra de 11/11.
- A barra de progresso na cor da marca (como no treino) pode ler como erro numa marca vermelha; vale decidir no design system.
- Nativo (Android/iOS) não conferido: só a web em 390, 1280 e 1920.
- (cada sobra também vai para "Pendências soltas" no README)
