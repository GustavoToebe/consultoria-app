# Ficha: folha de Registrar e Editar lesão

Situação: Revisão de 15/12 entregue (branch `front/modal-lesao`, commits `ad058765` e `ec203962`) · Atualizado: 15/12/2026

## Objetivo
A folha de lesão fica mais rápida de preencher (atalhos de região e de lado, "Hoje" no início) e mais clara (o que é
obrigatório, o que cada campo guarda e quem vê a observação), sem mudar a API: continua gravando o mesmo texto de região.

## Revisão de 15/12 (pedido do Gustavo: organizar o modal e deixar clara a privacidade; nenhuma regra de campo muda)
Vale sobre as decisões 4, 5, 6 e 7 e sobre a revisão de 26/11 onde divergirem.
- Privacidade no topo: selo neutro com cadeado (`Selo pilula Icone={Lock}`) "Dado de saúde · só quem tem acesso a dados sensíveis vê · o aluno não vê". Vale para a lesão INTEIRA (conferido: as quatro rotas de `LesaoController` exigem `ALUNO_SENSIVEL_LER`; o aluno não tem rota nem tela; a exportação só leva `lesoes` com a mesma permissão), então a linha de cadeado dos "Cuidados no treino" saiu.
- Ordem: selo, região (e "Qual região?"/lado), Situação, Início e Fim lado a lado (empilhados abaixo de ~480 px de folha), "O que é", "Cuidados no treino". Os dois textos com o contador (`ContadorDeCaracteres`, 500 cada).
- Região: a grade da folha (`GradeDaLesao`, local por andar pelas setas) com todas as opções na altura da linha mais alta e borda âmbar suave enquanto não há região. Sem ícone por região: o app usa lucide, que não tem ícone de articulação (Bone, Hand e Footprints confundiriam); só texto.
- "Usar hoje" dentro do campo de data, antes do calendário (prop nova `acaoExtra` do `ui/Campos.CampoData`; o `ui/Campo` passou a reservar a largura medida da ação, não 44 fixos).
- Fim: só se edita com "Recuperada" e, ao marcar, o foco vai a ele. **Mudança da decisão 5 (pedido de 15/12, "não apague dado"):** um fim gravado aparece sempre (apagado fora de "Recuperada") e o envio o mantém; sair de "Recuperada" volta o Fim ao gravado (vazio na lesão nova), então só o digitado ou sugerido some. Antes, sair de "Recuperada" mandava `dataFim: null`.
- Salvar apagado: o motivo vai na dica do botão (`ui/DicaDoBotao`, na web a partir de 768 px), que ganhou `acima` (no rodapé da folha a dica abria embaixo e era cortada); abaixo de 768 px a peça continua escrevendo o motivo sob o botão (comportamento da peça) e a borda âmbar marca a região.
- Folha em tela cheia no celular (`telaCheiaNoCelular`). O mesmo modal edita ("Editar lesão").
- Evidência (15/12): typecheck, lint, jest de `folhaDeLesao` e de `ui/` verdes; e2e `ficha-folha-de-lesao` (19 casos, 390 e 1280), `ficha-lesoes-tabela`, `datas-validas` e `editor-cabecalho-unico` verdes.
- Ficou sem conferir: contraste da borda âmbar e da pílula "Usar hoje" no escuro e na areia (nada mede 3:1); texto EXTRA em 1280 com "Usar hoje"; celular nativo. Armadilha conhecida: uma lesão voltada a "Ativa" mostra o período com o fim antigo no histórico, e para tirar um fim gravado é preciso salvar em "Recuperada" com o Fim vazio.

## Revisão de 26/11 (T-309 de [ajustes-de-26-11.md](ajustes-de-26-11.md); a confirmar com o Gustavo: grade 3×3 e o texto de "Outra")
Substitui as decisões 1, 2, 6 e o texto da 7 abaixo; as demais valem.
- Região: grade 3×3 com as 8 regiões e "Outra" (no lugar dos chips); o lado também em grade. "Outra" abre "Qual região?" e o texto vira "Antebraço (lado direito)" (`SUFIXO_DO_LADO`, sem flexionar; limite do campo `LIMITE_DA_OUTRA`, para o sufixo caber nos 80 da API). Região da grade mantém "Ombro direito" e "Ombro (ambos os lados)".
- Cervical e Lombar não têm lado (`temLado`): a escolha não aparece e o texto nunca leva lado.
- Abrir e salvar sem mexer grava o mesmo texto (`lerRegiao`): o que a grade não reproduz (ex.: "Lombar direita" de antes) abre em "Outra".
- Datas Início e Fim em duas colunas, cada uma com "Usar hoje" (no lugar do "Hoje" entre os campos); o Fim fica desabilitado com a dica fora de "Recuperada" e sair de "Recuperada" limpa o Fim.
- Motivo do Salvar sem região: "Escolha a região do corpo" (era "Informe a região do corpo").

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | (Chips substituídos pela grade em 26/11.) Região continua texto livre (até 80, `LesaoRequest.regiao`); chips de região (Ombro, Cotovelo, Punho, Cervical, Lombar, Quadril, Joelho, Tornozelo) e lado (Direito, Esquerdo, Ambos) só preenchem o campo | `dominio/folhaDeLesao.comporRegiao`/`lerRegiao`; lado sem região não preenche; região sem lado é só a região; trocar de chip recompõe com o mesmo lado | Gustavo (pedido de 24/11) |
| 2 | (Cervical e Lombar sem lado em 26/11; "Outra" leva "(lado direito)".) Concordância: "Lombar direita", "Cervical esquerda"; "Ambos" vira "Ombro (ambos os lados)" | Texto escolhido pelo agente; jest pina as 24 combinações | Agente (noite de 24/11) |
| 3 | Rótulos: "Região do corpo (obrigatório)", "O que é (opcional)", "Cuidados no treino (opcional)" | "(obrigatório)" espelha o "(opcional)"; o "*" do app só existe no endereço, com legenda | Agente |
| 4 | Quem vê a observação ("Cuidados no treino") | Só a equipe com `ALUNO_SENSIVEL_LER`: histórico da ficha (Dados) e exportação do aluno; não aparece para o aluno, no Resumo (só a contagem) nem no editor de treino. Texto de apoio no campo diz isso | Agente (conferido no código) |
| 5 | Fim só com a situação "Recuperada"; fora dela o corpo leva `dataFim: null` (o PUT substitui o registro inteiro) | `analisarLesao` | Gustavo |
| 6 | "Hoje" (Brasília, `hojeEmBrasilia`) ao lado do Início, entre os dois campos de data | Início e Fim com o mesmo tamanho lado a lado; empilhados, o Início fica mais estreito (o botão fica na linha dele) | Agente |
| 7 | Salvar apagado diz o que falta pelo `motivo` do `Botao` (P5): "Escolha a região do corpo" (26/11; antes "Informe a região do corpo"), "Corrija a data de início", "Corrija a data de fim"; fim antes do início = erro no campo Fim ("O fim vem antes do início.", a mesma frase da Copiar pasta) | | Gustavo + agente |
| 8 | "Sair sem salvar?" pelo `useFecharComAviso` (o da Agenda e da Comunidade); só com alteração (Fim escondido não conta) | `lesaoAlterada` | Gustavo |
| 9 | A folha mora em `treinador/FolhaLesao.tsx` (saiu do `CartaoLesoes.tsx`, que é da tabela) | | Agente |

## Passos
- [x] 1. Regra pura `dominio/folhaDeLesao.ts` + jest (24 combinações, limite de 80, fim, corpo, alterado) — commit/run: — (jest verde em 24/11)
- [x] 2. `treinador/FolhaLesao.tsx` com chips, lado, textos, "Hoje", Fim condicional, motivo do Salvar e "Sair sem salvar?" — commit/run: —
- [x] 3. E2e `e2e/ficha-folha-de-lesao.spec.ts` (390 e 1280) e ajuste de `e2e/datas-validas.spec.ts` (o Fim agora pede Recuperada) — commit/run: —
- [x] 4. Capturas em `capturas/24-11/item-6-folha-lesao/` (390 e 1280; escuro, claro, Areia; texto grande) — fora do git

## Fora do escopo
- Colunas "Região", "O que é", "Período", "Situação" e o rótulo "Cuidados no treino" da tabela do Histórico (agente da tabela).
- API: nenhuma mudança.

## O que ficou para trás
- Situação (3 opções) quebra em duas linhas com texto grande no celular: é a `Escolha` compartilhada, não foi mexida.
- Aparelho com fuso atrás de Brasília perto da meia-noite: "Hoje" (Brasília) pode passar do limite do `CampoData` (que usa o dia do aparelho, `hojeIso`) e o campo mostra a faixa. Não tocado: é da peça `CampoData`.
- ~~Cervical e Lombar aceitam o lado "Direito/Esquerdo"~~ · em 26/11 não oferecem lado (a coluna não tem lateralidade); o app só deixa de perguntar, não interpreta saúde.
