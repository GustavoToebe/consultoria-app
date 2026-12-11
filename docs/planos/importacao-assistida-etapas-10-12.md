# Importação assistida: etapas e seções ligadas (10/12)

Situação: Pronto para revisão · Onde: branch `front/importacao-assistida-etapas` (base `origin/main` 410d63e9) · Atualizado: 11/12/2026

## Objetivo
A tela "Importação assistida" deixa de ser uma pilha de cartões com o mesmo peso: cada seção vira uma etapa numerada,
com o mesmo nome da trilha de etapas, um selo de estado (Concluída, Atual, Pendente, "N pendências") e o resumo da etapa
concluída numa linha. Só visual e organização: nenhuma regra de leitura, IA, gravação ou dados muda e todas as ações
continuam existindo.

## Pedido (Gustavo, 10/12, resumo fiel)
1. Etapas e seções ligadas: "1 · Arquivos", "2 · Leitura", "3 · Conferir termos e dúvidas", "4 · Escolher o que gravar",
   "5 · Confirmar"; selo Concluída (verde), Atual (cor de ação), Pendente (neutro) e "N pendências" (âmbar). Concluída se
   recolhe numa linha de resumo com Ver/Editar; a atual aberta com borda na cor de ação; as futuras apagadas, com o que
   liberam. Na lista das etapas a atual na cor de ação (nunca vermelho), clicar rola até a seção, a lista não gruda.
2. Arquivos: área de soltar como hoje antes do envio, aviso de privacidade numa linha compacta com "Saiba mais"; depois
   do envio a área some, fica a lista e "Adicionar arquivos" com o (i) da privacidade. "Cancelar importação" no cabeçalho
   da página (secundário de perigo, com a confirmação de hoje).
3. Termos: colunas proporcionais (Termo com o tipo e "×N" · Onde aparece · Sugestão · Ação), ação segmentada com estado
   visível, estado da linha (Pendente âmbar / Resolvido verde e apagada), contador "N pendentes", "Aceitar todas (N)" com
   dica do que N conta, etapa recolhe sozinha quando tudo resolvido.
4. Alunos: cabeçalho do cartão com a caixa "Incluir na gravação", nome, origem e o estado ("Pronto" ou "Falta: …");
   resumo em selos; Nome/E-mail/WhatsApp em 3 colunas; destino em cartões de escolha com explicação, link para a ficha
   e o aviso de aluno parecido dentro do bloco.
5. Gravar: barra no fim da etapa 4 ("N alunos selecionados · X treinos · Y dietas" + "Gravar selecionados" com o motivo
   ao lado quando desabilitado); "Selecionar prontos (N)" e "Limpar seleção" no cabeçalho da etapa 4.
6. Espaçamentos, raios, botões e cabeçalhos iguais aos outros editores; temas claro, escuro e areia; regra "sem faixa
   vazia" (guarda verde em 1280, 1366, 1920, 2560 e 3440).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Onde fica a lista das etapas | Trilha horizontal no topo da página em todas as larguras (nomes completos da faixa normal em diante; no celular, os números e o nome da atual), clicável. A coluna lateral saiu: sem grudar ela deixaria uma faixa vazia embaixo (regra 5 da 4.19) e grudada contraria o pedido | Executor-front, 10/12; desvio aprovado pelo Gustavo em 11/12 |
| D2 | "Aceitar todas as sugestões (N)" | N continua sendo o que o botão resolve (regra do servidor: termo aberto de exercício ou alimento com uma única sugestão ligada à biblioteca), agora também filtrado por `TREINO_LER`/`DIETA_LER` como o servidor; a dica explica. Contar "pendentes com qualquer sugestão" faria o botão prometer o que não faz | Executor-front, 10/12 |
| D3 | Estado do aluno com termo aberto | Aluno que grava mas tem termo do arquivo aberto: "Pronto" e, ao lado, "Termos a conferir" (âmbar). "Falta: …" só para o que impede gravar (destino, nome, aluno vinculado, permissão), os mesmos predicados do "Selecionar prontos" | Executor-front, 10/12 |
| D4 | Seleção automática ao ficar "Pronto" | Já é a regra de hoje enquanto ninguém mexeu na seleção (a seleção nasce com os prontos); depois de mexer, é manual. Mantida | Código existente |
| D5 | Destino em cartões | Peça local (`DestinoDoAluno`), não o `ui/EscolhaEmCartoes` (sem opção desabilitada nem link fora do rádio; mexer nele é design system). Setas movem o foco, Espaço/Enter escolhe: cada escolha grava na API | Executor-front, 10/12 |
| D6 | Motivo dos botões desabilitados do cabeçalho da etapa 4 | `DicaDoBotao` (dica a partir de 768 px; abaixo, escrito embaixo como manda o projeto) | Executor-front, 10/12 |

## Passos
- [x] 1. Regras puras em `dominio/importacaoAssistida.ts` com teste (estado das etapas, selo do aluno, barra da gravação, contagem do "Aceitar todas") — evidência: `npx jest src/dominio/importacaoAssistida` 65/65 (11/12, sem commit) — commit: —
- [x] 2. Peças da tela (seção da etapa, trilha, arquivos, termos, aluno, destino, barra) — `SecaoDaEtapa`, `DestinoDoAluno`, `AvisoDePrivacidade` novos; `tsc` e `eslint` limpos (11/12, sem commit) — commit: —
- [x] 3. E2e da importação assistida e do guarda "sem faixa vazia" nas 5 resoluções — evidência (11/12, sem commit, export `--clear` próprio na porta 8147, chromium-1243): `importacao-assistida`, `importacao-assistida-imagem`, `tela-larga-interessados-financeiro-importacao` (parte da Importação) e `ajuda-do-cabecalho` verdes; guarda "Importação · Assistida" ok em 1280, 1366, 1920, 2560 e 3440, menu aberto e recolhido, sem faixa nem coluna. Os 3 casos "Financeiro › Planos" do mesmo arquivo falharam (tela fora desta frente) — commit: —
- [x] 4. Ajuda, `AGENTS.md` e `docs/design-e-front.md` — `ajuda/conteudo.ts` (Importação assistida), `AGENTS.md` (tela da importação assistida), `design-e-front.md` (tabela 4.4 e 4.10) (11/12, sem commit) — commit: —

## Fora do escopo
- Regras de leitura, IA, gravação e dados; contrato da API.

## O que ficou para trás
- D1 diverge do pedido literal ("lista da direita"): a trilha ficou no topo, porque a coluna sem grudar deixaria faixa vazia. Aprovado pelo Gustavo em 11/12.
- Abaixo de 768 px o motivo de "Selecionar prontos"/"Limpar seleção" desabilitados continua escrito embaixo do botão (regra do projeto); o motivo do "Gravar" fica embaixo dele, na barra, não ao lado.
- O texto do estado da sessão ("Em revisão · N arquivos") saiu da tela; o estado agora é o das etapas.
- Etapa 4 com termo aberto fica "Pendente" no selo mas interativa (não apagada): o aluno grava com termo aberto.
- Sem capturas (dispensadas no pedido): visual não conferido a olho em nenhum tema; nativo não conferido.
- "Financeiro › Planos" (3 casos de `tela-larga-interessados-financeiro-importacao.spec.ts`) falhou nesta rodada; não é desta frente.
