# Detalhe do interessado em modal largo

Situação: Pronta (sem push)  · Onde: branch `front/interessado-modal-largo` · Atualizado: 14/12/2026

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
| D6 | ⓘ | cada ⓘ ficou com uma frase, menos o das Respostas, que guarda o texto de antes ("Versão N das perguntas. Não vão para o cadastro do aluno no aceite."); o `DicaDeTexto` só aceita texto e a 4.20 deixa o ⓘ fora da lista com ícones, então nenhum virou lista (estender o `DicaDeTexto` seria mudar `ui/`) | sessão |
| D7 | "Página de inscrição" | só o evento `CRIADA` (o único gravado sem autor); outro evento sem autor segue "—" (membro removido) | sessão |
| D8 | Nota do WhatsApp | "Abrir o WhatsApp não envia nada…" fica num ⓘ colado ao botão (o botão está habilitado; `DicaDoBotao` é só para desabilitado) | sessão |
| D9 | Respostas | linhas pergunta → resposta por seção (`dominio/inscricoes.secoesDasRespostas`, com `avaliarRespostas` para as perguntas escondidas por condição); os campos fixos (sexo, objetivo, plano da página…) numa seção "O que a pessoa escreveu" no mesmo cartão; pergunta escondida pela condição segue "Não se aplica" | sessão |

## Passos
- [x] 1. Regras puras (`dominio/inscricoes.ts`): seções das respostas, autor e categoria do evento, selo de pagamento do cabeçalho; jest — commit: `2f55f09d`
- [x] 2. Modal (`FolhaDaInscricao` e peças), rota `[id]`, permissão do caminho — commit: `2f55f09d` e o ajuste seguinte
- [x] 3. e2e novos (`interessado-modal.spec.ts`) e specs antigas nos lugares novos; teste-guarda "sem faixa vazia" com o modal aberto (entrada "Interessados · Detalhe aberto") — commit: `2f55f09d` e o ajuste seguinte

## Fora do escopo
- Mudar o mapa `PAGAMENTOS` (alimenta lista, Kanban e segmentados): o selo do cabeçalho é montado à parte.
- Mudar `ui/Folha` ou `ui/DicaDeTexto`.

## O que ficou para trás
- Não conferido: celular nativo (só web), leitor de tela de verdade, temas escuro/areia por captura (só tokens do tema no código).
- O `inscricao-perguntas.spec.ts` passou a ler a nota da versão no ⓘ (mudança pedida, não asserção afrouxada).
