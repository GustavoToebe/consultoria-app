package br.com.treinos.api.treino;

import br.com.treinos.api.consultoria.ConfiguracaoConsultoria;
import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;

/**
 * Conteúdo do plano de treino, guardado em {@code jsonb} no rascunho e em cada versão. Todo {@code uid} nasce
 * no cliente e é preservado ao editar: é ele que liga o registro do aluno à série. As anotações limitam o tamanho do
 * que chega; as regras de negócio ficam no {@link ValidadorTreino} (rascunho pode estar incompleto).
 *
 * <p>Quatro conceitos separados: o <b>tipo</b> da série (o papel dela, um código da metodologia), a <b>técnica</b> (a
 * forma de executar), a <b>prescrição</b> (repetições, carga, esforço, descanso) e a <b>execução</b> do exercício
 * (cadência, isometria). A carga e o esforço não se misturam: RIR/RPE é esforço, nunca uma forma de carga.</p>
 *
 * <p>Treino por semanas (docs/planos/treino-semanas-14-12.md): com uma semana só, as sessões ficam em {@code sessoes} e
 * {@code semanas} não aparece no JSON; com 2 a {@value #MAXIMO_DE_SEMANAS} semanas, cada uma leva as suas sessões em
 * {@code semanas[i].sessoes} e {@code sessoes} fica vazia. Quem lê o plano inteiro usa {@link #todasAsSessoes()}; os
 * uids não repetem entre semanas (o registro do aluno é por uid).</p>
 */
public record ConteudoTreino(
        @Size(max = 200) String objetivo,
        @Size(max = 8000) String orientacoes,
        @NotNull @Size(max = 20) List<@Valid @NotNull Sessao> sessoes,
        @Valid Metodologia metodologia,
        @JsonInclude(JsonInclude.Include.NON_EMPTY) @Size(max = MAXIMO_DE_SEMANAS) List<@Valid @NotNull Semana> semanas) {

    public static final int MAXIMO_DE_SEMANAS = 8;

    public record Metodologia(UUID id, @Size(max = 120) String nome,
                              @NotNull ConfiguracaoConsultoria configuracao) { }

    /** Uma semana do treino separado por semanas: só as sessões dela (o nome na tela é "Semana N", pela posição). */
    public record Semana(@NotNull @Size(max = 20) List<@Valid @NotNull Sessao> sessoes) {
        public List<Sessao> sessoesOuVazio() {
            return sessoes == null ? List.of() : sessoes;
        }
    }

    public ConteudoTreino(String objetivo, String orientacoes, List<Sessao> sessoes) {
        this(objetivo, orientacoes, sessoes, null, null);
    }

    public ConteudoTreino(String objetivo, String orientacoes, List<Sessao> sessoes, Metodologia metodologia) {
        this(objetivo, orientacoes, sessoes, metodologia, null);
    }

    public static final String TREINO = "TREINO";
    public static final String DESCANSO_ATIVO = "DESCANSO_ATIVO";
    public static final String DESCANSO = "DESCANSO";
    public static final String ACESSORIOS = "ACESSORIOS";
    public static final List<String> TIPOS_SESSAO = List.of(TREINO, DESCANSO_ATIVO, DESCANSO, ACESSORIOS);

    /** Modalidade do exercício que usa a prescrição de cardio (sem tipo, carga, esforço, repetições nem técnica). */
    public static final String CARDIO = "CARDIO";

    /** Formas de carga. Percentual é sempre da carga da série de trabalho (WS); 1RM não existe em lugar nenhum. */
    public static final String CARGA_TRABALHO = "CARGA_TRABALHO";
    public static final String PERCENTUAL_WS = "PERCENTUAL_WS";
    /**
     * Carga fixa em kg ({@code valorKg}): o treinador escreve o peso. Não é série de trabalho (não dá a carga do dia) e não
     * serve de referência para percentual. Só em exercício com carga.
     */
    public static final String CARGA_FIXA = "CARGA_FIXA";
    public static final String NENHUMA = "NENHUMA";
    /**
     * "Acima da série anterior" (o Top set): a faixa é em percentual ({@code percentualMin}/{@code percentualMax}, de 0 a
     * 100) ou em kg ({@code kgMin}/{@code kgMax}, de 0 a 100), nunca as duas; sem nenhuma é automático (o app usa a
     * modalidade, máquina 5% a 10% e livre 1% a 5%, sempre em percentual). Não é série de trabalho.
     */
    public static final String ACIMA_DA_ANTERIOR = "ACIMA_DA_ANTERIOR";
    public static final List<String> MODOS = List.of(CARGA_TRABALHO, PERCENTUAL_WS, CARGA_FIXA, NENHUMA,
            ACIMA_DA_ANTERIOR);

    /**
     * Técnicas da série. As seis estruturadas têm campos próprios. As onze descritivas só levam o tipo: o aluno lê a
     * explicação da metodologia. O tipo da série vem da metodologia, a técnica não.
     */
    public static final String REST_PAUSE = "REST_PAUSE";
    public static final String CLUSTER = "CLUSTER";
    public static final String DROP_SET = "DROP_SET";
    public static final String MYO_REPS = "MYO_REPS";
    public static final String PARTIAL_REPS = "PARTIAL_REPS";
    public static final String FORCED_REPS = "FORCED_REPS";
    public static final String NEGATIVA = "NEGATIVA";
    public static final String SUPER_SLOW = "SUPER_SLOW";
    public static final String VINTE_E_UM = "VINTE_E_UM";
    public static final String EMOM = "EMOM";
    public static final String PIRAMIDE_CRESCENTE = "PIRAMIDE_CRESCENTE";
    public static final String PIRAMIDE_DECRESCENTE = "PIRAMIDE_DECRESCENTE";
    public static final String PIRAMIDE_TRUNCADA = "PIRAMIDE_TRUNCADA";
    public static final String DUPLA_PROGRESSAO = "DUPLA_PROGRESSAO";
    public static final String GVT = "GVT";
    public static final String FST7 = "FST7";
    public static final String ESPECIALIZACAO = "ESPECIALIZACAO";
    /** As seis com campos próprios. Só nelas a metodologia pode gravar {@code padrao}. */
    public static final List<String> ESTRUTURADAS = List.of(REST_PAUSE, CLUSTER, DROP_SET, MYO_REPS, PARTIAL_REPS,
            FORCED_REPS);
    /** Sem campo próprio: a explicação da metodologia é o que o aluno lê. */
    public static final List<String> DESCRITIVAS = List.of(NEGATIVA, SUPER_SLOW, VINTE_E_UM, EMOM, PIRAMIDE_CRESCENTE,
            PIRAMIDE_DECRESCENTE, PIRAMIDE_TRUNCADA, DUPLA_PROGRESSAO, GVT, FST7, ESPECIALIZACAO);
    public static final List<String> TECNICAS = List.of(REST_PAUSE, CLUSTER, DROP_SET, MYO_REPS, PARTIAL_REPS,
            FORCED_REPS, NEGATIVA, SUPER_SLOW, VINTE_E_UM, EMOM, PIRAMIDE_CRESCENTE, PIRAMIDE_DECRESCENTE,
            PIRAMIDE_TRUNCADA, DUPLA_PROGRESSAO, GVT, FST7, ESPECIALIZACAO);

    /** Região do alongamento/encurtamento das repetições parciais. */
    public static final String ALONGADA = "ALONGADA";
    public static final String ENCURTADA = "ENCURTADA";
    public static final String LIVRE = "LIVRE";
    public static final List<String> REGIOES = List.of(ALONGADA, ENCURTADA, LIVRE);

    /** Técnicas de grupo de exercícios da sessão. */
    public static final String SUPERSET = "SUPERSET";
    public static final String AGONISTA_ANTAGONISTA = "AGONISTA_ANTAGONISTA";
    public static final String TRI_SET = "TRI_SET";
    public static final String GIANT_SET = "GIANT_SET";
    public static final String CIRCUITO = "CIRCUITO";
    public static final String PRE_EXAUSTAO = "PRE_EXAUSTAO";
    public static final String POS_EXAUSTAO = "POS_EXAUSTAO";
    public static final List<String> TECNICAS_DE_GRUPO = List.of(SUPERSET, AGONISTA_ANTAGONISTA, TRI_SET, GIANT_SET,
            CIRCUITO, PRE_EXAUSTAO, POS_EXAUSTAO);

    /**
     * Sessão. {@code grupos} liga exercícios feitos em sequência (superset, circuito, pré-exaustão...): cada exercício do
     * grupo aponta o {@code uid} dele em {@code grupoUid}, e a ordem é a da sessão.
     */
    public record Sessao(
            UUID uid,
            @Size(max = 80) String nome,
            Integer diaSemana,
            @Size(max = 20) String tipo,
            Integer frequenciaSemanal,
            @Size(max = 1000) String observacao,
            @Size(max = 500) String cardio,
            @Size(max = 40) List<@Valid @NotNull ExercicioPlano> exercicios,
            @Size(max = 20) List<@Valid @NotNull Grupo> grupos) {

        /**
         * Sem grupos = lista vazia, nunca nulo: o JSON sai sempre com {@code "grupos": []} e o app (pacote offline e editor)
         * lê a lista sem conferir nulo. Um corpo sem o campo também vira lista vazia.
         */
        public Sessao {
            grupos = grupos == null ? List.of() : grupos;
        }

        /** Sessão sem grupos de exercícios (a maior parte). */
        public Sessao(UUID uid, String nome, Integer diaSemana, String tipo, Integer frequenciaSemanal, String observacao,
                      String cardio, List<ExercicioPlano> exercicios) {
            this(uid, nome, diaSemana, tipo, frequenciaSemanal, observacao, cardio, exercicios, null);
        }

        public List<ExercicioPlano> exerciciosOuVazio() {
            return exercicios == null ? List.of() : exercicios;
        }

        public List<Grupo> gruposOuVazio() {
            return grupos == null ? List.of() : grupos;
        }
    }

    /**
     * Grupo de exercícios da sessão. {@code descansoAposSegundos} é o descanso depois de cada volta do grupo (não vale em
     * pré/pós-exaustão, onde cada série mantém o próprio descanso); {@code voltas} só conta no circuito.
     */
    public record Grupo(
            UUID uid,
            @Size(max = 30) String tecnica,
            Integer descansoAposSegundos,
            Integer voltas) {
    }

    /** Máximo de alternativas por exercício (a troca "só hoje" do aluno; plano {@code docs/planos/trocar-exercicio.md}). */
    public static final int MAXIMO_DE_ALTERNATIVAS = 3;

    /**
     * Alternativa a um exercício, escolhida pelo treinador entre os da biblioteca: o aluno pode trocar o exercício só
     * naquele dia. {@code nome} e {@code videoUrl} são cópias da biblioteca (o aluno lê sem internet); na publicação o
     * servidor as sobrescreve ({@code PlanoTreinoService.paraPublicar}). A alternativa herda uid, séries, unidade,
     * modalidade e grupo do exercício; não tem texto livre.
     */
    public record Alternativa(UUID exercicioId, @Size(max = 120) String nome, @Size(max = 500) String videoUrl) {
    }

    public record ExercicioPlano(
            UUID uid,
            UUID exercicioId,
            @Size(max = 120) String nome,
            @Size(max = 20) String modalidade,
            @Size(max = 500) String videoUrl,
            @Size(max = 1000) String observacao,
            Boolean progressao,
            @Size(max = 10) String unidade,
            @Size(max = 30) List<@Valid @NotNull Serie> series,
            @Size(max = 15) String cadencia,
            Integer isometriaSegundos,
            UUID grupoUid,
            @JsonInclude(JsonInclude.Include.NON_NULL) @Size(max = 60) String equipamento,
            // Omitida quando vazia: o app já instalado confere as chaves do exercício no pacote offline (formatoDoPacote).
            // O teto de 3 é do ValidadorTreino (422 no campo); aqui @Size só limita o tamanho do que chega.
            @JsonInclude(JsonInclude.Include.NON_EMPTY) @Size(max = 10) List<@Valid @NotNull Alternativa> alternativas,
            // Perfil de resistência de todas as séries; o da série vence. Omitido quando nulo, como as alternativas.
            @JsonInclude(JsonInclude.Include.NON_NULL) @Valid PerfilPrescrito perfilDeResistencia) {

        /** Sem alternativas = lista vazia, nunca nulo (o mesmo JSON e a mesma igualdade). */
        public ExercicioPlano {
            alternativas = alternativas == null ? List.of() : alternativas;
        }

        /** Sem perfil de resistência. */
        public ExercicioPlano(UUID uid, UUID exercicioId, String nome, String modalidade, String videoUrl,
                              String observacao, Boolean progressao, String unidade, List<Serie> series, String cadencia,
                              Integer isometriaSegundos, UUID grupoUid, String equipamento, List<Alternativa> alternativas) {
            this(uid, exercicioId, nome, modalidade, videoUrl, observacao, progressao, unidade, series, cadencia,
                    isometriaSegundos, grupoUid, equipamento, alternativas, null);
        }

        /** Sem alternativas (a maior parte dos exercícios). */
        public ExercicioPlano(UUID uid, UUID exercicioId, String nome, String modalidade, String videoUrl,
                              String observacao, Boolean progressao, String unidade, List<Serie> series, String cadencia,
                              Integer isometriaSegundos, UUID grupoUid, String equipamento) {
            this(uid, exercicioId, nome, modalidade, videoUrl, observacao, progressao, unidade, series, cadencia,
                    isometriaSegundos, grupoUid, equipamento, null);
        }

        /**
         * Sem equipamento: ele só nasce na publicação, copiado da biblioteca ({@code PlanoTreinoService.paraPublicar});
         * o que o cliente mandar no rascunho nunca vale.
         */
        public ExercicioPlano(UUID uid, UUID exercicioId, String nome, String modalidade, String videoUrl,
                              String observacao, Boolean progressao, String unidade, List<Serie> series, String cadencia,
                              Integer isometriaSegundos, UUID grupoUid) {
            this(uid, exercicioId, nome, modalidade, videoUrl, observacao, progressao, unidade, series, cadencia,
                    isometriaSegundos, grupoUid, null, null);
        }

        /** Sem cadência, isometria nem grupo (a maior parte dos exercícios). */
        public ExercicioPlano(UUID uid, UUID exercicioId, String nome, String modalidade, String videoUrl,
                              String observacao, Boolean progressao, String unidade, List<Serie> series) {
            this(uid, exercicioId, nome, modalidade, videoUrl, observacao, progressao, unidade, series, null, null, null);
        }

        public List<Serie> seriesOuVazio() {
            return series == null ? List.of() : series;
        }

        /** Exercício de cardio: as séries levam {@code cardio} e não têm tipo, carga, esforço, repetições nem técnica. */
        public boolean deCardio() {
            return CARDIO.equals(modalidade);
        }

        /** Mesmo exercício com outras séries (o resto, inclusive execução e grupo, acompanha). */
        public ExercicioPlano comSeries(UUID novoUid, List<Serie> novas) {
            return new ExercicioPlano(novoUid, exercicioId, nome, modalidade, videoUrl, observacao, progressao, unidade,
                    novas, cadencia, isometriaSegundos, grupoUid, equipamento, alternativas, perfilDeResistencia);
        }

        public ExercicioPlano comGrupoUid(UUID novo) {
            return new ExercicioPlano(uid, exercicioId, nome, modalidade, videoUrl, observacao, progressao, unidade,
                    series, cadencia, isometriaSegundos, novo, equipamento, alternativas, perfilDeResistencia);
        }

        public ExercicioPlano comEquipamento(String novo) {
            return new ExercicioPlano(uid, exercicioId, nome, modalidade, videoUrl, observacao, progressao, unidade,
                    series, cadencia, isometriaSegundos, grupoUid, novo, alternativas, perfilDeResistencia);
        }

        public ExercicioPlano comAlternativas(List<Alternativa> novas) {
            return new ExercicioPlano(uid, exercicioId, nome, modalidade, videoUrl, observacao, progressao, unidade,
                    series, cadencia, isometriaSegundos, grupoUid, equipamento, novas, perfilDeResistencia);
        }

        public ExercicioPlano comObservacao(String novo) {
            return new ExercicioPlano(uid, exercicioId, nome, modalidade, videoUrl, novo, progressao, unidade,
                    series, cadencia, isometriaSegundos, grupoUid, equipamento, alternativas, perfilDeResistencia);
        }

        public ExercicioPlano comNome(String novo) {
            return new ExercicioPlano(uid, exercicioId, novo, modalidade, videoUrl, observacao, progressao, unidade,
                    series, cadencia, isometriaSegundos, grupoUid, equipamento, alternativas, perfilDeResistencia);
        }

        public ExercicioPlano comPerfil(PerfilPrescrito novo) {
            return new ExercicioPlano(uid, exercicioId, nome, modalidade, videoUrl, observacao, progressao, unidade,
                    series, cadencia, isometriaSegundos, grupoUid, equipamento, alternativas, novo);
        }
    }

    /**
     * Uma série. {@code tipo} é o código do tipo na metodologia do plano ({@code WORKING}, {@code BACK_OFF}...) e é
     * obrigatório, menos em exercício de cardio: a técnica nunca o substitui (rest pause, cluster etc. entram na própria
     * série de trabalho). {@code repsMin}/{@code repsMax} juntos ou nenhum; {@code amrap} (o máximo de repetições, só quando
     * pedido) exclui as repetições; no cluster elas são a soma dos blocos. {@code alvoExtra} é um texto curto do
     * treinador (até 120). Não há outro texto livre: o resto vai na observação do exercício.
     */
    public record Serie(
            UUID uid,
            @Size(max = 30) String tipo,
            Integer repsMin,
            Integer repsMax,
            Boolean amrap,
            @Valid Carga carga,
            @Valid Esforco esforco,
            Integer descansoSegundos,
            @Valid Tecnica tecnica,
            @Valid Cardio cardio,
            @Size(max = 120) String alvoExtra,
            // Perfil de resistência só desta série: vale no lugar do do exercício (o objeto inteiro, sem mesclar).
            @JsonInclude(JsonInclude.Include.NON_NULL) @Valid PerfilPrescrito perfilDeResistencia) {

        /** Sem perfil de resistência próprio. */
        public Serie(UUID uid, String tipo, Integer repsMin, Integer repsMax, Boolean amrap, Carga carga, Esforco esforco,
                     Integer descansoSegundos, Tecnica tecnica, Cardio cardio, String alvoExtra) {
            this(uid, tipo, repsMin, repsMax, amrap, carga, esforco, descansoSegundos, tecnica, cardio, alvoExtra, null);
        }

        /** Série só com tipo, repetições e carga (o resto a preencher com os {@code com...}). */
        public static Serie de(UUID uid, String tipo, Integer repsMin, Integer repsMax, Carga carga) {
            return new Serie(uid, tipo, repsMin, repsMax, null, carga, null, null, null, null, null);
        }

        public String modo() {
            return carga == null || carga.modo() == null ? NENHUMA : carga.modo();
        }

        /** Série de trabalho: a referência da carga do dia (histórico e % da WS). */
        public boolean deTrabalho() {
            return CARGA_TRABALHO.equals(modo());
        }

        public boolean semTipo() {
            return tipo == null || tipo.isBlank();
        }

        /**
         * Quantas etapas o aluno registra dentro desta série (docs/series-etapas.md): os blocos do Cluster ou a etapa
         * inicial mais as retomadas do Rest-pause ({@code pausas} vazio = 1). {@code null} = a série se registra inteira.
         * Cluster sem blocos válidos (não passa na publicação) também fica {@code null}.
         */
        public Integer etapas() {
            if (tecnica == null || tecnica.tipo() == null) {
                return null;
            }
            if (CLUSTER.equals(tecnica.tipo())) {
                Integer soma = tecnica.somaDosBlocos();
                return soma == null || tecnica.problemas().containsKey("blocos") ? null : tecnica.blocos().size();
            }
            if (REST_PAUSE.equals(tecnica.tipo())) {
                return (tecnica.pausas() == null || tecnica.pausas() < 1 ? 1 : tecnica.pausas()) + 1;
            }
            return null;
        }

        public boolean amrapExplicito() {
            return Boolean.TRUE.equals(amrap);
        }

        /**
         * O que a série de aquecimento não leva (decisão de 23/12): descanso, técnica e esforço, por campo, com a frase do
         * erro. Vazio = não é aquecimento nessa metodologia, ou está certa. Espelho em {@code dominio/camposDoAquecimento.ts}.
         */
        public Map<String, String> problemasDoAquecimento(ConfiguracaoConsultoria config) {
            Map<String, String> p = new LinkedHashMap<>();
            var definicao = config == null || semTipo() ? null : config.tipoPorCodigo(tipo.trim());
            if (definicao == null || definicao.papel() != ConfiguracaoConsultoria.Papel.AQUECIMENTO) {
                return p;
            }
            if (descansoSegundos != null && descansoSegundos > 0) {
                p.put("descansoSegundos", "Aquecimento não leva descanso. Limpe o campo.");
            }
            if (tecnica != null) {
                p.put("tecnica", "Aquecimento não leva técnica. Escolha “Nenhuma”.");
            }
            if (esforco != null && !esforco.vazio()) {
                p.put(esforco.rir() != null ? "esforco.rir" : "esforco.rpe", "Aquecimento não leva esforço (RIR ou RPE). Limpe o campo.");
            }
            return p;
        }

        /** A série sem o que o aquecimento não leva; a que não é aquecimento nessa metodologia volta igual. */
        public Serie semCamposDoAquecimento(ConfiguracaoConsultoria config) {
            return problemasDoAquecimento(config).isEmpty() ? this : comDescanso(null).comTecnica(null).comEsforco(null);
        }

        public Serie comUid(UUID novo) {
            return new Serie(novo, tipo, repsMin, repsMax, amrap, carga, esforco, descansoSegundos, tecnica, cardio,
                    alvoExtra, perfilDeResistencia);
        }

        public Serie comTipo(String novo) {
            return new Serie(uid, novo, repsMin, repsMax, amrap, carga, esforco, descansoSegundos, tecnica, cardio,
                    alvoExtra, perfilDeResistencia);
        }

        public Serie comReps(Integer min, Integer max) {
            return new Serie(uid, tipo, min, max, amrap, carga, esforco, descansoSegundos, tecnica, cardio, alvoExtra,
                    perfilDeResistencia);
        }

        public Serie comAmrap(Boolean novo) {
            return new Serie(uid, tipo, repsMin, repsMax, novo, carga, esforco, descansoSegundos, tecnica, cardio,
                    alvoExtra, perfilDeResistencia);
        }

        public Serie comCarga(Carga nova) {
            return new Serie(uid, tipo, repsMin, repsMax, amrap, nova, esforco, descansoSegundos, tecnica, cardio,
                    alvoExtra, perfilDeResistencia);
        }

        public Serie comEsforco(Esforco novo) {
            return new Serie(uid, tipo, repsMin, repsMax, amrap, carga, novo, descansoSegundos, tecnica, cardio,
                    alvoExtra, perfilDeResistencia);
        }

        public Serie comDescanso(Integer segundos) {
            return new Serie(uid, tipo, repsMin, repsMax, amrap, carga, esforco, segundos, tecnica, cardio, alvoExtra,
                    perfilDeResistencia);
        }

        public Serie comTecnica(Tecnica nova) {
            return new Serie(uid, tipo, repsMin, repsMax, amrap, carga, esforco, descansoSegundos, nova, cardio,
                    alvoExtra, perfilDeResistencia);
        }

        public Serie comCardio(Cardio novo) {
            return new Serie(uid, tipo, repsMin, repsMax, amrap, carga, esforco, descansoSegundos, tecnica, novo,
                    alvoExtra, perfilDeResistencia);
        }

        public Serie comAlvoExtra(String novo) {
            return new Serie(uid, tipo, repsMin, repsMax, amrap, carga, esforco, descansoSegundos, tecnica, cardio, novo,
                    perfilDeResistencia);
        }

        public Serie comPerfil(PerfilPrescrito novo) {
            return new Serie(uid, tipo, repsMin, repsMax, amrap, carga, esforco, descansoSegundos, tecnica, cardio,
                    alvoExtra, novo);
        }
    }

    /**
     * Carga da série. {@code percentualMin}/{@code percentualMax} formam a faixa de {@code PERCENTUAL_WS} ("85 a 90% da
     * WS"); máximo nulo = valor único. Em {@code ACIMA_DA_ANTERIOR} a faixa é o quanto subir da série anterior, em
     * percentual ({@code percentualMin}/{@code percentualMax}) ou em kg ({@code kgMin}/{@code kgMax}: maior que zero, até
     * {@link #KG_ACIMA_MAXIMO}, no máximo 2 casas); os dois de uma forma ou nenhum, e nunca as duas formas juntas.
     * {@code valorKg} só vale em {@code CARGA_FIXA}: o peso em kg (maior que zero, até {@link #VALOR_KG_MAXIMO}, no máximo
     * 2 casas) e, nessa forma, não há percentual. Nula = {@code NENHUMA}.
     *
     * <p>{@code valorKg}, {@code kgMin} e {@code kgMax} saem do JSON só quando existem: o app já instalado confere as
     * chaves da carga do pacote offline e recusaria o plano salvo se toda carga trouxesse o campo novo (mesmo caminho de
     * {@code Tecnica.cargasDosBlocos}).</p>
     */
    public record Carga(
            @Size(max = 30) String modo,
            BigDecimal percentualMin,
            BigDecimal percentualMax,
            @JsonInclude(JsonInclude.Include.NON_NULL) BigDecimal valorKg,
            @JsonInclude(JsonInclude.Include.NON_NULL) BigDecimal kgMin,
            @JsonInclude(JsonInclude.Include.NON_NULL) BigDecimal kgMax) {

        /** Teto da carga fixa, o mesmo da leitura da planilha completa. */
        public static final BigDecimal VALOR_KG_MAXIMO = new BigDecimal("1000");
        /** Teto da faixa em kg do "acima da anterior" (quanto subir da série anterior). */
        public static final BigDecimal KG_ACIMA_MAXIMO = new BigDecimal("100");

        public static Carga de(String modo) {
            return new Carga(modo, null, null, null, null, null);
        }

        public static Carga percentual(String modo, int min, Integer max) {
            return new Carga(modo, BigDecimal.valueOf(min), max == null ? null : BigDecimal.valueOf(max), null, null, null);
        }

        /** "Acima da anterior" em kg: o aluno recebe a carga da série anterior mais o mínimo. */
        public static Carga acimaEmKg(BigDecimal min, BigDecimal max) {
            return new Carga(ACIMA_DA_ANTERIOR, null, null, null, min, max);
        }

        /** Carga fixa em kg. */
        public static Carga fixa(BigDecimal kg) {
            return new Carga(CARGA_FIXA, null, null, kg, null, null);
        }

        /** Problemas por campo de uma carga de série (vazio = válida). */
        public Map<String, String> problemas() {
            Map<String, String> p = new LinkedHashMap<>();
            String m = modo == null ? NENHUMA : modo;
            if (!MODOS.contains(m)) {
                p.put("modo", "Forma de carga inválida.");
                return p;
            }
            switch (m) {
                case PERCENTUAL_WS -> faixa(p, 200, "Percentual da WS entre 1 e 200.");
                case ACIMA_DA_ANTERIOR -> acima(p);
                case CARGA_FIXA -> {
                    if (valorKg == null || valorKg.signum() <= 0 || valorKg.compareTo(VALOR_KG_MAXIMO) > 0
                            || valorKg.stripTrailingZeros().scale() > 2) {
                        p.put("valorKg", "Carga fixa: maior que zero e até " + VALOR_KG_MAXIMO.toPlainString() + " kg.");
                    }
                    if (percentualMin != null || percentualMax != null) {
                        p.put("percentualMin", "Carga fixa não leva percentual.");
                    }
                }
                default -> {
                    // CARGA_TRABALHO e NENHUMA não têm parâmetro.
                }
            }
            if (!CARGA_FIXA.equals(m) && valorKg != null) {
                p.put("valorKg", "Só a carga fixa leva valor em kg.");
            }
            if (!ACIMA_DA_ANTERIOR.equals(m) && (kgMin != null || kgMax != null)) {
                p.put("kgMin", "Só o acima da anterior leva faixa em kg.");
            }
            return p;
        }

        /**
         * Os quatro nulos (automático), a faixa em percentual (mínimo maior que zero e máximo entre o mínimo e 100) ou a
         * faixa em kg (a mesma regra, até {@link #KG_ACIMA_MAXIMO}, no máximo 2 casas), nunca as duas.
         */
        private void acima(Map<String, String> p) {
            boolean emKg = kgMin != null || kgMax != null;
            if (emKg) {
                if (percentualMin != null || percentualMax != null) {
                    p.put("kgMin", "Acima da anterior: use percentual ou kg, não os dois.");
                } else if (kgMin == null || kgMax == null) {
                    p.put("kgMin", "Acima da anterior: informe o mínimo e o máximo em kg, ou nenhum.");
                } else if (kgMin.signum() <= 0 || kgMin.stripTrailingZeros().scale() > 2) {
                    p.put("kgMin", "Acima da anterior: mínimo em kg maior que zero, com até 2 casas.");
                } else if (kgMax.compareTo(kgMin) < 0 || kgMax.compareTo(KG_ACIMA_MAXIMO) > 0
                        || kgMax.stripTrailingZeros().scale() > 2) {
                    p.put("kgMax", "Máximo em kg entre o mínimo e " + KG_ACIMA_MAXIMO.toPlainString() + ", com até 2 casas.");
                }
                return;
            }
            if (percentualMin == null && percentualMax == null) {
                return;
            }
            if (percentualMin == null || percentualMax == null) {
                p.put("percentualMin", "Acima da anterior: informe o percentual mínimo e o máximo, ou nenhum.");
            } else if (percentualMin.signum() <= 0) {
                p.put("percentualMin", "Acima da anterior: percentual mínimo maior que zero.");
            } else if (percentualMax.compareTo(percentualMin) < 0 || percentualMax.compareTo(BigDecimal.valueOf(100)) > 0) {
                p.put("percentualMax", "Percentual máximo entre o mínimo e 100.");
            }
        }

        private void faixa(Map<String, String> p, int maximo, String mensagem) {
            BigDecimal max = BigDecimal.valueOf(maximo);
            if (percentualMin == null || percentualMin.compareTo(BigDecimal.ONE) < 0 || percentualMin.compareTo(max) > 0) {
                p.put("percentualMin", mensagem);
            } else if (percentualMax != null
                    && (percentualMax.compareTo(percentualMin) < 0 || percentualMax.compareTo(max) > 0)) {
                p.put("percentualMax", "Percentual máximo entre o mínimo e " + maximo + ".");
            }
        }
    }

    /**
     * Esforço da série: {@code rir} (repetições na reserva, 0 a 10; 0 é "até a falha") ou {@code rpe} (1 a 10, de
     * meio em meio), nunca os dois. Sem nenhum dos dois, a série não tem esforço prescrito.
     */
    public record Esforco(Integer rir, BigDecimal rpe) {

        private static final BigDecimal MEIO = new BigDecimal("0.5");

        /** Maior RIR aceito (0 é "até a falha"). */
        public static final int RIR_MAXIMO = 10;

        public static Esforco deRir(int valor) {
            return new Esforco(valor, null);
        }

        public static Esforco deRpe(String valor) {
            return new Esforco(null, new BigDecimal(valor));
        }

        /** Sem RIR nem RPE: o mesmo que não ter esforço. */
        public boolean vazio() {
            return rir == null && rpe == null;
        }

        public Map<String, String> problemas() {
            Map<String, String> p = new LinkedHashMap<>();
            if (rir != null && (rir < 0 || rir > RIR_MAXIMO)) {
                p.put("rir", "RIR entre 0 (até a falha) e " + RIR_MAXIMO + ".");
            }
            if (rpe != null && (rpe.compareTo(BigDecimal.ONE) < 0 || rpe.compareTo(BigDecimal.TEN) > 0
                    || rpe.remainder(MEIO).signum() != 0)) {
                p.put("rpe", "RPE precisa ficar entre 1 e 10, de meio em meio.");
            }
            if (rir != null && rpe != null) {
                p.put("rpe", "Use RIR ou RPE, não os dois.");
            }
            return p;
        }
    }

    /** Modo do bloco de cardio (docs/planos/cardio-e-hiit.md, D3). O contínuo nunca grava {@code modo}. */
    public enum ModoDeCardio { CONTINUO, INTERVALADO }

    /** Protocolo do intervalado; nulo vale como {@code PERSONALIZADO}. As faixas de cada um são só aviso no app. */
    public enum ProtocoloDeCardio { CURTO, LONGO, SIT, RST, PERSONALIZADO }

    public enum TipoDeRecuperacao { ATIVA, PASSIVA }

    /**
     * Prescrição de um bloco de cardio (cada série de um exercício {@code CARDIO} é um bloco). O aluno só marca "feito".
     * Os campos novos ({@code modo} em diante) saem do JSON só quando existem: o contínuo e o dado antigo continuam com as
     * mesmas cinco chaves, que o app instalado confere de forma estrita no pacote offline ({@code formatoDoPacote}). Só o
     * intervalado novo grava {@code modo: INTERVALADO}; sem {@code modo} e com {@code intervalos} é o intervalado antigo,
     * conferido pelas regras de antes. Espelho de {@code dominio/cardio.erroDoBloco} no app.
     */
    public record Cardio(
            Integer duracaoMin,
            BigDecimal distanciaKm,
            @Size(max = 40) String ritmo,
            Integer zona,
            @Valid Intervalos intervalos,
            @JsonInclude(JsonInclude.Include.NON_NULL) ModoDeCardio modo,
            @JsonInclude(JsonInclude.Include.NON_NULL) ProtocoloDeCardio protocolo,
            @JsonInclude(JsonInclude.Include.NON_NULL) Integer aquecimentoSeg,
            @JsonInclude(JsonInclude.Include.NON_NULL) Integer desaquecimentoSeg,
            @JsonInclude(JsonInclude.Include.NON_NULL) TipoDeRecuperacao recuperacaoTipo,
            @JsonInclude(JsonInclude.Include.NON_NULL) Boolean esforcoMaximo) {

        private static final String SO_NO_INTERVALADO = "Só vale no intervalado.";
        private static final String SO_NO_CONTINUO = "Só vale no contínuo.";

        /** Esforço máximo é só {@code true} ou ausente ({@code false} vira nulo e some do JSON). */
        public Cardio {
            esforcoMaximo = Boolean.TRUE.equals(esforcoMaximo) ? Boolean.TRUE : null;
        }

        /** Dado antigo (sem modo): as regras de antes. */
        public Cardio(Integer duracaoMin, BigDecimal distanciaKm, String ritmo, Integer zona, Intervalos intervalos) {
            this(duracaoMin, distanciaKm, ritmo, zona, intervalos, null, null, null, null, null, null);
        }

        /** Usa alguma chave nova ({@code modo} em diante), que o app antigo do aluno recusa no pacote offline (D16). */
        public boolean temChaveNova() {
            return modo != null || protocolo != null || aquecimentoSeg != null || desaquecimentoSeg != null
                    || recuperacaoTipo != null || esforcoMaximo != null;
        }

        /** Intervalado: {@code voltas} de {@code trabalhoSeg} de estímulo e {@code descansoSeg} de recuperação. */
        public record Intervalos(Integer trabalhoSeg, Integer descansoSeg, Integer voltas) {
        }

        public Map<String, String> problemas() {
            if (modo == null && intervalos != null) {
                return problemasDoIntervaladoAntigo();
            }
            Map<String, String> p = new LinkedHashMap<>();
            if (zona != null && (zona < 1 || zona > 5)) {
                p.put("zona", "Zona de 1 a 5.");
            }
            if (modo != ModoDeCardio.INTERVALADO) {
                if (duracaoMin == null && distanciaKm == null) {
                    p.put("duracaoMin", "Informe a duração ou a distância.");
                } else if (duracaoMin != null && (duracaoMin < 1 || duracaoMin > 600)) {
                    p.put("duracaoMin", "Duração de 1 a 600 minutos.");
                }
                if (distanciaKm != null && (distanciaKm.signum() <= 0 || distanciaKm.compareTo(new BigDecimal("1000")) > 0)) {
                    p.put("distanciaKm", "Distância maior que zero e até 1000 km.");
                }
                if (ritmo != null && ritmo.length() > 40) {
                    p.put("ritmo", "Ritmo com no máximo 40 caracteres.");
                }
                soNoOutroModo(p, "intervalos", intervalos, SO_NO_INTERVALADO);
                soNoOutroModo(p, "protocolo", protocolo, SO_NO_INTERVALADO);
                soNoOutroModo(p, "aquecimentoSeg", aquecimentoSeg, SO_NO_INTERVALADO);
                soNoOutroModo(p, "desaquecimentoSeg", desaquecimentoSeg, SO_NO_INTERVALADO);
                soNoOutroModo(p, "recuperacaoTipo", recuperacaoTipo, SO_NO_INTERVALADO);
                soNoOutroModo(p, "esforcoMaximo", esforcoMaximo, SO_NO_INTERVALADO);
                return p;
            }
            soNoOutroModo(p, "duracaoMin", duracaoMin, SO_NO_CONTINUO);
            soNoOutroModo(p, "distanciaKm", distanciaKm, SO_NO_CONTINUO);
            soNoOutroModo(p, "ritmo", ritmo, SO_NO_CONTINUO);
            Integer estimulo = intervalos == null ? null : intervalos.trabalhoSeg();
            Integer recuperacao = intervalos == null ? null : intervalos.descansoSeg();
            Integer voltas = intervalos == null ? null : intervalos.voltas();
            if (estimulo == null || estimulo < 1 || estimulo > 3600) {
                p.put("intervalos.trabalhoSeg", "Estímulo de 1 s a 60 min.");
            }
            if (recuperacao != null && (recuperacao < 0 || recuperacao > 3600)) {
                p.put("intervalos.descansoSeg", "Recuperação de 0 a 60 min.");
            }
            if (voltas == null || voltas < 1 || voltas > 100) {
                p.put("intervalos.voltas", "Voltas de 1 a 100.");
            }
            if (aquecimentoSeg != null && (aquecimentoSeg < 0 || aquecimentoSeg > 3600)) {
                p.put("aquecimentoSeg", "Aquecimento de 0 a 60 min.");
            }
            if (desaquecimentoSeg != null && (desaquecimentoSeg < 0 || desaquecimentoSeg > 3600)) {
                p.put("desaquecimentoSeg", "Desaquecimento de 0 a 60 min.");
            }
            if (zona != null && esforcoMaximo != null) {
                p.put("esforcoMaximo", "Use a zona ou o esforço máximo, não os dois.");
            }
            return p;
        }

        private static void soNoOutroModo(Map<String, String> p, String campo, Object valor, String mensagem) {
            if (valor != null) {
                p.put(campo, mensagem);
            }
        }

        /** Intervalado salvo antes do {@code modo}: exatamente as regras de antes, para republicar e replicar sem quebrar. */
        private Map<String, String> problemasDoIntervaladoAntigo() {
            Map<String, String> p = new LinkedHashMap<>();
            if (duracaoMin != null && (duracaoMin < 1 || duracaoMin > 600)) {
                p.put("duracaoMin", "Duração de 1 a 600 minutos.");
            }
            if (distanciaKm != null && (distanciaKm.signum() <= 0 || distanciaKm.compareTo(new BigDecimal("1000")) > 0)) {
                p.put("distanciaKm", "Distância maior que zero e até 1000 km.");
            }
            if (ritmo != null && ritmo.length() > 40) {
                p.put("ritmo", "Ritmo com no máximo 40 caracteres.");
            }
            if (zona != null && (zona < 1 || zona > 5)) {
                p.put("zona", "Zona de 1 a 5.");
            }
            if (intervalos != null) {
                if (intervalos.trabalhoSeg() == null || intervalos.trabalhoSeg() < 1 || intervalos.trabalhoSeg() > 3600) {
                    p.put("intervalos.trabalhoSeg", "Tempo de esforço de 1 a 3600 segundos.");
                }
                if (intervalos.descansoSeg() != null && (intervalos.descansoSeg() < 0 || intervalos.descansoSeg() > 3600)) {
                    p.put("intervalos.descansoSeg", "Descanso de 0 a 3600 segundos.");
                }
                if (intervalos.voltas() == null || intervalos.voltas() < 1 || intervalos.voltas() > 100) {
                    p.put("intervalos.voltas", "Voltas de 1 a 100.");
                }
            }
            return p;
        }
    }

    /**
     * Técnica da série. Rest pause: a série, uma pausa curta e a retomada com a mesma carga, {@code pausas} vezes
     * (padrão 1; as repetições das retomadas não se prescrevem). Cluster: {@code blocos} de repetições ("4+2") com a
     * pausa entre eles. Drop-set: ao terminar, reduz a carga ({@code reducaoPercentual}, nulo = sem fixar) e continua
     * ({@code repsPorQueda}, nulo = até a falha), {@code quedas} vezes, com {@code pausaSegundos} entre as quedas (0 =
     * sem pausa). Myo-reps: a série de ativação (as repetições da série) e {@code miniSeries} de
     * {@code repsPorMiniSerie}, com a pausa entre elas. Partial reps: {@code repsParciais} no fim da série, na
     * {@code regiao} (alongada, encurtada ou livre). Forced reps: {@code repsAssistidas} com ajuda de um parceiro. A
     * pausa é em segundos, em respirações ou nos dois ("5 respirações ou 10 s"). O aluno registra a série inteira, como
     * nas outras.
     */
    public record Tecnica(
            @Size(max = 30) String tipo,
            Integer pausaSegundos,
            Integer pausaRespiracoes,
            Integer pausas,
            @Size(max = 10) List<Integer> blocos,
            Integer quedas,
            Integer reducaoPercentual,
            Integer repsPorQueda,
            Integer miniSeries,
            Integer repsPorMiniSerie,
            Integer repsParciais,
            @Size(max = 20) String regiao,
            Integer repsAssistidas,
            // Omitidos quando nulos: o app que ainda não os conhece não recusa o pacote salvo (formatoDoPacote).
            @JsonInclude(JsonInclude.Include.NON_NULL) @Valid @Size(max = 10) List<CargaDaEtapa> cargasDosBlocos,
            @JsonInclude(JsonInclude.Include.NON_NULL) @Valid @Size(max = 5) List<Retomada> retomadas) {

        public static Tecnica restPause(Integer segundos, Integer respiracoes, Integer pausas) {
            return new Tecnica(REST_PAUSE, segundos, respiracoes, pausas, null, null, null, null, null, null, null, null,
                    null, null, null);
        }

        public static Tecnica cluster(List<Integer> blocos, Integer segundos, Integer respiracoes) {
            return new Tecnica(CLUSTER, segundos, respiracoes, null, blocos, null, null, null, null, null, null, null,
                    null, null, null);
        }

        public static Tecnica dropSet(Integer quedas, Integer reducaoPercentual, Integer repsPorQueda,
                                      Integer pausaSegundos) {
            return new Tecnica(DROP_SET, pausaSegundos, null, null, null, quedas, reducaoPercentual, repsPorQueda, null,
                    null, null, null, null, null, null);
        }

        public static Tecnica myoReps(Integer miniSeries, Integer repsPorMiniSerie, Integer segundos,
                                      Integer respiracoes) {
            return new Tecnica(MYO_REPS, segundos, respiracoes, null, null, null, null, null, miniSeries,
                    repsPorMiniSerie, null, null, null, null, null);
        }

        public static Tecnica partialReps(Integer repsParciais, String regiao) {
            return new Tecnica(PARTIAL_REPS, null, null, null, null, null, null, null, null, null, repsParciais, regiao,
                    null, null, null);
        }

        public static Tecnica forcedReps(Integer repsAssistidas) {
            return new Tecnica(FORCED_REPS, null, null, null, null, null, null, null, null, null, null, null,
                    repsAssistidas, null, null);
        }

        /** A mesma técnica com a carga de cada bloco do cluster. */
        public Tecnica comCargasDosBlocos(List<CargaDaEtapa> cargas) {
            return new Tecnica(tipo, pausaSegundos, pausaRespiracoes, pausas, blocos, quedas, reducaoPercentual,
                    repsPorQueda, miniSeries, repsPorMiniSerie, repsParciais, regiao, repsAssistidas, cargas, retomadas);
        }

        /** A mesma técnica com a meta e a carga de cada retomada do rest pause. */
        public Tecnica comRetomadas(List<Retomada> lista) {
            return new Tecnica(tipo, pausaSegundos, pausaRespiracoes, pausas, blocos, quedas, reducaoPercentual,
                    repsPorQueda, miniSeries, repsPorMiniSerie, repsParciais, regiao, repsAssistidas, cargasDosBlocos, lista);
        }

        /** Só o tipo, sem valor nenhum (o padrão vazio de uma técnica na metodologia). */
        public static Tecnica vazia(String tipo) {
            return new Tecnica(tipo, null, null, null, null, null, null, null, null, null, null, null, null, null, null);
        }

        /** Problemas por campo de uma técnica completa, a da série (vazio = válida). */
        public Map<String, String> problemas() {
            return problemas(true);
        }

        /** Problemas só dos valores presentes: os padrões da metodologia são parciais (cluster sem blocos, por exemplo). */
        public Map<String, String> problemasDosValores() {
            return problemas(false);
        }

        private Map<String, String> problemas(boolean completa) {
            Map<String, String> p = new LinkedHashMap<>();
            if (tipo == null || !TECNICAS.contains(tipo)) {
                p.put("tipo", "Técnica desconhecida.");
                return p;
            }
            if (DESCRITIVAS.contains(tipo)) {
                return p;
            }
            switch (tipo) {
                case REST_PAUSE -> {
                    pausa(p, completa);
                    faixa(p, pausas, 1, 5, "pausas", "Pausas do rest pause entre 1 e 5.", false);
                    retomadas(p, completa);
                }
                case CLUSTER -> {
                    pausa(p, completa);
                    if ((completa || blocos != null) && (blocos == null || blocos.size() < 2 || blocos.size() > 10
                            || blocos.stream().anyMatch(b -> b == null || b < 1 || b > 50))) {
                        p.put("blocos", "Cluster: de 2 a 10 blocos, cada um com 1 a 50 repetições.");
                    }
                    cargasDosBlocos(p, completa);
                }
                case DROP_SET -> {
                    faixa(p, quedas, 1, 5, "quedas", "Quedas do drop-set entre 1 e 5.", completa);
                    faixa(p, reducaoPercentual, 5, 50, "reducaoPercentual",
                            "Redução da carga entre 5% e 50% (ou vazio, sem fixar).", false);
                    faixa(p, repsPorQueda, 1, 50, "repsPorQueda",
                            "Repetições por queda entre 1 e 50 (ou vazio, até a falha).", false);
                    faixa(p, pausaSegundos, 0, 600, "pausaSegundos",
                            "Descanso entre as quedas de 0 a 600 segundos (0 = sem descanso).", false);
                }
                case MYO_REPS -> {
                    faixa(p, miniSeries, 2, 10, "miniSeries", "Myo-reps: de 2 a 10 mini-séries.", completa);
                    faixa(p, repsPorMiniSerie, 1, 50, "repsPorMiniSerie",
                            "Myo-reps: de 1 a 50 repetições por mini-série.", completa);
                    pausa(p, completa);
                }
                case PARTIAL_REPS -> {
                    faixa(p, repsParciais, 1, 30, "repsParciais", "Repetições parciais entre 1 e 30.", completa);
                    if (completa ? regiao == null || !REGIOES.contains(regiao) : regiao != null && !REGIOES.contains(regiao)) {
                        p.put("regiao", "Região das parciais: alongada, encurtada ou livre.");
                    }
                }
                case FORCED_REPS -> faixa(p, repsAssistidas, 1, 5, "repsAssistidas",
                        "Repetições assistidas entre 1 e 5.", completa);
                default -> {
                    // Coberto pela lista TECNICAS.
                }
            }
            return p;
        }

        /**
         * Carga de cada bloco do cluster (docs/series-etapas.md): uma por bloco, na mesma ordem. Fica fora do padrão da
         * metodologia, porque depende dos blocos de cada série.
         */
        private void cargasDosBlocos(Map<String, String> p, boolean completa) {
            if (cargasDosBlocos == null) {
                return;
            }
            if (!completa) {
                p.put("cargasDosBlocos", "A carga por bloco é da série, não do padrão da metodologia.");
                return;
            }
            if (blocos == null || cargasDosBlocos.size() != blocos.size()) {
                p.put("cargasDosBlocos", "Informe uma carga para cada bloco.");
                return;
            }
            for (int i = 0; i < cargasDosBlocos.size(); i++) {
                CargaDaEtapa carga = cargasDosBlocos.get(i);
                String campo = "cargasDosBlocos[" + i + "]";
                if (carga == null) {
                    p.put(campo, "Informe a carga do bloco " + (i + 1) + ".");
                } else {
                    String bloco = "Bloco " + (i + 1) + ": ";
                    carga.problemas().forEach((c, mensagem) -> p.put(campo + "." + c, bloco + mensagem));
                }
            }
        }

        /** Meta e carga de cada retomada do rest pause: uma por pausa, na mesma ordem. Fora do padrão da metodologia. */
        private void retomadas(Map<String, String> p, boolean completa) {
            if (retomadas == null) {
                return;
            }
            if (!completa) {
                p.put("retomadas", "As retomadas são da série, não do padrão da metodologia.");
                return;
            }
            int quantas = pausas == null || pausas < 1 ? 1 : pausas;
            if (retomadas.size() != quantas) {
                p.put("retomadas", "Informe uma retomada para cada pausa.");
                return;
            }
            for (int i = 0; i < retomadas.size(); i++) {
                Retomada r = retomadas.get(i);
                String campo = "retomadas[" + i + "]";
                String nome = quantas == 1 ? "Retomada" : "Retomada " + (i + 1);
                if (r == null) {
                    p.put(campo, nome + ": informe a meta e a carga.");
                } else {
                    r.problemas().forEach((c, mensagem) -> p.put(campo + "." + c, nome + ": " + mensagem));
                }
            }
        }

        /** Há etapa (bloco ou retomada) com carga em percentual da WS? */
        public boolean temEtapaEmPercentual() {
            if (CLUSTER.equals(tipo) && cargasDosBlocos != null) {
                return cargasDosBlocos.stream().anyMatch(c -> c != null && c.emPercentual());
            }
            if (REST_PAUSE.equals(tipo) && retomadas != null) {
                return retomadas.stream().anyMatch(r -> r != null && r.carga() != null && r.carga().emPercentual());
            }
            return false;
        }

        private void pausa(Map<String, String> p, boolean obrigatoria) {
            if (obrigatoria && pausaSegundos == null && pausaRespiracoes == null) {
                p.put("pausaSegundos", "Informe a pausa em segundos ou em respirações.");
            }
            faixa(p, pausaSegundos, 5, 600, "pausaSegundos", "Pausa de 5 a 600 segundos.", false);
            faixa(p, pausaRespiracoes, 1, 30, "pausaRespiracoes", "Pausa de 1 a 30 respirações.", false);
        }

        private static void faixa(Map<String, String> p, Integer valor, int min, int max, String campo, String mensagem,
                                  boolean obrigatorio) {
            if (valor == null ? obrigatorio : valor < min || valor > max) {
                p.put(campo, mensagem);
            }
        }

        /** Repetições de um cluster: a soma dos blocos ({@code null} se não é cluster ou não tem blocos). */
        public Integer somaDosBlocos() {
            if (!CLUSTER.equals(tipo) || blocos == null || blocos.isEmpty() || blocos.stream().anyMatch(b -> b == null)) {
                return null;
            }
            return blocos.stream().mapToInt(Integer::intValue).sum();
        }
    }

    public static final String DA_SERIE = "DA_SERIE";

    /**
     * Carga de uma etapa (bloco do cluster ou retomada do rest pause): {@code DA_SERIE} segue a carga da série;
     * {@code PERCENTUAL_WS} é um percentual (1 a 200) da referência externa da série, a mesma para todas as etapas e
     * congelada quando o aluno registra a primeira. Nunca percentual sobre percentual; campo vazio no percentual é erro.
     */
    public record CargaDaEtapa(@Size(max = 20) String modo, Integer percentual) {

        public boolean emPercentual() {
            return PERCENTUAL_WS.equals(modo);
        }

        Map<String, String> problemas() {
            Map<String, String> p = new LinkedHashMap<>();
            if (DA_SERIE.equals(modo)) {
                if (percentual != null) {
                    p.put("percentual", "Carga da série não leva percentual.");
                }
            } else if (PERCENTUAL_WS.equals(modo)) {
                if (percentual == null || percentual < 1 || percentual > 200) {
                    p.put("percentual", "Percentual da WS entre 1 e 200.");
                }
            } else {
                p.put("modo", "Carga da etapa: da série ou percentual da WS.");
            }
            return p;
        }
    }

    /**
     * Meta de uma retomada do rest pause: quantidade exata (mínimo = máximo), faixa ou AMRAP, sempre escolhida, e a carga
     * (obrigatória: da série ou percentual da WS). A etapa inicial é a própria série.
     */
    public record Retomada(Integer repsMin, Integer repsMax, Boolean amrap, @Valid CargaDaEtapa carga) {

        public boolean amrapExplicito() {
            return Boolean.TRUE.equals(amrap);
        }

        Map<String, String> problemas() {
            Map<String, String> p = new LinkedHashMap<>();
            boolean temReps = repsMin != null || repsMax != null;
            if (amrapExplicito()) {
                if (temReps) {
                    p.put("amrap", "AMRAP não leva repetições mínima e máxima.");
                }
            } else if (repsMin == null || repsMax == null) {
                p.put("repsMin", "Informe as repetições (exatas ou faixa) ou AMRAP.");
            } else if (repsMin < 1 || repsMax > 50) {
                p.put("repsMin", "Repetições da retomada entre 1 e 50.");
            } else if (repsMax < repsMin) {
                p.put("repsMax", "Repetição máxima menor que a mínima.");
            }
            if (carga == null) {
                p.put("carga", "Informe a carga: da série ou percentual da WS.");
            } else {
                carga.problemas().forEach((c, mensagem) -> p.put("carga." + c, mensagem));
            }
            return p;
        }
    }

    /**
     * Perfil de resistência que o treinador prescreve (docs/planos/perfil-de-resistencia.md). Divisão do peso e posição
     * da alavanca são independentes; nulo = "Não usar". Os pontos são uma lista (o app sugere os nomes iniciais; aqui vale
     * qualquer nome curto). O ponto sem percentual ou com 0 é guardado e conta zero; o aluno não o vê. O app só faz a conta
     * da % escrita. Espelho de {@code dominio/perfilDeResistencia.ts}. Não confundir com a posição que o aluno anota
     * ({@code montagem.perfil}).
     */
    public record PerfilPrescrito(
            @JsonInclude(JsonInclude.Include.NON_NULL) @Size(max = PerfilPrescrito.MAXIMO_DE_PONTOS) List<@Valid @NotNull PontoDaDivisao> divisao,
            @JsonInclude(JsonInclude.Include.NON_NULL) @Size(max = PerfilPrescrito.ALAVANCA_MAXIMA) String alavanca,
            @JsonInclude(JsonInclude.Include.NON_NULL) @Size(max = PerfilPrescrito.RECADO_MAXIMO) String recado) {

        public static final int MAXIMO_DE_PONTOS = 6;
        public static final int NOME_DO_PONTO_MAXIMO = 20;
        public static final int ALAVANCA_MAXIMA = 20;
        public static final int RECADO_MAXIMO = 120;

        /** Problemas por campo (vazio = válido). Só a publicação e o modelo de séries conferem; o rascunho pode estar pela metade. */
        public Map<String, String> problemas() {
            Map<String, String> p = new LinkedHashMap<>();
            if (divisao != null && divisao.size() > MAXIMO_DE_PONTOS) {
                p.put("divisao", "A divisão do peso tem no máximo " + MAXIMO_DE_PONTOS + " pontos.");
            } else if (divisao != null) {
                Set<String> nomes = new HashSet<>();
                int soma = 0;
                for (int i = 0; i < divisao.size(); i++) {
                    PontoDaDivisao ponto = divisao.get(i);
                    String campo = "divisao[" + i + "]";
                    if (ponto == null || ponto.nome() == null || ponto.nome().isBlank()) {
                        p.put(campo + ".nome", "Dê um nome ao ponto.");
                    } else if (ponto.nome().length() > NOME_DO_PONTO_MAXIMO) {
                        p.put(campo + ".nome", "Nome do ponto com no máximo " + NOME_DO_PONTO_MAXIMO + " caracteres.");
                    } else if (!nomes.add(ponto.nome().strip().toLowerCase(Locale.ROOT))) {
                        p.put(campo + ".nome", "Nome de ponto repetido.");
                    }
                    Integer pc = ponto == null ? null : ponto.percentual();
                    if (pc != null && (pc < 0 || pc > 100)) {
                        p.put(campo + ".percentual", "Percentual de 0 a 100.");
                    } else if (pc != null) {
                        soma += pc;
                    }
                }
                if (soma != 100) {
                    p.put("divisao", "A divisão do peso precisa somar 100% (está em " + soma + "%).");
                }
            }
            if (alavanca != null && alavanca.isBlank()) {
                p.put("alavanca", "Informe a posição da alavanca ou escolha “Não usar”.");
            } else if (alavanca != null && alavanca.length() > ALAVANCA_MAXIMA) {
                p.put("alavanca", "Posição da alavanca com no máximo " + ALAVANCA_MAXIMA + " caracteres.");
            }
            if (recado != null && recado.length() > RECADO_MAXIMO) {
                p.put("recado", "Recado com no máximo " + RECADO_MAXIMO + " caracteres.");
            }
            return p;
        }
    }

    public record PontoDaDivisao(@Size(max = PerfilPrescrito.NOME_DO_PONTO_MAXIMO) String nome, Integer percentual) {
    }

    /** O treino sem nenhum perfil de resistência, no exercício e nas séries (pacote do aluno enquanto a tela dele não existe). */
    public ConteudoTreino semPerfilDeResistencia() {
        return comExercicios(e -> e.series() == null ? e.comPerfil(null)
                : e.comPerfil(null).comSeries(e.uid(), e.series().stream().map(x -> x.comPerfil(null)).toList()));
    }

    public static ConteudoTreino vazio() {
        return new ConteudoTreino(null, null, List.of());
    }

    public List<Sessao> sessoesOuVazio() {
        return sessoes == null ? List.of() : sessoes;
    }

    public List<Semana> semanasOuVazio() {
        return semanas == null ? List.of() : semanas;
    }

    /** O plano está separado por semanas (2 ou mais; uma só não conta: as sessões dela ficam na raiz). */
    public boolean temSemanas() {
        return !semanasOuVazio().isEmpty();
    }

    /**
     * Todas as sessões do plano, de todas as semanas, na ordem (semana 1 primeiro). É o que lê quem olha o plano inteiro:
     * publicação, índice da versão, exercícios da biblioteca, nomes das sessões. Quem quer só uma semana usa
     * {@link #semanasOuVazio()}.
     */
    public List<Sessao> todasAsSessoes() {
        return temSemanas() ? semanasOuVazio().stream().flatMap(w -> w.sessoesOuVazio().stream()).toList() : sessoesOuVazio();
    }

    /**
     * Cada sessão com o caminho dela no conteúdo ({@code sessoes[i]} ou {@code semanas[w].sessoes[i]}), na ordem: o
     * caminho é o do {@code fieldErrors} do 422, que o app usa para achar o item.
     */
    public Map<String, Sessao> sessoesPorCaminho() {
        Map<String, Sessao> mapa = new LinkedHashMap<>();
        List<Sessao> raiz = sessoesOuVazio();
        for (int i = 0; i < raiz.size(); i++) {
            mapa.put("sessoes[" + i + "]", raiz.get(i));
        }
        List<Semana> lista = semanasOuVazio();
        for (int w = 0; w < lista.size(); w++) {
            List<Sessao> doSemana = lista.get(w).sessoesOuVazio();
            for (int i = 0; i < doSemana.size(); i++) {
                mapa.put("semanas[" + w + "].sessoes[" + i + "]", doSemana.get(i));
            }
        }
        return mapa;
    }

    /** Mesmo treino com cada sessão trocada por {@code f}, na raiz e em todas as semanas (a estrutura fica). */
    public ConteudoTreino comSessoes(java.util.function.UnaryOperator<Sessao> f) {
        List<Semana> novasSemanas = semanas == null ? null
                : semanas.stream().map(w -> new Semana(w.sessoesOuVazio().stream().map(f).toList())).toList();
        return new ConteudoTreino(objetivo, orientacoes, sessoesOuVazio().stream().map(f).toList(), metodologia, novasSemanas);
    }

    /**
     * Cópia com todos os uids novos: receita aplicada, plano copiado ou replicado. As referências entre uids
     * ({@code grupos[].uid} e {@code grupoUid} dos exercícios) são remapeadas para os uids novos; uma referência que não
     * aponta para nada do conteúdo fica como está, para o validador apontá-la.
     */
    public ConteudoTreino comUidsNovos() {
        return comUids(UUID::randomUUID);
    }

    /** Mesmo treino com cada exercício trocado por {@code f} (sessões, grupos e o resto ficam como estão). */
    public ConteudoTreino comExercicios(java.util.function.UnaryOperator<ExercicioPlano> f) {
        return comSessoes(s -> new Sessao(s.uid(), s.nome(), s.diaSemana(), s.tipo(),
                s.frequenciaSemanal(), s.observacao(), s.cardio(),
                s.exercicios() == null ? null : s.exercicios().stream().map(f).toList(), s.grupos()));
    }

    /** Mesmo treino com outra metodologia (a cópia das regras que acompanha o plano). */
    public ConteudoTreino comMetodologia(Metodologia nova) {
        return new ConteudoTreino(objetivo, orientacoes, sessoes, nova, semanas);
    }

    /**
     * Mesmo treino com o aquecimento só com repetições e carga (ver {@link Serie#semCamposDoAquecimento}), pela metodologia
     * do próprio treino ou, sem ela, por {@code reserva}. Para as cópias: modelo ou plano gravado antes da regra não pode
     * nascer sem poder publicar.
     */
    public ConteudoTreino semCamposDoAquecimento(ConfiguracaoConsultoria reserva) {
        ConfiguracaoConsultoria config = metodologia == null ? reserva : metodologia.configuracao();
        return comExercicios(e -> e.deCardio() || e.series() == null ? e : e.comSeries(e.uid(),
                e.series().stream().map(x -> x.semCamposDoAquecimento(config)).toList()));
    }

    private ConteudoTreino comUids(Supplier<UUID> novo) {
        return comSessoes(s -> {
            Map<UUID, UUID> gruposNovos = new HashMap<>();
            List<Grupo> grupos = s.grupos() == null ? null : s.grupos().stream().map(g -> {
                UUID uid = novo.get();
                if (g.uid() != null) {
                    gruposNovos.putIfAbsent(g.uid(), uid);
                }
                return new Grupo(uid, g.tecnica(), g.descansoAposSegundos(), g.voltas());
            }).toList();
            List<ExercicioPlano> exercicios = s.exerciciosOuVazio().stream().map(e -> {
                ExercicioPlano copia = e.comSeries(novo.get(), seriesComUidsNovos(e.seriesOuVazio(), novo));
                return e.grupoUid() == null ? copia : copia.comGrupoUid(gruposNovos.getOrDefault(e.grupoUid(), e.grupoUid()));
            }).toList();
            return new Sessao(novo.get(), s.nome(), s.diaSemana(), s.tipo(), s.frequenciaSemanal(), s.observacao(),
                    s.cardio(), exercicios, grupos);
        });
    }

    /** Séries com uid novo. */
    private static List<Serie> seriesComUidsNovos(List<Serie> series, Supplier<UUID> novo) {
        return series.stream().map(x -> x.comUid(novo.get())).toList();
    }
}
