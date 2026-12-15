# Satisfação: passo a passo, prévia do aluno e painel de resultados (14/12)

Situação: Pronto, aguardando commit · Onde: branch `lote/satisfacao` (worktree `wt-satisfacao`, de `integra/fase3`); redesenho em `lote/satisfacao-3-passos` · Atualizado: 15/12/2026

## Objetivo
O pessoal não entende o que é a tela Satisfação nem como usar. Com a pesquisa ainda não configurada, a tela vira um passo a
passo no meio (áreas, ligar, pedir a primeira avaliação) com "Como funciona" e a prévia do que o aluno vê; configurada, vira
o painel de resultados com "Pedir avaliação" e "Configurar pesquisa" no topo. Nenhuma regra de negócio muda e não há
migration. Na API, o lote só acrescenta a rota read-only `GET /satisfacao/pedir/previa` (quantos recebem e quantos ficam de
fora), que usa a mesma regra de elegibilidade do envio (`POST /satisfacao/pedir`, `SatisfacaoPedidoService`): uma regra só,
compartilhada pelos dois.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Estado da tela | `nao-configurada` (desligada e sem nenhuma resposta em todo o período), `configurada-sem-respostas`, `com-respostas`, `desligada-com-respostas` (`dominio/satisfacao.estadoDaTelaDeSatisfacao`) | Gustavo (pedido) |
| 2 | "Tem respostas" | lido de `GET /satisfacao/painel` sem datas (todo o período), não do período escolhido: resposta antiga ou período curto não devolve ao passo a passo | Claude |
| 3 | O passo a passo fica aberto depois de salvar ligada | até o primeiro "Pedir avaliação" dar certo (ou a tela ser aberta de novo): sem isso o passo 3 sumiria ao salvar o passo 2 | Claude |
| 4 | Estado dos passos | 1 feito = áreas salvas; 2 feito = ligada salva; o primeiro não feito é o atual; 3 só habilita com 1 e 2 feitos e sem rascunho (`passosDaSatisfacao`) | Claude |
| 5 | Prévia | `aluno/satisfacao`: o visual do convite saiu para `ConviteDaSatisfacao` (o `CartaoSatisfacao` usa) e o `FormularioDaSatisfacao` em `useEmPrevia` avança sem validar e não envia; sem `AlunoProvider` nem API | Claude |
| 6 | Quantos recebem | números reais antes de enviar por `GET /satisfacao/pedir/previa` `{receberao, foraPorConviteRecente, foraSemApp}` (rota nova read-only da API, deste lote); "Enviar" desabilitado com 0; por onde vai, validade e o que o treinador vê em `ListaComIcones` | Gustavo (complemento de 14/12) |
| 7 | "Configurar pesquisa" | painel de apoio (ao lado na tela larga, em cima no celular), fechado por padrão; não fecha com alteração não salva | Claude |
| 8 | Barra de salvar | qualquer pendência, ligada ou desligada: "● Alterações não salvas" + "Salvar pesquisa" (principal); sem pendência "Tudo salvo" (mais o que falta se desligada ou nunca salva); sair com pendência: "Sair sem salvar?" com "Salvar e sair" | Gustavo (complemento de 14/12) |
| 9 | Passo 2 | "Ligar deixa a pesquisa pronta; ninguém recebe convite até você clicar em “Pedir avaliação”." Só o passo 3 envia | Gustavo (complemento de 14/12) |
| 10 | Áreas | as cinco são fixas; a tela diz isso e não sugere criar área | Gustavo (complemento de 14/12) |
| 11 | Textos do aluno | não mudam; a prévia mostra os textos como estão | Gustavo (complemento de 14/12) |
| 12 | Layout do passo a passo | celular: empilhado; área ≥ 900: "Como funciona" em cima, passos e prévia lado a lado; área ≥ 1800: "Como funciona" sobre os passos numa coluna, prévia ao lado (até 720). Três colunas deixavam "Como funciona" vazio embaixo em 3440×1440 | Claude (guarda "sem faixa vazia") |

## Redesenho de 15/12 (estado "não configurada"; substitui as decisões 8 e 12 nesse estado)
Pedido do Gustavo, sem mudar regra. Branch `lote/satisfacao-3-passos` (worktree `wt-satisfacao-trava`), WIP 3ffb6c26c.
| # | Decisão | Valor |
| --- | --- | --- |
| 13 | Layout | "Como funciona" e "Passo a passo" numa coluna, "Como o aluno vê" na outra (área ≥ 900; prévia = ¼ da área, 380 a 720); os três passos lado a lado, mesma altura, linha de progresso em cima, quando a coluna dos passos tem ≥ 1140 (1920 em diante com o menu aberto); abaixo, empilhados. Áreas do passo 1 em 2 colunas onde cabem (não em 390). `dominio/satisfacao.arranjoDoPassoAPasso`. Substitui a decisão 12 |
| 14 | Salvar no passo 2 | o interruptor, a explicação, "● Alterações não salvas" (âmbar) + "Salvar pesquisa" + "Descartar", ou "✓ Salvo" sem pendência (nunca salva: "Ainda não salva…" e o "Salvar pesquisa" para gravar o padrão), dentro do passo 2; a barra solta entre os passos (com "Tudo salvo" e "Tudo salvo. A pesquisa está desligada.") saiu. O painel "Configurar pesquisa" (configurada) continua com a barra da decisão 8. `textoDoSalvoNoPasso` |
| 15 | Passo 3 | "Pedir avaliação" desabilitado até a pesquisa estar ligada E salva (regra da decisão 4, sem mudança) |
| 16 | "Como funciona" | os seis itens com ícone (a frase "as respostas chegam com o nome" virou o 6º item), grade de colunas automáticas sem célula vazia (`ListaComIcones colunas="auto"`) |
| 17 | "Como o aluno vê" | cartão com a altura do conteúdo; selo pequeno "Prévia: nada é enviado" no topo; o "Avaliar" do convite fora do `ProvedorDaPrevia` (habilitado, sem opacidade, como no app do aluno) |
| 18 | Ajustes vistos no navegador (15/12) | passo 1 com peso 1,75 (com 1,5 a célula de 1920 tinha ~214 px e o interruptor descia para baixo do nome) e áreas em 2 colunas só com ≥ 456 px de conteúdo (`AREAS_EM_DUAS_COLUNAS_A_PARTIR_DE`, duas linhas de configuração inteiras); a moldura com o fundo do aluno em volta da avaliação saiu da prévia (terceiro cartão aninhado: a guarda "sem faixa vazia" acusou 104 px vazios à direita em 2560×1080 com o menu recolhido); **confirmado pelo Gustavo em 15/12: a avaliação na prévia fica sem moldura** |

Asserções do e2e `satisfacao-passo-a-passo-14-12.spec.ts` alteradas por esta decisão (nenhuma afrouxada):
- "Tudo salvo" depois de salvar ligada → `estado-da-pesquisa` do passo 2 com o texto "Salvo" e o ✓ (decisão 14).
- "Ainda não salva…", "Alterações não salvas", "Salvar pesquisa", o interruptor geral e os motivos do pedido passaram a ser procurados dentro do passo 2 e do passo 3 (antes, na página), e "Salvar pesquisa" é um só na página (decisão 14).
- O teste só de capturas "temas escuro e areia" (390 e 1280) saiu: as capturas dos três temas ficaram no describe novo do arranjo, nas seis larguras.
Casos novos: salva e desligada ("✓ Salvo", sem a linha solta, pedir só ligada e salva, área mudada trava e "Descartar" libera), "Como funciona" com ícone em todos e sem buraco, "Como o aluno vê" sem vazio e com "Avaliar" habilitado (390 e 1280), e o arranjo em 390, 1280, 1366, 1920, 2560 e 3440 (lado a lado com a mesma altura a partir de 1920, empilhados abaixo, áreas em 2 colunas, `conferirLayoutEstavel` e `conferirVaosEntreCartoes` de 24 px).

## Passos
- [x] 1. Regras puras (`dominio/satisfacao.ts`) e jest — sem commit (jest verde)
- [x] 2. Tela: passo a passo, prévia, painel de resultados, faixa âmbar, diálogo com a prévia do pedido, barra de salvar — sem commit (tsc e lint verdes)
- [x] 3. E2e `satisfacao-passo-a-passo-14-12.spec.ts` (14), `satisfacao.spec.ts` ajustado (12), guarda "sem faixa vazia" com 3 casos novos (20 da Satisfação) — 46 passaram em 14/12, porta 8895; sem commit
- [x] 4. Redesenho de 15/12 (decisões 13 a 18) verificado no navegador: 68 passaram (passo a passo, `satisfacao.spec.ts` e trava; 24 deles são o arranjo (6) e as capturas (18) em 390, 1280, 1366, 1920, 2560 e 3440 nos três temas) e a guarda da Satisfação 20/20 (1280 a 3440, menu aberto e recolhido, só tema claro), porta 8931, 15/12; sem commit

## Fora do escopo
- Ajuda (`ajuda/conteudo.ts`) não muda.

## O que ficou para trás
- A rota `GET /satisfacao/pedir/previa` é deste lote (teste em `SatisfacaoIntegrationTest`); a tela só foi exercida com a API simulada: conferir com a API real depois do merge.
- O painel "Configurar pesquisa" aberto não vai para o endereço (some ao voltar).
- 3440×1440 do passo a passo só conferido pela medida da guarda, sem captura olhada.

## Pendências/Decisões do Gustavo
- ~~(a) Trava "só os próprios alunos": prévia e envio contavam a consultoria inteira.~~ Resolvida pelo lote 5E
  ([satisfacao-respeita-a-trava-14-12.md](satisfacao-respeita-a-trava-14-12.md)): API em af71e736 (`/satisfacao/pedir` em
  `NEGADAS`, 403 nas duas) e app (botão desabilitado com o motivo, sem chamar a prévia; sem commit).
- ~~(b) `GET /satisfacao/respostas` e o painel não usavam `AlunosDoEscopo`.~~ Resolvida pelo lote 5E (af71e736: leitura e
  agregados só dos alunos do escopo).
- Aberta (decisão do Gustavo): `GET|PUT /satisfacao/configuracao` continua aberto ao perfil travado com `SATISFACAO_ALTERAR`
  (liga e desliga a pesquisa da consultoria inteira, sem expor dado de aluno).
- (c) Texto de anonimato do aluno: os textos não dizem com todas as letras que a resposta não é anônima (só "Suas respostas
  são vistas pela sua consultoria."). Decidido pelo Gustavo em 15/12: o formulário diz "Sua resposta chega à consultoria com o seu nome." (feito no lote `lote/satisfacao-com-nome`).
