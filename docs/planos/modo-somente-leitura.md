# Modo somente leitura: visualização por item nos editores

Situação: Em andamento (plano aprovado; passo 1 no #237; passo 2 implementado, sem commit) · Onde: plano na branch `feat/plano-somente-leitura` (base `origin/main` `410d63e9`, com o PR #218); passo 1 na branch `feat/f4-rotas-e-guarda` (base `origin/main` `5c3b9017`, mergeado no #237); passo 2 na branch `front/f4-visualizacao-treino` (base `origin/main` com o #237), sem commit · Atualizado: 11/12/2026

## Objetivo
Cada item com editor (treino, dieta e mobilidade do aluno; modelos do Planejamento) ganha uma tela de visualização com
endereço próprio, que mostra tudo sem deixar editar. Ela vale para quem só pode ver e também para quem edita. Clicar no
item numa lista abre a visualização. O editor fica num endereço separado (`…/editar`), e o botão "Editar" aparece só
para quem tem a permissão de editar.

## Antes de decidir: o que já existe (o pedido parte de uma premissa que já mudou em parte)
Levantamento feito no código da `main` em `410d63e9`, no dia 11/12/2026.

- **Ver e editar já são permissões separadas, na API e no app.** O catálogo (`api/.../equipe/CatalogoPermissoes.java`)
  tem `TREINO_LER` × `TREINO_ALTERAR` × `TREINO_PUBLICAR` (a mobilidade usa as mesmas), `DIETA_LER` × `DIETA_ALTERAR` ×
  `DIETA_PUBLICAR` e `MODELO_LER` × `MODELO_ALTERAR` × `MODELO_APLICAR`. Todo `GET` dos planos e dos modelos pede só o
  `*_LER`, e toda escrita pede o `*_ALTERAR`.
- **Quem só pode ver já não fica sem nada, desde a R1130-C26 (01/12).** As rotas `/treinador/treinos/[id]`,
  `/treinador/dietas/[id]`, `/treinador/mobilidades/[id]` e `/treinador/planejamento/modelo/[id]` abrem com o `*_LER`. Sem
  o `*_ALTERAR`, elas montam uma leitura no lugar do editor: `treinador/plano/PlanoSomenteLeitura`,
  `treinador/mobilidade/MobilidadeSomenteLeitura` e `treinador/planejamento/ModeloSomenteLeitura`. A ficha
  (`CartaoPlanos`) e o Planejamento (`TelaPlanejamento › LinhaDeModelo`) já mostram "Ver" no lugar de "Editar".
- **O que de fato falta (é o escopo desta frente):**
  1. A leitura do treino e da dieta mostra só um resumo ("6 sessões · 32 exercícios", o período) e o botão "Ver como o
     aluno vê". Não mostra sessões, exercícios nem séries no layout do editor e não tem PDF. A leitura do modelo de
     treino, de dieta, de séries e de metodologia também é só o resumo. As da mobilidade (do aluno e do modelo) já mostram
     os itens, mas no formato do app do aluno.
  2. Cada item tem um endereço só, e é a rota que escolhe entre leitura e editor pela permissão. Quem edita não tem como
     abrir a leitura, e um link mandado a um colega abre o editor se ele puder editar.
  3. Na lista, o item não é clicável. Só os botões "Editar" ou "Ver" levam a ele.

## 1. Inventário dos editores

Legenda: **V** = permissão para ver, **E** = permissão para editar, **P** = permissão para publicar. "Leitura hoje" é o
que aparece para quem tem V sem E.

| Editor | Rota do app hoje | Endpoint de leitura | Quem abre | Leitura hoje | Entra nesta frente? |
| --- | --- | --- | --- | --- | --- |
| Treino do aluno | `/treinador/treinos/[id]` (`EditorDeTreino` ou `PlanoSomenteLeitura`) | `GET /planos-treino/{id}` (rascunho + versões); `GET /planos-treino/{id}/versoes/{n}` | V `TREINO_LER` · E `TREINO_ALTERAR` · P `TREINO_PUBLICAR` | resumo + "Ver como o aluno vê", sem PDF | **Sim** |
| Dieta do aluno | `/treinador/dietas/[id]` (`EditorDeDieta` ou `PlanoSomenteLeitura`) | `GET /planos-dieta/{id}`; `…/versoes/{n}`. O servidor tira os ergogênicos de quem não tem `ERGOGENICO_LER` (`PlanoDietaService.paraLeitura`) | V `DIETA_LER` · E `DIETA_ALTERAR` · P `DIETA_PUBLICAR` | resumo + "Ver como o aluno vê", sem PDF | **Sim** |
| Mobilidade do aluno | `/treinador/mobilidades/[id]` (`EditorDeMobilidade` ou `MobilidadeSomenteLeitura`) | `GET /planos-mobilidade/{id}`; `…/versoes/{n}` | V `TREINO_LER` · E `TREINO_ALTERAR` · P `TREINO_PUBLICAR` | os itens, no formato do app do aluno (`aluno/PecasDaMobilidade`) | **Sim** |
| Modelo: semana de treino (`PLANO_TREINO`) e dia de treino (`SESSAO_TREINO`) | `/treinador/planejamento/modelo/[id]` (`EditorDeTreino modelo` ou `ModeloSomenteLeitura`) | `GET /receitas/{id}` | V `MODELO_LER` · E `MODELO_ALTERAR` (aplicar: `MODELO_APLICAR`) | resumo + "Ver como o aluno vê" | **Sim** |
| Modelo: dieta (`PLANO_DIETA`) e refeição (`REFEICAO`) | mesma rota (`EditorDeDieta modelo`) | `GET /receitas/{id}` | igual ao anterior | resumo + "Ver como o aluno vê" | **Sim** |
| Modelo: mobilidade (`MOBILIDADE`) | mesma rota (`EditorDoModeloDeMobilidade`) | `GET /receitas/{id}` | igual ao anterior | os itens, no formato do app do aluno | **Sim** |
| Modelo: metodologia (`METODOLOGIA`) e receita de séries (`SERIES`) | mesma rota (`EditorModelo`) | `GET /receitas/{id}` | igual ao anterior | resumo | **Sim** (as séries usam a `TabelaDeBlocos somenteLeitura` que já existe) |
| Modelo: pacote de planos (`PASTA_PLANO`) | mesma rota (`EditorModelo`) | `GET /receitas/{id}` | igual ao anterior | a lista dos planos do pacote | **Sim** (só ajuste, com cada plano levando à leitura dele) |
| Questionário (atualização e anamnese) | `/treinador/planejamento/questionario/[id]` (`EditorQuestionario`) | `GET /questionarios/{id}` | V `QUESTIONARIO_LER` · E `QUESTIONARIO_ALTERAR` | **já resolvido**: sem E ou arquivado, mostra só a prévia com "Você pode ver o questionário, mas não alterá-lo." | Não (D9) |
| Avaliação física | dentro da ficha (`CartaoAvaliacaoFisica` › `FolhaAvaliacao`), sem rota própria | só a lista: `GET /alunos/{alunoId}/avaliacoes-fisicas` (não há `GET` por id) | V `ALUNO_SENSIVEL_LER` · E `ALUNO_SENSIVEL_LER` + `ALUNO_SENSIVEL_ALTERAR` | **já resolvido**: o histórico em tabela e a "Evolução por medida" ficam na ficha para quem tem V | Não (D9; um link direto pediria um endpoint novo) |
| Modelos de contrato | `/treinador/contratos` (`EditorModeloDeContrato`, aberto por estado da tela, sem rota) | só a lista: `GET /contratos/modelos` | V `CONTRATO_LER` · E `CONTRATO_ALTERAR` | **já resolvido**: o editor recebe `podeAlterar` e fica só para leitura | Não (D9) |
| Layouts de comunicação | `/treinador/layouts` (`EditorDeLayout`, por estado da tela) | `GET /layouts/{id}` | V `LAYOUT_LER` · E `LAYOUT_ALTERAR` | **já resolvido** (`podeAlterar` no editor) | Não (D9) |
| Biblioteca (exercício, alimento, suplemento, ergogênico) | `/treinador/biblioteca` (folhas por item) | `GET /exercicios`, `/alimentos`, `/ergogenicos` (listas) | V `BIBLIOTECA_LER` (ergogênico: `ERGOGENICO_LER`) · E `BIBLIOTECA_ALTERAR` / `ERGOGENICO_ALTERAR` | **já resolvido** (a folha confere a permissão de editar) | Não |
| Documentos (PDF): personalizar | `/treinador/documentos/personalizar` | marca da consultoria | só o Administrador com `MARCA_ALTERAR` | não se aplica: é configuração da consultoria, não um item | Não |
| Pasta do aluno | Folha da pasta na ficha | `GET /alunos/{alunoId}/pastas` | V `ALUNO_LER` · E `PASTA_ALTERAR` | **já resolvido** (os planos da pasta usam o `CartaoPlanos`, que esta frente muda) | Só pelo `CartaoPlanos` |

Fora do treinador, nada aponta para essas rotas: a API não monta link para elas (nem em e-mail nem em push), e o app do
aluno não usa nenhuma.

## 2. O modelo de permissões atual

- **Papéis da equipe = perfis da consultoria.** A tabela `perfil` tem as permissões em `perfil_permissao`, e a coluna
  `acesso_total` marca o Administrador. A trava "só os próprios alunos" vem da V126. Toda consultoria nasce com quatro perfis
  padrão, criados pelo gatilho `criar_perfis_padrao` (V001, refeito na V013 sem mudar os planos). A consultoria pode criar
  outros perfis. "Recepção" e "Financeiro" aparecem citados na V143, mas não são perfis padrão: nenhuma migration os cria.

  | Perfil padrão | Treino e mobilidade | Dieta | Modelos |
  | --- | --- | --- | --- |
  | Administrador | tudo | tudo | tudo |
  | Treinador | ver, editar, publicar | ver, editar, publicar | ver, editar, aplicar |
  | Nutricionista | **só ver** | ver, editar, publicar | ver, editar, aplicar (inclusive os de treino: `MODELO_*` não separa por tipo) |
  | Assistente | **só ver** | **só ver** | **só ver** |

- **Onde a API confere:** cada rota tem `@PreAuthorize("hasAuthority('PERM_…')")`, e o `ArquiteturaTest` exige isso em
  todas. As permissões vêm do banco a cada requisição (`PermissoesDoUsuario.autoridades`, sem cache), nunca do token. O
  isolamento é o `@TenantId`: item de outra consultoria dá 404 "… não encontrado." (`PlanoServiceBase.buscar`,
  `ReceitaService.buscar`). Com a trava, aluno ou plano de outro responsável também dá 404, o mesmo do id inexistente
  (`TravaDosAlunosProprios.RECURSOS`). O conteúdo lido passa por `paraLeitura`, que tira os ergogênicos de quem não pode
  vê-los.
- **Onde o app confere:** o `GET /eu` traz as permissões, e o `useSessao().pode(código)` lê essa lista. A guarda das rotas
  está em `dominio/permissoes.podeAcessarTela`: planos abrem com o `*_LER` e modelos com o `MODELO_LER`. O mapa
  `PERMISSOES_DO_PLANO` tem ler, alterar e publicar por tipo. Cada tela esconde o que a pessoa não pode fazer (`Permitido`,
  `pode(...)`). O app só ajuda: quem decide é a API.
- **"Ver" separado de "editar":** já existe nas permissões, nas rotas da API e na guarda do app. A matriz de permissões
  da Equipe já mostra as colunas "Ver" e "Criar e editar".

## 3. Proposta

### 3.1 Rotas
| Item | Visualização (link direto) | Editor |
| --- | --- | --- |
| Treino do aluno | `/treinador/treinos/:id` | `/treinador/treinos/:id/editar` |
| Dieta do aluno | `/treinador/dietas/:id` | `/treinador/dietas/:id/editar` |
| Mobilidade do aluno | `/treinador/mobilidades/:id` | `/treinador/mobilidades/:id/editar` |
| Modelo (qualquer tipo) | `/treinador/planejamento/modelo/:id` | `/treinador/planejamento/modelo/:id/editar` |

- No Expo Router, `treinos/[id].tsx` vira `treinos/[id]/index.tsx` (visualização) mais `treinos/[id]/editar.tsx` (o
  editor de hoje, sem nenhuma mudança dentro dele). Vale o mesmo para dietas, mobilidades e modelo.
- Guarda (`podeAcessarTela`): a visualização abre com o `*_LER`, como hoje. O `…/editar` pede o `*_ALTERAR` (modelo:
  `MODELO_ALTERAR`). Quem só pode ver e abre um link `…/editar` é **levado para a visualização** com
  `router.replace`, e não para "sem acesso" (D4).
- Os parâmetros de hoje (`?modo=` do treino novo, `?colar=` e `?modo=` do modelo novo) passam a ir para o `…/editar`.
- **Os pontos de entrada que vão direto para o editor**, porque quem chega neles quer editar: criar e replicar plano
  (`CartaoPlanos`, `FolhaNovoPlano`, `FolhaReplicar`), criar modelo (`TelaPlanejamento`), "Abrir rascunho do treino/da
  dieta" da importação assistida (`dominio/importacaoAssistida`), "corrigir" no "Publicar tudo da pasta"
  (`PublicarTudoDaPasta`) e "Abrir no editor" da atualização (`revisao/PrescritoDaAtualizacao`). Esses pontos levam
  ao `…/editar`. Hoje nem todos se escondem de quem só vê: o "Abrir no editor" da atualização aparece para todos. Quem
  só vê e passa por eles cai na visualização (D4). No `PrescritoDaAtualizacao`, o rótulo passa a ser "Abrir" para quem
  não edita.
- **Os que vão para a visualização:** a auditoria (`dominio/objetoDaAuditoria`) e qualquer link colado.

### 3.2 Lista → visualização; "Editar" a um clique
- Na ficha e na pasta (`CartaoPlanos`), o nome do plano vira o alvo que abre a visualização: a linha inteira na largura
  do texto, com o nome acessível "Ver <título>". O botão "Editar" **continua na linha** para quem tem o `*_ALTERAR`, e vai
  direto ao `…/editar`. Quem edita segue a um clique, como hoje. O botão "Ver" de hoje sai, porque o toque no nome faz
  o mesmo papel. No Planejamento (`LinhaDeModelo`), vale o mesmo: o nome abre a visualização e "Editar" fica na linha.
- Na visualização, o topo tem "Editar" (botão `acao`, o mesmo lugar do "Publicar" no editor) só para quem pode editar.
  No editor, entra um "Ver" discreto que volta à visualização. Isso fica a critério do front, sem mudar o fluxo.

### 3.3 A visualização
- **Mesma casca do editor do PR #218:** `TelaDoEditor`, topo do plano ou do modelo, painéis recolhíveis com trilho
  (navegação das sessões, refeições ou seções) e a `ColunaDoResumo`. O corpo mostra:
  - treino: sessões, exercícios (com alternativas e grupos), séries com tipo, técnica, carga, reps, RIR e descanso,
    cardio, observações e orientações;
  - dieta: refeições, opções e variações, alimentos com quantidades, total do dia, complementos, suplementos e
    orientações;
  - mobilidade: seções e itens no layout do editor.
- **Sem nenhum controle de escrita:** nada de campo, alça de arrastar, ⋯ de mover ou excluir, "Adicionar", "Usar modelo",
  desfazer, salvar, validar ou publicar. A guarda de "saída com alteração pendente" também não entra.
- **Conteúdo mostrado:** o rascunho atual, como no editor e na leitura de hoje, com o selo de situação e
  visibilidade que o editor já usa ("Publicado", "Alterações não publicadas", "Agendado"). O que o aluno recebe fica no
  "Ver como o aluno". Isso entra na D10 caso o Gustavo prefira abrir na última versão publicada.
- **Fica:** "Ver como o aluno" (`FolhaVerComoAluno`, a mesma do editor) e "PDF" (plano do aluno, como no `TopoPlano`,
  só com a funcionalidade `PDF` da consultoria, como no `CartaoPlanos`). O PDF sai da última versão publicada ou, se o
  plano nunca foi publicado, do rascunho carregado, **sem salvar antes** (veja R1). Modelos continuam sem PDF, como hoje.
- **Selo "Somente leitura"** no topo, ao lado do título (`Selo` neutro com ponto, como os selos de situação do
  `design-e-front.md` 4.5), no lugar da frase "Você pode ver este plano, mas não alterá-lo". Para quem pode editar, o selo
  é o mesmo, com o botão "Editar" ao lado.
- **Como montar, decisão de implementação que não precisa do Gustavo:** a leitura é um conjunto de componentes próprios
  de leitura que reaproveitam o que já existe:
  - `TabelaDeBlocos` e `EditorSeries`, que já aceitam `somenteLeitura` e são usados pela `PreviaDaReceita`;
  - `PreviaDaSemana`, `PreviaDoModeloDeDieta` e `MobilidadeEmLeitura`, como base das partes;
  - a casca do editor.

  A alternativa seria passar um `somenteLeitura` por dentro de `EditorDeTreino` e `EditorDeDieta`. Ela foi descartada:
  mexeria em cerca de 30 componentes de campo de um editor que acabou de ser reorganizado, e uma escrita que escapasse
  só seria barrada pela API.

### 3.4 Papéis (proposta; o Gustavo decide em D1 e D2)
- **Nenhuma migration.** Os quatro perfis padrão já têm o "ver" de treino, dieta e modelos, e o "editar" fica como
  está (tabela da seção 2). Com esta frente, quem ganha a visualização completa sem poder editar:
  - Nutricionista: treino e mobilidade;
  - Assistente: treino, mobilidade, dieta e modelos;
  - qualquer perfil criado pela consultoria com o `*_LER` sem o `*_ALTERAR`.
- Treinador e Administrador passam a ter as duas portas: a visualização pelo clique e "Editar" a um clique.
- **D2, a decidir:** o `MODELO_ALTERAR` vale para todos os tipos de modelo, e por isso a Nutricionista edita modelo de
  treino hoje. Recomendo manter assim nesta frente. Separar por tipo é outra frente (catálogo, migration, matriz e
  teste de paridade).

## 4. Riscos e o que muda no backend

**No backend, quase nada muda.** As regras pedidas já valem:
- **A leitura confere a permissão de ver no servidor:** `GET /planos-treino|dieta|mobilidade/{id}`, `…/versoes/{n}` e
  `GET /receitas/{id}` pedem o `*_LER` no `@PreAuthorize`.
- **A edição continua exigindo a permissão de editar:** `PUT …/rascunho`, `replicar`, `copiar-para-aluno`, `excluir` e
  `PUT /receitas/{id}/conteudo` pedem o `*_ALTERAR`, e o `publicar` pede o `*_PUBLICAR`. A visualização nunca chama
  essas rotas.
- **Item de outra consultoria, ou de aluno fora da trava, responde 404** com a mesma mensagem do id inexistente
  (`@TenantId` e `TravaDosAlunosProprios`).
- **Sem permissão nenhuma (sem o `*_LER`), a resposta hoje é 403 `PERMISSAO_NEGADA`.** Ela vem do `@PreAuthorize`
  **antes** de buscar o item, então é a mesma resposta para id existente, de outra consultoria ou inventado: não revela
  que o item existe. Recomendo manter (D3) e provar isso com um teste. Trocar para 404 mudaria o contrato de todas as
  rotas protegidas (o app hoje mostra "sem permissão") e não esconde nada além do que já está escondido.
  **Exceção conferida no código:** no perfil com a trava "só os próprios alunos", o interceptor
  `TravaDosAlunosProprios.preHandle` roda **antes** do `@PreAuthorize`. Ali, plano inexistente, de outra consultoria ou
  de outro responsável dá 404, e plano de um aluno próprio, sem o `*_LER`, dá 403. A diferença revela só que existe um
  plano de um aluno que já é da própria pessoa. É risco residual baixo: recomendo aceitar e registrar com um teste.
  Fechar isso pediria que a trava conferisse também a permissão da rota.
- **Nada sensível em log:** a leitura não grava log nem auditoria nova (leitura não é auditada hoje). O 403 e o 404 saem
  pelo tratador comum, sem o conteúdo. A dieta é dado sensível (LGPD): a visualização não manda o conteúdo para nenhum
  serviço externo, e o PDF é gerado no aparelho, como hoje.
- **Mudança de backend só se o Gustavo pedir:** em D3, 404 no lugar de 403 (exceção ao contrato atual, com o tratador
  por rota). Em D9, `GET /avaliacoes-fisicas/{id}`, se ele quiser link direto para a avaliação.

**Riscos no app:**
- **R1 · PDF que salva:** o `pdf()` do `TopoPlano` chama `editor.salvar()` quando o plano nunca foi publicado. Na
  visualização, isso daria 403 para quem só vê e gravaria sem querer para quem edita. A visualização gera o PDF do
  rascunho carregado, sem salvar.
- **R2 · Conteúdo filtrado:** a visualização mostra só o que veio da API. Os ergogênicos de quem não tem
  `ERGOGENICO_LER` já chegam fora, e não pode haver lógica que os "recoloque" pela biblioteca.
- **R3 · Mobilidade:** a visualização não depende do `escritaLiberada` nem da funcionalidade `MOBILIDADE` do plano. Ver
  continua livre, como "Ver como o aluno" e o PDF hoje.
- **R4 · Troca de rota:** 97 specs e2e abrem as rotas atuais (52 de treino, 68 de dieta, 16 de mobilidade e 68 de modelo,
  contando ocorrências). Os que editam passam a usar `…/editar`. É troca mecânica, mas precisa estar **no mesmo PR** da
  troca de rotas, senão a CI fica vermelha (D5). O teste-guarda "sem faixa vazia" (`e2e/sem-faixa-vazia/rotas-*.ts`)
  ganha as rotas novas.
- **R5 · Link já salvo:** ninguém fora do app aponta para as rotas atuais. Quem tiver um favorito do editor cai na
  visualização, a um clique do "Editar". Não há compatibilidade a manter (ainda não há primeiro cliente).
- **R6 · Mudança do PR #218 em paralelo:** o editor acabou de mudar de casca. A visualização reaproveita essa casca e
  não toca nos arquivos internos do editor. Se outra frente mexer no `TopoPlano` ou no `TopoModelo` ao mesmo tempo, os
  dois lados vão em ondas separadas.

## 5. Testes previstos

**Backend (integração, uma classe nova `ModoSomenteLeituraIntegrationTest`, parametrizada por perfil):**
- Perfis testados: Administrador, Treinador, Nutricionista, Assistente, um perfil só com `ALUNO_LER` e um membro de
  outra consultoria.
- Para treino, dieta, mobilidade e modelo de cada tipo, conferir quem lê (`GET` detalhe e versão: 200), quem edita (`PUT
  rascunho` ou `conteudo`: 200 para quem tem `*_ALTERAR`, 403 para quem só vê) e quem publica (só com `*_PUBLICAR`).
- Barrado: perfil sem `*_LER` recebe 403 **idêntico** (status, código e mensagem) para id existente e para id aleatório.
  Outra consultoria e aluno fora da trava recebem 404 igual ao do id inexistente. Perfil com a trava e sem `*_LER`:
  403 no plano de aluno próprio e 404 nos outros (o comportamento aceito na D3, fixado em teste).
- Dieta lida por perfil sem `ERGOGENICO_LER` vem sem os ergogênicos (já há cobertura parcial; conferir e completar).
- Boa parte disso já existe em partes: `SoAlunosPropriosIntegrationTest` (perfil "Só leitura de conteúdo") e
  `AplicarModeloPermissoesIntegrationTest`. A classe nova junta tudo numa tabela por papel.

**App (Jest):** `dominio/permissoes.test.ts` com a guarda do `…/editar` (pede `*_ALTERAR`) e da visualização (pede
`*_LER`), mais a regra pura de "para onde vai o clique" e "aparece Editar".

**e2e (Playwright, 390 e 1280; spec novo `e2e/modo-somente-leitura.spec.ts`, mais a migração dos existentes):**
- Visualização de cada editor: treino, dieta e mobilidade do aluno; modelos de semana, dia, dieta, refeição, mobilidade,
  metodologia, séries e pacote. Mostra o conteúdo (uma série com tipo, carga, reps e descanso; um alimento com
  quantidade; um item de mobilidade), o selo "Somente leitura", "Ver como o aluno" e "PDF" (onde houver), e **nenhum**
  campo editável, alça ou menu de excluir.
- Link direto: abrir `/treinador/treinos/:id` frio, recarregar a página e conferir que continua na visualização.
- "Editar" presente para o Treinador (e leva ao `…/editar`) e ausente para a Assistente e para a Nutricionista no treino.
  Na lista, o clique no nome abre a visualização, e "Editar" na linha abre o editor.
- Acesso negado: perfil sem `*_LER` abrindo o link mostra o aviso de sem acesso e não faz pedido de escrita. O link
  `…/editar` aberto por quem só vê cai na visualização (D4). A API devolvendo 404 mostra "não encontrado".
- Os 4 casos de leitura de `e2e/permissoes-da-equipe-01-12.spec.ts` passam a cobrir a visualização nova.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Papéis: ver × editar | Proposta: nenhum perfil padrão muda. Nutricionista só vê treino e mobilidade; Assistente só vê treino, mobilidade, dieta e modelos; Treinador e Administrador veem e editam. Ponto de LGPD: a Assistente tem `DIETA_LER` sem `ALUNO_SENSIVEL_LER`, e a dieta é dado sensível. Ela já vê a dieta inteira hoje pelo "Ver como o aluno vê"; a frente só deixa isso a um clique. A alternativa é tirar o `DIETA_LER` da Assistente (seria a única migration da frente) | Gustavo, 11/12 (recomendada) |
| D2 | `MODELO_ALTERAR` vale para todos os tipos (Nutricionista edita modelo de treino) | Proposta: manter; separar por tipo é outra frente | Gustavo, 11/12 (recomendada) |
| D3 | Sem `*_LER`: 403 ou 404 | Proposta: manter o 403 (vem antes de buscar o item e não revela que ele existe), provado por teste; 404 só para outra consultoria e fora da trava, como hoje | Gustavo, 11/12 (recomendada) |
| D4 | Quem só vê e abre o link `…/editar` | Proposta: vai para a visualização (`replace`), sem tela de "sem acesso" | Gustavo, 11/12 (recomendada) |
| D5 | Rotas | Proposta: `/:id` visualização e `/:id/editar` editor, como no pedido, nos três planos do aluno e no modelo; troca de rotas e migração dos e2e no mesmo PR. Alternativa mais barata: manter o editor em `/:id` e a visualização em `/:id/ver` (sem migrar os 97 specs, mas o link de sempre continuaria abrindo o editor) | Gustavo, 11/12 (recomendada) |
| D6 | Clique na lista | Proposta: o nome abre a visualização; "Editar" continua na linha para quem pode; o botão "Ver" sai | Gustavo, 11/12 (recomendada) |
| D7 | Ordem de implementação | Proposta nos Passos abaixo: treino primeiro (o pedido), depois dieta, mobilidade e modelos | Gustavo, 11/12 (recomendada) |
| D8 | Como montar a visualização | Componentes próprios de leitura sobre a casca do editor e as peças com `somenteLeitura`, sem mexer nos campos do editor | Claude (implementação) |
| D9 | Questionário, avaliação física, contratos, layouts, biblioteca e documentos | Ficam como estão: já têm leitura para quem só vê, ou não são itens. Rota própria para a avaliação pediria `GET /avaliacoes-fisicas/{id}` novo | Gustavo, 11/12 (recomendada) |
| D10 | O que a visualização mostra | Proposta: o rascunho atual (como o editor e a leitura de hoje), com o selo de situação e visibilidade; o que o aluno recebe fica no "Ver como o aluno". Alternativa: abrir na última versão publicada, com o rascunho a um toque | Gustavo, 11/12 (recomendada) |

## Passos
Cada passo é um PR com a CI verde. Todo passo de tela passa pelo `executor-front` com capturas em 390, 1280 e
ultralarga, nos temas claro e escuro.
- [x] 0. Este plano aprovado, com D1 a D7, D9 e D10 respondidas — Gustavo, 11/12/2026: "Sim, as recomendadas" (tabela de Decisões); D8 fica com a implementação — commit/run: —
- [x] 1. Rotas e guarda: `[id]/index.tsx` e `[id]/editar.tsx` nos três planos e no modelo; `podeAcessarTela`
  com o `…/editar`; replace de quem só vê; pontos de entrada que vão ao editor (3.1); lista com o clique no nome e
  "Editar" na linha (3.2). A visualização deste passo é a leitura atual. Inclui a migração dos e2e (R4) e o Jest da
  guarda — **implementado em 11/12 na branch `feat/f4-rotas-e-guarda` (base `5c3b9017`), sem commit ainda.** Feito:
  rotas em `dominio/permissoes` (`rotaDaVisualizacao`, `rotaDoEditor`, `rotaDoModelo`, `rotaDoEditorDoModelo`,
  `alvosDoItem`, `abrirPlano`, `visualizacaoDoEditor`); a guarda pede o `*_ALTERAR` no `…/editar` e a
  `GuardaDePermissao` leva quem só vê à visualização com `Redirect` (replace); a leitura atual ganhou "Editar" (botão
  `acao` no topo) para quem pode, no lugar do aviso; o nome na lista é o link "Ver <título>" (`CartaoPlanos` e, no
  Planejamento, `LinhaDaLista rotuloDosTextos`, opção nova e opcional que nenhuma outra tela usa). Evidência (local,
  11/12): `npx tsc --noEmit` ✅; `eslint` dos arquivos mexidos ✅; `jest --findRelatedTests` 208 suítes, 5020 testes ✅
  (depois da correção de 2 expectativas de rota no `CartaoPlanos.modo.test`); e2e `permissoes-da-equipe-01-12` e
  `pasta-e-atualizacao` 65 ✅; os 97 specs que citam as rotas (os migrados e os que usam os ajudantes migrados) 1053
  ✅, 724 pulados (as `capturas-*`, que pedem a pasta de saída) e 10 ❌, todos em `dieta-de-pdf` e `editor-modo-simples`:
  a página é o editor em `…/editar`, carregado, e a falha é de conteúdo (specs desatualizadas que outra frente corrige);
  32 specs da interface mexida sem a rota no texto (Planejamento, ficha, pasta, auditoria, revisão, menu) 778 ✅ e as
  falhas de `auditoria-treinador` e `navegacao-um-lugar-so` (da mesma correção paralela); `revisao-da-atualizacao`
  ajustada ao "Abrir" de quem só vê, 62 ✅; `sem-faixa-vazia` das rotas de plano e modelo, editor e visualização, 102 ✅.
  Não rodaram: as `capturas-*` (puladas) e os de `e2e/marketing/` (só trocam a rota) — commit/run: PR #237 (merge na main, 11/12), CI verde
- [x] 2. Visualização do treino do aluno (casca, sessões, exercícios, séries, cardio, resumo, selo, "Ver como o aluno",
  PDF sem salvar) e e2e — 11/12/2026, branch `front/f4-visualizacao-treino` (base `origin/main` com o #237), sem commit.
  Peças genéricas para os passos 3 a 5: `treinador/plano/TelaDaVisualizacao` (casca: cabeçalho do editor, selo "Somente
  leitura" + visibilidade, "Ver como o aluno", PDF sem salvar, "Editar" só com `*_ALTERAR`) e `visibilidadeDoEstado`;
  `treinador/treino/TreinoEmLeitura` (plano + sessões; `periodo` opcional para os modelos, `unica` para o dia),
  `ExercicioEmLeitura`/`GrupoEmLeitura` e `SeriesEmLeitura` (também na `PreviaDaReceita`). O nome do plano na pasta
  (`CartaoPlanos`) e no Planejamento (`LinhaDaLista` com `hrefDosTextos`) virou `<a href>` sublinhado, com o fundo `sobre`
  no hover, 44 px de alvo nos dois eixos e Enter que abre (antes o `role="link"` sem `href` não abria pelo teclado).
  Evidência: tsc, eslint dos tocados e jest relacionado ✅; e2e `modo-somente-leitura` (novo, 390 e 1280),
  `permissoes-da-equipe-01-12` e `pasta-e-atualizacao` (com teclado e anel de foco nos dois links) 77 ✅;
  `sem-faixa-vazia -g visualização` (8 rotas × 5 resoluções) 40 ✅, com o vão sob o trilho do resumo recolhido aceito só
  em 3440×1440 (`faixaAceitaEm`, motivo na entrada) — commit/run: PR #247 (merge na main, 11/12), CI verde
- [x] 3. Visualização dos modelos de treino (semana e dia) e da receita de séries e metodologia, reaproveitando o passo 2
  — 11/12/2026, branch `front/f4-visualizacao-modelos-treino` (base `bb351cbb`). `treinador/planejamento/VisualizacaoDoModelo`
  (semana e dia com o `TreinoEmLeitura`, séries com o `SeriesEmLeitura`, na casca `TelaDaVisualizacao`; "Editar" só com
  `MODELO_ALTERAR`; sem selo de visibilidade nem PDF, porque modelo não tem) e `treinador/marca/MetodologiaEmLeitura` (o
  arranjo do `CartaoMetodologia` sem campo, ⋯ nem a troca livre, que grava na hora). A rota `modelo/[id]` manda esses
  quatro tipos para a tela nova; dieta, refeição, mobilidade e pacote seguem na leitura antiga até os passos 4 e 5.
  "Aplicar ao aluno" fica só no editor (é escrita). Evidência: tsc e eslint dos tocados ✅; jest relacionado ✅; e2e
  `modo-somente-leitura-modelos` (novo, 390 e 1280) e `permissoes-da-equipe-01-12` 31 ✅; `sem-faixa-vazia` das 7
  visualizações de modelo × 5 resoluções, mais as guardas, 37 ✅, sem exceção nova; regressão do Planejamento,
  `metodologia`, `editor-modelo-paineis` e `modo-somente-leitura` 96 ✅, com o `planejamento-paginacao:48` intermitente,
  que falha igual na base `bb351cbb` (5 de 8). Limitação comum aos passos 2 e 3: voltar do editor pelo navegador pode
  mostrar a versão anterior até recarregar (`useCarregar` não busca de novo ao ganhar foco) — commit/run: este PR
- [ ] 4. Visualização da dieta do aluno e dos modelos de dieta e refeição (com o filtro de ergogênicos, R2) — commit/run: —
- [ ] 5. Visualização da mobilidade do aluno e do modelo no layout do editor; pacote com cada plano levando à leitura dele
  — commit/run: —
- [x] 6. Backend: `ModoSomenteLeituraIntegrationTest` por papel (seção 5). Pode ir junto com o passo 1, porque não muda
  a API — commit/run: PR #246 (merge na main, 11/12), `ModoSomenteLeituraIntegrationTest` 4 ✅ e vizinhos planos/equipe/arquitetura 178 ✅; CI `testar-api` verde
- [ ] 7. Fechamento: Ajuda (`ajuda/conteudo.ts`) e guias em PDF, `AGENTS.md` (rotas e regra do `…/editar`), **22/12: texto da Ajuda aplicado ([miudos-22-12.md](miudos-22-12.md)); o resto continua.**
  `docs/design-e-front.md` (seção da visualização) e a suíte e2e inteira — commit/run: —

## Fora do escopo
- Separar `MODELO_ALTERAR` por tipo de modelo (D2).
- Rota própria para questionário, avaliação física, modelos de contrato e layouts (D9).
- Mudar o 403 para 404 em toda a API (D3), salvo decisão contrária do Gustavo.
- Auditar leituras (quem abriu qual plano): hoje não existe e não foi pedido.

## O que ficou para trás
- Teste de integração da D3 (403 sem `*_LER`, a exceção da trava com 404/403): é o passo 6, não entrou no passo 1.
- O "Ver" discreto dentro do editor: não entrou no passo 2 (o desenho do nome como link entrou); fica para os passos 3 a
  5 ou o 7.
- Passo 2: a visualização do treino não tem a coluna-índice do editor; todos os exercícios ficam abertos numa grade de
  cartões e o painel recolhível é o "Resumo da sessão" (mesma chave do editor). Revisitar se o Gustavo pedir o índice.
- Passo 4: o PDF da dieta pela `FolhaPdfDieta.aoBaixar` e pelo `useAcoesDoPlano.pdf()` salva o rascunho quando o plano
  nunca foi publicado (R1); a visualização da dieta deve chamar o `gerarPdfDoPlano` direto, como a do treino.
