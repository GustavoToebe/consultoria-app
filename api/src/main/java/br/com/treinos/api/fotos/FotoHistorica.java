package br.com.treinos.api.fotos;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Foto antiga do aluno, enviada pela equipe com a data original (dado sensível, LGPD; V171). Não pertence a atualização nem
 * a anamnese. O arquivo fica no mesmo bucket privado ({@link ChaveDeFoto}); aqui só data, posição e quem enviou.
 * Nunca em log nem em {@code toString}.
 */
@Entity
@Table(name = "foto_historica")
public class FotoHistorica {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;
    @Column(name = "data_da_foto", nullable = false, updatable = false)
    private LocalDate dataDaFoto;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false, length = 20)
    private PosicaoDaFoto posicao;
    @Column(name = "enviada_por_usuario_id", nullable = false, updatable = false)
    private UUID enviadaPorUsuarioId;
    @Column(nullable = false, updatable = false)
    private int tamanho;
    @Column(name = "criada_em", nullable = false, updatable = false)
    private Instant criadaEm;

    protected FotoHistorica() {
    }

    FotoHistorica(UUID alunoId, LocalDate dataDaFoto, PosicaoDaFoto posicao, UUID enviadaPorUsuarioId, int tamanho, Instant criadaEm) {
        this.alunoId = alunoId;
        this.dataDaFoto = dataDaFoto;
        this.posicao = posicao;
        this.enviadaPorUsuarioId = enviadaPorUsuarioId;
        this.tamanho = tamanho;
        this.criadaEm = criadaEm;
    }

    public UUID getId() {
        return id;
    }

    public UUID getConsultoriaId() {
        return consultoriaId;
    }

    public UUID getAlunoId() {
        return alunoId;
    }

    public LocalDate getDataDaFoto() {
        return dataDaFoto;
    }

    public PosicaoDaFoto getPosicao() {
        return posicao;
    }

    public Instant getCriadaEm() {
        return criadaEm;
    }

    @Override
    public String toString() {
        return "FotoHistorica[" + id + "]";
    }
}
