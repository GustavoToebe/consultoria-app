# Ranking, perfil e elos (Frente B)

Situação: Em andamento (B-01 a B-08 feitos; do B-09 o texto legal está aplicado; faltam a bateria completa, a revisão e a PR) · Onde: branch `elo-ranking-perfil` · Atualizado: 28/12/2026

## Objetivo
"Patente" passa a se chamar **elo** em tudo que a pessoa lê; o ranking abre o perfil do colega; o perfil destaca o elo e os três
recordes mais fortes; há uma tela "Elos"; e todo aluno elegível começa no ranking, podendo sair. A imagem de referência citada no
pedido não veio anexada: a composição segue a descrição escrita.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| B1 | Nome | Todo texto visível diz "elo". Código, rotas, enums, chaves JSON e banco continuam `patente` | Gustavo |
| B1a | "rank" e "nível" visíveis | Também viram "elo" ("Melhor elo", "Elo final", "Ver elo, insígnias e recordes"). "Nível" de permissão e de título (montador) não muda | Proposta (segue o "nome único") |
| B5 | Participação | Nasce ligada e liga uma vez para quem já existe. Depois, quem sair fica fora | Gustavo |
| B5a | Migration do B5 | Coluna nova `fora_do_ranking` (nasce falsa), sem `UPDATE`: aditiva, sem parada. `participa_do_ranking` deixa de ser lida e sai num deploy seguinte | Proposta, a confirmar (P2) |
| B5b | Aluno sem usuário de acesso | Fora do ranking (nunca veria o aviso nem poderia sair) | Proposta, a confirmar (P3) |
| B3a | XP e posição no perfil | Só se o dono do perfil participa **e** quem olha também participa (ou é o próprio) | Proposta, a confirmar (P4) |
| B3b | "Ver todos os recordes" | A lista inteira (hoje a API corta em 10) | Proposta |
| B4a | Contagem por elo | Todos os alunos ativos da consultoria, inclusive quem está fora do ranking; só o número | Gustavo (só o número) · Proposta (quem conta) |
| B4b | E5 de `gamificacao-explicada` ("sem número de outros alunos") | Revogada pelo B4 | Gustavo |
| B6a | Acesso desativado ou pausado (MANUAL ou ATRASO) | Fora do ranking e da contagem de participantes; no perfil e na foto do colega é 404 e sai da lista de colegas. A contagem por elo não muda | Revisão de privacidade (28/12) |
| B6b | Sair com o acesso travado | `PUT .../ranking/participacao` passa nas três travas só para `participa=false`. O app travado não oferece a saída (nenhuma tela nova) | Revisão de privacidade (28/12) |
| B6c | Exportação LGPD | `participaDoRanking` é a mesma regra do resumo; `saiuDoRanking` à parte | Revisão de privacidade (28/12) |
| B6d | Menor ou sem data com perfil aberto | Colega não recebe `semanasSeguidas`; `recordes` e `maisFortes` só das 10 maiores cargas. O dono vê tudo | Revisão de privacidade (28/12) |
| B7 | Cores do Ferro e da Prata | Ferro `#776559` (luz `#AD9584`, claro `#DCCDC2`); Prata `#647687` (luz `#E4EEF7`, claro `#FFFFFF`). O resto não muda | Gustavo (29/12) |
| B8 | Duas listas, já na pré-temporada | "Pré-temporada" (de 04/01/2027 em diante, "Temporada") e "Este mês", sem setas; o elo aparece nas duas. A primeira soma todo o XP até aqui (a conta do elo); a do mês ordena só pelo XP do mês, com "Conta só o XP de <mês>. O elo é o da pré-temporada." (depois, "da temporada"). O perfil usa a primeira. API e app. Substitui a linha do mês sem o elo | Gustavo (29/12, noite) |
| B5c | Sem data de nascimento | O aluno preenche em Meus dados só quando está vazia; corrigir é com o treinador | Proposta, a confirmar (P1) |

## Onde o pedido não bate com o código
1. **Migrations:** além de V297 a V366, a lista de PRs abertas tem V370, V380 e V381. A CI recusa número menor ou igual à maior da
   `main`. Usar o provisório **V390** e renumerar no merge.
2. **Meus dados não tem data de nascimento** (`MeusDadosRequest`/`Response` e `DetalheMeusDados`): o atalho pedido levaria a uma tela
   sem o campo. Hoje o aluno só a informa pela anamnese com destino `DATA_NASCIMENTO` (preenche o vazio). Ver B5c.
3. **Não existe filtro "sem data de nascimento"** na lista de Alunos: é novo.
4. **Push e sino não dizem "patente"** ("Você chegou à Prata!", "Conquista nova", "Temporada"): nada a trocar neles.
5. **A busca da Ajuda no app não tem dicionário** (`ajuda/busca.ts` usa `includes`). Precisa de sinônimos novos, e "elo" tem de casar
   por começo de palavra, senão acha "modelo" e "pelo".
6. **O colega hoje nunca recebe XP** (regra em `ColegasDaComunidadeService` e nos docs). O B3 muda a regra para XP e posição.
7. `PatenteComEnfeites` não tem brilho parado; o brilho existente é o halo animado da comemoração (`patente/pecas.tsx`).
8. Com o B5, `participa_do_ranking` não basta mudar no SQL: o campo Java nasce `false` e o Hibernate o grava no `INSERT`, e quem não
   tem linha conta como fora em `ranking()`, `alunosNaExplicacao` e `exportar()`. Com o B5a, os três passam a tratar "sem linha" como
   participando.

## O que já existe e será reaproveitado
| Para | Peça |
| --- | --- |
| Símbolos | `ui/Patente`, `ui/EnfeitesDaPatente.PatenteComEnfeites` |
| Tela Elos | `gamificacao/explicacao/CartaoDasPatentes` + `DetalheDaPatente`, `GET /aluno/gamificacao/regras`, `progressoDaPatente` |
| Perfil | `comunidade/FolhaPerfilDoColega`, `SecoesDoPerfilDoColega`, `ColegasDaComunidadeService` |
| Mais fortes | `RecordesService.maioresCargas` (regra estrita, só séries de antes de hoje) |
| Posição | o cálculo de `GamificacaoService.ranking` (extraído em método, sem segunda conta) |
| Quem fica fora | `GamificacaoService.podeParticipar`, `RegrasDoPerfil` |
| Aviso no Início | `aluno/inicio/AvisosDoInicio` + `CartaoDeAviso` |
| Interruptor em Meu perfil | o mesmo "Salvar perfil" em etapas de `DetalheMeuPerfil` (como a moldura) |
| Sair e entrar | `PUT /aluno/gamificacao/ranking/participacao` (já existe; é o estado único) |
| Movimento reduzido | `ui/useMovimentoReduzido` |

## Regras de quem fica fora (sempre no servidor)
- Elegível ao ranking: ativo, não anonimizado, com usuário (B5b), acesso não desativado nem pausado (B6a), data de nascimento, 18 anos ou mais e perfil não reservado.
- Aparece: elegível, `fora_do_ranking = false`, gamificação e ranking ligados na consultoria.
- Motivo de não poder, mandado pronto (o app não deduz): `impedimentoDoRanking` = `SEM_DATA` | `MENOR` | `RESERVADO` | nulo, nesta
  ordem de prioridade.
- Quem completa 18 anos, preenche a data ou deixa de reservar passa a aparecer, e vê o aviso se ainda não viu. Quem saiu não volta.
- Perfil reservado continua como hoje: o colega só recebe o nome.
- Nunca peso corporal, medidas, dieta nem saúde em nenhuma resposta nova. Data de nascimento nunca vai a outro aluno.
- Isolamento: consultas novas por JPQL com `@TenantId`; colega de outra consultoria segue 404.

**Efeito de preencher a data:** quem nunca escolheu reservar ou não (`perfil_reservado` nulo) e informa uma data de 18 anos ou mais
passa a ter o perfil visível aos colegas, além de entrar no ranking. A tela diz isso antes de salvar.

## Contrato da API
| Rota | Mudança |
| --- | --- |
| `GET /aluno/gamificacao` | + `impedimentoDoRanking`, `avisoDoRanking` (booleano: elegível, participando, ranking ligado e ainda não visto). `participaDoRanking` nasce verdadeiro |
| `POST /aluno/gamificacao/ranking/aviso/visto` (nova) | Sem corpo, 204, idempotente. Chamada quando a folha do aviso aparece para o aluno |
| `PUT /aluno/gamificacao/ranking/participacao` | Mesmo corpo; não grava o visto. "Não quero aparecer" usa esta |
| `GET /aluno/gamificacao/ranking` | cada posição + `autorId` (id de usuário) e `patente` `{codigo, nome, divisao}` (o elo atual, mesmo vendo mês passado); raiz + `impedimentoDoRanking` |
| `GET /aluno/gamificacao/regras` | `patentes[].total` passa a vir para o aluno; `alunos` e `ranking.participantes` continuam nulos |
| `GET /aluno/comunidade/perfis/{autorId}` | + `semanasSeguidas` (com gamificação ligada); + `ranking` `{periodo, xp, posicao, preTemporada}` (ausente fora das condições de B3a; `posicao` nula sem XP); + `maisFortes` `[{exercicio, carga}]` (até 3); `recordes` sem o corte de 10. Reservado para quem vê: nada disso |
| `GET`/`PUT /aluno/comunidade/perfil/recordes` (nova) | `GET`: `{escolhidos: [exercicioId], opcoes: [{exercicioId, nome, carga}]}`. `PUT`: `{exercicios: [exercicioId]}`, 0 a 3, vazio = automático; repetido, mais de 3 ou sem recorde = 422 `PERFIL_INVALIDO` no campo. Rota à parte para o `GET /perfil` (lido no topo da Comunidade) não passar a ler o histórico de séries |
| `GET /alunos?semNascimento=true` | filtro novo (`ALUNO_LER`, mesmo escopo da lista) |
| `GET /consultoria/gamificacao/regras` | + `semDataDeNascimento` (inteiro, alunos ativos no mesmo escopo da lista); nulo para o aluno |
| `GET`/`PUT /aluno/meus-dados` (depende de P1) | resposta + `dataNascimento`; o `PUT` só grava se o cadastro está vazio (como o CPF), com a validação de `FaixaDeData.REGISTRO` |

Detalhes:
- Período do XP no perfil: sempre o da temporada ou da pré-temporada (B8). Virada em 04/01/2027 pelo
  `RelogioDaGamificacao`; o app continua sem calcular data.
- "Mais fortes": os escolhidos que ainda têm recorde e existem na biblioteca, na ordem escolhida; o automático completa até 3 com as
  maiores cargas, sem repetir. Escolhido que sumiu não é erro. Sai da lista **completa** de `maioresCargas`. Regra pura em
  `RegrasDoPerfil`, com teste.

## Migration (provisória V390, só aditiva)
| Tabela | Coluna | Uso |
| --- | --- | --- |
| `gamificacao_aluno` | `fora_do_ranking boolean NOT NULL DEFAULT false` | escolha de sair; substitui `participa_do_ranking` |
| `gamificacao_aluno` | `ranking_avisado_em timestamptz` | aviso único |
| `aluno` | `perfil_recordes varchar(200)` | até 3 ids escolhidos (mesmo padrão de `perfil_destaques`); limpa na anonimização e sai na exportação |

- **Efeito sobre quem já saiu:** hoje não se separa "nunca entrou" de "saiu"; com a coluna nova todos os elegíveis passam a participar
  uma vez, inclusive quem tinha saído. Quem sair depois fica fora.
- **Rollback:** a versão anterior volta a ler a coluna antiga (quase todos falsos, ou seja, fora). Quem tinha entrado antes e saiu
  depois desta entrega reapareceria: antes de voltar, desligar `participa_do_ranking` de quem tem `fora_do_ranking`.
- **Alternativa literal** (P2): `SET DEFAULT true` + `UPDATE` na coluna atual. O classificador marca `quebra` (API parada cerca de
  1 min no deploy) e contraria o "migration só aditiva".

## Textos legais (aprovados e aplicados em 28/12, `Termos.VERSAO` 2026-12-28)
Junto entraram as três frases do cardio (dados de saúde, treino e exclusão).
Base: a versão que está na PR aberta (`Termos.VERSAO` 2026-12-24, commit 786a4af36), não a da `main`. Uma única troca de versão,
junto com a daquela PR se ainda der tempo. Trocar a versão pede novo aceite a todos; até lá o assistente não lê saúde do aluno.
**O B5 só vai ao ar com este texto aprovado e publicado.** `termo-de-uso.md` e `site/` não citam ranking nem comunidade: sem mudança.

`aviso-de-privacidade.md`:

| Seção | Antigo | Proposto |
| --- | --- | --- |
| §2, item "Cadastro" | "**Cadastro:** nome, e-mail e telefone." | "**Cadastro:** nome, e-mail, telefone e, se informada, data de nascimento, usada para saber se você é maior de idade na comunidade e no ranking." |
| §2, item novo depois de "Treino" | (não há) | "**Comunidade:** apelido, foto de perfil, publicações e comentários, preferências do perfil (destaques, recordes em destaque, cor e moldura) e a sua participação no ranking." |
| §3, 1º parágrafo | "Somente para montar e acompanhar o seu treino e a sua dieta, mostrar o seu histórico, enviar lembretes do aplicativo e manter o serviço seguro." | "Somente para montar e acompanhar o seu treino e a sua dieta, mostrar o seu histórico, enviar lembretes do aplicativo, manter a comunidade, as conquistas e o ranking entre os alunos da consultoria e manter o serviço seguro." |
| §4, **nota interna** (o aluno não lê: `Termos` a retira do texto servido) | (não há) | "[REVISAR COM ADVOGADO: base legal para exibir o aluno no ranking sem pedido prévio, com saída a qualquer momento]" |
| §5, 1º parágrafo | "Com o seu treinador e a equipe da consultoria que acompanham você, conforme as permissões de cada pessoa. Nenhum outro aluno vê os seus dados." | "Com o seu treinador e a equipe da consultoria que acompanham você, conforme as permissões de cada pessoa. Outros alunos da mesma consultoria veem só o que está em **Comunidade e ranking**, abaixo." |
| §5, parágrafo novo | (não há) | "**Comunidade e ranking.** Os colegas veem o seu nome do jeito que você escolher e o que você publicar ou comentar. Com o perfil visível, veem também foto, elo e temporadas anteriores, semanas seguidas e número de treinos, destaques, emblemas, medalhas, dias treinados nos últimos 30 dias, maiores cargas e as redes que você ligar. Você pode reservar o perfil quando quiser; reservado, ele mostra só o nome. Menores de 18 anos e quem não tem data de nascimento não entram no ranking. Se a consultoria usar o ranking, maiores de 18 anos com o perfil visível entram automaticamente: quem participa vê o nome, o elo, o XP e a posição uns dos outros. Você pode sair quando quiser, no ranking ou em Meu perfil. O aplicativo mostra quantos alunos estão em cada elo, sem dizer quem. Peso, medidas, dieta e saúde não aparecem para os colegas." |

**Complemento na mesma versão (28/12).** §2 lista CPF, endereço, cobranças (com o responsável financeiro) e contrato e os usos
da data de nascimento; §3 cita parabéns, cobranças e contrato; §5 diz que o nome
aparece em voto de enquete e placar de desafio e campeonato (também com o perfil reservado) e quem fica escondido; §7 diz o que
fica depois de anonimizar ou excluir (cobranças e contrato assinado, por 5 anos contados como em `GuardaDoContratoAssinado`). Texto vigente:
`resources/termos/aviso-de-privacidade.md`. A revisão jurídica confere estes trechos antes de publicar.

**Ajuste da revisão independente (28/12).** (A exigência do aceite foi substituída por "Aviso visto antes de aparecer", abaixo.) Só entra no ranking (lista, posição, XP e contagem) quem aceitou a versão vigente
do aviso; o perfil não abre pelo mural para quem está fora (`autorEhAluno` falso em post e comentário); o vídeo de campeonato de
quem está fora fecha para os colegas, com o nome no placar; o aviso ganhou sexo, redes sociais, medidas da avaliação física e a
regra do perfil que começa visível ou reservado.

## Textos de produto
- "Só quem escolhe participar" sai de: `RankingDeXp`, `treinador/gamificacao/OQueOAlunoVe`, `dominio/explicacaoDaGamificacao`,
  `ajuda/conteudo.ts` (Gamificação e Ranking), `ajuda-do-assistente.json` e PDFs (gerados), `docs/regras`.
- `AJUDA_DO_RESERVAR`: "nível" vira "elo" e passa a dizer que reservar tira do ranking.
- Busca do app: "patente", "rank", "nivel" e "elo" acham o assunto; "elo" não acha "modelo".
- Over: `SINONIMOS` ("patente: elo", "rank: elo ranking", "nivel: elo", "gamificacao" e "conquista" com "elo"), descrição e rótulos do
  resultado de `ver_gamificacao_aluno` (`patente`, `proximaPatente`, `xpEPatenteSao` são texto lido pelo modelo: viram "elo") e o
  rótulo do recurso `retorno`. Conferir que "elo" não casa "elogio".
- Concordância: "o elo", "seu elo", "o elo Ouro".

## Passos
Todos esperam a PR do Over entrar e o rebase (pedido). "Toca PR aberta" marca quem escreve em arquivo da lista de PRs abertas.
Testes: cada passo roda só os seus; a bateria completa é do B-09. Arquivo não listado não se edita; faltando algum, avisar o
coordenador.

- [ ] **B-00. Portão** (coordenador): respostas P1 a P5, texto legal aprovado, PRs abertas na `main`, rebase, conferir a maior
  migration. — superado para a API em 28/12: Over e posts na `main`, P1 a P4 pelas sugestões; o texto legal (P5) foi aprovado
  e aplicado depois (ver "Textos legais"). — commit: —
- [x] **B-01. API da gamificação e migration** (executor) · depende: B-00 · toca PR aberta: sim (testes de migration) — commit: `84520cbd6`
  - Arquivos: `V390__ranking_para_todos.sql` (nova); `gamificacao/{GamificacaoAluno, GamificacaoAlunoRepository, GamificacaoService,
    GamificacaoDtos, AlunoGamificacaoController}.java`; testes `GamificacaoIntegrationTest`, `GamificacaoRegrasIntegrationTest`,
    `TemporadaIntegrationTest`, `FlywayMigrationIntegrationTest`, `PapeisBancoIntegrationTest`.
  - Entrega: contrato das rotas de gamificação, contagem sem nomes, `semDataDeNascimento`, método público de posição/XP de um aluno
    (para o B-02), exportação com o aviso visto, "moldura é a do elo".
  - Testes: isolamento; menor, sem data, reservado, sem usuário; saiu e continua fora; aviso uma vez só (dois aparelhos) e quem fica
    elegível depois; ranking e gamificação desligados; dois modos e virada em 04/01/2027; aluno sem linha participa; `alunos` nulo
    para o aluno. Mudam porque a regra mudou: participação nascer falsa e `total` nulo para o aluno.
- [x] **B-02. API do perfil** (executor) · depende: B-01 · toca PR aberta: sim (`Aluno.java`, `PrivacidadeIntegrationTest`) — commit: `84520cbd6`
  - Arquivos: `comunidade/{ColegasDaComunidadeService, PerfilDoAlunoService, RegrasDoPerfil, AlunoComunidadeController,
    ComunidadeService}.java`, `comunidade/dto/ComunidadeDtos.java`, `alunos/Aluno.java`; testes `ColegasDaComunidadeIntegrationTest`,
    `PerfilDoAlunoIntegrationTest`, `RegrasDoPerfilTest`, `PrivacidadeIntegrationTest`.
  - Testes: XP e posição só nas condições de B3a; reservado não recebe nada novo; escolhido que sumiu, automático completa, "voltar ao
    automático", 422; fora do top 10; anonimização e exportação; outra consultoria 404.
- [x] **B-03. API de alunos e Meus dados** (executor) · depende: B-00 (Meus dados: P1) · toca PR aberta: sim (`AlunoController`,
  `AlunoService`) — commit: `84520cbd6`
  - Arquivos: `alunos/{FiltrosDaListaDeAlunos, AlunoController, AlunoService, MeusDadosDoAlunoService}.java`,
    `alunos/dto/{MeusDadosRequest, MeusDadosResponse}.java`; testes `AlunoFiltrosIntegrationTest`, `MeusDadosDoAlunoIntegrationTest`,
    `AlunoDataDeNascimentoIntegrationTest`. Conferir os chamadores do record `Pedido`.
  - Testes: filtro por consultoria e pela trava "só os próprios"; o aluno preenche o vazio e não troca o gravado.
- [x] **B-04. Contratos e regras do app** (executor) · depende: contrato acima · toca PR aberta: sim (`rotas.ts`, `tipos.ts`,
  `api-falsa.ts`, `configuracoes.ts`, `telas.ts`) — commit: `d3c8e1b2f`
  - Arquivos: `app/src/api/{gamificacao.ts, gamificacaoTipos.ts, comunidade.ts, comunidadeTipos.ts, rotas.ts, tipos.ts}`;
    `app/src/dominio/{gamificacao, explicacaoDaGamificacao, perfilDoColega, perfilDaComunidade, contaDoAluno, meusDados,
    filtrosDeAlunos, arranjoDoMural, comemoracaoDaPatente, configuracoes, telas}.ts` e os testes deles;
    `app/src/ajuda/{busca.ts, busca.test.ts}`; `app/e2e/{api-falsa.ts, regrasDaGamificacao.ts}`.
- [x] **B-05. Ranking e tela Elos** (executor-front) · depende: B-04 · toca PR aberta: não — commit: `d3c8e1b2f`
  - Arquivos: `aluno/conquistas/{RankingDeXp, TelaDeConquistas, ComoFunciona, CartaoDaPatente, SuasTemporadas}.tsx`,
    `gamificacao/PainelDaPatente.tsx`, `gamificacao/explicacao/{CartaoDasPatentes, DetalheDaPatente}.tsx`, novos
    `gamificacao/explicacao/{FolhaDosElos, FaixaDosElos}.tsx`, `app/aluno/comunidade.tsx`; e2e `gamificacao.spec.ts`,
    `gamificacao-explicada.spec.ts`, `temporadas.spec.ts`, `patente.spec.ts`, `comunidade.spec.ts`.
  - Ranking: linha com posição, símbolo, nome, elo escrito, XP e seta, 44 px, abre `FolhaPerfilDoColega`; embaixo "Todos os elos"
    com os 8 e "Ver"; sem data, "Complete sua data de nascimento para entrar" com atalho para Meus dados; `MENOR` e `RESERVADO` com
    texto próprio, sem citar idade.
  - Elos: variante do aluno em `CartaoDasPatentes` (Lenda em cima, contagem, contorno, "Você está aqui", quanto falta; tocar abre o
    elo grande, animado, com III, II e I; movimento reduzido; sem confete). A visão do treinador **não muda**. Abre pelo ranking,
    cartão do Início, Conquistas; "Como funciona" embute a mesma variante (sem folha sobre folha). Valores sempre da API.
- [x] **B-06. Perfil** (executor-front) · depende: B-04 · toca PR aberta: não — commit: `d3c8e1b2f`
  - Arquivos: `comunidade/{FolhaPerfilDoColega, SecoesDoPerfilDoColega, ListaDeColegas, NumerosDoAluno}.tsx` e os testes,
    `aluno/conta/{DetalheMeuPerfil.tsx, DetalheMeuPerfil.test.tsx}`; e2e `perfil-do-colega.spec.ts`, `perfil-comunidade.spec.ts`.
  - Topo com elo grande, enfeites e brilho, nome, elo e posição; três números (XP do período, semanas seguidas, treinos); "Mais
    fortes" e "Ver todos os recordes". No próprio perfil sai o `CartaoDaPatente` (repetiria o topo). Em Meu perfil: escolha dos 3,
    "Voltar ao automático" e o interruptor "Aparecer no ranking" (desabilitado com o motivo; salva depois do perfil).
- [x] **B-07. Aviso, Meus dados e telas do treinador** (executor-front) · depende: B-04 · toca PR aberta: sim (`TelaDaConta.tsx`)
  — commit: `d3c8e1b2f`
  - Arquivos: `aluno/inicio/AvisosDoInicio.tsx`, novo `aluno/inicio/useAvisoDoRanking.ts`, `aluno/inicio/{CartaoDeAviso.tsx, CartaoDeAviso.test.ts}`,
    `aluno/conta/TelaDaConta.tsx`, `app/aluno/index.tsx` (se precisar),
    `aluno/conta/DetalheMeusDados.tsx`, `treinador/gamificacao/{TelaGamificacao, OQueOAlunoVe}.tsx`,
    `gamificacao/explicacao/{CartoesDasRegras, AlunosDaPatente}.tsx`, `treinador/SeletoresDosFiltrosDeAlunos.tsx`,
    `treinador/gamificacao/{CartaoGamificacaoDoAluno, TemporadasDoAluno}.tsx`,
    `app/treinador/alunos/index.tsx`; e2e `meus-dados-aluno.spec.ts`, `aluno-layout-inicio.spec.ts`, `temporadas-treinador.spec.ts`.
  - (Substituído por "Aviso visto antes de aparecer": virou folha no Início.) Aviso: "Você está no ranking. Os colegas veem seu nome, elo e XP." com "Ver ranking" e "Não quero aparecer", só online. O
    `CartaoDeAviso` hoje tem uma ação só (ou um link): ganha a segunda.
  - Meus dados: campo da data (só quando vazia), com o efeito dito antes de salvar, e o atalho `?secao=meus-dados` (hoje
    `TelaDaConta` só abre `meu-perfil`, `aparencia` e `academia`).
  - Treinador: "N alunos sem data de nascimento" abre `/treinador/alunos?meus=false&semNascimento=true`; some com N = 0.
- [x] **B-08. Textos restantes, Ajuda, Over e docs** (executor) · depende: B-01 a B-07 · toca PR aberta: sim (`conteudo.ts`, ajuda
  JSON, `FerramentasDeModulos`, docs/regras) — commit: — (feito em 28/12, sem commit; os e2e ajustados não foram executados)
  - Arquivos: `app/src/ajuda/{conteudo.ts, conteudo.test.ts, tutorial.ts, tutorial.test.ts}`, `aluno/conquistas/EmblemasDoAluno.tsx`, `aluno/conquistas/patente/*`
    (só texto), `aluno/cartao/exportarCartao{,.web}.ts` (só texto), `ui/Patente.tsx` (só rótulo); `ajuda-do-assistente.json` (`node scripts/guias/gerar-ajuda-do-assistente.mjs`) e
    `app/public/guias/*.pdf` (`node scripts/guias/gerar.mjs`); `FerramentasDeAjuda.java`, `FerramentasDeModulos.java` e os testes
    (`FerramentasDeAjudaTest`, `FerramentasDeModulosTest`, `AgenteModulosIntegrationTest`);
    `docs/regras/{api-crm-e-comunidade, app-aluno-e-dieta, app-voltar-e-filtros, api-aluno-ficha-e-dados,
    api-integracoes-e-plataforma}.md`. Não editar `novidades/gerado`.
  - Aceite: nenhum texto visível com "patente" ou "rank" (grep), fora chaves e nomes internos.
- [ ] **B-09. Texto legal e integração** (coordenador) · depende: B-08 e texto aprovado · toca PR aberta: sim — commit: —
  - Arquivos: `termos/aviso-de-privacidade.md`, `termos/Termos.java`, `AvisoDePrivacidadeDaIaTest.java`, `docs/planos/README.md` e os e2e sem
    dono acima que ainda citem o texto antigo.
  - Bateria completa, revisão independente (migration, isolamento e LGPD) e PR única (API e app juntos) listando os trechos legais e
    os testes que mudaram por mudança de regra. Larguras 360 a 3440, claro e escuro.

**Como ficou a API (28/12, `84520cbd6`).** Migration **V372** (era V392; renumerada ao entrar na fila). Além do contrato acima: `PUT
/aluno/meus-dados` com data diferente da gravada dá 409 `DATA_NASCIMENTO_SO_PELO_TREINADOR`; o `PUT .../perfil/recordes` devolve o
mesmo corpo do `GET` e gasta o balde `comunidade`; `POST .../ranking/aviso/visto` só grava com o aviso pendente; a exportação
ganhou `gamificacao.rankingAvisadoEm` e `comunidade.perfil.recordesEmDestaque`. Fora da lista do passo mudaram só
`FerramentasDeModulosTest` (construtor do `Resumo`) e `api-migrations.md`.

Ondas: B-01 + B-03 · B-02 + B-04 · B-05 + B-06 + B-07 · B-08 · B-09. Nenhum arquivo tem dois donos na mesma onda
(`gamificacao-explicada.spec.ts` é do B-05; se o B-07 precisar mudá-lo, devolve ao coordenador). Caminhos sem prefixo são de
`app/src/` (ou de `api/src/main/java/br/com/treinos/api/` nos passos de API).

**Quem os colegas não veem (28/12, decisão do Gustavo).** Contrato pendente vencido e período encerrado escondem também o
perfil, a foto e o nome na lista de colegas, com a mesma regra do ranking (`comunidade/ForaDaComunidade`); perfil e foto dão 404 de
inexistente. Testes em `ColegasDaComunidadeIntegrationTest` e `GamificacaoIntegrationTest`.

**Quem sai do ranking (28/12, decisão do Gustavo).** Além de desativado e pausado por atraso: contrato pendente com o prazo
vencido (`TravaPorContrato`; contrato ainda no prazo não tira) e período de acesso encerrado (`PoliticaDeAcesso`). Vale na lista, no XP
e posição do perfil, na contagem de participantes, no resumo e na exportação; ao resolver, volta sozinho. A contagem por elo
não muda.

**Aviso visto antes de aparecer (28/12, condições finais do dono).**
- Aos colegas (lista, XP e posição do perfil, contagem de participantes e o que é novo no perfil) o aluno só aparece com
  `ranking_avisado_em`; o próprio se vê normalmente. O ranking deixou de exigir o aceite dos termos (o aceite da versão nova
  continua sendo a porta do app). `PUT .../participacao` não grava mais o visto.
- O aviso virou uma folha no Início (`aluno/inicio/AvisoDoRanking`) com "Não quero aparecer" e "Ver ranking" de mesmo peso; o
  visto é gravado quando ela aparece.
- Quem tinha saído: não dá para identificar (`participar` nunca auditou e `participa_do_ranking` nasce falso, V229), então todos
  recebem a saída à vista.
- Texto de privacidade: aprovado com as quatro frases de `e1b4381fe` e a troca do §5 ("depois de ver o aviso no aplicativo");
  saiu "O ranking só mostra quem aceitou este aviso". `VERSAO` 2026-12-28, uma troca só.
- Na mesma troca de versão entrou o trecho "Avisos pelo WhatsApp (opcional)" (§5), só sobre avisos. A tela da equipe com o
  histórico é de outra entrega: hoje a equipe só o vê na exportação de dados do aluno, sem o motivo.
- Com o ranking desligado na consultoria ninguém vê o aviso: o colega recebe o perfil no formato de antes.
- Contagens para o dono (só leitura, antes da V372): `handoff-relatorios/pendencias-28-12/contagem-ranking.sql`.

- [ ] **B-10. Cores do Ferro e da Prata e "Este mês" sem elo** (executor, 29/12, branch `elos-e-ranking`; B7; a parte do elo foi
  substituída pelo B-11): `tema/tokens.ts`, `aluno/conquistas/RankingDeXp`, `dominio/gamificacao`, Ajuda e `e2e/temporadas.spec.ts`.
  — commit: —
- [ ] **B-11. Elo nas duas listas, já na pré-temporada** (executor, 29/12, branch `ranking-pre-temporada`; B8): `api/gamificacao`,
  `aluno/conquistas/RankingDeXp`, `dominio/{gamificacao, explicacaoDaGamificacao}`, Ajuda, `TemporadaIntegrationTest` e e2e. — commit: —

## Riscos
- O B5 depende do texto legal publicado.
- O perfil passa a calcular o ranking a cada abertura (limite de 300 por hora já existe). `shortcut:` medir antes de cachear.
- A lista de PRs abertas é uma foto de hoje: refazer a interseção no rebase.

## Perguntas ao Gustavo
| # | Pergunta | Sugestão |
| --- | --- | --- |
| P1 | O aluno pode preencher a própria data de nascimento? Ela decide quem é menor e, para quem nunca escolheu, preencher também torna o perfil visível aos colegas | Sim, só quando vazia; correção pelo treinador |
| P2 | Migration aditiva com coluna nova, ou mudar a coluna atual com cerca de 1 min de parada? | Coluna nova |
| P3 | Aluno sem acesso ao app entra no ranking? | Não |
| P4 | Quem saiu do ranking vê XP e posição dos outros pelo perfil? | Não |
| P5 | Aprova os textos do aviso de privacidade e o novo aceite de todos? | Sim, na mesma troca de versão da PR aberta |

## Fora do escopo
- Mudar pontos, faixas dos elos ou emblemas; prêmio por ranking; push novo; renomear qualquer coisa interna.
- Remover a coluna `participa_do_ranking` (deploy seguinte).

## O que ficou para trás
- Coluna `participa_do_ranking` sem uso até o deploy seguinte (pendência solta).
