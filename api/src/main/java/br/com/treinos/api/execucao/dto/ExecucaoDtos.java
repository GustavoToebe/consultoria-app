package br.com.treinos.api.execucao.dto;

import br.com.treinos.api.consultoria.MarcaPublica;
import br.com.treinos.api.cuidados.CuidadoDtos.AlergenosDaDieta;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.receitas.ConteudoMobilidade;
import br.com.treinos.api.planos.dto.PlanoDtos.VersaoDetalhe;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.ConteudoTreino.PontoDaDivisao;
import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Contratos HTTP de registros, histórico, peso e das rotas do aluno. */
public final class ExecucaoDtos {

    private ExecucaoDtos() { }

    // ---- Lote do aluno ----

    /**
     * Um registro feito no aparelho. Sem Bean Validation por campo de propósito: registro ruim vira {@code RECUSADO}
     * com motivo, sem derrubar o lote inteiro. {@code placas} e {@code pesoDaPlacaKg} (V131): juntos ou nenhum; com eles
     * a {@code carga} é obrigatória e vale {@code placas × peso} (o servidor só confere, {@link
     * br.com.treinos.api.execucao.RegrasDePlacas}). {@code cargaExtra} (V168): base e adicional como o aluno os digitou;
     * com ela a {@code carga} é obrigatória e vale a soma em kg ({@link br.com.treinos.api.execucao.RegrasDeCargaExtra}); nunca
     * junto de placas nem em série com etapas. {@code montagem} (V202): a cópia do aparelho, ajustes e anilhas daquele dia
     * ({@link br.com.treinos.api.execucao.RegrasDeMontagem}); na série com etapas, uma só, conferida com a carga delas.
     */
    public record RegistroExecucao(UUID id, UUID planoVersaoId, UUID sessaoUid, UUID exercicioUid, UUID serieUid,
                                   LocalDate data, BigDecimal carga, Integer repeticoes, Boolean concluida,
                                   String observacao, Instant alteradoNoAparelhoEm,
                                   List<EtapaRegistrada> etapas, BigDecimal referenciaCarga, String referenciaOrigem,
                                   UUID exercicioId, Integer placas, BigDecimal pesoDaPlacaKg, CargaExtra cargaExtra,
                                   MontagemDoAparelho montagem) {

        /** Registro em kg ou em placas, sem carga extra nem montagem. */
        public RegistroExecucao(UUID id, UUID planoVersaoId, UUID sessaoUid, UUID exercicioUid, UUID serieUid,
                                LocalDate data, BigDecimal carga, Integer repeticoes, Boolean concluida,
                                String observacao, Instant alteradoNoAparelhoEm,
                                List<EtapaRegistrada> etapas, BigDecimal referenciaCarga, String referenciaOrigem,
                                UUID exercicioId, Integer placas, BigDecimal pesoDaPlacaKg) {
            this(id, planoVersaoId, sessaoUid, exercicioUid, serieUid, data, carga, repeticoes, concluida, observacao,
                    alteradoNoAparelhoEm, etapas, referenciaCarga, referenciaOrigem, exercicioId, placas, pesoDaPlacaKg,
                    null, null);
        }

        /** Registro em kg (sem placas). */
        public RegistroExecucao(UUID id, UUID planoVersaoId, UUID sessaoUid, UUID exercicioUid, UUID serieUid,
                                LocalDate data, BigDecimal carga, Integer repeticoes, Boolean concluida,
                                String observacao, Instant alteradoNoAparelhoEm,
                                List<EtapaRegistrada> etapas, BigDecimal referenciaCarga, String referenciaOrigem,
                                UUID exercicioId) {
            this(id, planoVersaoId, sessaoUid, exercicioUid, serieUid, data, carga, repeticoes, concluida, observacao,
                    alteradoNoAparelhoEm, etapas, referenciaCarga, referenciaOrigem, exercicioId, null, null);
        }

        /**
         * Registro do exercício do plano (sem troca). {@code exercicioId} nulo = o exercício do plano; com valor, é a troca
         * "só hoje" por uma alternativa que o treinador definiu na versão (o servidor recusa o que não está nela).
         */
        public RegistroExecucao(UUID id, UUID planoVersaoId, UUID sessaoUid, UUID exercicioUid, UUID serieUid,
                                LocalDate data, BigDecimal carga, Integer repeticoes, Boolean concluida,
                                String observacao, Instant alteradoNoAparelhoEm,
                                List<EtapaRegistrada> etapas, BigDecimal referenciaCarga, String referenciaOrigem) {
            this(id, planoVersaoId, sessaoUid, exercicioUid, serieUid, data, carga, repeticoes, concluida, observacao,
                    alteradoNoAparelhoEm, etapas, referenciaCarga, referenciaOrigem, null);
        }

        /** Registro da série inteira, sem etapas nem referência (séries sem Cluster nem Rest-pause). */
        public RegistroExecucao(UUID id, UUID planoVersaoId, UUID sessaoUid, UUID exercicioUid, UUID serieUid,
                                LocalDate data, BigDecimal carga, Integer repeticoes, Boolean concluida,
                                String observacao, Instant alteradoNoAparelhoEm) {
            this(id, planoVersaoId, sessaoUid, exercicioUid, serieUid, data, carga, repeticoes, concluida, observacao,
                    alteradoNoAparelhoEm, null, null, null, null);
        }
    }

    /**
     * Uma etapa da série registrada pelo aluno (bloco do Cluster, etapa inicial ou retomada do Rest-pause), pela posição
     * na versão publicada (1 a N). {@code situacao}: {@code FEITA} ou {@code NAO_REALIZADA}; etapa ausente = ainda não
     * feita. Repetições vazias = não informadas. Em texto (e não enum) para um valor estranho virar {@code RECUSADO} com
     * motivo, sem derrubar o lote.
     */
    public record EtapaRegistrada(Integer posicao, Integer repeticoes, BigDecimal carga, String situacao,
                                  @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
                                  CargaExtra cargaExtra) {

        public EtapaRegistrada(Integer posicao, Integer repeticoes, BigDecimal carga, String situacao) {
            this(posicao, repeticoes, carga, situacao, null);
        }
    }

    /** Um lado da carga extra: valor na unidade em que foi digitado ({@code kg} com 2 casas ou {@code lb} com 1). */
    public record ComponenteDeCarga(BigDecimal valor, String unidade) {
    }

    /**
     * Carga extra (V168): a {@code carga} do registro é {@code base + adicional} em kg; a composição fica à parte, como o
     * aluno a digitou, e nunca é reescrita pela unidade de exibição. Nulo = carga simples.
     * {@code anilhas}: as que formam o adicional (então ele é em kg e igual à soma delas); o peso do equipamento não entra.
     */
    public record CargaExtra(ComponenteDeCarga base, ComponenteDeCarga adicional,
                             @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
                             List<AnilhaNoSuporte> anilhas) {

        public CargaExtra(ComponenteDeCarga base, ComponenteDeCarga adicional) {
            this(base, adicional, null);
        }
    }

    /** Um ajuste do aparelho ("Banco 4/8"): posição e, se informado, quantas posições ele tem. */
    public record AjusteDoAparelho(String nome, Integer posicao, Integer limite) {
    }

    public record AnilhaNoSuporte(BigDecimal kg, Integer quantidade) {
    }

    /** Um suporte de anilhas de um lado da máquina. */
    public record SuporteDeAnilhas(String nome, List<AnilhaNoSuporte> anilhas) {
    }

    /** Posição da alavanca de resistência (came): o {@code id} fica ao renomear; o rótulo é a cópia daquele dia. */
    public record PerfilDeResistencia(String id, String rotulo) {
    }

    /**
     * Montagem do aparelho no dia (V202): listas de anilhas vazias = só o pino (a carga simples). Com os dois lados, a
     * {@code carga} do registro é a soma deles em kg. {@code semDivisao}: o treinador pediu o peso por ponto e, naquele dia, a
     * máquina do aluno não dividia ("Máquina sem esse ajuste"); ausente = não foi o caso.
     */
    public record MontagemDoAparelho(String aparelhoId, String apelido, List<AjusteDoAparelho> ajustes,
                                     List<SuporteDeAnilhas> esquerdo, List<SuporteDeAnilhas> direito, PerfilDeResistencia perfil,
                                     @JsonInclude(JsonInclude.Include.NON_NULL) Boolean semDivisao) {
        public MontagemDoAparelho(String aparelhoId, String apelido, List<AjusteDoAparelho> ajustes, List<SuporteDeAnilhas> esquerdo,
                                  List<SuporteDeAnilhas> direito, PerfilDeResistencia perfil) {
            this(aparelhoId, apelido, ajustes, esquerdo, direito, perfil, null);
        }
    }

    public record LoteRequest(@NotNull @Size(max = 300) List<@NotNull RegistroExecucao> registros) {
    }

    public enum Situacao { ACEITO, IGNORADO_ANTIGO, RECUSADO }

    /**
     * Resultado de cada registro do lote. {@code codigo} só vem numa recusa que o app trata à parte: {@code SEM_SERIES_MARCADAS} (conclusão de treino sem nenhuma série marcada,
     * {@code sessoesconcluidas/SessaoConcluidaService}); nas outras é nulo e vale o {@code motivo}.
     */
    public record ResultadoRegistro(UUID id, Situacao situacao, String motivo, String codigo) {
        public ResultadoRegistro(UUID id, Situacao situacao, String motivo) {
            this(id, situacao, motivo, null);
        }
    }

    public record LoteResponse(List<ResultadoRegistro> resultados) {
    }

    // ---- Histórico (treinador e aluno) ----

    /**
     * Série registrada. {@code etapas} nulo = registro da série inteira (ou registro antigo, sem detalhe); com etapas,
     * {@code repeticoes} e {@code carga} são o total e a carga comum calculados pelo servidor (nulos quando parcial ou
     * com cargas diferentes). {@code referenciaCarga}/{@code referenciaOrigem}: a referência congelada pelo aparelho.
     * {@code papel}: o papel do tipo da série na metodologia da versão executada ({@code AQUECIMENTO}, {@code PREPARACAO},
     * {@code TRABALHO}, {@code POS_TRABALHO}, {@code OUTRO}); nulo no cardio ou quando o código não existe nela.
     * {@code placas}/{@code pesoDaPlacaKg}: registro em placas com o peso usado naquele dia; nulos = em kg.
     * {@code cargaExtra}: a composição digitada (a {@code carga} é a soma em kg); nulo = carga simples.
     * {@code montagem}: aparelho, ajustes e anilhas daquele dia; nulo = sem aparelho ou sem {@code ALUNO_SENSIVEL_LER}.
     * {@code perfilId}: a posição da alavanca, sem o nome; vem mesmo sem a permissão, para não comparar posições diferentes.
     * {@code divisaoPedida}: o peso por ponto que o plano executado pedia nesta série; ausente = não pedia, a série foi de
     * outro exercício (troca do dia) ou falta {@code ALUNO_SENSIVEL_LER}.
     */
    public record SerieFeita(UUID id, UUID serieUid, String tipo, boolean trabalho, BigDecimal carga, String unidade,
                             Integer repeticoes, boolean concluida, String observacao, List<EtapaRegistrada> etapas,
                             BigDecimal referenciaCarga, String referenciaOrigem, String papel, Integer placas,
                             BigDecimal pesoDaPlacaKg, CargaExtra cargaExtra, MontagemDoAparelho montagem, String perfilId,
                             @JsonInclude(JsonInclude.Include.NON_NULL) List<PontoDaDivisao> divisaoPedida) {
    }

    /** {@code grupoMuscular} vem da biblioteca da consultoria; nulo quando o exercício não está nela. */
    public record ExercicioFeito(UUID exercicioUid, UUID exercicioId, String nome, String grupoMuscular, List<SerieFeita> series) {
    }

    /** {@code planoAnterior}: alguma série foi feita no plano anterior ({@code pastas/PlanoAnterior}). */
    public record SessaoFeita(UUID sessaoUid, String sessao, UUID planoVersaoId, List<ExercicioFeito> exercicios,
                              boolean planoAnterior) {
    }

    public record DiaDeTreino(LocalDate data, List<SessaoFeita> sessoes) {
    }

    /** Exercício da biblioteca numa troca; {@code exercicioId} nulo = o do plano não está ligado à biblioteca. */
    public record ExercicioDaTroca(UUID exercicioId, String nome) {
    }

    /**
     * Um exercício que o aluno trocou só naquele dia ({@code series} = quantas séries concluiu na alternativa). Só existe
     * onde há série feita: troca sem série marcada fica só no aparelho. {@code planoVersaoId} e {@code exercicioUid}
     * identificam o exercício na versão que ele via. {@code vistoEm} = quando o treinador marcou "Visto" (alertas-de-troca,
     * {@code REGISTRO_REAGIR}); nulo = não visto.
     */
    public record TrocaDeExercicio(LocalDate data, UUID planoVersaoId, UUID sessaoUid, String sessao, UUID exercicioUid,
                                   ExercicioDaTroca principal, ExercicioDaTroca alternativa, int series, Instant vistoEm) {
    }

    public record TrocasDeExercicio(LocalDate de, LocalDate ate, List<TrocaDeExercicio> trocas) {
    }

    /** Troca ainda não vista, com o aluno (só nome, que o {@code REGISTRO_LER} já mostra). */
    public record TrocaPendente(UUID alunoId, String alunoNome, TrocaDeExercicio troca) {
    }

    /** Pendências do escopo nos últimos 7 dias: {@code total} das não vistas e as mais recentes (até 50). */
    public record TrocasPendentes(LocalDate de, LocalDate ate, int total, List<TrocaPendente> trocas) {
    }

    /**
     * Chave natural da troca, no corpo do "Visto": dia, versão do plano, exercício do plano (uid) e a alternativa usada
     * ({@code alternativa.exercicioId} da troca). O aluno vem do caminho.
     */
    public record ChaveDaTroca(@NotNull LocalDate data, @NotNull UUID planoVersaoId, @NotNull UUID exercicioUid,
                               @NotNull UUID alternativaId) {
    }

    /** Resposta do "Visto" da troca: quando ficou marcado. */
    public record VistoDaTroca(Instant vistoEm) {
    }

    /** Um por data e posição da alavanca; {@code perfil} ("Inclinado A · Perfil 5") é texto do aluno, dado sensível. */
    public record ProgressoPonto(LocalDate data, BigDecimal maiorCargaTrabalho, Integer repeticoes, String perfilId, String perfil) {
    }

    // ---- Peso ----

    public record PesoRequest(
            @NotNull LocalDate data,
            @NotNull @DecimalMin(value = "0", inclusive = false) @DecimalMax(value = "500", inclusive = false)
            @Digits(integer = 3, fraction = 2) BigDecimal pesoKg,
            @Size(max = 300) String observacao) {
    }

    /**
     * {@code variacao}: diferença para o registro anterior (por data); nulo no primeiro. {@code metaDoPeso}: a meta
     * efetiva do aluno (a dele ou, se não tem, a da consultoria), igual em todos os itens; o app só pinta a variação.
     * {@code metaDoPesoKg}: a meta de peso em kg do aluno, igual em todos os itens; nulo = sem.
     */
    public record PesoResponse(UUID id, LocalDate data, BigDecimal pesoKg, BigDecimal variacao, String observacao,
                               br.com.treinos.api.consultoria.MetaDoPeso metaDoPeso, BigDecimal metaDoPesoKg,
                               boolean registradoPeloAluno) {
    }

    // ---- Pacote do aluno (offline) ----

    /** {@code placas}/{@code pesoDaPlacaKg}: a série escolhida foi registrada em placas; nulos = em kg. */
    public record UltimaCarga(BigDecimal carga, Integer repeticoes, LocalDate data, Integer placas,
                              BigDecimal pesoDaPlacaKg, CargaExtra cargaExtra, String perfilId) {
    }

    public record TreinoAtual(UUID planoId, UUID versaoId, int numero, String titulo, LocalDate inicio, LocalDate fim,
                              Instant publicadoEm, ConteudoTreino conteudo) {
    }

    public record ConfiguracaoAluno(BigDecimal arredondamentoKg, String tipoTrabalho, String instrucoesTreino,
                                    br.com.treinos.api.consultoria.ConfiguracaoConsultoria.RegraDeProgressao regraDeProgressao) {
        public ConfiguracaoAluno(BigDecimal arredondamentoKg, String tipoTrabalho, String instrucoesTreino) {
            this(arredondamentoKg, tipoTrabalho, instrucoesTreino,
                    br.com.treinos.api.consultoria.ConfiguracaoConsultoria.RegraDeProgressao.ATINGIR_TOPO);
        }
    }

    public record AlunoNome(String nome) {
    }

    /**
     * Tudo o que o app guarda para funcionar sem internet. {@code treino} nulo = sem plano publicado. {@code recordes}
     * (Engajamento 0.2) e {@code anteriores} (coluna "Anterior", 0.3) só com {@code TREINOS_RETORNO_HABILITADO}:
     * desligada, os campos nem vão no JSON.
     */
    public record PainelAluno(MarcaPublica marca, AlunoNome aluno, TreinoAtual treino,
                              Map<UUID, UltimaCarga> ultimasCargas, Map<UUID, UltimaCarga> ultimasCargasLivres,
                              ConfiguracaoAluno configuracao, Instant geradoEm,
                              br.com.treinos.api.atualizacoes.AtualizacaoService.Detalhe atualizacao,
                              @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
                              br.com.treinos.api.recordes.RecordesService.RecordesDoPacote recordes,
                              @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
                              br.com.treinos.api.anteriores.SeriesAnterioresService.AnterioresDoPacote anteriores,
                              /** Por {@code exercicioId} do plano (e das alternativas): o tipo do cardio. Chave no topo: app antigo a ignora. */
                              @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_EMPTY)
                              Map<UUID, br.com.treinos.api.biblioteca.Exercicio.TipoDeCardio> tiposDeCardio,
                              /** Cuidados: o que o aluno não escolhe sozinho na troca (só ids). Chave no topo, como a de cima. */
                              @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_EMPTY)
                              List<UUID> exerciciosBloqueados) {
    }

    /**
     * Pasta do aluno com ao menos um plano publicado. {@code concluidaEm} nulo = ativa; {@code atual} = a pasta do
     * plano vigente (o que o pacote offline traz).
     */
    public record PastaDoAluno(UUID id, String titulo, LocalDate inicio, LocalDate fim, Instant concluidaEm,
                               boolean atual, boolean temTreino, boolean temDieta, boolean temMobilidade) {
    }

    /** Planos publicados de uma pasta; cada um é nulo quando a pasta não tem aquele tipo publicado. */
    public record PlanosDaPasta(UUID pastaId, TreinoAtual treino, VersaoDetalhe<ConteudoDieta> dieta,
                                VersaoDetalhe<ConteudoMobilidade> mobilidade, AlergenosDaDieta alergenos) {
    }

    /**
     * Versão publicada da mobilidade vigente; a rota responde 404 quando não há. {@code pastaConcluidaEm} (nulo = pasta
     * aberta ou plano sem pasta) e {@code pastaAtual} deixam o app não oferecer a marcação, mesmo sem internet, depois que
     * ele já sabe do plano novo (o servidor aceita o que foi marcado antes, {@code pastas/PlanoAnterior}): a mobilidade ativa pode ser de uma pasta que já não é a atual (a pasta
     * nova publicou o treino e não tem mobilidade).
     */
    public record MobilidadeAtual(VersaoDetalhe<ConteudoMobilidade> mobilidade, Instant pastaConcluidaEm, boolean pastaAtual) {
    }

    /**
     * {@code dieta} nula = sem plano de dieta publicado (aí {@code pastaAtual} é verdadeiro). Pasta como na mobilidade:
     * {@code pastaAtual} falso = a dieta é de outra pasta que não a atual do aluno (plano anterior, nova ainda não publicada).
     */
    public record DietaAtual(VersaoDetalhe<ConteudoDieta> dieta, Instant pastaConcluidaEm, boolean pastaAtual,
                             AlergenosDaDieta alergenos) {
    }
}
