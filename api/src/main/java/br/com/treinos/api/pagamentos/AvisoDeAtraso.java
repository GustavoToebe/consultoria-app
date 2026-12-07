package br.com.treinos.api.pagamentos;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/**
 * "Uma vez por cobrança por marco" (V124, {@code UNIQUE (consultoria_id, cobranca_id, marco)}): o aviso prévio da pausa
 * automática (apagado e regravado só quando vence, {@link RegraDaPausaAutomatica#avisoVale}), a pausa aplicada e os dois marcos do
 * push do pagamento atrasado ({@link AvisoDeCobrancaAtrasada}), permanentes. Só ids, o marco e a data; nunca valor, nome nem texto. O marco é texto (e não
 * enum) porque a onda do push acrescenta outros na mesma tabela.
 */
@Entity
@Immutable
@Table(name = "aviso_de_atraso")
public class AvisoDeAtraso {

    static final String PAUSA_AVISO_PREVIO = "PAUSA_AVISO_PREVIO";
    static final String PAUSA_APLICADA = "PAUSA_APLICADA";
    /** V141: o push {@code COBRANCA_ATRASADA} do atraso que chegou aos dias da regra "Pagamento atrasado" (permanente). */
    static final String ATRASO_N = "ATRASO_N";
    /** V141: o push {@code COBRANCA_ATRASADA} da cobrança que segue aberta depois do último lembrete por e-mail (permanente). */
    static final String ULTIMO_LEMBRETE = "ULTIMO_LEMBRETE";

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "cobranca_id", nullable = false, updatable = false)
    private UUID cobrancaId;
    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;
    @Column(nullable = false, updatable = false)
    private String marco;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    protected AvisoDeAtraso() {
    }

    AvisoDeAtraso(UUID cobrancaId, UUID alunoId, String marco, Instant criadoEm) {
        this.cobrancaId = cobrancaId;
        this.alunoId = alunoId;
        this.marco = marco;
        this.criadoEm = criadoEm;
    }

    public UUID getCobrancaId() { return cobrancaId; }
    public UUID getAlunoId() { return alunoId; }
    public String getMarco() { return marco; }
    public Instant getCriadoEm() { return criadoEm; }

    @Override
    public String toString() {
        return "AvisoDeAtraso[" + id + "]";
    }
}
