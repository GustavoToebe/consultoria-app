package br.com.treinos.api.agenda;

import br.com.treinos.api.inscricoes.CodigoDeInscricao;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/**
 * Link público de reserva de um tipo de atendimento de um membro (V350). O código fica no caminho (como o da inscrição: não
 * se adivinha, mas não é segredo); revogar é definitivo.
 */
@Entity
@Table(name = "reserva_link")
public class ReservaLink {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "membro_id", nullable = false, updatable = false)
    private UUID membroId;

    @Column(nullable = false, updatable = false)
    private String codigo;

    @Column(nullable = false)
    private String nome;

    @Column(name = "duracao_minutos", nullable = false)
    private short duracaoMinutos;

    @Column(name = "intervalo_minutos", nullable = false)
    private short intervaloMinutos;

    @Column(name = "antecedencia_horas", nullable = false)
    private short antecedenciaHoras;

    @Column(name = "dias_a_frente", nullable = false)
    private short diasAFrente;

    private String local;

    @Column(name = "revogado_em")
    private Instant revogadoEm;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm = Instant.now();

    @Version
    private Long versao;

    protected ReservaLink() {
    }

    ReservaLink(UUID membroId) {
        this.membroId = membroId;
        this.codigo = CodigoDeInscricao.novo();
    }

    public UUID getId() { return id; }
    public UUID getMembroId() { return membroId; }
    public String getCodigo() { return codigo; }
    public String getNome() { return nome; }
    public int getDuracaoMinutos() { return duracaoMinutos; }
    public int getIntervaloMinutos() { return intervaloMinutos; }
    public int getAntecedenciaHoras() { return antecedenciaHoras; }
    public int getDiasAFrente() { return diasAFrente; }
    public String getLocal() { return local; }
    public boolean isRevogado() { return revogadoEm != null; }
    public Long getVersao() { return versao; }

    void alterar(String nome, int duracaoMinutos, int intervaloMinutos, int antecedenciaHoras, int diasAFrente, String local) {
        this.nome = nome;
        this.duracaoMinutos = (short) duracaoMinutos;
        this.intervaloMinutos = (short) intervaloMinutos;
        this.antecedenciaHoras = (short) antecedenciaHoras;
        this.diasAFrente = (short) diasAFrente;
        this.local = local;
    }

    void revogar() {
        if (revogadoEm == null) {
            revogadoEm = Instant.now();
        }
    }
}
