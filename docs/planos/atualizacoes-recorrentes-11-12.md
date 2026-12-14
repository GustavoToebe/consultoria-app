# Atualizações recorrentes dentro da pasta (pedido de cliente, 11/12)

Situação: Plano aprovado; passo 1 em andamento · Onde: branch `feat/atualizacoes-recorrentes` (base `origin/main` `ccc056e8`) · Atualizado: 11/12/2026

## Objetivo
Hoje cada pasta tem uma atualização só, no fim do período. Um cliente montou uma pasta de 10/12 a 31/01, e a aluna só responde
em 31/01. Ele quer duas coisas na mesma pasta:
- um feedback curto a cada 7 dias (estresse, sono, progressão, dores e dieta, sem fotos);
- um questionário mensal mais completo, com fotos.

A caixa "Atualização do período" vira uma **lista de atualizações da pasta**. Cada item tem um questionário próprio e uma
frequência. Toda pasta nova recebe a lista padrão da consultoria, definida em Marca › Acompanhamento.

## 1. O que existe (levantado no código em `ccc056e8`, 11/12)

| Onde | Hoje | Com mais de uma por pasta |
| --- | --- | --- |
| Tabela `atualizacao` (V001) | `UNIQUE (pasta_id)` (`atualizacao_pasta_id_key`). Estados `ABERTA`/`ENVIADA`/`REVISADA`. `ck_atualizacao_versao_no_envio`. FK `(consultoria_id, questionario_versao_id)`. `UNIQUE (consultoria_id, id)` (V112) | O único sai. A ocorrência passa a ser a linha |
| `atualizacoes/Atualizacao` (`@TenantId`) | A linha **nasce no primeiro envio ou no "vou atrasar"** (`AtualizacaoService.enviar`/`avisarAtraso`). Antes disso, a ocorrência é virtual: data = `pasta.fim` | Passa a nascer pelo `sincronizar` (2.3) |
| `pasta_plano.questionario_id` (FK `ON DELETE SET NULL (questionario_id)`) e `PUT /pastas/{id}/questionario` (`QuestionarioController.escolherDaPasta`, `PASTA_ALTERAR`, auditoria `PASTA_QUESTIONARIO_ALTERADO`) | Questionário da pasta | Vai para o item |
| `questionarios/QuestionarioResolver.vigente(daPasta, doAluno)` | Ordem: pasta > aluno > padrão. Ignora arquivado e sem versão publicada | Vira item > aluno > padrão (mesma assinatura, recebe o do item) |
| `atualizacoes/RegrasAtualizacao.calcular/prazo/novaDataValida` = `dominio/atualizacao.ts` `faseAtualizacao` | Fase por data, `atrasoAte` e estado | **Não muda.** É a regra única, agora aplicada por ocorrência |
| `AtualizacaoRepository.findByPastaId` (`Optional`) | Chamado por `AtualizacaoService` (atual, enviar, atraso) e `PesoSugeridoDaPastaService` | Lança exceção com duas linhas: sai |
| `AtualizacaoRepository.linhasDoPainel`/`linhasDosAlunos` (`left join Atualizacao u on u.pastaId = p.id`) e `LinhaAtualizacao.data()` (cai no `fimDaPasta`) | Uma linha por aluno com pasta vigente | Uma linha por ocorrência. O `left join` continua, para não tirar do "com pasta" o aluno de pasta sem item |
| `AtualizacaoService.listar/contar/pagina/leituraDoPainel` (classificação em memória, `pertence`) e `ENVIADAS` | Abas e Início | O desempate da página passa a ser pelo id da linha (hoje é pela pasta) |
| `AlunoService.linhasDaLista`/`situacoesDasAtualizacoes` (`porAluno.put`) | Uma situação por aluno: o selo, o filtro `atualizacao=` e a ficha | Precisa da regra "a que representa o aluno" (D7) |
| `numeros/NumerosService.contarAtualizacoes`, `NumerosRepository.prazosNaJanela` + `pastasSemLinhaNaJanela`/`PastaSemLinha` | A pasta sem linha conta como atrasada se era a vigente no prazo | Com toda ocorrência gravada, `pastasSemLinhaNaJanela` sai e `prazosNaJanela` cobre tudo |
| `atencao/AtencaoDaAtualizacao.anterior` → `AtualizacaoRepository.anteriores` (por data) = `dominio/mudancasDaAtualizacao.atualizacaoAnterior` | Base do `NOTA_CAIU`, do `PESO_MUDOU` e do "O que mudou" | Pela data, a mensal se compara com a semanal, que não tem PESO. Muda para "a anterior do mesmo questionário" (D8) |
| `ResumoPeriodoService.calcular(aluno, pasta.inicio, data)` (dias com treino, `POUCOS_TREINOS`) | Período = a pasta inteira | Período da ocorrência (D9) |
| `AnamneseService.vigenteDaAtualizacao` (imagem de pergunta para o aluno) | Só o questionário da pasta | Precisa ver o questionário de todos os itens da pasta vigente, senão a imagem do questionário semanal dá 404 ao aluno |
| `PesoSugeridoDaPastaService` (`GET /pastas/{id}/peso-sugerido`, Finalizar) | O peso da atualização da pasta | A última enviada da pasta com PESO respondido |
| `PastaService.atualizar` → `moverDataDaAberta` | A data da linha `ABERTA` acompanha o `fim` | Vira `sincronizar` |
| Criação de pasta: `PastaService.criar` (l.142), `replicar` (l.174), `gravarPasta` (`copiarParaAluno`), `ConfirmacaoDaImportacaoAssistida` (l.535), `GravacaoDaPlanilha` (l.281), `SeedHistoricoDemo` | Sem atualização até o envio | Recebe os itens e roda o `sincronizar` |
| `fotos/FotoService.subir/ligar`, `atualizacao_foto.pasta_id` | A foto pendente é guardada pela pasta e ligada no envio pelos ids da resposta | **Não muda** (D10) |
| Push | Não há push de atualização ao aluno. `ATUALIZACAO_ATENCAO` sai no envio, ao responsável | O de atenção sai por envio, sem mudança |
| Lembretes locais: `aluno/atualizacao/lembretes.ts` + `dominio/lembretesAtualizacao.ts` | 3 avisos por atualização (3 dias antes, no dia, 1 dia depois), só da atual | Por ocorrência (3.2) |
| App do aluno: `useAtualizacao`, `FormularioAtualizacao`, `RepositorioLocal.ler/salvar/apagarRascunhoAtualizacao(pastaId)`, `ProximaAtualizacao`, `ParaFazer` | Rascunho por pasta. Envio e atraso levam `pastaId`. Fora da vigente: 409 `ATUALIZACAO_NAO_ATUAL`, e todo 409 salva a tela e recarrega | Rascunho por ocorrência (3.2) |
| App do treinador: `treinador/AtualizacaoDaPasta` (cartão "Atualização do período" da `CartaoPastas`), `dominio/atualizacao.caminhoAtualizacaoTreinador` (sem id → `/previa?alunoId=`), `proximaDaFila` (por `pastaId`) | Uma atualização por pasta | Lista na pasta (3.1) |
| Marca › Acompanhamento: `treinador/marca/FormAcompanhamento` + `PUT /consultoria/marca` (`MarcaService`, campo ausente mantém) | `dias_atualizacao_padrao` (sugere o fim da pasta nova). `aluno.dias_atualizacao` vale antes dele | Não muda. A lista padrão entra ao lado |
| `privacidade/ExportacaoService`, `AnonimizacaoService` | Exportam as linhas e limpam as respostas | A exportação passa a levar só as linhas enviadas, revisadas ou com aviso de atraso (as futuras vazias não são dado do aluno) |
| `alunos/TravaDosAlunosProprios.RECURSOS` | `/pastas/{id}` já é recurso com dono | As rotas novas ficam sob `/pastas/{id}/…` e herdam a trava |
| `importacao/completa/LinhasDaImportacao` (`exists Atualizacao x where x.alunoId = :aluno`, no "Desfazer") | Qualquer linha conta como dado do aluno e bloqueia o desfazer | Passa a contar só linha enviada ou com aviso. O desfazer apaga as `ABERTA` das pastas que remove |
| `questionarios/QuestionarioRepository.contarPastas` (`pasta.questionarioId`, usado em `QuestionarioService` l.540) | "Usado em N pastas" | Passa a contar os itens vivos de pasta |
| `atividade/AtividadeRecenteRepository.pesosDaEquipe`, `AnamneseService.imagemDoAluno` (l.343), `QuestionarioRepository.contarEnvios/contarEnviosDo` | Já filtram `enviadaEm`/versão não nula | Não mudam (conferido) |

## 2. Desenho

### 2.1 Ocorrências gravadas, não calculadas (recomendação)
Cada ocorrência vira uma linha de `atualizacao`, criada `ABERTA` por um `sincronizar(pasta)` idempotente. Nada roda por agenda.

Por que gravar e não calcular:
- **Some o caso "pasta sem linha".** Hoje ele aparece em cinco lugares:
  - `LinhaAtualizacao.data()`;
  - `pastasSemLinhaNaJanela`;
  - `detalhe(a == null)`;
  - a prévia por `alunoId`;
  - a criação da linha no envio.

  Calculando, cada um desses lugares passaria a se repetir por item. Gravando, todos somem.
- **Toda ocorrência tem id estável.** O rascunho do aparelho, o envio, o detalhe do treinador e a fila passam a usar o id.
- **Painel, listas e Números continuam lendo linhas.** As fases continuam em Java (`RegrasAtualizacao`).
- **O gerador de datas fica só em Java.** O app recebe as linhas prontas, sem espelho em `dominio/` nem fixtures de paridade.

O preço é chamar o `sincronizar` em todo ponto que muda a pasta ou os itens (2.3).

### 2.2 Dado
**Tabela nova `atualizacao_item`** (`@TenantId`, entidade `AtualizacaoItem` em `atualizacoes/`):

| Coluna | Tipo e regra |
| --- | --- |
| `id` | `uuid` PK |
| `consultoria_id` | `NOT NULL`, FK `consultoria(id) ON DELETE CASCADE` (como as tabelas de padrão por consultoria da V143) |
| `pasta_id` | `NULL` = item da **lista padrão** da consultoria. FK composta `(consultoria_id, pasta_id)` → `pasta_plano(consultoria_id, id) ON DELETE CASCADE`. A V152 cria `pasta_plano_consultoria_id_id_key` |
| `tipo` | `varchar(10)`, CHECK `FIM`/`SEMANAS`/`MENSAL`/`DATA` |
| `semanas` | `smallint`, CHECK: preenchido de 1 a 12 só quando `tipo = 'SEMANAS'` |
| `data` | `date`, CHECK: preenchida só quando `tipo = 'DATA'`. CHECK `pasta_id IS NOT NULL OR tipo <> 'DATA'` (a lista padrão não tem data avulsa) |
| `questionario_id` | `NULL` = "O do aluno". FK `(consultoria_id, questionario_id)` → `questionario ON DELETE SET NULL (questionario_id)`, igual à de hoje na pasta |
| `criado_em` | `timestamptz NOT NULL DEFAULT now()`. É o "vale desde" das recorrentes (2.3) |
| `removido_em` | `timestamptz`. Item de pasta removido não se apaga: as enviadas continuam apontando para ele e mostrando o rótulo |

Índices e restrições:
- `UNIQUE (consultoria_id, pasta_id, id)`, alvo da FK da `atualizacao`.
- Índice `(pasta_id) WHERE removido_em IS NULL`.
- Um "No fim do período" vivo por pasta: índice único parcial `(pasta_id) WHERE tipo = 'FIM' AND removido_em IS NULL AND pasta_id IS NOT NULL`.
- O mesmo para a lista padrão: `(consultoria_id) WHERE tipo = 'FIM' AND pasta_id IS NULL`.

**Tabela `atualizacao`:**
- `item_id uuid` + FK `(consultoria_id, pasta_id, item_id)` → `atualizacao_item (consultoria_id, pasta_id, id)`. A FK garante que o item é da mesma pasta da linha (e nunca da lista padrão, que não tem pasta).
- `sequencia integer NOT NULL DEFAULT 0`: 0 em `FIM` e `DATA`, e de 1 a n nas recorrentes.
- `UNIQUE (item_id, sequencia)`.
- Sai `UNIQUE (pasta_id)` e entra o índice `(pasta_id)`.

`pasta_plano.questionario_id` deixa de ser usado (o valor vai para o item `FIM`). A coluna fica no banco, sem mapeamento na
entidade, e sai numa migration posterior (passo 5).

Sem coluna de nome. O aluno distingue as atualizações pelo rótulo da frequência e pela data ("Atualização semanal",
"Atualização mensal", "Atualização a cada 2 semanas", "Atualização do fim do período", "Atualização de 15/01"), e o
treinador vê também o nome do questionário. Os nomes de questionário continuam fora das rotas do aluno.

### 2.3 Gerador e `sincronizar`
**`OcorrenciasDaPasta.gerar(inicio, fim, itensVivos)`**, função pura em `atualizacoes/` com teste unitário, devolve `(itemId, sequencia, data)`:
- **FIM:** `(0, fim)` quando há `fim`.
- **DATA:** `(0, data)` quando a data cai em `[inicio, fim]`.
- **SEMANAS (N):** para k ≥ 1, `inicio + 7·N·k`. Exige `inicio` e `fim` e para em `data ≤ fim`.
- **MENSAL:** para k ≥ 1, `inicio.plusMonths(k)`, sempre a partir do início e não da mensal anterior. No mês sem o dia âncora cai no último dia (início 31/01 → 28/02 → 31/03). Exige `inicio` e `fim` e para em `data ≤ fim`.
- **Recorrentes, regras extras:**
  - não nasce ocorrência com data anterior ao dia (de Brasília) de `item.criado_em`. Ligar a semanal numa pasta longa já em andamento não cria nenhuma atrasada (decidido aqui, a pedido);
  - com item `FIM` vivo, pula a que cai em `[fim − 3, fim]` (D14);
  - colisão com outro item recorrente: D12.
- **Aceitação, com o exemplo do cliente** (pasta de 10/12/2026 a 31/01/2027, itens criados em 10/12):
  - semanais em 17/12, 24/12, 31/12, 07/01, 14/01 e 21/01 (a de 28/01 é pulada pelo fim);
  - mensal em 10/01 (a de 10/02 passa do fim);
  - fim em 31/01.
  - Pela regra de colisão da D12, a semanal de 07/01 também cai (fica a 3 dias da mensal de 10/01).

**`AtualizacoesDaPasta.sincronizar(pasta)`** roda na transação de quem chama e trava a pasta com `PastaRepository.travarParaAtualizacao`, a mesma trava do envio:
- Calcula o desejado e compara com as linhas da pasta por `(item_id, sequencia)`.
- Mexe **só em linhas `ABERTA`**:
  - linha que já existe e mudou de data recebe update (o id fica, e o rascunho do aparelho não se perde);
  - linha que não existe mais é apagada (perde-se no máximo um "vou atrasar");
  - ocorrência que falta é inserida.
- Linha enviada ou revisada nunca é tocada.

Quem chama o `sincronizar`:
- **Criação de pasta, nos 6 pontos da tabela 1:** antes, copia os itens. A pasta copiada (réplica e "copiar para aluno") recebe os itens da origem (D13). A pasta nova e a importada recebem sempre a lista padrão. A importação cria a pasta sem período e por isso fica sem linhas até o treinador dar o período.
- **`PastaService.atualizar`**, quando muda o período (substitui o `moverDataDaAberta`).
- **Adicionar ou remover item.**

Remover item:
- grava `removido_em`;
- apaga as linhas `ABERTA` do item;
- mantém as enviadas.

Mudar a lista padrão não mexe em pasta que já existe.

**Regra "a que representa", `OcorrenciasDaPasta.principal(linhas, paraTreinador)`, usada em um lugar só:**
1. **Com `paraTreinador`:** primeiro a `ENVIADA` mais antiga (é o que já faz `AlunoService.linhasDaLista`).
2. A respondível (`ABERTA`/`ATRASADA`; a não enviada continua respondível até ser enviada, D11) de data mais antiga.
3. A `REVISADA` com feedback não lido mais recente (só para o aluno).
4. `AVISO`, a mais próxima.
5. `ENVIADA`, a mais recente.
6. `NENHUMA`, a mais próxima.
7. A última.

### 2.4 Migration
O próximo número livre hoje é V152: nenhum worktree passa de V151. Reconfira ao abrir o PR.

O desenho é expand/contract:
- **V152, aditiva** (PR próprio; o código antigo continua funcionando com ela). A conversão vale para toda consultoria e não precisa de id fixo.
  - Cria `atualizacao_item` e `pasta_plano_consultoria_id_id_key`.
  - Para **cada** pasta, arquivada ou não, insere um item `FIM` com `questionario_id = pasta.questionario_id` e `criado_em = pasta.criado_em`.
  - Para cada consultoria, insere um item `FIM` na lista padrão, com questionário nulo.
  - Cria o gatilho `consultoria_atualizacoes_padrao` (`AFTER INSERT ON consultoria`), que faz o mesmo para as consultorias novas.
  - Adiciona `item_id` (nulo por enquanto) e `sequencia` em `atualizacao`, preenche `item_id` com o `FIM` da pasta de cada linha e cria a FK composta e `UNIQUE (item_id, sequencia)`.
  - **Não insere linhas `ABERTA`.** No código antigo, linha existir quer dizer "enviou ou avisou atraso" (histórico, Folha de pasta antiga): inserir agora mudaria a tela antes da hora.
  - Respostas, `questionario_versao_id`, feedback, atraso e fotos (que apontam para o id da linha) ficam como estão.
- **V153, que fecha** (vai **junto** com o código do passo 2: o `ddl-auto: validate` e o `findByPastaId` impedem separar):
  - repete o preenchimento de forma idempotente, para as linhas e pastas criadas pelo código antigo entre os dois deploys;
  - recopia `pasta.questionario_id` para o `FIM`;
  - para pasta não arquivada com `fim` e sem linha, insere a linha `ABERTA` do `FIM` (`data_atualizacao = fim`). Isso equivale a hoje: `prazosNaJanela` faz a mesma conta que `pastasSemLinhaNaJanela`, porque linha sem envio só conta se a pasta era a vigente no prazo. O código que já filtra o histórico chega no mesmo deploy;
  - torna `item_id` `NOT NULL`;
  - faz `DROP` de `atualizacao_pasta_id_key`.
  - **Não apaga `pasta_plano.questionario_id`.** A coluna fica sem mapeamento em `PastaPlano`. O `ddl-auto: validate` do Hibernate só confere as colunas que as entidades mapeiam e ignora as que sobram no banco. Prova no próprio código: `atualizacao.criado_em` existe desde a V001 e `Atualizacao` não a mapeia. A coluna sai no passo 5.
- **Papéis:** a tabela nova chega ao `consultoria_app` pelo `ALTER DEFAULT PRIVILEGES` de `api/scripts/roles-banco.sql`. Não há nada a conceder à mão, e o `PapeisBancoIntegrationTest` é a prova. Sem SQL nativo novo.
- **Testes:**
  - total de migrations em `FlywayMigrationIntegrationTest` e `PapeisBancoIntegrationTest`;
  - `AtualizacoesRecorrentesMigrationTest` com dados fictícios:
    - pasta com envio, foto e atraso: mantém id, respostas e foto e ganha `item_id`;
    - pasta sem linha continua sem linha na V152 e ganha a `ABERTA` na V153 (o teste da V153 vai no passo 2);
    - questionário da pasta copiado para o item;
    - consultoria nova: ganha a lista padrão;
  - `LimpezaDaProducaoIntegrationTest` (a V059 apaga `pasta_plano`; o `CASCADE` cobre os itens);
  - a linha "Migration nova" do `AGENTS.md`.

### 2.5 Contratos da API
| Rota | Permissão | Corpo e resposta |
| --- | --- | --- |
| `GET /alunos/{alunoId}/pastas` (já existe) | `ALUNO_LER` | `PastaResumo.questionarioId` sai e entra `atualizacoes: [{id, tipo, semanas, data, questionarioId}]`, os itens vivos |
| `POST /pastas/{id}/atualizacoes/itens` | `PASTA_ALTERAR` | `{tipo, semanas?, data?, questionarioId?}` → `PastaResumo` |
| `PUT /pastas/{id}/atualizacoes/itens/{itemId}` | `PASTA_ALTERAR` | `{questionarioId}` (só o questionário muda; para trocar a frequência, remove-se e cria-se outro) → `PastaResumo` |
| `DELETE /pastas/{id}/atualizacoes/itens/{itemId}` | `PASTA_ALTERAR` | → `PastaResumo` |
| `GET /pastas/{id}/atualizacoes` | `ATUALIZACAO_LER` + `ALUNO_SENSIVEL_LER` | `[{id, itemId, sequencia, data, fase, diasParaData, diasDeAtraso, atrasoAte}]`, em ordem de data. A linha do tempo da Folha |
| `GET /consultoria` e `PUT /consultoria/marca` (já existem) | a de hoje / `MARCA_ALTERAR` | Campo `atualizacoesPadrao: [{tipo, semanas, questionarioId}]`. Ausente ou `null` no PUT mantém o gravado (a regra de 28/11). Lista substitui a gravada (a padrão não tem linhas, então troca tudo) |
| `PUT /pastas/{id}/questionario` | — | **Sai** (`QuestionarioController`/`QuestionarioService.escolherDaPasta`) |
| `POST /aluno/atualizacao/enviar` e `/atraso` | `hasRole('ALUNO')` | Passam a levar `atualizacaoId` no lugar de `pastaId`. Ver abaixo |
| `GET /aluno/atualizacao`, `GET /aluno/painel`, `GET /alunos/{alunoId}/atualizacao` | as de hoje | O `Detalhe` é o da linha "principal" (2.3). Ganha `itemId`, `tipo`, `semanas`, `sequencia`, `questionarioId` (nulo para o aluno, como o nome) e, só para o aluno, `outras: [{id, data, atrasoAte, fase, tipo, semanas}]` (as outras não enviadas que já abriram ou estão atrasadas, mais a próxima de cada item) |
| `GET /atualizacoes` e `/pagina` (`ItemDaLista`) | as de hoje | Ganham `tipo` e `semanas`. O `id` nunca é nulo |

Envio e atraso:
- `atualizacaoId` é conferido no serviço, sem `@NotNull`. De outro aluno, de pasta que não é a vigente ou apagada pelo `sincronizar`, dá 409 `ATUALIZACAO_NAO_ATUAL`.
- **Transição: há alunos reais em produção, então a regra "sem compatibilidade antes do primeiro cliente" não vale aqui.** O corpo antigo, com `pastaId` e sem `atualizacaoId` (no envio e no "vou atrasar"), é aceito: `pastaId` continua no DTO, opcional, e o serviço o leva à ocorrência principal daquela pasta (a que o aluno vê, a mesma do `GET /aluno/atualizacao`; antes da V153 só existia a do fim). Pasta sem ocorrência, ou fora da vigente, dá 409 `ATUALIZACAO_NAO_ATUAL`, como hoje; pasta de outro aluno, 404. É código de transição, marcado com `shortcut:`. Sai num PR futuro (passo 5), quando os aparelhos já estiverem no app novo.
- O reenvio do que já foi enviado continua 200 sem alterar nada, e a conferência vem antes da pasta.
- A liberação continua na véspera, e o formulário continua abrindo pela data original.
- A nova data do atraso segue a faixa de hoje, da data até 15 dias depois (`RegrasAtualizacao.novaDataValida`, sem mudança). Como a não enviada continua respondível (D11), não há corte pela próxima.

Validação do item (422 `ATUALIZACAO_ITEM_INVALIDO`, com o campo e sem repetir o valor):
- `semanas` de 1 a 12;
- `data` entre o início e o fim da pasta e não antes de hoje;
- um `FIM` vivo por pasta;
- no máximo 10 itens vivos;
- o questionário passa por `QuestionarioService.exigirEscolhivel` (409 `QUESTIONARIO_INDISPONIVEL`);
- pasta arquivada dá 404, e aluno anonimizado dá 409 `ALUNO_ANONIMIZADO`.

Isolamento, permissão e auditoria:
- **Tenant:** `@TenantId` e as FKs compostas. A trava "só os próprios alunos" vem do prefixo `/pastas/{id}`. Item de outra pasta ou de outra consultoria responde 404.
- **Permissão:** nenhuma nova.
- **Auditoria** (resumo fixo, só quando muda, com espelho em `acoesAuditoria.ts`):
  - `PASTA_ATUALIZACAO_ADICIONADA` e `PASTA_ATUALIZACAO_REMOVIDA`;
  - `PASTA_QUESTIONARIO_ALTERADO` (continua, agora para o item);
  - `ATUALIZACOES_PADRAO_ALTERADAS`.

### 2.6 O que muda nos consumidores (uma regra só: `RegrasAtualizacao` por linha)
- **Painel, abas e Início** (`linhasDoPainel`):
  - uma linha por ocorrência da pasta vigente;
  - a não enviada segue em Atrasadas até ser enviada (D11). Um aluno pode ter várias linhas atrasadas, uma por ocorrência;
  - "Para revisar" (`ENVIADAS`) não muda;
  - `alunosComPastaVigente` continua vindo do `left join`.
- **Lista de alunos e ficha** (`situacoesDasAtualizacoes`, filtro `atualizacao=`, `resumoDoAluno` "Próximo passo"): a principal com `paraTreinador`.
- **Números:** só `prazosNaJanela`. Sai `pastasSemLinhaNaJanela`/`PastaSemLinha`. Toda ocorrência não enviada conta como atrasada no mês do prazo dela, como hoje.
- **Regras de atenção e "O que mudou":** a anterior é a enviada mais recente do **mesmo questionário** (`questionario_versao.questionario_id`), em `anteriores` e em `atualizacaoAnterior`. Isso mantém a continuidade entre pastas (o item é por pasta, o questionário não) e não compara a mensal com a semanal (D8).
- **Dias com treino** (resumo e `POUCOS_TREINOS`), por tipo de item:
  - SEMANAS: de `data − 7·N + 1` até `data`;
  - MENSAL: de `data.minusMonths(1) + 1` até `data`;
  - FIM e DATA: do início da pasta até `data`;
  - sempre limitado ao início da pasta (D9).
- **Evolução das respostas:** não muda. As séries são por id de pergunta, e semanal e mensal não se misturam.
- **Peso sugerido do Finalizar:** a última enviada da pasta com PESO respondido.
- **Imagens do questionário para o aluno:** as versões vigentes de todos os itens vivos da pasta vigente.
- **Histórico** (`GET /aluno/atualizacoes` e `GET /alunos/{id}/atualizacoes`): só as enviadas e revisadas. Agora existem linhas `ABERTA` futuras.
- **Fotos:** não mudam (D10).
- **Push ao treinador:** não muda.
- **Exportação LGPD:** sem as linhas `ABERTA` sem aviso.
- **Anonimização:** não muda.
- **"Desfazer" da planilha** (`LinhasDaImportacao`, `DesfazerDaPlanilha`): linha `ABERTA` sem aviso não é dado do aluno. O desfazer a apaga junto com a pasta.
- **"Usado em N pastas" do questionário** (`QuestionarioRepository.contarPastas`): conta os itens vivos de pasta.

## 3. App

### 3.1 Treinador
**Folha da pasta:** o cartão "Atualização do período" (`AtualizacaoDaPasta`) vira o cartão **"Atualizações"**.
- Cada item ocupa uma linha:
  - o rótulo da frequência;
  - o questionário ("o mesmo do aluno" quando nulo);
  - o selo da próxima ou da atual (`seloDaAtualizacaoDaPasta`);
  - as ações "Trocar questionário" e "Remover" (`PainelConfirmacao`, que avisa que as enviadas ficam).
- Abrir o item mostra as datas dele (`GET /pastas/{id}/atualizacoes`). Cada data leva ao detalhe pelo id e mostra o selo da fase dela (a não enviada com o prazo passado fica "Atrasada").
- "Adicionar atualização" (`Botao tipo="acao"`) abre um formulário com:
  - a frequência: "A cada N semanas", "Todo mês", "Numa data" e "No fim do período", esta só quando a pasta não tem;
  - N ou a data;
  - o questionário.
- Sem `PASTA_ALTERAR`, o cartão é só leitura.

**Marca › Acompanhamento:** bloco **"Atualizações de toda pasta nova"**. É o mesmo formulário, sem "Numa data", e salva com o resto da tela (`atualizacoesPadrao` no `PUT /consultoria/marca`).

**Lista e detalhe de Atualizações:**
- a linha ganha o rótulo da frequência;
- `caminhoAtualizacaoTreinador` vai sempre pelo id (a `/previa?alunoId=` sai);
- `proximaDaFila` compara pelo id e não mais pela pasta.

### 3.2 Aluno
- **Uma atualização de cada vez:** a principal (2.3), a mais antiga primeiro. Semanais não enviadas acumulam e continuam respondíveis (D11). Quando o aluno envia uma, aparece a seguinte. O cartão diz qual é pelo rótulo e, se `outras` não vier vazia, acrescenta a linha "Depois desta: mais N".
- **Duas abertas ao mesmo tempo** (semanal atrasada e mensal aberta, por exemplo) são possíveis, e a ordem decide qual aparece.
- **Rascunho por ocorrência:** a chave é o id da linha, que o `sincronizar` mantém estável. O `RepositorioLocal` continua o mesmo, só muda a chave.
- **Sem conexão,** o aluno responde a que está em cache (a principal), como hoje.
- **Fotos:** continuam subindo com `pastaId`.
- **Lembretes locais:** a principal mais `outras`, 3 avisos por ocorrência, com identificador pelo id. Com no máximo 10 itens, a atualização usa até 30 a 33 das 64 notificações agendadas do iOS. O teto vale para o app inteiro, e os lembretes de compromisso (`aluno/compromissos/lembretes.ts`) dividem o mesmo espaço.

## 4. Riscos
- **Atraso em massa:**
  - a recorrente não gera datas anteriores ao dia em que foi criada;
  - a V152 só cria o `FIM`, e mudar a lista padrão não mexe em pasta existente;
  - aceitação: com os mesmos dados, Atrasadas, Avisaram atraso, Próximas, Para revisar, os cartões do Início e os Números dão **o mesmo número antes e depois da V152** (teste no passo 1) **e de novo depois da V153 com o código novo** (teste no passo 2).
- **App antigo durante a troca** (OTA ainda não aplicado ou aba velha da web):
  - coberto pela D15: o corpo antigo vai para a ocorrência principal da pasta (a que o aluno vê; pasta sem ocorrência dá 409 `ATUALIZACAO_NAO_ATUAL`, pasta de outro aluno 404), e o rascunho guardado pela pasta é movido para o id da principal na primeira carga do app novo. Nada do que o aluno digitou se perde.
- **Prova em produção:** contagens só de leitura na VPS antes do merge do passo 2 e de novo depois do deploy. Mesmos números = aceitação. Detalhe no passo 2.
- **Acúmulo de semanais (D11):** um aluno que não responde por semanas fica com várias linhas em Atrasadas. É o comportamento escolhido. O app do aluno mostra uma de cada vez, a mais antiga primeiro.
- **Tenant e LGPD:**
  - tabela nova com `@TenantId`, FKs compostas e trava por `/pastas/{id}`;
  - nenhum dado sensível novo; as linhas `ABERTA` não têm respostas;
  - o nome do questionário continua fora das rotas do aluno e dos lembretes.
- **`POUCOS_TREINOS` numa semanal:** um limite pensado para o mês dispara toda semana. A janela já fica certa (D9), mas o limite é da consultoria. Pendência em "O que ficou para trás".
- **Tamanho:** uma pasta de um ano com semanal tem cerca de 52 linhas. A classificação em memória (o shortcut de `AtualizacaoService.pagina`) cresce com as ocorrências e continua aceitável até alguns milhares de alunos ativos.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Onde se monta a lista | Na pasta (a caixa da Folha vira lista), com lista padrão em Marca › Acompanhamento que toda pasta nova recebe | Gustavo, 11/12 |
| D2 | Item | Questionário próprio + frequência: a cada N semanas, todo mês ou data avulsa | Gustavo, 11/12 |
| D3 | A atualização de hoje | Vira o item "No fim do período", removível. Recorrente que cairia até 3 dias antes do fim é pulada | Gustavo, 11/12 |
| D4 | Atraso | A semanal atrasa como as outras: `RegrasAtualizacao`/`dominio/atualizacao.ts` em tudo | Gustavo, 11/12 |
| D5 | Dados existentes | A V152 converte a atualização de cada pasta no item `FIM`, sem perder respostas nem fotos | Gustavo, 11/12 |
| D6 | Ocorrências | Gravadas, como linhas `ABERTA` pelo `sincronizar` (2.1). Gerador só em Java. Ocorrência anterior à criação da recorrente não nasce | Claude (advisor) |
| D7 | A que representa o aluno | `OcorrenciasDaPasta.principal` (2.3), num lugar só, para o aluno e para o treinador | Claude |
| D8 | "Anterior" das regras de atenção e do "O que mudou" | A enviada mais recente do mesmo questionário | Claude (advisor) |
| D9 | Janela dos dias com treino | A da ocorrência (N semanas ou 1 mês), limitada ao início da pasta | Claude |
| D10 | Fotos pendentes | Continuam por `pastaId`. Os ids da resposta já dizem qual foto entra em qual envio, e o `ligar` recusa foto já ligada | Claude |
| D11 | Semanal não enviada | Igual às outras: continua em Atrasadas, nos Números e nas regras de atenção e segue respondível até ser enviada. Acumula, uma linha por ocorrência. O app do aluno mostra a mais antiga primeiro. O "vou atrasar" mantém a faixa de hoje, da data até 15 dias depois. Sem fase nova | Gustavo, 11/12 (escolha explícita) |
| D12 | Semanal e mensal a até 3 dias uma da outra | Pula a de intervalo menor (a semanal), como no fim. Prioridade: FIM, DATA, MENSAL, depois SEMANAS com mais semanas | Recomendada; Gustavo ausente, ordem de 11/12 de seguir as recomendações |
| D13 | Réplica e "copiar para aluno" | A pasta copiada leva os itens da origem (a semanal ligada para a aluna segue no próximo ciclo). A pasta nova do zero e a importada recebem a lista padrão | Recomendada; Gustavo ausente, ordem de 11/12 de seguir as recomendações |
| D14 | Pulo do fim | Só vale com o item `FIM` vivo na pasta, na faixa fechada `[fim − 3, fim]` | Recomendada; Gustavo ausente, ordem de 11/12 de seguir as recomendações |
| D15 | Transição para os aparelhos com o app antigo | Corpo antigo (`pastaId` sem `atualizacaoId`) vai para a ocorrência principal da pasta (pasta sem ocorrência dá 409 `ATUALIZACAO_NAO_ATUAL`; pasta de outro aluno 404). O rascunho guardado pela pasta passa para o id da principal na primeira carga. Sai no passo 5 | Coordenador, 11/12 (há alunos reais em produção) |
| D16 | `pasta_plano.questionario_id` | Fica sem mapeamento depois da V153 e sai numa migration posterior (passo 5) | Coordenador, 11/12 |
| D17 | Revisão e ordem | O `revisor` revisa os passos 1 e 2 antes do merge. O passo 3 espera o passo 1 do modo somente leitura (F4, [modo-somente-leitura.md](modo-somente-leitura.md)), porque os dois mexem na Folha da pasta e no `CartaoPlanos` | Coordenador, 11/12 |

## Passos
Cada passo é um PR. A ordem é 1 → 2 → 3 → 4, e o 5 vem depois.
- O 3 só começa depois que o passo 1 do modo somente leitura (F4) entrar na `main`, porque os dois mexem na Folha da pasta e no `CartaoPlanos` (D17).
- O 4 vem depois do 3 porque reaproveita o formulário criado nele, e os dois mexem em `ajuda/conteudo.ts`. Como são sequenciais, não há conflito.
- Os passos 1 e 2 têm revisão independente obrigatória do `revisor` antes do merge (D17).

- [x] **1. Migration V152 (aditiva)**, `executor`. Skills `migrations-consultoria` e `supabase-postgres-best-practices`. — commit: —
  - Arquivos:
    - `api/src/main/resources/db/migration/V152__atualizacoes_recorrentes.sql`;
    - `api/src/test/java/br/com/treinos/api/migration/AtualizacoesRecorrentesMigrationTest.java`;
    - os totais em `FlywayMigrationIntegrationTest` e `PapeisBancoIntegrationTest`;
    - a linha "Migration nova" do `AGENTS.md`.
  - Aceitação:
    - o código atual sobe e passa sem mudança;
    - os números da seção 4 iguais antes e depois.
  - Teste: `mvn verify` em `api/`.
  - Revisão: `revisor` antes do merge (obrigatória).
  - Situação (11/12): feito no worktree `rec-passo1`. `AtualizacoesRecorrentesMigrationTest` (conversão, números iguais antes/depois da V152, lista padrão, isolamento, CHECKs, exclusão de questionário em uso esvazia pasta e itens), `LimpezaDaProducaoIntegrationTest` com `atualizacao_item` em `IGUAIS` (a lista padrão é configuração da consultoria), lote de 64 classes (pastas, números, painel, privacidade, migration, questionários, tenant, arquitetura) verde; `mvn verify` completo na CI do PR. Revisão do `revisor`: nada bloqueia. Produção antes do merge (leitura, 11/12 ~14h40): Flyway 151, `atualizacao` 20, `pasta_plano` 257, 0 linhas com `consultoria_id` diferente do da pasta.
  - Notas da revisão para o passo 2:
    - `ux_atualizacao_item_fim_padrao` não filtra `removido_em IS NULL` (o da pasta filtra): remover o FIM padrão apagando a linha, ou alinhar o índice na V153;
    - quando o passo 2 copiar a lista padrão para cada pasta nova, o `LimpezaDaProducaoIntegrationTest` deixa de ter `atualizacao_item` igual antes e depois: tirar de `IGUAIS` e conferir o cascade;
    - repetir a contagem de `consultoria_id` divergente antes da V153 (o `NOT NULL` de `item_id` derruba o deploy se houver linha sem item).
- [ ] **2. Núcleo: API + contrato no app + V153.** Um PR só, porque o contrato do envio muda. — commit: —
  - **2a, API**, `executor`. Skill `backend-consultoria`.
    - Arquivos:
      - `atualizacoes/` (novos: `AtualizacaoItem`, `AtualizacaoItemRepository`, `OcorrenciasDaPasta`, `AtualizacoesDaPasta` com o `sincronizar`, controller dos itens; alterados: `Atualizacao`, `AtualizacaoRepository`, `LinhaAtualizacao`, `AtualizacaoService`, `AtualizacaoAlunoController`, `AtualizacaoTreinadorController`, `PesoSugeridoDaPastaService`, `ResumoPeriodoService`);
      - `pastas/PastaPlano`, `PastaDtos` e `PastaService` (criar, replicar, `gravarPasta`, atualizar);
      - `importacao/assistida/ConfirmacaoDaImportacaoAssistida` e `importacao/completa/GravacaoDaPlanilha`;
      - `execucao/SeedHistoricoDemo`;
      - `questionarios/QuestionarioService`, `QuestionarioController` e `QuestionarioResolver`;
      - `alunos/AlunoService`;
      - `numeros/NumerosService`, `NumerosRepository`, `PastaSemLinha` (sai);
      - `atencao/AtencaoDaAtualizacao`;
      - `anamneses/AnamneseService`;
      - `consultoria/MarcaService` e o DTO da consultoria;
      - `privacidade/ExportacaoService`;
      - `importacao/completa/LinhasDaImportacao` e `DesfazerDaPlanilha`;
      - `questionarios/QuestionarioRepository` (`contarPastas`);
      - `V153__fecha_atualizacoes_recorrentes.sql`, o teste dela em `AtualizacoesRecorrentesMigrationTest` e os totais das migrations;
      - os testes que inserem `atualizacao` à mão (`RegrasDeAtencaoIntegrationTest`, `AtividadeRecenteIntegrationTest`, `EvolucaoRespostasIntegrationTest`, `NumerosIntegrationTest`, `SupervisaoDaEquipeNumerosIntegrationTest`, `test/resources/limpeza/dados-da-consultoria.sql`).
    - Testes mínimos:
      - `OcorrenciasDaPastaTest`: o exemplo do cliente, o mês sem dia 31, o pulo do fim, "antes da criação não nasce" e a colisão da D12;
      - `AtualizacoesRecorrentesIntegrationTest`:
        - cria, remove e troca o questionário de item;
        - o `sincronizar` mantém o id ao mudar o período e não toca enviada;
        - a semanal atrasa e entra em Atrasadas;
        - semanais não enviadas acumulam em Atrasadas, continuam respondíveis e contam nos Números;
        - envio e atraso por `atualizacaoId`, com 409 vindo de outra pasta e reenvio 200;
        - **o corpo do app antigo (D15):** exatamente `{pastaId, questionarioVersaoId, respostas}` no envio e `{pastaId, novaData, motivo}` no "vou atrasar", sem `atualizacaoId`, vai para a ocorrência principal da pasta (200, linha da principal enviada ou adiada). O teste prova que o Jackson 3 aceita o corpo antigo, sem 400. Pasta sem ocorrência dá 409 `ATUALIZACAO_NAO_ATUAL`; pasta de outro aluno, 404;
        - números e abas iguais aos de antes depois da V153, com o mesmo cenário do passo 1;
        - "Desfazer" da planilha com pasta que ganhou período;
        - outra consultoria 404 e sem permissão 403;
        - a lista padrão no `PUT /consultoria/marca` (ausente mantém);
        - auditoria;
      - os testes de atualização, painel, Números, atenção, fotos, anamnese e `TravaDosAlunosPropriosCoberturaTest` verdes.
  - **2b, app sem tela nova**, `executor`, em paralelo com o 2a sobre o contrato da seção 2.5.
    - Arquivos:
      - `api/tipos.ts` e `api/rotas.ts`;
      - `dominio/atualizacao.ts` (`rotuloDaAtualizacao`, caminho pelo id, `proximaDaFila`), `dominio/mudancasDaAtualizacao.ts` e `dominio/lembretesAtualizacao.ts`, com os testes;
      - `aluno/atualizacao/useAtualizacao.ts`, `FormularioAtualizacao.tsx` e `lembretes.ts`;
      - `offline/repositorioLocal*.ts` (a chave) e `offline/offline.test.ts`;
      - **transição do rascunho (D15):** na primeira carga, quando a atualização é a principal (a cópia salva do painel) e não há rascunho no id dela, o rascunho guardado pela chave da pasta (respostas e `fotosLocais`) é movido para o id e a chave antiga é apagada. Teste em `offline.test.ts` ou no do `useAtualizacao`: o que foi digitado aparece igual depois da troca. Marcado com `shortcut:` e sai no passo 5;
      - `treinador/AtualizacaoDaPasta.tsx` e `treinador/CartaoPastas.tsx` (só trocar o questionário pelo item `FIM`, até o 3);
      - a lista e o detalhe de `app/treinador/atualizacoes/`;
      - `treinador/equipe/acoesAuditoria.ts`.
    - Mecânico: os espelhos de `tipos.ts`, `rotas.ts` e `acoesAuditoria.ts` podem ir para o `executor-rapido`.
    - Testes: typecheck, lint, jest dos arquivos tocados e e2e `pasta-e-atualizacao`, `proxima-atualizacao`, `revisao-da-atualizacao` e `leitura-da-atualizacao`.
  - Aceitação:
    - sem mudar nada na tela, toda pasta segue com a atualização do fim e o comportamento de hoje;
    - uma semanal criada pela API aparece para o aluno, atrasa e vai à fila;
    - o app antigo continua enviando e avisando atraso (corpo com `pastaId`), e o rascunho em andamento passa intacto para o app novo;
    - **prova em produção:** antes do merge, contagens só de leitura na VPS, sem nenhum dado pessoal (só números):
      - linhas de `atualizacao` por estado;
      - totais das abas Atrasadas, Para revisar e Próximas, pelo `GET /atualizacoes/contagens` ou pela mesma consulta;
      - os meses dos Números.
      Repetir depois do deploy. Mesmos números = aceitação.
    - `AGENTS.md` atualizado (item "Atualização", Números, Fotos e Painel).
  - Revisão: `revisor` antes do merge (obrigatória), porque mexe em contrato, tenant e migration.
  - Situação (11/12, worktree `rec-passo2`, sem commit): API, V153 e contrato no app escritos. Verde: aceitação da seção 4 (`AtualizacoesRecorrentesIntegrationTest.numerosDasAbas...`, conferida antes no código antigo com a V152 e de novo no novo com a V153), teste da V153, `OcorrenciasDaPastaTest` (7), `FlywayMigrationIntegrationTest`, `LimpezaDaProducaoIntegrationTest`, `ArquiteturaTest`; app: typecheck, lint dos tocados, jest 764 suítes / 18351 testes, e2e `pasta-e-atualizacao`, `proxima-atualizacao`, `revisao-da-atualizacao`, `leitura-da-atualizacao` e `folha-da-pasta` (175 ok, 2 pulados). Pendente: o `mvn verify` completo achou falhas em `atualizacoes/` (testes que gravavam o questionário em `pasta_plano.questionario_id`, id nulo esperado na pasta sem linha, precisão do instante); corrigidas no teste, falta rodar de novo; o resto do verify não tinha terminado. Não feito: `rotuloDaAtualizacao`, lembretes das `outras`, rótulo do tipo na lista (sem item recorrente em produção antes dos passos 3 e 4).
  - Rollback (revisão de 11/12): não há volta automática. Voltar a imagem da API para antes do passo 2 depois da V153 degrada: as ABERTA vazias que a V153 gravou aparecem no histórico e na exportação do código antigo, o "Desfazer" da planilha fica barrado por elas, e o `NOT NULL` de `item_id` quebra o envio do código antigo (que grava linha sem item). Só correção para frente.
- [x] **3. Folha da pasta: cartão "Atualizações"**, `executor-front`. Skill `front-consultoria`. Só começa depois do passo 1 do modo somente leitura (F4) na `main`. Gate: o corpo antigo (`pastaId`) já vai para a ocorrência principal (pasta sem ocorrência dá 409 `ATUALIZACAO_NAO_ATUAL`; pasta de outro aluno 404), e esse fallback da API tem de subir no MESMO PR do passo 3. — commit: —
  - Situação (14/12, worktree `wt-feedbacks-rec`, sem commit): feito no código; e2e e `mvn verify` pendentes.
  - Arquivos:
    - `treinador/AtualizacaoDaPasta.tsx`, que vira `AtualizacoesDaPasta.tsx`;
    - `treinador/atualizacoes/FormItemDeAtualizacao.tsx` (novo);
    - `treinador/CartaoPastas.tsx`;
    - `dominio/folhaDaPasta.ts` e o teste;
    - `e2e/folha-da-pasta.spec.ts` e `e2e/pasta-e-atualizacao.spec.ts`;
    - `ajuda/conteudo.ts`.
  - Aceitação:
    - adicionar "A cada 1 semana" e "Todo mês" mostra as datas do exemplo;
    - remover pede confirmação;
    - só leitura sem `PASTA_ALTERAR`;
    - conferido em 390 e 1280 px, nos temas claro e escuro.
- [x] **4. Marca › Acompanhamento: lista padrão**, `executor-front`, depois do 3. — commit: —
  - Situação (14/12, worktree `wt-feedbacks-rec`, sem commit): feito no código; e2e e `mvn verify` pendentes.
  - Arquivos:
    - `treinador/marca/FormAcompanhamento.tsx` e `treinador/marca/corpoDaConsultoria.ts`;
    - o teste dos dois;
    - `e2e/padroes-do-acompanhamento.spec.ts`;
    - `ajuda/conteudo.ts`, se houver texto.
  - Aceitação:
    - salvar a lista não mexe nos outros campos;
    - a pasta nova recebe a lista;
    - a pasta existente não muda.
- [ ] **5. Limpeza da transição (futuro)**, `executor`. Abre quando os aparelhos já estiverem no app novo. — commit: —
  - Migration nova: `DROP` de `pasta_plano.questionario_id`.
  - Sai o caminho do corpo antigo (`pastaId` no envio e no atraso) e sai a mudança de chave do rascunho no app.
  - Testes: `mvn verify` e jest do repositório local.
  - Revisão: `revisor` (migration).

## Fora do escopo
- Push remoto de lembrete ao aluno: hoje não existe, os lembretes são locais.
- Nome livre no item. Mudar a frequência de um item existente (remove-se e cria-se outro). Data avulsa na lista padrão.
- Lista padrão por aluno. O `dias_atualizacao` do aluno e o `dias_atualizacao_padrao` continuam só sugerindo o fim da pasta.
- Limite do `POUCOS_TREINOS` por semana.

## O que ficou para trás
- `POUCOS_TREINOS` com semanal: avaliar limite proporcional à janela. Origem: este plano. Próximo responsável: Gustavo decide se entra.
- Passo 5 (limpeza da transição e `DROP` de `pasta_plano.questionario_id`). Origem: este plano (D15, D16). Próximo responsável: coordenador, quando os aparelhos estiverem no app novo.
- `revisarNaFolha`/`destaque` (`CartaoPastas.tsx`, ~207) ainda segue a lógica de uma atualização por pasta. Origem: revisão do lote 2A (14/12). Próximo responsável: coordenador.
- O estado do feedback "Enviado · o aluno ainda não leu" e o "Ver questionário do período" saíram da Folha da pasta: confirmar com o plano do passo 3 se voltam. Origem: revisão do lote 2A (14/12). Próximo responsável: coordenador (com o Gustavo, se for decisão de tela).
- O fallback do corpo antigo para a principal (API) tem de subir no MESMO PR do passo 3. Origem: revisão do lote 2A (14/12). Próximo responsável: coordenador, no PR.
- A proteção de reenvio do corpo antigo (10 min, `AtualizacaoService.reenvioDoCorpoAntigo`) pode engolir o envio de uma segunda ocorrência vencida com respostas idênticas (fica ABERTA até passar a janela; nunca grava A em B). Sai com o corpo legado no passo 5. Origem: revisão do lote 2A (14/12). Próximo responsável: coordenador.
