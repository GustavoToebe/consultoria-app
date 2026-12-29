package br.com.treinos.api.vitrine;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/**
 * Avaliação da consultoria por um aluno (V462), uma por aluno. Só o aluno muda nota, texto, publicação e como aparece; a equipe só
 * oculta o texto e escolhe a ordem. O texto nunca vai a log, auditoria nem {@code toString}.
 */
@Entity
@Table(name = "avaliacao_da_consultoria")
public class AvaliacaoDaConsultoria {

    /** Como o aluno aparece: "Ana M.", "A. M." ou "Aluno". */
    public enum Exibicao { NOME, INICIAIS, ANONIMO }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;

    @Column(nullable = false)
    private int nota;

    private String texto;

    @Column(nullable = false)
    private boolean publicar;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Exibicao exibicao;

    @Column(name = "texto_oculto", nullable = false)
    private boolean textoOculto;

    /** O lugar que a equipe escolheu; nulo = depois das escolhidas, da mais nova para a mais antiga. */
    private Integer ordem;

    @Column(name = "criada_em", nullable = false, updatable = false)
    private Instant criadaEm = Instant.now();

    @Column(name = "atualizada_em", nullable = false)
    private Instant atualizadaEm = criadaEm;

    @Version
    private Long versao;

    protected AvaliacaoDaConsultoria() {
    }

    AvaliacaoDaConsultoria(UUID alunoId) {
        this.alunoId = alunoId;
    }

    /** Texto novo volta a aparecer: o que a equipe ocultou foi o anterior. */
    void escrever(int nota, String texto, boolean publicar, Exibicao exibicao) {
        if (!java.util.Objects.equals(this.texto, texto)) {
            this.textoOculto = false;
        }
        this.nota = nota;
        this.texto = texto;
        this.publicar = publicar;
        this.exibicao = exibicao;
        this.atualizadaEm = Instant.now();
    }

    void ocultarTexto(boolean oculto) { this.textoOculto = oculto; }
    void posicionar(Integer ordem) { this.ordem = ordem; }

    public UUID getId() { return id; }
    public UUID getAlunoId() { return alunoId; }
    public int getNota() { return nota; }
    public String getTexto() { return texto; }
    public boolean isPublicar() { return publicar; }
    public Exibicao getExibicao() { return exibicao; }
    public boolean isTextoOculto() { return textoOculto; }
    public Integer getOrdem() { return ordem; }
    public Instant getCriadaEm() { return criadaEm; }
    public Instant getAtualizadaEm() { return atualizadaEm; }

    @Override
    public String toString() {
        return "AvaliacaoDaConsultoria[" + id + "]";
    }
}
