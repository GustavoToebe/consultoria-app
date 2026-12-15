# Satisfação: passo a passo, prévia do aluno e painel de resultados (14/12)

Situação: Pronto, aguardando commit · Onde: branch `lote/satisfacao` (worktree `wt-satisfacao`, de `integra/fase3`) · Atualizado: 14/12/2026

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

## Passos
- [x] 1. Regras puras (`dominio/satisfacao.ts`) e jest — sem commit (jest verde)
- [x] 2. Tela: passo a passo, prévia, painel de resultados, faixa âmbar, diálogo com a prévia do pedido, barra de salvar — sem commit (tsc e lint verdes)
- [x] 3. E2e `satisfacao-passo-a-passo-14-12.spec.ts` (14), `satisfacao.spec.ts` ajustado (12), guarda "sem faixa vazia" com 3 casos novos (20 da Satisfação) — 46 passaram em 14/12, porta 8895; sem commit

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
