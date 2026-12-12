# Troca entre os planos sem piscar e Configuração do plano recolhida (11/12)

Situação: Pronto para revisão · Onde: branch `front/troca-de-planos-sem-piscar` (base: main + PR #247) · Atualizado: 11/12/2026

## Objetivo
Trocar entre Treino, Dieta e Mobilidade da mesma pasta (seletor do cabeçalho dos editores do aluno) sem a tela piscar e
mais rápido: o cabeçalho e o seletor ficam, só o conteúdo troca; a segunda troca abre do cache, sem esqueleto. E a
"Configuração do plano" nasce sempre recolhida em todos os editores (aluno e modelos), abrindo sozinha só quando há o que
corrigir nela.

## Pedido (literal, resumido)
- Frente 2: cabeçalho (trilha, seletor, ações) que não desmonta entre os 3 editores; seletor de larguras fixas com ponto de
  estado (âmbar rascunho, verde publicado, apagado não criado) e o texto na dica; indicador que desliza respeitando
  "Reduzir animações"; com o plano no cache, mostra na hora e revalida em segundo plano; sem cache, esqueleto só depois de
  ~200 ms e no formato do editor de destino; avatar ao lado do título só com presença de outra pessoa (senão some);
  pré-carregar os outros planos da pasta (e no hover/foco da opção); dados comuns (aluno, pasta, bibliotecas, padrão do
  editor) em cache da sessão; salvar atualiza o cache e os selos (seletor e Folha da pasta); revalidação nunca passa por
  cima de edição não salva; cache só em memória; sair da conta apaga; a pergunta de alteração não salva continua.
- Frente 3: "Configuração do plano" sempre recolhida ao abrir e ao trocar (inclusive pelo seletor), sem lembrar o estado;
  resumo à vista recolhida; abre sozinha só pela pendência de um campo dela (expande e foca) ou no plano recém-criado com
  campo obrigatório dela vazio.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Moldura que não desmonta | O layout do treinador põe a `MolduraDoEditor` (rolagem, `Cabecalho`, seletor, cartão da atualização) em volta do `<Slot />` quando a rota é um `…/[id]/editar` de treino, dieta ou mobilidade (`MolduraDosEditores`); entre os três ela fica montada e só a rota de dentro troca. O editor publica título, trilha, plano e ações num quadro externo (`useSyncExternalStore`). As rotas não mudaram de lugar. Tentado antes: um grupo `(editor-do-aluno)` com layout próprio, descartado porque o Expo Router 57 reescrevia o endereço do treino para `/treinador/dietas/<id>/editar?id=…` (recarregar abria a dieta). | executor-front, com o advisor |
| 2 | Camada de dados | Sem biblioteca nova: `ui/cacheDaSessao.ts` (Map em memória, pedidos iguais em voo viram um, validade 60 s para dados comuns e 15 s para o plano) por cima do `useCarregar`. Nada em localStorage/sessionStorage/IndexedDB. Sair da conta (`aoSair`) e trocar de conta apagam. | executor-front |
| 3 | Regra de conflito | A que já existia: com edição local a revalidação não entra (`revalidacaoEntra`); salvar sobre versão mais nova cai no 409 `CONFLITO_EDICAO` ("Este plano foi alterado em outra aba" → "Recarregar"). Sem regra nova. | existente |
| 4 | Folha da pasta | Não foi tocada (outra frente). Ela segue lendo as listas da rede a cada abertura; o salvar do editor troca o resumo nas listas guardadas e a lista nova derruba o detalhe guardado com versão velha (`conferirComALista`). | executor-front |
| 5 | Avatar ao lado do título | Removido nos três editores: o app e a API não têm presença de outra pessoa editando. Mostrar o avatar de quem está presente exige contrato novo na API (devolvido ao coordenador). | Gustavo (regra), executor-front (remoção) |
| 6 | Chunks | Não se aplica: a web sai num pacote só (`output: "single"`, sem rotas assíncronas). | executor-front |
| 7 | Configuração recolhida | Regra pura `configuracaoComecaAberta` (`dominio/cabecalhoDoEditor.ts`): abre só pela pendência ou, no plano do aluno, com o Título (obrigatório) vazio. O modelo não tem campo obrigatório nela. O treino deixou de abrir sozinho quando não tinha sessões. | Gustavo (pedido), executor-front |
| 8 | Estado lembrado da Configuração | Nada a remover: ela usa o estado local do `Cartao`; a preferência `paineisRecolhidos` só guarda outros painéis, que continuam lembrados. | executor-front (conferido por busca) |
| 9 | Selo do seletor no e2e | O texto do selo saiu da opção (pedido: ponto + dica). O `seletor-de-planos-da-pasta.spec.ts` passa a conferir o ponto (`ponto-*`) e a dica (`title`); o nome acessível com o estado continua igual. | executor-front |
| 10 | Teste jest da Configuração do treino | `ConfiguracaoDoTreino.test.tsx` passa a conferir o repasse (`aberta`, `focar`); a decisão de abrir mudou de lugar e de regra a pedido (o Simples sem Título agora abre, como os outros modos) e é testada em `cabecalhoDoEditor.test.ts`. | pedido de 11/12 |
| 11 | Aviso do cache aos desenhos | O cache avisa quem lê numa tarefa à parte (`setTimeout 0`), não numa microtarefa: avisar antes forçava um desenho no meio do "Salvar e trocar" e, pela causa provável, a guarda de saída desfazia a troca (falha intermitente no `seletor-de-planos-da-pasta`; depois da troca passou nas duas baterias seguintes). Enquanto o destino carrega, as ações do editor anterior ficam invisíveis e inertes (guardam o lugar sem mostrar "Publicar treino" na dieta). | executor-front |
| 12 | e2e e jest que já existiam | Nenhuma asserção mudou para passar. `liberacao-de-plano.spec.ts` ganhou as respostas falsas do pré-carregamento do treino da pasta (plano e exercícios; antes caíam em `naoTratadas`); `ModoDoEditor.test.tsx` e `CartaoPlanos.modo.test.tsx` limpam o cache da sessão entre os casos (cada caso é uma sessão nova). | executor-front |

## Medições (API simulada com 150 ms de latência, 1280 px, clique → editor usável)
Medido por um spec descartável (fora do repositório) sobre o export da web, mesma pasta com os três planos, duas voltas
Treino → Dieta → Mobilidade → Treino. "Pedidos" são os feitos do clique até 1,5 s depois de usável.

| Troca | Antes, 1ª volta | Antes, 2ª volta | Depois, 1ª volta | Depois, 2ª volta |
| --- | --- | --- | --- | --- |
| Treino → Dieta | 559 ms · 14 pedidos (10 repetidos) · esqueleto | 511 ms · 14 (14) · esqueleto | 398–412 ms · 2 (2) · sem esqueleto | 299–344 ms · 2 (2) · sem esqueleto |
| Dieta → Mobilidade | 425 ms · 10 (9) · esqueleto | 412 ms · 11 (11) · esqueleto | 161–181 ms · 2 (2) · sem esqueleto | 123–168 ms · 3 (3) · sem esqueleto |
| Mobilidade → Treino | 482 ms · 13 (13) · esqueleto | 471 ms · 13 (13) · esqueleto | 224–265 ms · 2 (2) · sem esqueleto | 271–294 ms · 2 (2) · sem esqueleto |

- Antes, a cada troca repetiam: o plano, as bibliotecas (`/exercicios`, `/alimentos`, `/ergogenicos`), `/consultoria`, a
  foto do aluno, as três listas da pasta, `/atualizacao(es)` e `/alunos/{id}` duas vezes.
- Depois, sobram só `/painel` e `/inscricoes` (e às vezes `/eu`), que o layout do treinador relê a cada rota de propósito
  (fora do escopo). Os planos da pasta vêm da pré-carga feita depois que o editor fica pronto; o tempo que sobra é o
  desenho do editor de destino (a dieta é o mais pesado).
- Faixas "depois" = as duas medições (`medir-depois-1` e `-2`); "antes" = a medição de referência sobre a base.

## Passos
- [x] 1. Cache da sessão, cache dos planos e teste jest — commit: —
- [x] 2. Moldura em volta do `<Slot />`, topo publicado, esqueleto no formato do destino — commit: —
- [x] 3. Seletor com ponto, larguras fixas, indicador deslizante e pré-carga — commit: —
- [x] 4. Configuração do plano recolhida nos editores do aluno e nos modelos — commit: —
- [x] 5. e2e novos e atualizados verdes; medição depois — commit: —

## Fora do escopo
- `/painel`, `/inscricoes` e `/eu`, que o layout do treinador relê a cada troca de rota de propósito (contagens).
- Presença de outra pessoa editando (precisa de contrato na API).

## O que ficou para trás
- Presença de outra pessoa no editor (avatar dela ao lado do título): precisa de contrato novo na API. Próximo: coordenador/Gustavo.
- WCAG 1.4.1 (uso da cor): rascunho (âmbar) e publicado (verde) são pontos cheios que só diferem pela cor; o estado está
  no nome acessível e na dica, mas não à vista sem a cor. Sugestão para o design system: forma diferente para o rascunho
  (meio cheio ou vazado). Próximo: Gustavo decide.
- O indicador do seletor anima `left`/`width` (180 ms) em vez de `transform`; troca por `translateX`/`scaleX` se pesar.
- Testes lentos só na máquina carregada (11/12): `permissoes-da-equipe-01-12` com 2 workers, `VisualizadorPdf.test.tsx` (5 s, fora desta frente) e 1 caso da guarda `sem-faixa-vazia`. Gustavo (11/12): fica como pendência; a CI decide, e se falharem lá corrige-se a causa, sem mudar asserção. Registrado em "Pendências soltas" do índice.

## Evidências (11/12, estado local sem commit, base main + PR #247)
- e2e (export da web com `--clear`, API simulada, 2 workers), no export final:
  - `troca-de-planos-sem-piscar` e `configuracao-do-plano-recolhida` (novos), `seletor-de-planos-da-pasta`,
    `liberacao-de-plano`, `editor-modo-simples`, `dieta-editor-melhorias`, `editor-mobilidade`, `colar-dieta-de-texto`,
    `colar-mobilidade-de-texto`, `editor-configuracao-do-plano`, `dieta-por-dia`: 208 passaram, 14 pulados.
  - Specs que abrem um editor com pasta (pré-carga nova): `ajuda-do-cabecalho`, `editor-clareza`, `editor-treino-barras`,
    `editor-treino-paineis`, `ficha-em-abas`, `filtros-laterais-cartoes`, `importacao-assistida`, `pasta-e-atualizacao`,
    `planejamento-novo-modelo`, `revisao-da-atualizacao`, `usar-receita-folha`: 403 passaram, 4 pulados.
  - Guarda `sem-faixa-vazia` inteira (todas as rotas, 1280, 1366, 1920, 2560 e 3440, mais a do Início): 671 passaram,
    55 pulados, 1 falhou com a máquina carregada (`Ficha · Evolução · 2560×1080`, rota sem editor) e passou sozinho.
  - `permissoes-da-equipe-01-12`: falha com 2 workers (2 de 2 baterias, o caso longo do perfil "Treinador" passa dos 60 s);
    com 1 worker, 17 passaram, e o caso leva 28 s (1280) e 40 s (390).
- Capturas conferidas (claro, escuro, areia; 390 e 1280): treino e dieta prontos e a dieta carregando (esqueleto). A
  mobilidade não foi capturada. Fora do repositório; refazer se a moldura ou o seletor mudarem.
- `tsc` sem erros; `npm run lint` sem erros (10 avisos antigos em testes de `dominio/` não tocados).
- jest completo: 768 suítes passaram, 1 falhou (`contratos/VisualizadorPdf.test.tsx`, estouro de 5 s, falha também
  sozinho e não depende de nenhum arquivo mudado: `--findRelatedTests` dos arquivos mudados não a inclui).
