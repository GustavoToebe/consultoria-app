package br.com.treinos.api.comunidade;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Desafio da comunidade (V218), o "campeonato" das telas: {@code CONSTANCIA} (quem treina mais) ou {@code MARCA} (a melhor marca com
 * vídeo, V240). Rascunho até publicar; depois disso o que foi informado aos alunos não muda.
 */
@Entity
@Table(name = "comunidade_desafio")
public class ComunidadeDesafio {

    /** Depois do fim, quanto tempo o resultado fica provisório para os treinos feitos sem internet chegarem. */
    static final Duration TOLERANCIA = Duration.ofDays(2);

    public enum Tipo { CONSTANCIA, MARCA }

    /** {@code PROVISORIO} é a Constância depois do fim; {@code EM_VALIDACAO}, a Marca. */
    public enum Situacao { RASCUNHO, AGENDADO, EM_ANDAMENTO, PROVISORIO, EM_VALIDACAO, ENCERRADO, CANCELADO }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(nullable = false, length = 80)
    private String titulo;

    @Column(length = 1000)
    private String descricao;

    @Column(nullable = false, length = 300)
    private String premio;

    /** Como o prêmio é dividido em caso de empate. */
    @Column(nullable = false, length = 300)
    private String empate;

    @Column(nullable = false)
    private LocalDate inicio;

    @Column(nullable = false)
    private LocalDate fim;

    /** Nulo = todos os alunos; senão só o grupo. */
    @Column(name = "pod_id")
    private UUID podId;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm = Instant.now();

    @Column(name = "publicado_em")
    private Instant publicadoEm;

    @Column(name = "publicado_por")
    private UUID publicadoPor;

    @Column(name = "cancelado_em")
    private Instant canceladoEm;

    @Column(name = "encerrado_em")
    private Instant encerradoEm;

    @Column(name = "premio_entregue_em")
    private Instant premioEntregueEm;

    @Column(length = 500)
    private String revisao;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private Tipo tipo = Tipo.CONSTANCIA;

    @Column(name = "exercicio_id")
    private UUID exercicioId;

    /** Cópia do nome na hora de salvar o rascunho: renomear o exercício não muda o campeonato publicado. */
    @Column(name = "exercicio_nome", length = 120)
    private String exercicioNome;

    @Enumerated(EnumType.STRING)
    @Column(length = 12)
    private RegrasDoCampeonato.Criterio criterio;

    @Column(name = "carga_definida_kg")
    private BigDecimal cargaDefinidaKg;

    @Column(name = "tentativas_maximas")
    private Integer tentativasMaximas;

    @Column(name = "placar_escondido", nullable = false)
    private boolean placarEscondido;

    @Column(name = "separa_por_sexo", nullable = false)
    private boolean separaPorSexo;

    protected ComunidadeDesafio() {}

    void preencher(String titulo, String descricao, String premio, String empate, LocalDate inicio, LocalDate fim, UUID podId) {
        this.titulo = titulo;
        this.descricao = descricao;
        this.premio = premio;
        this.empate = empate;
        this.inicio = inicio;
        this.fim = fim;
        this.podId = podId;
    }

    /** Constância: tudo nulo e desligado. */
    void preencherMarca(Tipo tipo, UUID exercicioId, String exercicioNome, RegrasDoCampeonato.Criterio criterio,
                        BigDecimal cargaDefinidaKg, Integer tentativasMaximas, boolean placarEscondido, boolean separaPorSexo) {
        this.tipo = tipo;
        this.exercicioId = exercicioId;
        this.exercicioNome = exercicioNome;
        this.criterio = criterio;
        this.cargaDefinidaKg = cargaDefinidaKg;
        this.tentativasMaximas = tentativasMaximas;
        this.placarEscondido = placarEscondido;
        this.separaPorSexo = separaPorSexo;
    }

    boolean ehMarca() {
        return tipo == Tipo.MARCA;
    }

    void publicar(UUID usuarioId) {
        this.publicadoEm = Instant.now();
        this.publicadoPor = usuarioId;
    }

    void cancelar() { this.canceladoEm = Instant.now(); }
    void encerrar(Instant agora) { this.encerradoEm = agora; }
    void entregarPremio() { this.premioEntregueEm = Instant.now(); }
    void revisar(String texto) { this.revisao = texto; }

    /**
     * Constância: até quando um treino sincronizado ainda conta, 48 h depois do fim do último dia (Brasília). Marca: quando os envios
     * fecham, o fim do último dia, sem tolerância.
     */
    Instant sincronizaAte() {
        Instant fimDoDia = RegrasDoCampeonato.prazo(fim);
        return ehMarca() ? fimDoDia : fimDoDia.plus(TOLERANCIA);
    }

    Situacao situacao(LocalDate hoje) {
        if (publicadoEm == null) {
            return Situacao.RASCUNHO;
        }
        if (canceladoEm != null) {
            return Situacao.CANCELADO;
        }
        if (encerradoEm != null) {
            return Situacao.ENCERRADO;
        }
        if (hoje.isBefore(inicio)) {
            return Situacao.AGENDADO;
        }
        if (!hoje.isAfter(fim)) {
            return Situacao.EM_ANDAMENTO;
        }
        return ehMarca() ? Situacao.EM_VALIDACAO : Situacao.PROVISORIO;
    }

    public UUID getId() { return id; }
    public UUID getConsultoriaId() { return consultoriaId; }
    public String getTitulo() { return titulo; }
    public String getDescricao() { return descricao; }
    public String getPremio() { return premio; }
    public String getEmpate() { return empate; }
    public LocalDate getInicio() { return inicio; }
    public LocalDate getFim() { return fim; }
    public UUID getPodId() { return podId; }
    public Instant getPublicadoEm() { return publicadoEm; }
    public UUID getPublicadoPor() { return publicadoPor; }
    public Instant getCanceladoEm() { return canceladoEm; }
    public Instant getEncerradoEm() { return encerradoEm; }
    public Instant getPremioEntregueEm() { return premioEntregueEm; }
    public String getRevisao() { return revisao; }
    public Tipo getTipo() { return tipo; }
    public UUID getExercicioId() { return exercicioId; }
    public String getExercicioNome() { return exercicioNome; }
    public RegrasDoCampeonato.Criterio getCriterio() { return criterio; }
    public BigDecimal getCargaDefinidaKg() { return cargaDefinidaKg; }
    public Integer getTentativasMaximas() { return tentativasMaximas; }
    public boolean isPlacarEscondido() { return placarEscondido; }
    public boolean isSeparaPorSexo() { return separaPorSexo; }
}
