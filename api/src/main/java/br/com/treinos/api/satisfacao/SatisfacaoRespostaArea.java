package br.com.treinos.api.satisfacao;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.util.UUID;

/** A nota de uma área na resposta, com código e nome congelados no envio. {@code nota} nula = N/A. */
@Entity
@Table(name = "satisfacao_resposta_area")
public class SatisfacaoRespostaArea {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "resposta_id", nullable = false, updatable = false)
    private UUID respostaId;
    @Column(name = "area_codigo", nullable = false, updatable = false, length = 30)
    private String areaCodigo;
    @Column(name = "area_nome", nullable = false, updatable = false, length = 60)
    private String areaNome;
    @Column(nullable = false, updatable = false)
    private int ordem;
    @Column(name = "nao_se_aplica", nullable = false, updatable = false)
    private boolean naoSeAplica;
    @Column(updatable = false)
    private Integer nota;

    protected SatisfacaoRespostaArea() {
    }

    SatisfacaoRespostaArea(UUID respostaId, AreaDeSatisfacao area, int ordem, Integer nota) {
        this.respostaId = respostaId;
        this.areaCodigo = area.name();
        this.areaNome = area.nome();
        this.ordem = ordem;
        this.naoSeAplica = nota == null;
        this.nota = nota;
    }

    public UUID getRespostaId() { return respostaId; }
    public String getAreaCodigo() { return areaCodigo; }
    public String getAreaNome() { return areaNome; }
    public int getOrdem() { return ordem; }
    public boolean isNaoSeAplica() { return naoSeAplica; }
    public Integer getNota() { return nota; }

    @Override
    public String toString() {
        return "SatisfacaoRespostaArea[" + id + "]";
    }
}
