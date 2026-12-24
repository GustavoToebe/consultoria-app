# Lista de compras do editor de dieta em duas colunas

Situação: Concluída em 12/12/2026, sem commit (o coordenador sobe) · Onde: branch `front/lista-de-compras-duas-colunas` (base `origin/main` 5e9693a9) · Atualizado: 12/12/2026

## Objetivo
No modal "Lista de compras" do editor de dieta, o conteúdo ficava na metade esquerda e sobrava uma faixa vazia à direita.
A mudança é só visual. Cálculo, quantidades, conversões (cru/cozido, limpo/descascado), períodos e PDF continuam iguais.

## Pedido (Gustavo, 12/12, resumo fiel)
1. Duas colunas, que empilham em tela estreita.
   - À esquerda (~35%), "Opções das refeições": subtítulo curto com o texto completo no ⓘ. Em cada linha, o nome da refeição à esquerda e o segmento Opção A | Opção B à direita; embaixo, o resumo da opção escolhida em tom suave.
   - À direita (~65%), a lista ocupando a coluna toda: nome à esquerda, quantidade à direita (algarismos tabulares na fonte do texto, não mono), "Na dieta: …" embaixo e divisória suave.
2. Conferir "Outros itens": se quiser dizer "todos os itens", trocar por "Itens da lista · N itens"; se for um grupo de fato, manter e explicar.
3. Ao trocar a opção, o que mudou, entrou ou saiu ganha um destaque de ~1 s, respeitando "Reduzir animações".
4. Cabeçalho ("Prévia" + ⓘ + "N itens · X dias" | 7/14/30 dias) e rodapé ("Baixar PDF da lista", "Fechar") ficam como hoje.
5. Uma rolagem só, a do modal, e só quando a lista passa da altura.
6. Temas claro, escuro e areia com os tokens. Teste-guarda "sem faixa vazia" verde em 1280, 1366, 1920, 2560 e 3440, com o modal aberto.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Causa da faixa vazia | `ui/ListaDeCompras` punha os grupos na `Alvenaria` com 2 colunas a partir de 640 px. Com um grupo só (todos os itens sem grupo do alimento, caso da demo e da base do guarda), a coluna direita ficava vazia. Agora são 2 colunas só com 2 grupos ou mais | executor-front |
| 2 | "Outros itens" | É um grupo de fato: os itens cujo alimento não tem "Grupo" em Biblioteca › Alimentos (`TITULO_SEM_GRUPO`). Fica como está quando há outros grupos. Quando ele é o único grupo, a prévia mostra "Itens da lista · N itens". PDF, aluno e `gruposDaLista` não mudam | executor-front, pela regra do pedido |
| 3 | Opções do treinador numa peça própria | `treinador/dieta/OpcoesDaPrevia`. O `OpcoesDaLista` de `ui/` continua servindo o aluno e a folha do PDF da dieta, sem mudança visual. O nome acessível de cada segmento ("12:00 · Almoço") não mudou | executor-front |
| 4 | Colunas | Decididas pela largura medida do corpo da folha (≥ 640 px: 35% \| resto). A coluna das opções estica até a base da lista e tem um fio `divisor` à direita. Sem refeição com escolha, a lista ocupa a largura toda | executor-front |
| 5 | Largura da folha | Continua `LARGURA_FOLHA_LARGA` (800). Com o segmento compacto, nome e segmento cabem numa linha; "Café da manhã" quebra em duas linhas dentro da sua coluna | executor-front |
| 6 | Destaque | Fundo `superficie3` (o mesmo destaque neutro da Ajuda) por 1 s nas linhas que entraram ou mudaram de quantidade. As que saíram aparecem riscadas, com "Saiu da lista com a troca de opção", e somem ao fim do destaque. Esmaece em 200 ms; com "Reduzir animações", não há transição. O período não dispara destaque | executor-front |
| 7 | Quantidade | Geist semi com `tabular-nums`; antes, os dígitos saíam na mono (`numerico`) | pedido |
| 8 | Diferença entre listas | Função pura `dominio/listaDeCompras.mudancasNaLista`, com teste | executor-front |

## Passos
- [x] 1. `mudancasNaLista` + teste (jest verde)
- [x] 2. `ui/ListaDeCompras`: colunas só com 2+ grupos, "Itens da lista", contagem "· N itens", quantidade tabular na fonte do texto, destaque e linhas que saíram
- [x] 3. `treinador/dieta/OpcoesDaPrevia` (novo) e `FolhaListaDeCompras` em duas colunas
- [x] 4. e2e `lista-de-compras.spec.ts`: duas colunas/empilhado, troca A/B com destaque, transição × "Reduzir", 7/14/30, quantidades alinhadas à direita, uma rolagem só, "Itens da lista" e lista na largura toda, PDF. Também o localizador ambíguo `/PDF/` do teste "pdf da dieta: treinador", que pegava "Colar dieta (Docs / PDF)"
- [x] 5. Teste-guarda: entrada "Plano · Dieta · Lista de compras" com o modal aberto (`rotas-b.ts`)

## Evidência (12/12, estado local sem commit)
- `npm run typecheck` sem erro; eslint dos arquivos alterados sem aviso; jest `listaDeCompras` + `gruposDaLista`: 39/39.
- e2e `lista-de-compras.spec.ts`: 20/20 (porta 8881). As 2 falhas da primeira rodada eram o localizador `/PDF/` (passo 4), sem relação com a tela.
- Guarda `sem-faixa-vazia.spec.ts -g "Lista de compras ·"`: 5/5 resoluções, com a dieta da base do guarda (9 itens, 2 refeições com escolha). Faixas internas e colunas que acabam cedo vazias nas 10 combinações (resolução × menu).
- **Ressalva, medida com uma entrada temporária, já removida** (a mesma dieta + uma Ceia de 14 itens, 23 itens no total): verde em 1280, 1366, 1920 e 2560. Em **3440×1440**, com o menu aberto e com ele recolhido, o guarda acusa uma faixa de 304 × 752 px embaixo das opções. A folha chega ao teto de 90% da altura, e as 2 refeições com escolha ocupam só o topo da coluna de 35%. A medida "colunas que acabam cedo" passa (fio à direita da coluna). Fixar a coluna ao rolar (sticky) não resolve, porque a medida olha a parte visível. Decisão aberta para o Gustavo, na seção abaixo.
- e2e do balão do ⓘ das opções por cima da lista (390 e 1280): verde. A coluna das opções sobe de camada com o balão aberto.
- Capturas só para conferência (não salvas no repositório): 1280×720 e 3440×1440, tema claro.

## Fora do escopo
- Largura `LARGURA_EDITOR` para a folha (mais espaço para as opções): fica como sugestão.

## O que ficou para trás
- ~~Decisão do Gustavo: lista longa em monitor alto (3440×1440).~~ Decidida e feita em 24/12 (seção abaixo).
- Lista muito longa (perto de 40 itens ou mais) com poucas refeições de escolha: mesmo em duas colunas a lista passa da folha e a faixa sob as opções pode voltar em 3440×1440. Não medido.
- Temas escuro e areia e a largura de 390 px não foram vistos em captura. Usam só tokens (`superficie3`, `divisor`, `textoSuave`), e o e2e de 390 px confere o empilhamento.

## Lista longa em duas colunas (24/12, aprovado pelo Gustavo)
Branch `vaos-tela-larga` (base `origin/main` afbe8a69f), sem commit no momento do registro.
- Longa = 16 itens ou mais com as opções iniciais (`FolhaListaDeCompras`), em qualquer largura; trocar a opção não muda a largura da folha.
- Com refeição de escolha, a folha passa de 800 para `LARGURA_EDITOR` (1040) e a coluna das opções para em 280: a lista fica com os 640 px que as duas colunas pedem. Sem escolha, a folha continua em 800, onde já cabem.
- Um grupo só, ou um com mais de 60% da lista (`dominio/alvenaria.grupoDomina`): os itens de cada grupo vão em duas colunas, linha a linha. Grupos parecidos seguem em duas colunas de grupos. Sem largura, uma coluna, só por CSS.
- Guarda: entrada nova "Modelo · Dieta · Lista de compras longa" (25 itens), verde nas cinco resoluções com o menu aberto e recolhido; a de 9 itens também. `lista-de-compras.spec.ts` (com dois casos novos, 390 e 1280) e `lista-de-compras-estavel.spec.ts` verdes.
- Capturas vistas: 1280, 2560 e 3440 claro; 1920 escuro.
