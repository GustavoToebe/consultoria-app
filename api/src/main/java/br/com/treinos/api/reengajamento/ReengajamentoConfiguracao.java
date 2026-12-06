package br.com.treinos.api.reengajamento;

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

/** O reengajamento automático da consultoria (uma linha por consultoria; sem linha = desligado, com os padrões). */
@Entity
@Table(name = "reengajamento_configuracao")
public class ReengajamentoConfiguracao {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(nullable = false)
    private boolean ligado;
    @Column(nullable = false)
    private int dias;
    @Column(nullable = false)
    private String texto;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;
    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm;
    @Version
    private Long versao;

    protected ReengajamentoConfiguracao() {
    }

    ReengajamentoConfiguracao(boolean ligado, int dias, String texto, Instant agora) {
        this.ligado = ligado;
        this.dias = dias;
        this.texto = texto;
        this.criadoEm = agora;
        this.atualizadoEm = agora;
    }

    /** Devolve se algo mudou. */
    boolean alterar(boolean ligado, int dias, String texto, Instant agora) {
        if (this.ligado == ligado && this.dias == dias && this.texto.equals(texto)) {
            return false;
        }
        this.ligado = ligado;
        this.dias = dias;
        this.texto = texto;
        this.atualizadoEm = agora;
        return true;
    }

    public UUID getId() { return id; }
    public boolean isLigado() { return ligado; }
    public int getDias() { return dias; }
    public String getTexto() { return texto; }
    public Long getVersao() { return versao; }

    @Override
    public String toString() {
        return "ReengajamentoConfiguracao[" + id + "]";
    }
}
