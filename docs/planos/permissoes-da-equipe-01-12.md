# Permissões da equipe (01/12)

Situação: Em andamento · Onde: branch permissoes-da-equipe (saída de origin/main be46ab01), sem commit · Atualizado: 01/12/2026 (revisão aplicada sobre 41926f67, sem commit)

## Objetivo
Pedidos das reuniões de 28 e 30/11 (perfil de treinador de verdade, o do Bruce): perfil com a trava "vê e edita só os próprios
alunos" aplicada no servidor (R1128-C38), descrições de permissão que dizem o que cada caixa faz (R1128-C42, C44), publicar na
Comunidade (R1130-C84), leitura de modelos de mobilidade e de "Outros" só com a permissão de ler (R1130-C26 a C28) e a prova de que
mudar o perfil vale na próxima requisição. Este arquivo cobre a parte da API e dos dois arquivos de catálogo; a tela é de outro agente.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Coluna | `perfil.so_proprios_alunos boolean NOT NULL DEFAULT false` (V126) e `ck_perfil_so_proprios_sem_acesso_total CHECK (NOT (acesso_total AND so_proprios_alunos))`: o Administrador nunca tem a trava | desenho do pedido |
| D2 | "Próprio aluno" | `aluno.responsavel_id` = usuário autenticado (o mesmo critério do `?meus=true`); aluno sem responsável não é de ninguém | desenho do pedido |
| D3 | Onde a trava é lida | autoridade `ESCOPO_SO_ALUNOS_PROPRIOS` (sem `PERM_`, fora do catálogo) montada por `PermissoesDoUsuario.autoridades` do perfil lido do banco a cada requisição; nunca do token; não entra em `codigos()` (teto, `/eu.permissoes` e paridade não mudam) | executor |
| D4 | Peça única | `alunos/AlunosDoEscopo` (`exigir`, `exigirTodos`, `alcanca`, `responsavel`, `recortar`, `responsavelDoFiltro`) + `alunos/TravaDosAlunosProprios` (interceptor) para o que vem no caminho | executor (desvio: o pedido falava de uma peça; ficaram duas classes no mesmo pacote, a regra numa só) |
| D5 | Resposta | aluno de outro responsável = 404 igual ao de outra consultoria (mesmo código e mensagem do id inexistente: cada recurso de `RECURSOS` leva a mensagem do serviço dele); no lote item a item, o mesmo `NAO_ENCONTRADO`/`COBRANCA_NAO_ENCONTRADA` do id inexistente | desenho do pedido |
| D15 | Exceção à regra "só `pagamentos/` lê `CobrancaAluno*`/`ContratacaoAluno*`" | `TravaDosAlunosProprios.RECURSOS` lê, em JPQL de texto (o `ArquiteturaTest` não enxerga), só o `alunoId` de cobrança, contratação e acordo para autorizar; nunca situação de pagamento ("atraso nunca bloqueia" continua) | executor |
| D6 | Listas | com a trava o "Meus" é forçado; filtrar por outro responsável ou "sem responsável" não acha ninguém (não devolve os próprios) | executor |
| D7 | Rotas sem recorte | `/numeros`, `/financeiro/numeros`, `/financeiro/alunos-em-atraso`, `/financeiro/conferencias`, `/financeiro/exportacao*`, `/importacoes*` e `/auditoria*` (e também `/financeiro/lancamentos*` e `/inscricoes/indicadores`) respondem 403 `PERMISSAO_NEGADA` com a trava (contam ou nomeiam todos; a importação casa e sobrescreve aluno de qualquer responsável) | executor, **Gustavo confirma** |
| D8 | Agenda | com a trava, lista e resumo só do próprio membro; abrir/alterar compromisso só o dele; marcar exige todos os alunos próprios | executor, **Gustavo confirma** |
| D9 | Teto | a trava reduz poder: perfil travado cabe no teto de qualquer um; perfil sem trava não cabe no teto de quem está travado (não cria, não edita, não atribui, não convida, não desliga) | desenho do pedido |
| D10 | Campo ausente no PUT | `soAlunosProprios` ausente mantém o gravado (o app que não conhece o campo não destrava); ausente ao criar = falso | executor |
| D11 | Sessão | ligar a trava derruba as sessões e sobe o `cv` de quem usa o perfil, como tirar permissão; desligar não derruba | desenho do pedido |
| D12 | Auditoria | sem ação nova: `PERFIL_ALTERADO` ("Editou um perfil.") já cobre | desenho do pedido |
| D13 | C84 Comunidade | não é defeito de código: publicar post (`POST /comunidade/mural`) exige `COMUNIDADE_MODERAR` por desenho (V069 a deu a quem tinha `TREINO_ALTERAR` e ao Treinador padrão das consultorias novas); perfil criado sem marcá-la não publica. Só a descrição mudou: "Publicar e moderar: ..." | executor |
| D14 | C26 a C28 | sem defeito na API: `GET /receitas/{id}` pede só `MODELO_LER` (inclui MOBILIDADE), `/ergogenicos` só `ERGOGENICO_LER`, a mobilidade do aluno só `TREINO_LER`; testado | executor |

## Passos
- [x] 1. V126, `Perfil.soAlunosProprios`, `PerfilRequest`/`PerfilResponse.soAlunosProprios`, `/eu.perfil.soAlunosProprios` — commit: —
- [x] 2. `EquipeService`: teto com a trava, duplicar leva a trava, ligar derruba sessões — commit: —
- [x] 3. `AlunosDoEscopo` + `TravaDosAlunosProprios` + portas abaixo — commit: —
- [x] 4. Descrições do catálogo (API e espelho do app) — commit: —
- [x] 5. Testes: `SoAlunosPropriosIntegrationTest`, `TravaDosAlunosPropriosCoberturaTest`, totais das migrations — commit: —
- [ ] 6. Tela do perfil (caixa "Só os próprios alunos") e esconder "Todos" com `/eu.perfil.soAlunosProprios` — outro agente

### Portas travadas
| Porta | Onde |
| --- | --- |
| Toda rota com `{alunoId}` ou sob `/alunos/{id}` (ficha, PUT, situação, acesso, convite, pausa, tags, pastas, planos do aluno, atualizações, anamneses, avaliações, fotos, execuções, pesos, lesões, recordes, trocas, mobilidade, sessões concluídas, notas, ciclo, cobranças, contratações, contratos, responsável financeiro, exportação, pod, regras de atenção) | `alunos/TravaDosAlunosProprios.preHandle` |
| Recurso no caminho: `/planos-treino|dieta|mobilidade/{id}`, `/pastas/{id}`, `/atualizacoes/{id}`, `/anamneses/{id}` (e fotos), `/avaliacoes-fisicas/{id}`, `/cobrancas/{id}`, `/cobrancas/acordos/{id}`, `/contratacoes/{id}`, `/contratos/{id}`, `/notas-de-exercicio/avisos/{id}` (PUT/DELETE `.../visto`; o lote `POST .../avisos/vistas` confere os alunos em `AvisosDeNotaNoTreinoService.marcarVistas`, 404 `Nota não encontrada.`), `/agenda/compromissos/{id}` | `TravaDosAlunosProprios.RECURSOS` |
| Lista de alunos (busca, filtros, total) | `AlunoService.listar` |
| `/painel`, `/alunos/aniversariantes`, `/atualizacoes` (+ `pagina`, `contagens`), `/trocas-de-exercicio/pendentes`, `/notas-de-exercicio/avisos`, `/recordes/semana`, `/financeiro/cobrancas`, `/financeiro/painel`, `/financeiro/visao-geral`, `/financeiro/inadimplentes` (+ `por-aluno`), `/financeiro/pendencias-de-cobranca` | `AlunosDoEscopo.responsavel`/`recortar` nos controllers e em `PainelService`/`AtualizacaoService.lerFiltro` |
| Agenda: lista, resumo, alunos ocupados, marcar e remarcar | `AgendaController`, `AgendaCalendarioController.resumo` |
| Lote: desativar, questionário, responsável (404 do lote) e convites (item `NAO_ENCONTRADO`) | `AlunoLoteService.travar`, `ConvitesEmLote.gerar` |
| Copiar plano/pasta para outro aluno, aplicar modelo, criar pasta e plano | `PlanoServiceBase` e `PastaService` (`exigirAluno`, `exigirAlunoParaGravar`, destino da cópia) |
| Financeiro: baixa/cancelar/link em lote, renegociar, desfazer acordo, cobrança avulsa, contratar, filtro por aluno | `pagamentos/Travas`, `LinkDePagamentoService.ler`, `RenegociacaoService`, `CobrancaAvulsaService.gerar` |
| Rotas sem recorte (D7) | `TravaDosAlunosProprios.NEGADAS` |
| Desafios da comunidade (22/12): cadastro e ações abertos, como o mural (`SEM_ALUNO_EXATAS`); no placar, aluno de outro responsável aparece só como os colegas o veem (`NomeExibido.paraColegas`) | `comunidade/DesafiosService.montar` (`AlunosDoEscopo.alcancaveis`) |
| Revisão de 01/12 (achados A1, M1, M2, B1, B3) | inscrição ACEITA de aluno de outro responsável: 404 igual ao da inexistente no detalhe e em todas as ações (`RECURSOS` `/inscricoes/{id}` e `/inscricoes/retornos/{retornoId}`), fora da fila e das contagens (`FilaDeInscricoesService.aceitasDoEscopo`) e dos semelhantes; o `alunoId` da duplicidade só sai se for alcançável; aceitar com a trava deixa o aluno com quem aceitou; `POST /alunos` com outro responsável = 403 `PERMISSAO_NEGADA`; recurso inexistente no caminho responde na trava o mesmo 404 do alheio (antes de corpo e permissão), e compromisso sem responsável não é de ninguém; prévia e confirmação da renegociação conferem o alcance de todas as cobranças antes do 409 de alunos diferentes, com `COBRANCA_NAO_ENCONTRADA` |
| Retornos pendentes (`/inscricoes/retornos`) | já só listam inscrições abertas (`SituacaoInscricao.ABERTAS`): a aceita nunca aparece |

### Decidir com o Gustavo (B2, revisão de 01/12; código não mudou)
- Comunidade não travada: o membro travado modera conteúdo (posts, comentários, apelidos, grupos) de aluno de outro responsável e vê a foto do perfil dele.
- Totais (29/12, "nenhum total da consultoria inteira", `docs/regras/api-equipe-acesso-e-convites.md`): as tags contam só os próprios alunos e o caixa fica fechado.

### Portas que não foram travadas (e por quê)
- Interessados ainda não aceitos (`/inscricoes*` abertos): ainda não são alunos; a fila segue para quem atende (os retornos, só os de quem pede). Os indicadores (somam o funil inteiro) dão 403.
- `POST /inscricoes/{id}/aceitar` com e-mail de aluno já existente responde 409 `ALUNO_JA_EXISTE` com o `alunoId` dele, mesmo que seja de outro responsável (abrir dá 404).

## Fora do escopo
- Tela do perfil e a matriz (outro agente). Contrato para ele: `soAlunosProprios` em `POST/PUT /perfis` (opcional, ausente mantém no PUT) e em `PerfilResponse`; `GET /eu` traz `perfil.soAlunosProprios`.

## O que ficou para trás
- (resolvido pelo agente da matriz em 01/12) `matrizDePermissoes.test.ts:45` e `e2e/permissoes-em-matriz.spec.ts:133` já esperam a dica nova.
- Filho por id sob o caminho do aluno: conferidos peso, lesão, sessão concluída, mídia, foto da atualização e da anamnese, alteração da anamnese e aluno do compromisso (todos casam com o pai, não só com a consultoria); outros filhos não foram lidos um a um.
- Mensagem do 404 do aluno no caminho: a trava responde "Aluno não encontrado." (a de 24 serviços); um serviço que use outro texto para o aluno inexistente deixaria a diferença à vista (não varrido rota a rota).
- D7 e D8 pedem a confirmação do Gustavo.
- Itens do "Decidir com o Gustavo" (acima) e o `alunoId` do 409 `ALUNO_JA_EXISTE` no aceite.
- Na integração com a V125 (outra frente), os totais de `FlywayMigrationIntegrationTest` e `PapeisBancoIntegrationTest` sobem para 125.
