# Tutorial passo a passo em painel lateral (11/12)

Situação: Pronto para revisão · Onde: branch `front/tutorial-painel-lateral` (base `origin/main` c638f59e, sem commit) · Atualizado: 11/12/2026

## Pedido (Gustavo, 11/12, fim da tarde; literal resumido sem omitir item)
Refazer o "Tutorial passo a passo" (Ajuda › Começar a usar): hoje cada passo é um parágrafo enorme num modal pequeno que tapa
a tela que explica. Os 17 passos, a ordem e o que cada um ensina continuam os mesmos.
1. **Formato:** painel à direita (~380–420 px) que não bloqueia a tela; no celular, folha de baixo até metade da altura. Ao
   avançar ou voltar, abre sozinho a tela do passo e destaca o elemento claro com o mesmo destaque do "Conhecer o menu"
   (reaproveitar o componente); elemento ausente para o perfil: só abre a tela. ✕ ou Esc encerra; reabrir pela Ajuda
   pergunta "Continuar do passo N" ou "Recomeçar". Telas que o perfil não vê: passo pulado e contagem só dos visíveis.
2. **Cada passo:** "Passo 3 de 17" + barra segmentada (clicar vai ao passo) + título; resumo de uma frase; 3 a 5 pontos com
   ícone no componente de lista com ícones do "Quem recebe e por onde"; "Ver detalhes" com o texto completo (atualizado onde
   estiver desatualizado); rodapé "Anterior" · "Próximo" ("Concluir" no último) e "Pular tutorial" discreto à esquerda.
3. **Conteúdo:** condensar sem inventar, termos exatamente como no app; nomes de grupo do menu atualizados se a reorganização
   já estiver na main (senão, vindos da definição do menu); teste que confere que todo nome citado existe no app.
4. **Cartão na Ajuda:** "Começar o tutorial" no estilo dos outros dois cartões; com progresso, "Continuar (passo N de 17)".
5. Temas claro, escuro e areia; tokens; "Reduzir animações"; teclado (←/→, Esc) com foco gerenciado sem prender a página.
Testes: jest do conteúdo e dos nomes; e2e (abrir/avançar/voltar abrindo a tela certa, destaque, perfil limitado, fechar e
continuar, Ver detalhes, painel sem bloquear, folha no estreito); guarda "sem faixa vazia" em 1280, 1366, 1920, 2560 e 3440 com o painel aberto.

## Objetivo
O tutorial deixa de tapar a tela: a pessoa lê o passo ao lado e mexe na tela real, que abre sozinha e mostra o botão de que o passo fala.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Reorganização do menu estava na main? | Sim: `GRUPOS_DO_MENU` = Acompanhamento, Conteúdo, Vendas, Gestão; Configurações, Ajuda e Novidades no pé do menu (commit `ef0e5d13`, 10/12, na base `c638f59e`). Os detalhes dos passos foram atualizados para o menu novo; os pontos do passo "Menu e busca" montam a lista de grupos de `GRUPOS_DO_MENU` | Pedido (regra "se já estiver na main") |
| D2 | Onde o painel mora | `ajuda/ProvedorDoTutorial`, em volta do conteúdo no layout de cada área (treinador e aluno): continua aberto quando o passo troca de tela; a árvore é a mesma aberto ou fechado (abrir não remonta a tela) | executor-front |
| D3 | Painel ao lado, não por cima | No PC/tablet a tela encolhe e o painel (400; 360 abaixo de 1024) fica à direita: nada da tela fica escondido embaixo dele (o Filtros, à direita, continua visível). No celular, coluna: tela em cima, folha embaixo até 50% da altura (acima da barra de baixo) | executor-front |
| D4 | Destaque | O anel do "Conhecer o menu" (`ui/Passeio`, peça `Anel`), sem o véu escuro: o véu é o que bloqueia e escurece a tela; o tutorial não pode bloquear. Mede de novo ao rolar e a cada 400 ms; traz o elemento para a área visível (`scrollIntoView nearest`) | executor-front (pedido: não bloquear + mesmo destaque) |
| D5 | Elementos destacados | Filtros de Alunos, de Atualizações e da Agenda (`BarraDeFiltros` ganhou `alvo`); nos outros passos, o item do menu da tela (`menu:<caminho>`), a busca ou a conta; ausente, só abre a tela | executor-front |
| D6 | Progresso | Só o índice do passo (na lista completa, estável quando o perfil muda) em `Preferencias.passoDoTutorial`, no AsyncStorage/localStorage do aparelho, chave por usuário `treinos:<id>:preferencias` (a mesma das outras preferências); nada vai à API. ✕/Esc guardam; "Concluir" e "Pular tutorial" esquecem; "Restaurar padrão" em Aparência e preferências também esquece | executor-front |
| D7 | "Continuar do passo N" | Com progresso depois do 1º passo, o cartão diz "Continuar (passo N de M)" e o painel abre perguntando "Continuar do passo N" ou "Recomeçar"; passo guardado que ficou invisível segue no próximo visível | executor-front |
| D8 | Conteúdo novo | `ajuda/tutorial.ts` (resumo, pontos com ícone, destaques, nomes citados); o texto completo continua no `tutorial` de `ajuda/conteudo.ts` (PDF). No `conteudo.ts` só os textos dos passos desatualizados | executor-front |
| D9 | `ui/ListaComIcones` | Criada com a API combinada (`itens: { icone, texto }[]`, `colunas?: 1 \| 2 \| 4`), visual do "Quem recebe e por onde"; o arquivo dos Lembretes não foi tocado (a frente Recebimento unifica no merge) | orquestrador |
| D10 | Teclado | ← e → com o foco dentro do painel (fora de campo de texto); Esc com o foco no painel ou solto na página sem diálogo aberto; sem `aria-modal`, sem prender o foco; o foco vai ao título ao abrir; trocar de passo é anunciado (região ao vivo) | executor-front |
| D11 | Foco ao fechar | ✕, Esc, Concluir e Pular desmontam o botão focado: o foco vai ao h1 da tela aberta (só se tinha caído no `body`), como em `useFocoAoEntrar` | executor-front |
| D12 | Rótulo do cartão | "Continuar (passo N de M)" com espaços inquebráveis em "passo N de M": no cartão estreito (painel aberto a 1280) quebra antes do parêntese, não no meio da contagem | executor-front |
| D13 | e2e do guarda | Mesma sessão de `abrirRota` (chaves ligadas e o `eu` das telas do tutorial); antes de cada Próximo a API falsa troca para os dados daquela tela no guarda (`usarDadosDaTela`); o hub de Configurações é medido no destino do redirecionamento | executor-front |

## Passos
- [x] 1. Regra pura `dominio/tutorial.ts` + teste; `passoDoTutorial` nas preferências — commit: —
- [x] 2. `ui/ListaComIcones`, `ajuda/tutorial.ts` e textos atualizados no `conteudo.ts` (PDF regerado) — commit: —
- [x] 3. Provedor, painel, destaque sem véu, botão do cartão — commit: —
- [x] 4. e2e do pedido e guarda com o painel aberto — commit: —; evidência abaixo

## Evidência
Estado local sem commit, base `c638f59e`, 11/12/2026. Vale enquanto `ajuda/conteudo.ts` (tutorial), `ui/Passeio.tsx`,
`dominio/gruposDoMenu.ts` e `e2e/sem-faixa-vazia/rotas*.ts` não mudarem; mudou, rodar de novo.
- `npx tsc --noEmit -p .`: 0 erros. `eslint` nos arquivos tocados: limpo.
- jest (`src/ajuda`, `dominio/tutorial`, `preferencias`, `passeio`, `gruposDoMenu`, `telas`): 11 suítes, 219 testes ✅; depois do
  espaço inquebrável, `dominio/tutorial` de novo ✅. O teste dos nomes mordeu de verdade: "Repetir a série anterior" não existia
  no app (o botão é "Repetir 40 kg × 6"); o texto do passo foi corrigido, não o teste.
- PDF dos guias regerado (`node ../scripts/guias/gerar.mjs`): `guia-aluno.pdf` e `guia-treinador.pdf`.
- e2e (`expo export --clear`, porta 8791, workers=2; Chromium 1243 já instalado: o 1248 indicado não existe na máquina):
  - `tutorial-painel.spec.ts`: 4 ✅ (PC 1280; perfil limitado 11 passos; celular 390; aluno 390 com a barra de baixo).
  - `sem-faixa-vazia-tutorial.spec.ts`: 5 ✅ (1280, 1366, 1920, 2560, 3440 × menu aberto e recolhido; as 14 telas distintas que os 17 passos abrem, o hub de Configurações medido no destino).
  - `ajuda`, `menu-do-treinador`, `ajuda-do-cabecalho`, `links-do-menu`, `tela-larga-equipe-ajuda-ajustes`: 171 ✅ e 1 ❌ por
    estouro de tempo no desmonte do contexto (Ctrl+clique de `links-do-menu`, máquina carregada); o arquivo de novo, sozinho: 4 ✅.
  - `sem-faixa-vazia.spec.ts` recortado (`-g "(Alunos|Atualizações|Agenda|Ajuda) ·"`, telas com a `BarraDeFiltros` nova e a
    Ajuda, sem o painel): 70 ✅, 5 pulados (os do próprio arquivo). O guarda completo (todas as telas) não rodou.
- Capturas conferidas (claro, escuro e areia; 1280 e 390; Ajuda, continuar, Alunos com destaque, Ver detalhes, último passo):
  fora do repositório, na pasta temporária da sessão.

## Fora do escopo
- O texto do passeio "Conhecer o menu" ("Sua conta" ainda diz que o botão com o seu nome abre Configurações) não foi pedido; anotado para quem mexer no passeio.

## O que ficou para trás
- No celular (nativo), a folha não soma a área segura de baixo; na web não há área segura. Conferir no aparelho.
- A 390 px o "Selecionar" do cabeçalho de Alunos fica cortado à esquerda também sem o tutorial (tela, não esta frente).
- Com o painel aberto a 1280, a tabela de Alunos (área de ~640 px) corta colunas com reticências; o guarda não acusa faixa.
- Os segmentos da barra de progresso têm 24 px de altura e ~18 px de largura (17 passos em ~370 px), abaixo do piso de 44 px do
  projeto; o mesmo caminho existe em Anterior/Próximo (WCAG 2.5.8, controle equivalente). Contraste alto não foi conferido.
- O guarda das rodadas 1 a 3 falhou pela montagem do teste (dados de uma tela sobre outra, sessão sem as chaves de `abrirRota`,
  `eu` ignorado, progresso herdado entre as duas páginas), não pelas telas; nenhuma asserção nem exceção de `rotas*.ts` mudou.
