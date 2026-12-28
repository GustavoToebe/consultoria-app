# Plano — Ajustes de Execução na Academia, Feeder Guia e Regras de Progressão (16/12)

Situação: Planejando · Onde: `main` (`docs/planos/ajustes-execucao-e-progressao-16-12.md`) · Atualizado: 16/12/2026

## Objetivo
Resolver os 5 problemas reais de uso na academia relatados pelo Saraiva (Manu e alunos):
1. Exercícios livres sem salvar/mostrar última carga (`Low row unilateral`), cartão do dia sem mostrar a carga registrada hoje na série e cabeçalho exibindo `0 de 6 exercícios` com cartões já verdes;
2. Alunos perdendo registros por esquecerem o `✓` ou o **"Concluir treino"** de um dia para o outro;
3. *Feeder sets* gerando atrito por parecerem exigir preenchimento de repetições e `✓` antes da *Working set*;
4. Regra de progressão fixa no topo da faixa (`>= repsMax`), sem opção de progredir só ao **ultrapassar a faixa** ou por **volume**, e sem feedback quando o aluno aumenta a carga por conta própria;
5. Falta de fallback da definição (`ⓘ`) em *Rest-pause* e *Cluster* quando a explicação da técnica está vazia na metodologia da consultoria.

> [!NOTE]
> **Zero migration SQL necessária:** `ExecucaoSerie` já grava `exercicioUid` e `planoVersaoId` no banco, e `ConfiguracaoConsultoria` (tanto na receita `METODOLOGIA` quanto na cópia publicada em `ConteudoTreino.metodologia`) é JSONB — campos novos opcionais com *default* seguro funcionam imediatamente nos treinos já publicados sem quebrar planos antigos.

---

## Visão da Arquitetura dos 3 Lotes

```mermaid
flowchart TD
    subgraph L1["Lote 1 — Correções Imediatas (Bugs)"]
        A1["API + App: ultimasCargasLivres por exercicioUid"]
        A2["CartaoExercicioDoDia: priorizar WS feita hoje ('Carga hoje')"]
        A3["SessaoAluno: exerciciosFeitos pela contagemDoExercicio"]
        A4["Fallback explicacaoDoCatalogo para todas as 17 técnicas"]
    end

    subgraph L2["Lote 2 — Praticidade na Academia"]
        B1["TipoDeSerie.somenteGuia (Aquecimento / Preparação)"]
        B2["Aluno: Feeders só leitura com peso calculado + foco direto na WS"]
        B3["Notificação local agendada (+90 min) de treino aberto"]
        B4["Faixa de recuperação de treino/rascunhos de ontem"]
    end

    subgraph L3["Lote 3 — Regra de Progressão na Metodologia"]
        C1["RegraDeProgressao: ATINGIR_TOPO | ULTRAPASSAR_FAIXA | SUPERAR_VOLUME"]
        C2["Função pura única entre cargas.ts e avisoDeRepeticoes.ts"]
        C3["Feedback positivo ao subir carga dentro da faixa"]
    end

    L1 --> L2 --> L3
```

---

## Decisões de Produto e Domínio

| # | Decisão | Valor proposto | Impacto |
| --- | --- | --- | --- |
| D1 | Identidade de última carga em exercício livre (`exercicioId == null`) | Mapa `ultimasCargasLivres` por `exercicioUid` na API (`PainelAluno`) + busca local por `exercicioUid` em `aluno.registros`. **Ampliada em 28/12 (hotfix):** no servidor, o exercício livre também casa pelo nome inteiro (e o da biblioteca casa com o livre de mesmo nome), porque copiar ou renovar o plano troca os uids; regra em `docs/regras/app-aluno-e-dieta.md`, "Última carga do aluno" | Exercícios livres passam a guardar e sugerir última carga (e o editor já preserva `exercicio.uid` ao publicar nova versão). |
| D2 | Carga exibida no rodapé de `CartaoExercicioDoDia` | 1º: Melhor WS concluída **hoje** (`Carga hoje: 60 kg` / placas); 2º: `cargaDoDia` digitada na base; 3º: `Última carga` (`data < hoje`) | Ao marcar as séries de trabalho e voltar para a lista, o cartão verde já mostra o peso salvo hoje em vez de `—`. |
| D3 | Contagem de `exerciciosFeitos` no resumo da sessão | Usar a mesma régua de `contagemDoExercicio` (`total > 0 ? feitas >= total : feitasBrutas >= series.length`) | Elimina a contradição de ter 3 cartões verdes na lista e o topo mostrar `0 de 6 exercícios`. |
| D4 | *Feeder / Aquecimento* sem exigir registro. **Trocada em 23/12** (ver abaixo da tabela); o texto a seguir é o de 16/12 (`somenteGuia`) | Campo booleano opcional `somenteGuia` em `TipoDeSerie`, **LIGADO por padrão** em `AQUECIMENTO`/`PREPARACAO` (ausente = ligado; `somenteGuiaEfetivo()`; `true` recusado nos demais papéis). Interruptor no editor da metodologia: "Pedir registro de carga e repetições nestas séries" (grava `false`). Treinos já publicados sem o campo já valem como só guia | Quando ligado, o aluno vê os pesos calculados das *Feeders* em linhas-guia compactas só leitura (sem inputs e sem `✓`), e a sanfona já abre direto na `Working set`. |
| D5 | Denominador de séries na conclusão com `somenteGuia` | Séries `somenteGuia` ficam fora do denominador de séries pendentes do `CartaoDoDia` / conclusão | Concluir todas as séries de trabalho não classifica mais o treino como *"Fiz em parte"* por causa das *Feeders* não marcadas. |
| D6 | Treino esquecido aberto e rascunhos sem `✓` | Notificação local (`expo-notifications`) após **90 min** sem atividade + `ESQUECIDO_APOS_MS = 90 min` + faixa no dia seguinte incluindo `ontem` (séries marcadas ou rascunhos com `carga + reps`) | Privacidade LGPD preservada (texto genérico sem peso na notificação); tocar leva direto a `/salvar?data=...` para converter rascunhos preenchidos e concluir em 1 toque. |
| D7 | Regra de progressão configurável na Metodologia | `regraDeProgressao`: `ATINGIR_TOPO` (padrão quando `null`), `ULTRAPASSAR_FAIXA` (`reps > max`) ou `SUPERAR_VOLUME` (`carga × reps > ultimaCarga × max`) | A mesma função pura governa o aviso imediato ao marcar a série e o `+passo` sugerido no treino seguinte. |
| D8 | Feedback quando o aluno sobe a carga por conta própria | Se `carga > ultima.carga` e `reps >= metaPiso` na WS (sem ter disparado novo aumento para o próximo treino), exibir aviso positivo de evolução (`+X kg sobre o último treino`) | O app deixa de ficar "mudo" quando o aluno progride carga mantendo a faixa de repetições. |

**D4 e D5 a partir de 23/12 (pedido de aluno real):** anotar aquecimento e feeder virou uma escolha, nunca uma exigência.

- O padrão é um interruptor só da consultoria, "Alunos anotam aquecimento e feeder", no topo de Metodologias, desligado de fábrica. Vale na hora, sem publicar de novo.
- O aluno liga ou desliga em "Anotar aquecimento e feeder", no exercício e nas preferências do treino. A escolha fica no aparelho dele e, depois de feita, vence o padrão.
- O interruptor "Pedir registro de carga e repetições nestas séries" de cada tipo saiu. O campo `somenteGuia` antigo continua sendo lido e não decide mais nada.
- Ligado, essas séries ganham carga, repetições e ✓, com a sugestão apagada. Desligado, a linha compacta de antes; o que já foi marcado continua à vista.
- Em branco ou anotadas, ficam fora de "x de y séries", do recorde e da carga de trabalho anterior, e sozinhas não liberam a conclusão, não fazem o dia contar como treinado nem escondem a última série de trabalho na coluna "Anterior". O XP de recorde só segue a regra nova em séries de 25/12/2026 em diante, para ninguém perder XP já ganho. A sessão que só tem essas séries conclui sem série marcada.
- Sem carga anterior, uma pergunta única ("Qual carga vai usar hoje na série de trabalho?") substitui o "—" e o "Informe a carga de trabalho" de cada linha.

---

## Detalhamento Técnico por Lote

### Lote 1 — Correções Imediatas (Bugs de Carga, Contagem e Definição `ⓘ`)

1. **API — Última carga de exercícios livres (`api/`):**
   - `ExecucaoSerieRepository.java`: adicionar consulta filtrada por `alunoId` e `exercicioUid IN :uids` com `serieTrabalho = true AND carga IS NOT NULL` (espelhando `ultimaDataDeTrabalho`, sempre sob o isolamento do `alunoId` autenticado da sessão e `@TenantId`).
   - `HistoricoService.java`: adicionar `ultimasCargasPorUid(UUID alunoId, Collection<UUID> exercicioUids)` com a mesma regra de desempate (`prevaleceNoMesmoDia`).
   - `ExecucaoDtos.java` (`PainelAluno`) e `AlunoAppService.java`: incluir `Map<UUID, UltimaCarga> ultimasCargasLivres` populado para os exercícios do treino ativo com `exercicioId() == null`.
2. **App — Leitura da última carga livre e exibição da carga de hoje (`app/`):**
   - `api/tipos.ts`: adicionar `ultimasCargasLivres?: Record<string, UltimaCarga>` em `PainelAluno`.
   - `aluno/useSessaoDoDia.ts`: atualizar `ultimaCarga` para aceitar `{ uid: string; exercicioId: string | null }` (ou manter sobrecarga limpa), caindo em `ultimasCargasLivres[e.uid]` + registros locais com `r.exercicioUid === e.uid && r.trabalho && r.carga != null && r.data < data` quando `e.exercicioId == null`.
   - `aluno/CartaoExercicioDoDia.tsx`: receber (ou calcular via prop `cargaFeitaHoje`) a melhor série de trabalho concluída na data (`melhorWsDeHoje`), exibindo **`Carga hoje: 60 kg`** (ou placas correspondentes) com prioridade sobre `cargaDoDia` e `Última carga`.
3. **App — Contagem de exercícios concluídos no topo (`app/`):**
   - `dominio/semana.ts`: extrair `exercicioConcluido(e, feita, metodologia)` usando `contagemDoExercicio`.
   - `app/aluno/sessao/[uid]/index.tsx`: substituir `dia.feitas(e) >= e.series.length` por `exercicioConcluido(e, dia.estaFeita, dia.config.metodologia)`.
4. **App — Fallback da explicação (`ⓘ`) de *Cluster*, *Rest-pause* e demais técnicas estruturadas:**
   - `treinador/treino/LinhasDaSerie.tsx` e `aluno/serieDoAluno.ts` (`selosDaSerie`): usar `explicacaoDaTecnica(config, tipo) || explicacaoDoCatalogo(tipo)` para **todas** as técnicas (removendo a restrição `tecnicaDescritiva(...)` que deixava `REST_PAUSE` e `CLUSTER` sem definição quando a explicação da metodologia estava em branco).

---

### Lote 2 — *Feeder Sets* em Modo "Apenas Guia" + Proteção Contra Treino Esquecido

1. **API & Domínio — `somenteGuia` nos tipos de Aquecimento/Preparação:**
   - `ConfiguracaoConsultoria.java` (`TipoDeSerie`): adicionar `Boolean somenteGuia`. Em `ConfiguracaoConsultoria.validar`, recusar `Boolean.TRUE.equals(t.somenteGuia())` se `t.papel() != Papel.AQUECIMENTO && t.papel() != Papel.PREPARACAO`.
   - `api/tipos.ts` (`TipoDeSerie`) e `dominio/metodologia.ts`: adicionar `somenteGuia?: boolean | null` e helper `ehSerieSomenteGuia(serie, metodologia)` (verdadeiro quando o tipo tem `somenteGuia === true`, a série não é cardio, não tem etapas e o exercício possui ao menos uma série registrável não-guia — garantia para um exercício que só tenha aquecimento nunca ficar sem ação).
2. **Editor de Metodologia do Treinador:**
   - No editor do `TipoDeSerie` (quando `papel` for `AQUECIMENTO` ou `PREPARACAO`), adicionar `Interruptor`: **"Apenas guia de carga no app do aluno"** com descrição curta: *"Mostra o peso calculado e as repetições para aquecer, sem pedir digitação nem confirmação de série feita."*
3. **Tela do Exercício do Aluno (`ExercicioAluno.tsx` / `BlocoDeSeriesGuia`):**
   - Séries `ehSerieSomenteGuia`: renderizar como linhas compactas só leitura (`CamadaDaSerie` suave, sem campos de input, sem botão `✓` e sem chevron), mostrando `Série N · [Feeder set ⓘ]` à esquerda e **`~42 kg × 3 reps`** (ou em placas, recalculado ao vivo se o aluno ajustar a Carga de trabalho do dia) à direita.
   - `indiceDaSerieAtiva` e `contagemDeSeries` (`dominio/conclusaoDoTreino.ts`): ignorar séries `somenteGuia`, abrindo a sanfona direto na 1ª série registrável (*Working set*) e contabilizando `9 de 9 séries` quando todas as séries registráveis forem feitas.
4. **Notificação local de 90 min + Recuperação de treino/rascunhos de ontem:**
   - `dominio/treinoEmAndamento.ts`:
     - Reduzir `ESQUECIDO_APOS_MS` para `90 * 60 * 1000` (1h30).
     - Expandir `treinoIniciado` para reconhecer sessões de `hoje` e `ontem(hoje)` que tenham séries concluídas **ou** rascunhos completos (`preenchidasSemMarcar` > 0) ainda não concluídos nem descartados.
   - `aluno/treinoForaDoApp`: agendar notificação local única (`identifier: 'treino-esquecido'`, trigger de `90 min`, texto sem dados sensíveis: *"Treino ainda aberto — Você tem séries registradas hoje que ainda não foram concluídas. Toque para salvar."*) a cada atividade do treino em andamento, cancelando-a imediatamente ao concluir ou descartar o treino.
   - Na faixa de treino em andamento (`FaixaTreinoEmAndamento.tsx` / `CartaoHoje.tsx`), quando `andamento.data < hoje`, exibir rótulo explícito **"Treino de ontem não concluído"** com ação direta para `/aluno/sessao/{uid}/salvar?data={andamento.data}` (que já oferece *"Marcar séries preenchidas como feitas"* e salva na data de ontem).

---

### Lote 3 — Regra de Progressão Configurável na Metodologia

1. **API & Tipos (`ConfiguracaoConsultoria.java` + `api/tipos.ts`):**
   - Adicionar enum `RegraDeProgressao { ATINGIR_TOPO, ULTRAPASSAR_FAIXA, SUPERAR_VOLUME }` e campo opcional `RegraDeProgressao regraDeProgressao` na raiz de `ConfiguracaoConsultoria` (com `regraDeProgressaoEfetiva()` devolvendo `ATINGIR_TOPO` quando `null`).
2. **Domínio unificado (`dominio/cargas.ts` e `dominio/avisoDeRepeticoes.ts`):**
   - Extrair critério único `avaliarProgressaoDaWs({ serie, carga, repeticoes, ultima, regra, arredondamentoKg, unidade })`:
     - `ATINGIR_TOPO`: sobe `+passo` quando `repeticoes >= metaTopo`.
     - `ULTRAPASSAR_FAIXA`: sobe `+passo` quando `repeticoes > metaTopo`.
     - `SUPERAR_VOLUME`: sobe `+passo` quando `carga != null && ultima?.carga != null && carga * repeticoes > ultima.carga * metaTopo` (sem carga anterior ainda, cai em `repeticoes > metaTopo`).
   - Em `calcularProgressaoDeTrabalho` (`cargas.ts`): aplicar `regra` vinda de `metodologia?.regraDeProgressao` sobre `ultima` (carga e repetições da última WS) para decidir `SUBIR_CARGA` vs `BUSCAR_REPS`.
   - Em `avisoDeRepeticoes` (`LinhaDaSerie.tsx`):
     - Receber também `carga` atual da série e `ultimaCargaWs` (`p.ultima`), aplicando a mesma `regra`:
       - Se disparou aumento para o próximo treino: mensagem âmbar clara ajustada à regra (*"Meta atingida!…"* / *"Faixa superada (9 reps)!…"* / *"Volume superado (360 kg)! No próximo treino a sugestão sobe +…"*).
       - Se **não** disparou novo aumento para o próximo treino, mas `carga > ultima.carga` e `repeticoes >= metaPiso`: exibir aviso positivo **`"Carga evoluída (+X kg sobre o último treino)!"`**.
3. **Editor de Metodologia do Treinador:**
   - Na seção de carga/progressão da Metodologia (abaixo de *Arredondamento da carga*), adicionar escolha **"Progressão automática na série de trabalho"** com as 3 opções e uma linha de exemplo dinâmico (`Ex.: numa série de 6 a 8 reps com 40 kg...`).

---

## Verificações Previstas (`AGENTS.md`)
- **`api/`:** `mvn verify` (novos testes em `ExecucoesIntegrationTest` para `ultimasCargasLivres` com isolamento `@TenantId`, e `ConfiguracaoConsultoriaTest` para `somenteGuia` e `regraDeProgressao`).
- **`app/`:** `npm run typecheck`, `npm run lint` e `npm test` (testes unitários puros para `cargas.test.ts`, `avisoDeRepeticoes.test.ts`, `treinoEmAndamento.test.ts`, `semana.test.ts`, `CartaoExercicioDoDia.test.tsx`, `ExercicioAluno.*.test.tsx`).
- **E2E (`app/e2e/`):** specs das áreas tocadas (`exercicio-aluno.spec.ts`, `aluno-layout-exercicio.spec.ts`, `aluno-layout-treino-do-dia.spec.ts`, `aluno-salvar-treino.spec.ts`, `aluno-treino-em-andamento.spec.ts` e editor de metodologia).
