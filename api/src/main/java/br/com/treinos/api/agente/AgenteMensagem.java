package br.com.treinos.api.agente;

import br.com.treinos.api.agente.CreditosDoAgente.Reserva;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.TenantId;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** Mensagem da conversa. O texto pode citar aluno e plano: nunca vai a log nem a auditoria. */
@Entity
@Table(name = "agente_mensagem")
public class AgenteMensagem {

    public static final String USUARIO = "USUARIO";
    public static final String ASSISTENTE = "ASSISTENTE";
    public static final int TEXTO_MAXIMO = 8000;

    /** O que o turno fez. Vai para a coluna pelo nome. */
    public enum Modo { AJUDA, CONSULTA, PROPOR, ESCLARECER, FORA }

    /** Como o turno terminou. Vai para a coluna pelo nome. */
    public enum Resultado { RESPONDIDA, SEM_RESPOSTA, RECUSADA, SEM_SALDO, ACESSO_MUDOU, FALHA, FORA, ABUSO, BLOQUEADA, PARADA }

    /** "Não ajudou": os motivos prontos. Vai para a coluna pelo nome. */
    public enum MotivoDaAvaliacao { ERROU_O_DADO, NAO_ENTENDEU, DEMOROU, NAO_ERA_ISSO }

    /**
     * O que o turno gastou e usou, só números e nomes do servidor. {@code modelo}: o da última chamada; {@code tokens}: a soma de
     * todas as chamadas da mensagem, inclusive a classificação do assunto; {@code voltas}: chamadas do assistente (sem ela).
     */
    public record Medidas(ForcaDoOver forca, String modelo, String versaoDaInstrucao, UsoDoProvedor tokens, String motivoDaParada,
                          int voltas) {
    }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "conversa_id", nullable = false, updatable = false)
    private UUID conversaId;
    @Column(name = "aluno_id", updatable = false)
    private UUID alunoId;
    @Column(nullable = false, updatable = false, length = 10)
    private String papel;
    @Column(nullable = false)
    private String texto;
    /** JSON de {@code [{fonteId, trechoId}]} na ordem dos números "[n]"; só a referência, nunca o texto da fonte. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private String citacoes;
    @Column(name = "creditos_consumidos", nullable = false)
    private int creditosConsumidos;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;
    /** Ids dos alunos que as ferramentas tocaram: a anonimização deles apaga a conversa. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "alunos_citados", columnDefinition = "jsonb")
    private String alunosCitados;
    /** Permissões que a resposta exige para ser lida (JSON de nomes). Nulo = resposta sem proveniência. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "permissoes_exigidas", columnDefinition = "jsonb")
    private String permissoesExigidas;
    /** Sensibilidades do que a resposta leu (JSON de {@code OperacaoDoAgente.Sensibilidade}). */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private String sensibilidades;
    @Enumerated(EnumType.STRING)
    @Column(length = 12)
    private Modo modo;
    @Enumerated(EnumType.STRING)
    @Column(length = 16)
    private Resultado resultado;
    @Column(name = "duracao_ms")
    private Integer duracaoMs;
    @Column(name = "custo_usd", precision = 12, scale = 6)
    private BigDecimal custoUsd;
    /** Créditos reservados pelo turno e ainda não acertados (os três nulos = acertados): sobrevivem ao processo morto. */
    @Column(name = "reserva_mensal")
    private Long reservaMensal;
    @Column(name = "reserva_avulso")
    private Long reservaAvulso;
    @Column(name = "reserva_ciclo")
    private LocalDate reservaCiclo;
    /** Só na resposta: o id que o app mandou no envio; repetido, o servidor devolve esta mesma resposta. */
    @Column(name = "pedido_id")
    private UUID pedidoId;
    @Enumerated(EnumType.STRING)
    @Column(length = 12)
    private ForcaDoOver forca;
    @Column(length = 40)
    private String modelo;
    @Column(name = "versao_instrucao", length = 8)
    private String versaoDaInstrucao;
    @Column(name = "tokens_entrada")
    private Integer tokensDeEntrada;
    @Column(name = "tokens_saida")
    private Integer tokensDeSaida;
    @Column(name = "tokens_lidos")
    private Integer tokensLidos;
    @Column(name = "tokens_gravados")
    private Integer tokensGravados;
    @Column(name = "motivo_parada", length = 40)
    private String motivoDaParada;
    private Integer voltas;
    /** JSON com os nomes das ferramentas usadas (os da política, nunca o que o modelo escreveu). */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private String ferramentas;
    private Boolean ajudou;
    @Enumerated(EnumType.STRING)
    @Column(name = "ajudou_motivo", length = 16)
    private MotivoDaAvaliacao motivoDaAvaliacao;
    /** Texto livre da pessoa: nunca em log nem em auditoria. */
    @Column(name = "ajudou_comentario", length = 500)
    private String comentarioDaAvaliacao;

    protected AgenteMensagem() {
    }

    AgenteMensagem(UUID conversaId, UUID alunoId, String papel, String texto, Instant agora) {
        this.conversaId = conversaId;
        this.alunoId = alunoId;
        this.papel = papel;
        this.texto = limitar(texto);
        this.criadoEm = agora;
    }

    private static String limitar(String t) {
        String s = t == null ? "" : t;
        return s.length() <= TEXTO_MAXIMO ? s : s.substring(0, TEXTO_MAXIMO);
    }

    void reescrever(String texto) {
        this.texto = limitar(texto);
        this.citacoes = null; // o texto novo é fixo, do servidor
    }

    void citar(String citacoes) {
        this.citacoes = citacoes;
    }

    String getCitacoes() {
        return citacoes;
    }

    void concluir(String texto, int creditos, String alunosCitados) {
        this.texto = limitar(texto);
        this.creditosConsumidos = creditos;
        this.alunosCitados = alunosCitados;
    }

    void reservar(Reserva reserva) {
        this.reservaMensal = reserva.deMensal();
        this.reservaAvulso = reserva.deAvulso();
        this.reservaCiclo = reserva.cicloInicio();
    }

    /** Tira a reserva da linha, para quem vai acertá-la na mesma transação; nulo = já foi acertada (não volta duas vezes). */
    Reserva retirarReserva() {
        if (reservaCiclo == null) return null;
        Reserva reserva = new Reserva(reservaMensal, reservaAvulso, reservaCiclo);
        reservaMensal = null;
        reservaAvulso = null;
        reservaCiclo = null;
        return reserva;
    }

    /**
     * Proveniência da resposta, junto do {@link #concluir} (os alunos vão lá, em {@code alunosCitados}; o em foco é o {@code alunoId}).
     * Os dois são arrays JSON; passe {@code "[]"} quando a resposta não leu nada, nunca nulo: nulo quer dizer "sem proveniência".
     */
    void provar(String permissoesExigidas, String sensibilidades) {
        this.permissoesExigidas = permissoesExigidas;
        this.sensibilidades = sensibilidades;
    }

    /** Métricas da resposta, sem texto. */
    void medir(Modo modo, Resultado resultado, long duracaoMs, BigDecimal custoUsd) {
        this.modo = modo;
        this.resultado = resultado;
        this.duracaoMs = Math.toIntExact(duracaoMs);
        this.custoUsd = custoUsd.setScale(6, RoundingMode.HALF_UP);
    }

    void registrar(Medidas medidas, String ferramentas) {
        this.forca = medidas.forca();
        this.modelo = medidas.modelo();
        this.versaoDaInstrucao = medidas.versaoDaInstrucao();
        this.tokensDeEntrada = Math.toIntExact(medidas.tokens().entrada());
        this.tokensDeSaida = Math.toIntExact(medidas.tokens().saida());
        this.tokensLidos = Math.toIntExact(medidas.tokens().cacheLido());
        this.tokensGravados = Math.toIntExact(medidas.tokens().cacheGravado());
        String parada = medidas.motivoDaParada();
        // vem do provedor: nunca pode estourar a coluna e derrubar o acerto dos créditos
        this.motivoDaParada = parada == null || parada.length() <= 40 ? parada : parada.substring(0, 40);
        this.voltas = medidas.voltas();
        this.ferramentas = ferramentas;
    }

    void pedir(UUID pedidoId) {
        this.pedidoId = pedidoId;
    }

    /** O pedido falhou: o mesmo id pode ser processado de novo. */
    void soltarPedido() {
        this.pedidoId = null;
    }

    void avaliar(boolean ajudou, MotivoDaAvaliacao motivo, String comentario) {
        this.ajudou = ajudou;
        this.motivoDaAvaliacao = motivo;
        this.comentarioDaAvaliacao = comentario;
    }

    Boolean getAjudou() {
        return ajudou;
    }

    Resultado getResultado() {
        return resultado;
    }

    public UUID getAlunoId() {
        return alunoId;
    }

    public String getAlunosCitados() {
        return alunosCitados;
    }

    public String getPermissoesExigidas() {
        return permissoesExigidas;
    }

    public String getSensibilidades() {
        return sensibilidades;
    }

    public UUID getId() {
        return id;
    }

    public UUID getConversaId() {
        return conversaId;
    }

    public String getPapel() {
        return papel;
    }

    public String getTexto() {
        return texto;
    }

    public int getCreditosConsumidos() {
        return creditosConsumidos;
    }

    public Instant getCriadoEm() {
        return criadoEm;
    }
}
