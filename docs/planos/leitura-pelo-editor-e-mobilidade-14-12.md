# Visualização = editor em modo leitura, e mobilidade na estrutura do treino

Situação: Concluído em código (treino #305, mobilidade #323, dieta no PR seguinte) · Onde: branch `front/leitura-e-mobilidade-14-12` · Atualizado: 15/12/2026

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
| D5 | Abas das seções da mobilidade | `AbasDasSecoes` com o `ChipDaSessao` (peça do treino, 2de57ed5) e o "+ Seção" tracejado como o "+ Sessão" | Coordenação (15/12) |
| D6 | Visualização de um plano sem nada | "Sem itens" (o texto de antes), nunca a seção em branco que o editor cria para começar | sessão (mantém a asserção antiga) |
| D7 | Item aberto | a grade de duas metades de 11/12 na largura medida do item; sem teto de 760 (a asserção do `tela-larga` em 3440 estava vencida desde 11/12 e quebrava na main) | sessão |
| D8 | "Resumo do plano" em três colunas | só a linha dos totais; o Resumo inteiro (com as pendências) fica no painel da direita | sessão |

## Passos
- [x] 1. Frente 1: treino em leitura pelo `EditorDeTreino` (plano do aluno e modelos de semana e de dia); sai a grade de cartões — commits e5145787 e b732700b (branch `front/leitura-do-treino-14-12`)
- [x] 2. Dieta em leitura pelo `EditorDeDieta` (aluno e modelos de dieta e de refeição); `DietaEmLeitura` apagado — branch `front/dieta-em-leitura-15-12`
- [x] 3. Frente 2: mobilidade na estrutura do treino (plano do aluno, modelo e visualização) — branch `front/leitura-e-mobilidade-14-12`
- [x] 4. e2e da área (446 verdes na bateria de 15/12; as falhas de tela larga de Equipe, Atualizações e Interessados são de outras telas), `sem-faixa-vazia` das rotas de treino e mobilidade e AGENTS.md
- [x] 5. Ajustes de 15/12 (pedido do Gustavo, leitura e edição da mobilidade) — branch `front/mobilidade-leitura-ajustes-15-12`:
  - Rolagem horizontal e margem perdida: não se repetem na main de 15/12 (1280, 1366, 1536, 1920, 2560 e 3440, larguras intermediárias, menu aberto e recolhido, barra de rolagem real, textos longos; o título no mesmo x do treino). Ficaram travados no guarda: `sem-faixa-vazia/sem-rolagem-horizontal.ts` (nada cortado na borda da área) e `sem-faixa-vazia/margens.ts` (margem padrão nas duas laterais), e o e2e das margens iguais às do treino (2 px).
  - Item aberto com a altura do conteúdo, em leitura e edição; a linha das colunas é `data-colunas-livres` (a sobra fica no fim da coluna).
  - Contagens uma vez só: seções e itens só no título "Seções"; o "Resumo do plano" e o painel da direita mostram o que ele não diz (vídeos e itens por seção).
  - Leitura: vazio em tom suave ("Sem prescrição", "Sem vídeo", "Sem observação") no lugar do "—".
  - O "…" e o "Excluir item" ficam no cabeçalho do item, como o "…" e o "Excluir exercício" do treino (o treino não tem rodapé de ações).
  - Asserções que mudaram com o pedido (não para passar): a regra 1 de `medirAteABase` (11/12, a área de trabalho até a base) conta a linha `data-colunas-livres` até a base dela, decisão A da Coordenação de 15/12, porque o item deixou de esticar; `editor-mobilidade` confere os selos "2 seções · 3 itens" no título "Seções" e não mais no Resumo do plano; `editor-vazio-ate-a-base` confere "Com vídeo" e "Itens por seção" no Resumo da direita, sem "Seções" e "Itens".

## Fora do escopo
- Push e PR liberados pelo Gustavo em 15/12 ("subir pra main e mergiar"), uma frente por PR.

## Specs da mobilidade antiga (Frente 2)
- Apagados (peça removida de propósito): índice "Nesta página" e índice grudado, faixa compacta de 1366, prévia ao vivo como 3ª coluna em 3440, larguras 260 | editor | 320, linhas 3|3|2, "Sobre o modelo" como item do índice, `mobilidade-largura-editor-01-12.spec.ts` inteiro (tabela 3|3|2).
- Cobertos pela spec nova `mobilidade-estrutura-do-treino.spec.ts`: adicionar item com foco no Nome, arrastar, excluir com Ctrl+Z/Ctrl+Y, criar/renomear/excluir seção pelas abas, nada aberto ao abrir.
- Reescritos na estrutura nova (mesma asserção de fundo): mover seção pelo ⋯, excluir seção (confirma com itens, vazia direto, Desfazer), vídeo inválido em vermelho com salvar travado (claro e escuro), Observação até 300 aparada, ⋯ do item no celular com Desfazer, Modelos com Desfazer, miniatura que não carrega, "Como o aluno vê" acompanhando a edição, modelo sem nome, validação (as seis regras, leva ao campo, publicar recusado), leitura (pacote, publicado, 404, sem TREINO_LER, vazio), colar, editor até a base, linhas recolhidas, `tela-larga` da mobilidade (lista | item | Resumo, vãos e borda).

## Do treino, sem equivalente na mobilidade
- Modo Simples · Avançado; metodologia (tipos, técnicas, combinações) e "Usar receita" de séries.
- Séries por item (tabela de blocos, carga, RIR, descanso, cardio); a mobilidade tem só nome, prescrição em texto, vídeo e observação.
- Grupos de exercícios (superset, circuito, pré e pós-exaustão) e semanas (abas de semana).
- Biblioteca: trocar exercício, alternativas de troca e "Adicionar à biblioteca" (o item da mobilidade é texto livre).
- Tipo e dia da sessão (descanso, acessórios), "Salvar como dia de treino", mover exercício para outra sessão.
- Resumo da semana por tipo de série e grupo muscular, e os pontos para revisar do descanso do cluster (a mobilidade conta seções, itens e vídeos e tem as pendências próprias).
- "Ver como o aluno" no topo do editor (a mobilidade usa a aba "Como o aluno vê" do painel e a prévia).

## O que ficou para trás
- Selo de visibilidade da `TelaDaVisualizacao` cortado na borda em 390 (treino, mobilidade e dieta): quebrar linha na barra do celular.
- 11 testes do editor em `dieta-tabela` e `dieta-editor-melhorias` falham na main: o nome acessível da linha do alimento mudou em d58d69147 (item sem kcal/macros) depois que c8e3fa733 ajustou essas specs; não são da leitura.
- O modelo de mobilidade tem histórico local de desfazer (um passo por mudança, até 50); o plano do aluno usa o do `usePlanoEditor`.
- `sem-faixa-vazia`: os motivos de `faixaAceitaEm` que citavam o índice e a prévia da mobilidade antiga precisam de nova medida quando o guard inteiro rodar.
