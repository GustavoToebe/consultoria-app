# Detalhe do interessado em modal largo

Situação: Pronta (sem push)  · Onde: branch `front/interessado-modal-largo` · Atualizado: 15/12/2026

## Objetivo
Vendas › Interessados › abrir uma inscrição: os 8 blocos empilhados numa coluna estreita viram um modal largo (~1100 px, tela
cheia no celular) com cabeçalho de decisão, barra de etapas e duas colunas (Inscrição | Atendimento), menos rolagem e as
frases explicativas nos ⓘ. Nenhuma regra muda (etapas, pagamento manual, responsável, origem, proposta, retornos, notas,
aprovar, encerrar, reabrir, duplicidade e o "Salvar andamento" explícito).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Largura | `LARGURA_DO_MODAL_DO_INTERESSADO` = 1100 (constante da tela, como a do modal da cobrança); `telaCheiaNoCelular` | Gustavo (pedido) |
| D2 | Colunas | duas a partir de 1000 px de corpo (pela janela, sem medir); abaixo, uma: Inscrição e depois Atendimento | Gustavo (pedido) |
| D3 | Link direto | rota `/treinador/interessados/:id` (`interessados/[id].tsx`) abre a lista com o modal; fechar volta a `/treinador/interessados` | Gustavo (pedido) |
| D4 | Cabeçalho | título = nome como veio; subtítulo "Inscrição em …"; selos e Encerrar/Reabrir/Aprovar no `acaoNoTopo` da `Folha` (no PC); no celular selos e botões descem para a 1ª linha do corpo (a faixa do topo não quebra linha). O rodapé sai | sessão (sem mexer em `ui/Folha`) |
| D5 | Barra de etapas e duplicidade | no topo do corpo (não na `faixa` da folha): o estado do Andamento mora no conteúdo | sessão |
| D6 | ⓘ | uma frase por ⓘ; onde há duas ideias (Respostas: a versão e o aceite; Histórico: só a equipe vê e fica guardado), o balão desenha a `ListaComIcones` pela prop nova e opcional `itens` do `ui/DicaDeTexto` (aditiva; a descrição acessível é a junção das frases). A 4.20 deixava o ⓘ fora da lista; o pedido de 14/12 manda usá-la | Gustavo (pedido) |
| D7 | "Página de inscrição" | só o evento `CRIADA` (o único gravado sem autor); outro evento sem autor segue "—" (membro removido) | sessão |
| D8 | Nota do WhatsApp | "Abrir o WhatsApp não envia nada…" fica num ⓘ colado ao botão (o botão está habilitado; `DicaDoBotao` é só para desabilitado) | sessão |
| D9 | Respostas | linhas pergunta → resposta por seção (`dominio/inscricoes.secoesDasRespostas`, com `avaliarRespostas` para as perguntas escondidas por condição); os campos fixos (sexo, objetivo, plano da página…) numa seção "O que a pessoa escreveu" no mesmo cartão; pergunta escondida pela condição segue "Não se aplica" | sessão |

## Passos
- [x] 1. Regras puras (`dominio/inscricoes.ts`): seções das respostas, autor e categoria do evento, selo de pagamento do cabeçalho; jest — commit: `2f55f09d`
- [x] 2. Modal (`FolhaDaInscricao` e peças), rota `[id]`, permissão do caminho — commit: `2f55f09d` e o ajuste seguinte
- [x] 3. e2e novos (`interessado-modal.spec.ts`) e specs antigas nos lugares novos; teste-guarda "sem faixa vazia" com o modal aberto (entrada "Interessados · Detalhe aberto") — commit: `2f55f09d` e o ajuste seguinte

## Verificações (15/12, sobre `85adda1f`, export com `--clear`, porta 8317)
- ✅ typecheck e eslint; ✅ jest `dominio/inscricoes`, `dominio/permissoes`, `treinador/interessados` (103).
- ✅ e2e em série: `interessado-modal`, `interessados-crm`, `-estabilidade`, `-composicao`, `-cobranca`, `inscricao`, `inscricao-perguntas`, `inscricao-planos`, `aprovar-aluno`, `ficha-rapida-fase3`, `composicao-rodape`, `tela-larga-interessados-financeiro-importacao`: 199 passaram, 6 pulados (capturas, só com `CAPTURAS_DIR`).
- ✅ teste-guarda "sem faixa vazia": as 3 entradas de Interessados (sobre `2f55f09d`) e "Interessados · Detalhe aberto" nas 5 resoluções, menu aberto e recolhido (sobre `8e1648b6`; o `85adda1f` só mexe no balão do ⓘ, fechado na medida), mais "toda rota tem entrada".

## Fora do escopo
- Mudar o mapa `PAGAMENTOS` (alimenta lista, Kanban e segmentados): o selo do cabeçalho é montado à parte.
- Mudar `ui/Folha` (o `ui/DicaDeTexto` ganhou só a prop opcional `itens`).

## O que ficou para trás
- Não conferido: celular nativo (só web), leitor de tela de verdade, temas escuro/areia por captura (só tokens do tema no código).
- O `inscricao-perguntas.spec.ts` passou a ler a nota da versão no ⓘ (mudança pedida, não asserção afrouxada).
