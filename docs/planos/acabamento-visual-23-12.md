# Acabamento visual que ficou para trás

Situação: Em andamento (feito no código; falta a CI e publicar) · Onde: branch `acabamento-23-12` · Atualizado: 23/12/2026

## Objetivo
Conferir na tela, um por um, os itens de acabamento parados em "Pendências soltas" desde 30/11 (item 11 da auditoria de
planos de 22/12) e a coluna fixa que cortava o topo no fim da rolagem; corrigir só o que ainda aparece errado.

## O que a tela mostrou (web montada, antes de mexer)
| Item | Antes | Situação |
| --- | --- | --- |
| Salvar os Lembretes move a página | 390 px: desce 405 px; 1280 px: 446 px | corrigido |
| "Salvar como receita" cortado | 360 e 390 px (Avançado): o botão ia até 456 px num cartão que acaba em 374; de 768 em diante, inteiro | corrigido |
| Sim/Não e nota no escuro, sem resposta | fundo a ~1,07:1 e sem contorno: "Sim  Não" parecia texto solto | corrigido |
| Coluna fixa (`LateralDosMembros`, `MuralComLateral`) no fim da rolagem | topo em −36 px | corrigido, numa conta só |
| `ui/Cartao.descricao` sem teto | caixa de até 2305 px a 3440 | corrigido |
| `ui/LinhaDeConfiguracao` sem largura útil | Editor de treino a 3440: controle a ~2600 px do nome; em Aparência (três colunas) já estava certo | corrigido |
| `RodapeDeSalvar` com texto Grande ou Extra | a 1280 e 1920 os botões já ficam à direita, na mesma linha; só a 390 px descem, e iam para a esquerda | alinhado à direita |
| `ui/OpcaoCartao` com alturas diferentes | já certo (`flexGrow`, 11/12) | só marcado |
| Título e Início/Fim da Configuração do plano a 2560/3440 | já certo (640 e 312 px, `LARGURA_DO_BLOCO`, 22/12) | só marcado |
| Aviso "Desfazer" cobrindo a receita | já certo: a barra do editor não quebra mais em duas linhas (o "Desfazer" virou ícone); conferido com receita de nome longo em 390, 768, 1024, 1280 e 1920 px | só marcado |

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Contorno das escolhas sem resposta | sem resposta, `bordaCampo` (≥ 3:1) na trilha do segmento e em todas as notas; com resposta, só a escolhida fica com o contorno forte e o resto em `divisor`. Medidas iguais às de antes (o contorno entra no lugar de 1 px do recuo) | Claude, a confirmar |
| D2 | Coluna fixa | `ui/useAlturaDaColunaGrudada`: janela − 16 − recuo do fim da página (o do "↑" ou o do balão do assistente) | Claude |
| D3 | Lembretes | a causa era do `RodapeDeSalvar`, não da tela: a faixa reservada na rolagem (`scroll-padding-bottom`) valia também para os botões do próprio rodapé, e o navegador, ao focar o "Salvar" tocado, rolava a página para tirá-lo da faixa. A reserva agora só entra quando o foco vai para o formulário (decidida no `focusout`, porque o navegador rola antes do `focusin`). Vale para as oito telas que usam a peça | Claude |

## Passos
- [x] 1. Conferir cada item na tela e corrigir o que ainda estava errado — commit/run: —
- [x] 2. e2e `acabamento-23-12.spec.ts` (390 e 1280, claro e escuro) e o fim da rolagem no Mural do aluno — commit/run: —
- [x] 2b. `contratos.spec.ts` (1280 e 1920): o preparo contava com o salto da página para chegar ao fim; agora rola até o fim de propósito, asserções iguais — commit/run: —
- [ ] 3. e2e completa na CI (`ui/Escolha` aparece em cerca de 100 arquivos) — commit/run: —

## Fora do escopo
- Contorno da pílula da tag na linha selecionada e na Prévia (`ChipDeTag` precisa de opção de superfície): segue em "Pendências soltas".

## O que ficou para trás
- A conta antiga da altura (sem o recuo do fim da página) continua em `ui/PrincipalComApoio`, `ui/IndiceDosTermos` e
  `contratos/CartaoContratos`, e `auditoria/DetalheDoEvento` não desconta o balão do assistente. Não conferidos na tela.
- No celular, o aviso "Receita aplicada · Desfazer" fica sobre as primeiras séries até sumir (10 s) ou ser fechado, como todo aviso do app.
- Texto Extra a 390 px: em "Padrões do acompanhamento" o ícone de ajuda do cabeçalho sai pela direita da tela. Já era assim antes deste lote.
