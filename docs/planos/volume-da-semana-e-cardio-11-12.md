# Volume da semana e cardio no editor de treino

Situação: Em andamento · Onde: branch front/volume-da-semana-e-cardio (worktree volume-semana, base origin/main + front/selos-de-contagem) · Atualizado: 11/12/2026

## Objetivo
Pedido do Saraiva (11/12, via Gustavo): no editor de treino do aluno e no modelo de semana, ver o volume total da semana
(cartão "Resumo da semana") e contar o cardio na sessão e na semana. Nenhuma regra de prescrição muda; é só leitura e
soma do que já está no plano.

Pedido literal, resumido item a item:
1. Cartão "Resumo da semana" entre "Configuração do plano" e "Sessões": totais em selos sempre à vista ("N sessões de
   treino · N exercícios · N séries · N de trabalho · Cardio N min"); corpo recolhível (lembrado neste aparelho, padrão
   expandido) com três blocos lado a lado da mesma altura (empilham no estreito): séries de trabalho por grupo com a
   frequência ("Costas · 9 · 2×/semana", maior para menor, "Sem grupo" por último), séries por tipo (os ladrilhos do
   Resumo da sessão) e cardio (total, sessões com cardio, divisão por tipo). Cada sessão conta uma vez; off entra só com
   o que tiver; "Sem dia fixo" mostra a dica "Considera cada sessão uma vez na semana" no ⓘ. Mesma função de cálculo da
   sessão. Atualiza ao vivo.
2. Bloco "Cardio" no Resumo da sessão (só com cardio) e selo "Cardio N min" no cabeçalho da sessão.
3. Só o cardio cadastrado como item conta; ⓘ: "Conta os cardios adicionados nas sessões; o que está escrito nas
   orientações não entra na soma."
4. Conferir como o item de cardio guarda duração e tipo; sem minutos = "N sem duração".
5. PDF e "Ver como o aluno": não mudar; opinar.
6. Temas claro, escuro e areia; tokens; "sem faixa vazia" verde nas 5 resoluções, expandido e recolhido.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Uma função para sessão e semana | `dominio/volumeDoTreino.ts` `resumoDoTreino(sessoes, config, grupoDe, ordem)`; `resumoDaSessaoPorContagem` virou a projeção dela com os 5 campos de sempre (os testes atuais seguem sem mudar asserção); `SEM_GRUPO` mora lá e o `inspetorDoTreino` reexporta | executor-front (pedido: "uma só") |
| 2 | Ordem dos grupos | Sessão: alfabética (como antes). Semana: maior volume primeiro, empate alfabético pt-BR. "Sem grupo" sempre por último | pedido + executor-front (empate) |
| 3 | "N sessões de treino" | Sessões do tipo Treino e Acessórios; Descanso e Descanso ativo entram só com o que têm (o cardio) | executor-front (o pedido não fixa; registrar se o Saraiva discordar) |
| 4 | Frequência por grupo | Sessões em que o grupo tem pelo menos 1 série de trabalho; `frequenciaSemanal` não multiplica | pedido ("cada uma contada uma vez") |
| 5 | Tempo do cardio | `tempoTotalDoBloco` (contínuo: `duracaoMin`; intervalado: soma das fases). Soma em segundos, arredonda uma vez ao mostrar (nunca "0 min" com tempo) | executor-front |
| 6 | "Tipo" do cardio | O modo/protocolo do bloco já gravado no plano: "Contínuo", "HIIT curto", "HIIT longo", "SIT", "RST", "Intervalado". O "Livre" do exemplo do Saraiva é o "Contínuo" do app (um termo por conceito). O tipo da biblioteca (Esteira, Bike…) não está no item do plano | executor-front |
| 7 | Sem duração | Bloco sem tempo (só distância, intervalado incompleto, bloco vazio) e item de cardio sem bloco contam em "N sem duração"; nunca viram número. Só sem duração: sem selo "Cardio N min" | pedido |
| 8 | Texto livre antigo | `Sessao.cardio` (texto) e as Orientações não entram | pedido |
| 9 | Selo do cardio | Mesmo `SeloContagem`, ícone HeartPulse, cor MAGENTA (a única que a linha não usa); uma definição em `contagensDaSessao`, usada no cabeçalho da sessão, no Resumo da sessão e na linha da semana | executor-front |
| 10 | Recolher lembrado | `usePainelRecolhivel('editor:resumo-da-semana', true)` (preferência `paineisRecolhidos`, só a chave; nada do plano em storage). Ativo em todas as larguras | pedido + mecanismo existente |
| 11 | Onde aparece | Treino do aluno e modelo de semana (o `EditorDeTreino`); não no Dia de treino (`unica`) nem com o plano sem sessões. Modo Simples: sem "Séries por tipo"; sem "de trabalho" quando todas as sessões são simples (a regra da sessão) | executor-front |
| 12 | Peças visuais | Ladrilhos por tipo, barras por grupo e bloco do cardio em `treinador/treino/PecasDoResumo.tsx`, usadas pelos dois resumos (o Resumo da sessão passou a usá-las; mesmo desenho) | executor-front |

## Passos
- [x] 1. Regra pura e jest (`volumeDoTreino.ts` + `volumeDoTreino.test.ts`, os 8 casos do pedido + empate) — commit/run: — (local)
- [x] 2. Cartão `ResumoDaSemana.tsx` + `PecasDoResumo.tsx` + entrada no `EditorDeTreino` — commit/run: —
- [x] 3. Integração depois do merge dos selos de contagem: projeção da sessão, selo do cardio, bloco Cardio no Resumo da sessão — commit/run: —
- [x] 4. Verificações (tsc, eslint, jest, e2e `resumo-da-semana*.spec.ts` e specs do editor, guarda sem-faixa-vazia) — ver Evidência

## Evidência
Base: 39e614c2 (origin/main + front/selos-de-contagem), mudanças locais sem commit; vale enquanto o Resumo da sessão,
`contagensDaSessao` e o `EditorDeTreino` não mudarem por outra frente. 11/12/2026.
- `npx tsc --noEmit` 0 erros; eslint dos arquivos tocados limpo.
- jest: `volumeDoTreino` (9 casos: os 8 do pedido + empate), `inspetorDoTreino` (asserções de antes intactas, agora pela
  projeção), `ResumoDaSessao` (+1 caso de cardio), `CartaoSessao`, `SeloContagem`, `contagemDoTreino`, `abasDasSessoes`,
  `preferencias`: 136/136.
- e2e `resumo-da-semana.spec.ts` (aluno e modelo; totais em 1280 e 390, recolher/recarregar/lembrar em 1280 e 390,
  editar série e adicionar cardio em 1280): 10/10.
- Guarda sem faixa vazia: `sem-faixa-vazia.spec.ts` "Plano · Treino", "Modelo · Semana de treino" e "Plano · Treino ·
  painéis recolhidos" (cartão expandido) e `resumo-da-semana-sem-faixa.spec.ts` (cartão recolhido), 1280, 1366, 1920,
  2560 e 3440, menu aberto e recolhido: todos verdes.
- Specs do editor que tocam o resumo (`editor-treino-paineis`, `editor-modelo-paineis`, `editor-modo-simples`,
  `tela-larga`, `selos-de-contagem`, `editor-inspetor`, `editor-de-treino-reorganizado`, `editor-treino-barras`,
  `editor-cardio-blocos`, `editor-configuracao-do-plano`, `editor-cabecalho-unico`): 154 ok na rodada com 2 workers; 1
  falha real corrigida no teste (ver abaixo) e 4 que não abriram a página (spinner) na máquina carregada, repetidas
  com 1 worker: 5/5 verdes (incluindo o reorganizado já corrigido).
- Demais specs que abrem plano/modelo com várias sessões ou cardio (`editor-serie-aberta`, `editor-inspetor-sobras`,
  `prescricao-lado-a-lado`, `blocos-adicionar`, `previa-da-serie`, `serie-que-some-01-12`, `cor-das-series`,
  `descanso-01-12`, `editor-cluster`, `editor-alternativas`, `editor-exercicio-cabecalho`,
  `tela-larga-biblioteca-planejamento`, `ajuda-do-cabecalho`, `modo-somente-leitura`, `editor-cardio-e-mover-01-12`,
  `grupos-e-cardio-treino`, `cardio-intervalado-chave`, `escolher-cardio`, `editor-clareza`): 270 ok, 27 pulados
  (capturas), 0 falhas.
- Pendente (fora da lista de arquivos desta unidade): `app/src/ajuda/conteudo.ts` ("Lista de exercícios e inspetor"
  descreve o Resumo da sessão) + `node scripts/guias/gerar.mjs`, e a novidade em `app/novidades/` (precisa do número do PR).
- `editor-de-treino-reorganizado.spec.ts:181`: contava "Séries por tipo" na página inteira (0 com a faixa recolhida); o
  cartão da semana, aberto por padrão, tem o seu. O teste passou a conferir 1 no cartão da semana e o da sessão aparte
  (1 antes de abrir, 2 depois): mesma intenção, escopo explícito.
- Telas conferidas à mão (capturas descartáveis): 1280 claro, escuro e areia; 1280 recolhido; 1280 sem cardio e com
  sessão sem dia fixo (ⓘ e "Nenhum cardio adicionado nas sessões."); 1920 escuro (coluna do Resumo da sessão com o selo
  do cardio); 390 claro e escuro recolhido.

## Fora do escopo
- PDF do treino e "Ver como o aluno": sem mudança (item 5 do pedido); opinião no relatório.
- Visualização somente leitura do plano (`TreinoEmLeitura`) segue sem o bloco Cardio.

## O que ficou para trás
- (nada por enquanto)
