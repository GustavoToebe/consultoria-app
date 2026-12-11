# Selos de contagem na sessão e no resumo (11/12)

Situação: Em andamento · Onde: branch front/selos-de-contagem (base origin/main adc7277a, sem commit) · Atualizado: 11/12/2026

## Objetivo
As contagens em texto corrido dos editores ("6 exercícios · 25 séries · 9 de trabalho") viram os mesmos selos coloridos do
cabeçalho "Sessões" (7 sessões · 25 exercícios · 104 séries). Só visual: números e regras de contagem não mudam. No mesmo
print, o exercício sem grupo muscular em "Séries de trabalho por grupo" deixa de ser "—" e vira "Sem grupo", suave e por último.

## Pedido (literal do Gustavo, 11/12, fim da tarde)
1. "Resumo da sessão": a linha "6 exercícios · 25 séries · 9 de trabalho" vira selos iguais aos do cabeçalho de Sessões:
   mesmo componente, ícone, tamanho e cores (exercícios e séries com as mesmas cores de lá). "9 de trabalho" ganha um selo
   com a cor do tipo Working set (o mesmo token usado no card "Working set" do resumo e nos selos de série), com a dica
   "Séries de trabalho (Working set)".
2. Cabeçalho da sessão ("Segunda - Costas · Sem dia fixo · Treino · 6 exercícios · 25 séries · 9 de trabalho"): as
   contagens viram os mesmos selos. "Sem dia fixo · Treino" continua como texto.
3. Procure as outras linhas de contagem em texto corrido nos editores (treino, dieta, mobilidade, modelos do Planejamento,
   folha da Pasta) e aplique o mesmo componente onde for o mesmo tipo de informação. Liste no relatório onde aplicou.
4. Em "Séries de trabalho por grupo", o exercício sem grupo muscular (ex.: "Fora da biblioteca") aparece como "—". Mostre
   "Sem grupo", em tom suave, sempre por último na lista.
5. Temas claro, escuro e areia; tokens do tema (nada de cor fixa); regra "sem faixa vazia" com o teste-guarda verde em
   1280, 1366, 1920, 2560 e 3440.

Testes: jest do selo de contagem (com o "de trabalho"); e2e conferindo os selos no Resumo e no cabeçalho da sessão com os
números certos e "Sem grupo" no fim; teste-guarda nas 5 resoluções; specs que liam o texto corrido passam a conferir os
selos com os mesmos números. Sem capturas.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Peça | `treinador/plano/SeloContagem` (a das Sessões), com `dica` opcional e `LinhaDeContagens` (grupo com nome) | executor-front, pelo pedido ("mesmo componente") |
| D2 | Cor do "de trabalho" | `COR_DO_WORKING_SET` (`dominio/corDaSerie`, = `corDoTipoDeSerie('WORKING')`), a mesma chave do ladrilho WS e do selo da série | pedido |
| D3 | Ícone do "de trabalho" | `Target` (lucide); exercícios `Dumbbell`/ciano e séries `Layers`/violeta, como nas Sessões | executor-front |
| D4 | Dica | `title` no nó (web, como o selo da série no Prescrito) e o texto "N de trabalho, Séries de trabalho (Working set)" para o leitor; o selo sai da leitura | executor-front |
| D5 | Cabeçalho da sessão | `ui/CabecalhoDeGrupo` ganha o espaço opcional `contagens` depois do resumo; sem ele, igual a antes | executor-front |
| D6 | "Sem grupo" | `SEM_GRUPO = 'Sem grupo'` exportado de `dominio/inspetorDoTreino` (antes "—"); a ordenação já o punha por último; na tela, barra em `bordaCampo` e número em `textoSuave` (os nomes de grupo já são suaves) | pedido + executor-front |
| D7 | Item 3 | Aplicado no Resumo da mobilidade ("3 seções · 10 itens"); não aplicado nas linhas de item (refeição recolhida, exercício), no cartão da lista do Planejamento, na Folha da Pasta (contagem de aba) nem na visualização (arquivo de outra frente) | executor-front |

## Passos
- [x] 1. Selo "de trabalho" e `contagensDaSessao` — `SeloContagem.tsx`, `ContadoresDoTreino.tsx`, jest `SeloContagem.test.tsx`
- [x] 2. Resumo da sessão e cabeçalho da sessão em selos — `ResumoDaSessao.tsx`, `CartaoSessao.tsx`, `ui/CabecalhoDeGrupo.tsx`
- [x] 3. Resumo da mobilidade em selos — `ResumoDaMobilidade.tsx`, `SecoesDeMobilidade.tsx`
- [x] 4. "Sem grupo" — `dominio/inspetorDoTreino.ts` + jest
- [x] 5. e2e dos tocados — ver "Evidência"
- [ ] 6. Teste-guarda sem-faixa-vazia (5 resoluções) e conferência visual em claro/escuro/areia — pendente

## Evidência
Estado local sem commit, base adc7277a, 11/12/2026. Vale enquanto `SeloContagem`, `ResumoDaSessao`, `CartaoSessao`, `CabecalhoDeGrupo` e `inspetorDoTreino` não mudarem.
- tsc limpo; eslint limpo nos arquivos tocados (src e e2e).
- jest: treinador/treino, mobilidade, plano, dieta, dominio e ui = 583 suítes, 10270 testes; a única falha (`SecoesDeMobilidade.test.tsx`, lia "2 seções · 3 itens") foi convertida para os selos com os mesmos números e passa.
- e2e (porta 8641, export com `--clear`): `selos-de-contagem` (390, 1280, 1920), `editor-clareza`, `editor-de-treino-reorganizado`, `editor-modo-simples`, `editor-mobilidade` = 139 ok, 8 pulados, 3 falhas de carga (tela não abriu / JSON vazio) que passaram ao rodar de novo sozinhas (4 ok).
- Pendente: teste-guarda sem-faixa-vazia nas rotas Plano · Treino, Plano · Treino · painéis recolhidos, Plano · Mobilidade, Modelo · Semana de treino, Modelo · Dia de treino e Modelo · Mobilidade; conferência visual nos três temas.

## Fora do escopo
- `TreinoEmLeitura.tsx:80` (visualização do treino, usa `linhaDaSessao`): ficou em texto; frente da visualização aplica.
- Folha da Pasta (`CartaoPastas.tsx:251/350`): a contagem é o número da aba (outro tipo de informação, outra peça).
- `treinador/planejamento/modelos.ts` `metadadosDoModelo` (cartão da lista do Planejamento): a `LinhaDaLista` só aceita texto.
- `CartaoRefeicao.tsx:306` ("3 itens · 2 opções" da refeição recolhida) e a linha do exercício: resumo do item numa lista, não total do bloco.

## O que ficou para trás
- (nada além do "Fora do escopo")
