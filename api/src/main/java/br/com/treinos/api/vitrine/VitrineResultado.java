package br.com.treinos.api.vitrine;

import jakarta.persistence.Basic;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Um antes e depois na página da consultoria (V620): a imagem já desenhada, só de aluno que autorizou. Sem medida e sem data à mostra; os bytes
 * nunca vão a log nem a {@code toString}. Some de vez quando o aluno tira a autorização ou uma das fotos de origem é excluída.
 */
@Entity
@Table(name = "vitrine_resultado")
public class VitrineResultado {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;

    @Column(name = "antes_foto_id", nullable = false, updatable = false)
    private UUID antesFotoId;

    @Column(name = "depois_foto_id", nullable = false, updatable = false)
    private UUID depoisFotoId;

    /** O dia da foto mais antiga: nunca vai à página; só aparece se o aluno já era maior nele. */
    @Column(name = "antes_em", nullable = false, updatable = false)
    private LocalDate antesEm;

    @Column(name = "intervalo_dias", nullable = false, updatable = false)
    private int intervaloDias;

    /** O rosto pode aparecer nesta imagem: só vale enquanto o aluno deixar. */
    @Column(name = "com_rosto", nullable = false, updatable = false)
    private boolean comRosto;

    @Column(nullable = false)
    private int ordem;

    @Basic(fetch = FetchType.LAZY)
    @Column(nullable = false, updatable = false)
    private byte[] jpeg;

    @Column(nullable = false, updatable = false)
    private int tamanho;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm = Instant.now();

    protected VitrineResultado() {
    }

    VitrineResultado(UUID alunoId, UUID antesFotoId, UUID depoisFotoId, LocalDate antesEm, int intervaloDias, boolean comRosto,
                     int ordem, byte[] jpeg) {
        this.antesEm = antesEm;
        this.alunoId = alunoId;
        this.antesFotoId = antesFotoId;
        this.depoisFotoId = depoisFotoId;
        this.intervaloDias = intervaloDias;
        this.comRosto = comRosto;
        this.ordem = ordem;
        this.jpeg = jpeg.clone();
        this.tamanho = jpeg.length;
    }

    public UUID getId() { return id; }

    @Override
    public String toString() {
        return "VitrineResultado[" + id + "]";
    }
}
