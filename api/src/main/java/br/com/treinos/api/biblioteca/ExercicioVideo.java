package br.com.treinos.api.biblioteca;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/**
 * Vídeo do treinador num exercício (V613): só os metadados, o arquivo fica no bucket. {@code id} é o nome do vídeo conferido (muda a
 * cada envio) e {@code envioId} o nome em que o aparelho grava, apagado depois da conferência.
 */
@Entity
@Table(name = "exercicio_video")
public class ExercicioVideo {

    static final String PENDENTE = "PENDENTE";
    static final String OK = "OK";

    @Id
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "exercicio_id", nullable = false, updatable = false)
    private UUID exercicioId;
    @Column(name = "envio_id", nullable = false, updatable = false)
    private UUID envioId;
    @Column(nullable = false)
    private String situacao;
    @Column(nullable = false, updatable = false)
    private int tamanho;
    @Column(name = "duracao_segundos", nullable = false)
    private short duracaoSegundos;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    protected ExercicioVideo() {
    }

    ExercicioVideo(UUID exercicioId, int tamanho, int duracaoSegundos, Instant agora) {
        this.id = UUID.randomUUID();
        this.envioId = UUID.randomUUID();
        this.exercicioId = exercicioId;
        this.situacao = PENDENTE;
        this.tamanho = tamanho;
        this.duracaoSegundos = (short) duracaoSegundos;
        this.criadoEm = agora;
    }

    void ficarOk(int duracaoMedida) {
        this.situacao = OK;
        this.duracaoSegundos = (short) duracaoMedida;
    }

    boolean estaOk() {
        return OK.equals(situacao);
    }

    UUID getId() {
        return id;
    }

    UUID getConsultoriaId() {
        return consultoriaId;
    }

    UUID getExercicioId() {
        return exercicioId;
    }

    UUID getEnvioId() {
        return envioId;
    }

    int getTamanho() {
        return tamanho;
    }

    int getDuracaoSegundos() {
        return duracaoSegundos;
    }

    Instant getCriadoEm() {
        return criadoEm;
    }
}
