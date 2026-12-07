package br.com.treinos.api.satisfacao;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.TenantId;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/** A pesquisa da consultoria (uma linha por consultoria; sem linha = desligada, com as 5 áreas ligadas). */
@Entity
@Table(name = "satisfacao_configuracao")
public class SatisfacaoConfiguracao {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(nullable = false)
    private boolean ligada;
    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(name = "areas_desligadas", nullable = false, columnDefinition = "text[]")
    private List<String> areasDesligadas = new ArrayList<>();
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;
    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm;
    @Version
    private Long versao;

    protected SatisfacaoConfiguracao() {
    }

    SatisfacaoConfiguracao(boolean ligada, List<String> areasDesligadas, Instant agora) {
        this.ligada = ligada;
        this.areasDesligadas = new ArrayList<>(areasDesligadas);
        this.criadoEm = agora;
        this.atualizadoEm = agora;
    }

    /** Devolve se algo mudou. */
    boolean alterar(boolean ligada, List<String> areasDesligadas, Instant agora) {
        if (this.ligada == ligada && this.areasDesligadas.equals(areasDesligadas)) {
            return false;
        }
        this.ligada = ligada;
        this.areasDesligadas = new ArrayList<>(areasDesligadas);
        this.atualizadoEm = agora;
        return true;
    }

    public UUID getId() { return id; }
    public boolean isLigada() { return ligada; }
    public List<String> getAreasDesligadas() { return areasDesligadas; }
    public Long getVersao() { return versao; }

    @Override
    public String toString() {
        return "SatisfacaoConfiguracao[" + id + "]";
    }
}
