# Planos comerciais: lista em tabela e modal em duas colunas

Situação: Concluída em 15/12/2026 · Onde: branch `front/planos-comerciais-redesenho` · Atualizado: 15/12/2026

## Objetivo
Redesenhar Configurações › Financeiro › Planos comerciais (e a aba Planos do Financeiro, que é a mesma peça): a lista vira
tabela com o que importa para comparar planos e o modal Novo/Editar plano vira um formulário largo em seções, com a prévia
do cartão como o interessado vê no link de inscrição. Nenhuma regra muda (campos, validações, o que é salvo).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Equivalente mensal | Só exibição: valor ÷ meses da periodicidade (trimestral 3, semestral 6, anual 12), arredondado ao centavo; mensal e parcela única mostram "—". Regra pura em `dominio/planosComerciais.ts` | pedido do Gustavo (15/12) |
| D2 | Ordem da lista | Ativos antes dos arquivados; dentro deles, "Na inscrição" antes dos internos; em cada grupo, pelo equivalente mensal (o mensal e a parcela única pelo próprio valor), depois pelo nome | pedido; o lugar dos arquivados é desta sessão |
| D3 | "Apagado" do arquivado | Texto em `textoSuave` e o selo "Arquivado", sem opacidade (o texto continua a 4,5:1) | sessão, pela regra de cor do app |
| D4 | Arquivar | Sai do rodapé do modal para o ⋯ da linha (com o mesmo painel de confirmação) | pedido (rodapé só Cancelar e Criar/Salvar) |
| D5 | Prévia | A `EscolhaDoPlano` da página pública, inerte, com o plano em edição e o preço; plano interno = prévia apagada com "Não aparece na inscrição (plano interno)" | pedido |
| D6 | ⓘ com lista | `ui/DicaDeTexto` ganha `itens` (lista com ícones no balão); aditivo | sessão (Coordenação avisada) |
| D8 | Cabeçalho | Em Configurações o cabeçalho (título, ⓘ, "Mostrar arquivados", "Novo plano") é da própria aba; na aba Planos do Financeiro, uma barra com a contagem, o ⓘ e os mesmos controles. Sem planos, o "Novo plano" fica só no estado vazio (um por área) | sessão |
| D9 | Periodicidade | Lista suspensa (`EscolhaSuspensa`) ao lado do Valor: os cinco segmentos não cabem na mesma linha do valor no modal de 900 | sessão |
| D7 | "N ativos", "Desarquivar" e "Duplicar" | Não existem na API (sem contagem por plano, sem filtro de alunos por plano comercial, sem rota de desarquivar nem de duplicar): ficam fora até ok da Coordenação para backend | pedido ("só se já existir" / "pergunte antes") |

## Passos
- [x] 1. Regra pura (equivalente mensal, valor com período, ordem) com jest — `dominio/planosComerciais.test.ts`
- [x] 2. Lista em tabela com ⋯, cabeçalho com ⓘ, "Mostrar arquivados" e "Novo plano", estado vazio
- [x] 3. Modal em duas colunas com seções, ⓘ por campo, prévia ao vivo, "Alterações não salvas" e "Sair sem salvar?"
- [x] 4. e2e da lista e do modal (`e2e/planos-comerciais.spec.ts`); teste-guarda "sem faixa vazia" com 0, 8 e 30 planos e o modal aberto, nas cinco resoluções (o modal com `faixaAceita`: a prévia é do tamanho do cartão real e gruda no topo)

Evidência (15/12, branch `front/planos-comerciais-redesenho`, antes do PR): typecheck e eslint sem erro; jest 80 + 11 suítes verdes; e2e `planos-comerciais`, `planos-ativos`, `financeiro-formas-de-recebimento`, `financeiro-kiwify`, `financeiro-tela-larga`, `tela-larga-interessados-financeiro-importacao`, `financeiro`, `configuracoes`: 252 passaram (um caso da Visão geral em 390 falhou na rodada cheia e passou sozinho: intermitência de carga, área de outra sessão); `sem-faixa-vazia` das rotas de Planos e de Config · Planos comerciais verde.

## Fora do escopo
- "N ativos", "Desarquivar" e "Duplicar" (D7).

## O que ficou para trás
- "N ativos" entrou em 28/12 (coluna "Alunos ativos"; o equivalente mensal desceu para baixo do valor) e "Desarquivar" também; "Duplicar" ainda pede API (D7). Também em Pendências soltas do README.
- **Precisa do ok do Gustavo:** o guarda "sem faixa vazia" passa com o modal aberto só por uma `faixaAceita` nova (a coluna da prévia vai até o fim, mas por dentro tem só o cartão do plano, do tamanho do real, que gruda no topo; o guarda conta o vazio dentro de caixa alta). Sem a exceção, o modal reprova em 1920, 2560 e 3440. Alternativa se ele não aceitar: encher a coluna com conteúdo (por exemplo um resumo do plano) ou empilhar a prévia.
- Periodicidade virou lista suspensa (D9), para caber na linha do Valor.
- Não conferido: modal só de leitura de quem não tem `FINANCEIRO_ALTERAR` (o do plano arquivado tem e2e); celular nativo (a prévia usa `inert` só na web; no nativo vale o `pointerEvents="none"`) e leitor de tela real.
