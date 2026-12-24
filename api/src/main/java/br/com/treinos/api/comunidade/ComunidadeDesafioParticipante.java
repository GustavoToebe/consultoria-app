package br.com.treinos.api.comunidade;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.DynamicUpdate;
import org.hibernate.annotations.TenantId;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Adesão de um aluno a um desafio (V219). {@code treinos} (Constância), a marca congelada (V245) e {@code posicao} só depois de o
 * resultado ser fechado. O "mostrar vídeo" (aluno e anonimização) grava sem travar o campeonato, por isso o {@code @DynamicUpdate}:
 * cada UPDATE leva só as colunas que mudaram, e nem ele desfaz o pódio congelado nem o encerramento o desfaz.
 */
@Entity
@DynamicUpdate
@Table(name = "comunidade_desafio_participante")
public class ComunidadeDesafioParticipante {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "desafio_id", nullable = false, updatable = false)
    private UUID desafioId;

    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;

    @Column(name = "aderiu_em", nullable = false, updatable = false)
    private Instant aderiuEm = Instant.now();

    private Integer treinos;

    private Integer posicao;

    /** "Mostrar meu vídeo aos participantes": desligado por padrão. */
    @Column(name = "mostrar_video", nullable = false)
    private boolean mostrarVideo;

    @Column(length = 10)
    private String categoria;

    @Column(name = "posicao_categoria")
    private Integer posicaoCategoria;

    @Column(name = "marca_carga_kg")
    private BigDecimal marcaCargaKg;

    @Column(name = "marca_repeticoes")
    private Integer marcaRepeticoes;

    @Column(name = "marca_tentativa_id")
    private UUID marcaTentativaId;

    protected ComunidadeDesafioParticipante() {}

    ComunidadeDesafioParticipante(UUID desafioId, UUID alunoId) {
        this.desafioId = desafioId;
        this.alunoId = alunoId;
    }

    void congelar(int treinos, int posicao) {
        this.treinos = treinos;
        this.posicao = posicao;
    }

    void congelarMarca(int posicao, String categoria, Integer posicaoCategoria, RegrasDoCampeonato.Marca marca) {
        this.posicao = posicao;
        this.categoria = categoria;
        this.posicaoCategoria = posicaoCategoria;
        this.marcaCargaKg = marca.cargaKg();
        this.marcaRepeticoes = marca.repeticoes();
        this.marcaTentativaId = marca.tentativaId();
    }

    void mostrarVideo(boolean mostrar) {
        this.mostrarVideo = mostrar;
    }

    public boolean isMostrarVideo() { return mostrarVideo; }
    public String getCategoria() { return categoria; }
    public Integer getPosicaoCategoria() { return posicaoCategoria; }
    public BigDecimal getMarcaCargaKg() { return marcaCargaKg; }
    public Integer getMarcaRepeticoes() { return marcaRepeticoes; }
    public UUID getMarcaTentativaId() { return marcaTentativaId; }
    public UUID getDesafioId() { return desafioId; }
    public UUID getAlunoId() { return alunoId; }
    public Instant getAderiuEm() { return aderiuEm; }
    public Integer getTreinos() { return treinos; }
    public Integer getPosicao() { return posicao; }
}
