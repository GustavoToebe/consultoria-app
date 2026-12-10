# Sem faixa vazia embaixo das colunas: as 55 telas acusadas pela terceira medida

Situação: Planejando · Onde: branch `front/marca-cor-fontes` (o guarda vem com a Marca) · Atualizado: 09/12/2026

## Objetivo
Em toda tela com colunas lado a lado, a base de cada coluna termina na mesma linha da base do contêiner (no máximo 24 px de folga), sem a faixa vazia que sobra embaixo da coluna mais curta. Pedido do Gustavo em 09/12: "pode corrigir essas 55 telas também depois, pode por no plano pra n esquecer".

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Corrigir as 55 telas | Sim, depois da Marca e da Aparência irem para a main | Gustavo (09/12) |
| D2 | Regra | A mesma da Marca: primeiro equilibrar o conteúdo entre as colunas (mover cartões); depois o último cartão de cada coluna estica até a base (flex-grow). Sem esticar conteúdo que não faz sentido crescer (lista curta, formulário) — nesses, reorganizar | Gustavo (pedido da Marca, 09/12) |
| D3 | Medida | Terceira medida do guarda (`app/e2e/sem-faixa-vazia/colunas.ts`); cada correção tira a combinação de `COLUNAS_PENDENTES` (`app/e2e/sem-faixa-vazia/rotas.ts`). Nunca afrouxar a medida para passar | Gustavo |
| D4 | Peças compartilhadas | Se a correção pedir mudar `ui/` ou um token, listar as telas afetadas e decidir antes | regra do design system |

## Passos
Cada onda é um `executor-front` com arquivos de escrita próprios; ondas sem arquivo em comum rodam em paralelo. Cada uma roda o guarda nas 5 resoluções (1280, 1366, 1920, 2560, 3440, menu aberto e recolhido) e o e2e das telas tocadas. Antes de começar, rodar o guarda na main para confirmar a lista (ela foi medida em 09/12 sobre `31e2efbe` + Marca).

- [x] A. Ficha do aluno e Novo aluno — Ficha · Planos (1920; 56 px), Acompanhamento (2560, 3440; 222), Evolução (1280 rec, 1366, 1920, 2560, 3440; 78), Dados (todas; 346), Dados editando (todas; 739), Dados sem financeiro nem sensível (todas; 320), idem editando (1280, 1366, 1920; 260), Novo aluno (todas; 531) — commits: ba171abd e 7d8c4341 (Evolução 2560/3440 pela `ui/PilhasEquilibradas`; Dados sem financeiro nem sensível editando com as Redes abaixo das colunas). Nada da onda A em COLUNAS_PENDENTES
- [x] B. Agenda — Dia (1280, 1920, 2560, 3440; 137), Semana (1366, 1920, 2560, 3440; 186), Mês (todas; 279), Ano (1280, 1366, 1920, 2560 ab, 3440; 1772) — Dia e Semana: lateral estica até a base da grade e a grade cresce até a lateral; Mês e Ano: lateral fixa ao rolar (quando cabe na janela) e o mês e o ano crescem até a base; guarda da Agenda 20/20 nas 5 resoluções, menu aberto e recolhido — commit: ace0d3e3
- [x] C. Editores de plano e modelos — Planejamento · Treino (1920; 110), Dieta / Pacotes / Mobilidade (1920, 2560, 3440; 110), Modelo · Semana de treino (todas; 394), Dia de treino (todas; 446), Metodologia (todas; 93), Dieta (todas; 426), Mobilidade (1920, 2560, 3440; 560), Plano · Treino (todas; 394), Dieta (todas; 358), Mobilidade (1920, 2560, 3440; 674), Questionário · Atualização e Anamnese (2560, 3440; 88) — commit: `7b7c695f` (verde nas 5 resoluções, menu aberto e recolhido: Modelo · Semana de treino, Dia de treino, Metodologia, Dieta, Mobilidade; Plano · Treino, Dieta, Mobilidade; Questionário · Atualização e Anamnese). **Ficam pendentes as 4 abas do Planejamento** (Treino, Dieta, Pacotes, Mobilidade): a sobra de 110 px é a última linha da `treinador/ListaEmColunas` (coluna mais curta por um item), peça usada também por Ficha (CartaoPastas), Contratos e Biblioteca; corrigir uma vez na peça, na integração
- [x] D. Financeiro, Configurações e documentos — Financeiro · Visão geral (2560, 3440; 931), Planos (1280 rec, 1366, 1920 ab, 2560, 3440; 142), Recebimento (2560, 3440; 288), Contratos (1920, 2560, 3440; 86), Documentos · Personalizar (1920 rec, 2560, 3440; 2394), Config · Contato (1920, 2560, 3440; 486 — deve sair com o `esticar` do `ComPrevia`), Metodologias (2560; 110), Contratos (2560, 3440; 86), Planos comerciais (1920, 2560 rec, 3440; 142), Recebimento online e Homologação e Conta de Repasse (2560, 3440; 307), Ajuda (1920, 2560, 3440; 357) — commits: `4775bffc`, `379a0d1b` e o do fechamento (09/12). Saíram todas as da onda: Visão geral, Planos, Planos comerciais, Contato, Recebimento ×3 (cada seção do formulário lado a lado numa raia com contorno até a base da mais alta, como o Kanban; InfiniteTag | API Key separadas por um fio), Documentos (mesa `superficie3` atrás das folhas A4, até a base; a coluna de prévia passa a ter a folha mais 16 de respiro de cada lado) e Config · Metodologias (verde com a `ListaEmColunas` nova). Contratos ×2 saíram na integração. Config · Ajuda ficou com a onda da Ajuda.
- [x] E. Demais telas — Alunos · Grupos (2560, 3440; 236), Atualizações · Para revisar / Atrasadas / Avisaram atraso / Próximas (2560; 86), Comunidade · Vídeos (1280, 1366, 2560 ab; 364), Mural avisos e Mural alunos (1920, 2560, 3440; 649), Biblioteca · Suplementos (1920 rec, 2560, 3440; 109), Números (1920, 2560, 3440; 75), Ajuda (1366 rec, 1920, 2560, 3440; 357), Interessados · Kanban (todas; 280), Indicadores (1280 ab, 1366 ab, 3440; 529), Vitrine (1920 rec, 2560; 456), Satisfação (1280 rec, 1366 rec, 1920, 2560, 3440; 132) — commits: `4d403ef4`, `f42068c1`, `6235c54a` (com a correção da última linha incompleta do guarda, `14d2fd41`). Todas as telas da onda verdes; os murais em raias com os posts em fileiras (decisões do Gustavo)
- [x] F. `COLUNAS_PENDENTES` vazio e removido (com `colunasPendentes` e a anotação do spec); guarda completo verde em 10/12 sobre o `2f177da6` (Marca + #198 juntos): 592 passaram, 0 falharam, 20 pulados por `excecao` — commit: este

Aparência e preferências (as duas rotas) sai junto com a frente da Aparência, no mesmo branch da Marca.

## Fora do escopo
- Mudar a regra de largura das telas (decidida em 07/12 e 08/12).

## O que ficou para trás
- Oito telas acusadas só na primeira rodada da Marca (Revisão ×2, Questionário · Inscrição, Equipe · Membros, Auditoria, Importação · Assistida, Config · Membros e convites, Config · Auditoria) sumiram com a exclusão de coluna que gruda; não foi conferido com a exclusão desligada.
