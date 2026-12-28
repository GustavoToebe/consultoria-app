# Revisão da atualização em telas pequenas (11/12)

Situação: Em andamento · Onde: branch `front/revisao-atualizacao-telas-pequenas` (base `origin/main` fa54b3f3, sem commit) · Atualizado: 11/12/2026

## Objetivo
A revisão da atualização (Alunos › aluno › Atualização dd/mm) funciona em notebook com pouca altura e em janela estreita:
nada espremido nem cortado e nenhuma rolagem dentro de rolagem. Nenhuma regra, dado, API ou permissão muda.

## Pedido (Gustavo, 11/12, noite; resumo fiel)
1. "Prescrição no envio" vira aba da área principal: "Respostas | Evolução | Prescrição no envio", o mesmo componente do
   painel, na largura da área e sem rolagem própria. De 1600 px de largura, o botão "Ver ao lado" põe a prescrição numa
   coluna à direita das Respostas (lembrado neste aparelho); abaixo de 1600, só a aba.
2. "Abrir pasta" e "Próxima ›" saem da coluna da direita e vão para a linha do título ("Anterior" só se já existisse).
3. Coluna da direita só com "Feedback para o aluno": sem rolagem própria, altura do conteúdo; caixa que cresce (mínimo 5
   linhas) com o contador embaixo à direita; "Enviar feedback" e "Marcar como revisada" lado a lado, na mesma altura; o
   motivo do "Enviar" desabilitado na dica do botão; o texto explicativo do topo no ⓘ do cartão.
4. Abaixo de ~1100 px, uma coluna só (cabeçalho → abas e conteúdo → feedback); em 1366×650 nada cortado e nenhuma
   rolagem interna.
5. Fotos como hoje (dado sensível: nada novo exposto, nada em log).
6. Temas claro, escuro e areia; guarda "sem faixa vazia" verde nas cinco resoluções e, nesta tela, em 1024×768 e 1366×650.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Abas da revisão | `respostas`, `evolucao`, `prescricao` (`?aba=prescricao`); a da prescrição só com algum tipo do prescrito visível (`abasDoPrescrito`) e some com a prescrição ao lado; o endereço dela abre as Respostas nesse caso (`dominio/revisaoDaAtualizacao.abaDaRevisao`) | Gustavo (aba) / executor-front (regras de borda) |
| D2 | "Ver ao lado" | De 1600 px de **janela** e só com o feedback ao lado (`verAoLadoDisponivel`). Exceção registrada à 4.10 (medir a área): o pedido fixa a largura da tela; com o menu aberto, 1600 de janela dá ~1328 de área e ~444 por coluna | Gustavo (1600) / executor-front (janela) |
| D3 | Onde o "Ver ao lado" fica guardado | Preferência local do aparelho, a mesma lista dos painéis (`paineisRecolhidos`, chave `revisao:prescricao-ao-lado`, via `usePainelRecolhivel`): presente = ao lado. Não vai à API | executor-front (pedido: "como os outros painéis") |
| D4 | Ao lado | A aba some, as Respostas e a prescrição ficam lado a lado, da mesma altura (o último cartão da coluna mais curta estica: o da prescrição, ou a última seção das respostas por `LeituraDasRespostas esticarUltimo`), "Ver na aba" volta à aba já aberta. A Evolução continua sozinha | executor-front |
| D5 | Uma coluna | A regra de sempre (`arranjoPrincipalComApoio`, 952 de área com o feedback de 360): ~1224 px de janela com o menu aberto, ~1056 com ele recolhido ("~1100" do pedido) | executor-front |
| D6 | Coluna do feedback | Sem rolagem própria; gruda sob a barra ao rolar só se couber inteira na janela (`apoioGruda`, como a Dieta do aluno); mais alta, rola com a página | executor-front |
| D7 | Botões do feedback | Na mesma fila, sem quebrar: na coluna de 360 o "Marcar como revisada" quebra o rótulo em duas linhas e o "Enviar" acompanha a altura dele. O motivo dos dois botões desabilitados vai na dica (`ui/DicaDoBotao`, web com o menu lateral); no celular, escrito embaixo do botão (P5) | Gustavo (Enviar) / executor-front (Marcar, pela mesma regra) |
| D8 | ⓘ do cartão de feedback | Faixa própria (como `PrazoParaAssinar`), cartão sem `overflow: hidden` (não corta o balão nem a dica). Texto: o da revisão ("O aluno recebe seu feedback…") quando ela espera revisão; senão "O aluno vê o texto na tela de atualização." | executor-front |
| D9 | Navegação no cabeçalho | `Cabecalho acoes` com `setaNaTrilha` (a seta vai para a linha da trilha e as ações ficam na linha do título): "Abrir pasta" e "Próxima ›" (não havia "Anterior"). No fim da fila, o "Próxima ›" sai e o aviso "Nada mais para revisar" entra no topo do corpo | Gustavo / executor-front (fim da fila) |
| D10 | Painel da prescrição | `PrescritoDaAtualizacao` perdeu `rolagemPropria`; ganhou `curto` (celular: tipo da série abreviado, nada gruda), `acao` e `esticar`. No PC as abas e os atalhos grudam sob a barra do app ao rolar a página | executor-front |
| D12 | Guarda em 3440×1440 | A coluna do feedback, "sem esticar" (pedido), deixa uma faixa embaixo dela na tela de 1440 de altura: registrada em `faixaAceitaEm` (só 3440×1440, menu aberto e recolhido) com o motivo. **Conflito para o Gustavo decidir**: esticar o cartão (caixa de texto mais alta) ou manter a exceção | executor-front (pendente do Gustavo) |
| D11 | Busca da prescrição | Só ao abrir a aba (ou com ela ao lado): as Respostas não esperam nem buscam o prescrito | consequência de D1 |

## Passos
- [x] 1. Regra pura e teste (`dominio/revisaoDaAtualizacao.ts` e `.test.ts`) — jest verde
- [x] 2. Tela (`app/treinador/atualizacoes/[id].tsx`) e painel (`treinador/revisao/PrescritoDaAtualizacao.tsx`)
- [x] 3. e2e (`e2e/revisao-da-atualizacao.spec.ts`) e guarda (`e2e/sem-faixa-vazia*`, resoluções extras por rota)
- [x] 4. Evidência registrada abaixo

## Evidência
Estado local sem commit sobre `origin/main` fa54b3f3 (11/12/2026). Vale enquanto a tela, o `PrescritoDaAtualizacao`, a
`LeituraDasRespostas` e o guarda não mudarem. e2e com `expo export --clear`, porta 8861, 2 workers, API simulada e dados fictícios.
- `npm run typecheck`: sem erro. `npm run lint`: 0 erros (10 avisos antigos em arquivos não tocados).
- `npm test`: 777 suítes, 18.475 testes verdes.
- `e2e/revisao-da-atualizacao.spec.ts`: 60 verdes (390, 1024×768, 1099×800, 1280, 1366×650, 1599/1600, 1920, 3440; claro e escuro).
- `e2e/sem-faixa-vazia.spec.ts -g "Revisão|toda rota|toda exceção"`: 28 verdes (Respostas, Evolução e Prescrição no envio nas
  cinco resoluções + 1024×768 + 1366×650; Prescrição ao lado nas cinco), **com a exceção nova de D12 em 3440×1440**.
- `pontos-de-atencao`, `para-revisar-plano-anterior`, `leitura-da-atualizacao`, `ajuda-do-cabecalho`: 139 verdes.
- Não visto: tema areia e contraste alto (só tokens do tema; nenhuma cor nova), aparelho nativo, capturas (dispensadas).

## Fora do escopo
- "‹ Anterior": não existia navegação para a anterior; não foi criada.
- Capturas de tela: dispensadas no pedido.

## O que ficou para trás
- ~~D12: esticar o cartão do feedback em 3440×1440 ou manter a exceção do guarda.~~ Decidida em 24/12: esticar (seção abaixo).
- Abas do painel da prescrição em 1280 com o menu aberto: passam 3 px da largura e rolam com a seta ‹ › da `FaixaRolavel`
  (o vão entre as abas é da peça `ui/Abas`; mudar é design system).

## Feedback até a base na janela alta (24/12, decisão do Gustavo; substitui o "altura do conteúdo" do item 3 e a D12)
Branch `vaos-tela-larga` (base `origin/main` afbe8a69f), sem commit no momento do registro.
- Só em janela de 1150 px de altura ou mais (`dominio/revisaoDaAtualizacao.alturaMinimaDoFeedback`, a mesma medida das listas do Início); nas mais baixas, a altura do conteúdo, como antes.
- O cartão vai até a base da janela ou até o fim da coluna principal, o que vier antes; a sobra vira caixa de texto, com o contador e os botões na base. Sem rolagem própria; continua grudando ao rolar. O feedback já enviado e o aviso de sem permissão também esticam.
- Exceção `FEEDBACK_EM_3440` retirada do guarda: as quatro entradas da revisão verdes em todas as resoluções, menu aberto e recolhido.
- `revisao-da-atualizacao.spec.ts` e `revisao-respostas-em-cartoes.spec.ts` verdes, menos o caso novo "janela alta", que falhou por esperar a base da janela quando o conteúdo acaba antes. O teste foi corrigido e **ainda não rodou** (fila de testes sem vaga): conferir na CI.
- Capturas vistas: 3440 e 2560 claro, 1920 escuro, 3440 escuro com a prescrição ao lado. O estado "revisada" esticado não foi visto.
