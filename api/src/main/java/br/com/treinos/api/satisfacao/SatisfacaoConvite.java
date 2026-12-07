package br.com.treinos.api.satisfacao;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/**
 * O convite do "Pedir avaliação" (V190). Aberto = sem resposta e antes de {@code expira_em}; expirado conta como não respondido na
 * taxa. "Agora não" esconde o cartão até {@code adiado_ate}, depois ele volta até expirar.
 */
@Entity
@Table(name = "satisfacao_convite")
public class SatisfacaoConvite {

    public static final Duration VALIDADE = Duration.ofDays(14);
    public static final Duration ADIAMENTO = Duration.ofDays(3);
    /** Anti-spam: nenhum convite novo a quem recebeu outro (aberto, respondido ou expirado) nos últimos 30 dias. */
    public static final Duration INTERVALO = Duration.ofDays(30);

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;
    @Column(name = "expira_em", nullable = false, updatable = false)
    private Instant expiraEm;
    @Column(name = "adiado_ate")
    private Instant adiadoAte;
    @Column(name = "respondido_em")
    private Instant respondidoEm;

    protected SatisfacaoConvite() {
    }

    SatisfacaoConvite(UUID alunoId, Instant agora) {
        this.alunoId = alunoId;
        this.criadoEm = agora;
        this.expiraEm = agora.plus(VALIDADE);
    }

    /** Pode ser respondido agora (não respondido e dentro do prazo). */
    public boolean aberto(Instant agora) {
        return respondidoEm == null && agora.isBefore(expiraEm);
    }

    /** Aparece como cartão no Início: aberto e fora do adiamento. */
    public boolean visivel(Instant agora) {
        return aberto(agora) && (adiadoAte == null || !agora.isBefore(adiadoAte));
    }

    void adiar(Instant agora) {
        this.adiadoAte = agora.plus(ADIAMENTO);
    }

    void responder(Instant agora) {
        this.respondidoEm = agora;
    }

    public UUID getId() { return id; }
    public UUID getAlunoId() { return alunoId; }
    public Instant getCriadoEm() { return criadoEm; }
    public Instant getExpiraEm() { return expiraEm; }
    public Instant getRespondidoEm() { return respondidoEm; }

    @Override
    public String toString() {
        return "SatisfacaoConvite[" + id + "]";
    }
}
