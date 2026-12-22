package br.com.treinos.api.comunidade;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/** Adesão de um aluno a um desafio (V221). {@code treinos} e {@code posicao} só depois de o resultado ser congelado. */
@Entity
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

    protected ComunidadeDesafioParticipante() {}

    ComunidadeDesafioParticipante(UUID desafioId, UUID alunoId) {
        this.desafioId = desafioId;
        this.alunoId = alunoId;
    }

    void congelar(int treinos, int posicao) {
        this.treinos = treinos;
        this.posicao = posicao;
    }

    public UUID getDesafioId() { return desafioId; }
    public UUID getAlunoId() { return alunoId; }
    public Instant getAderiuEm() { return aderiuEm; }
    public Integer getTreinos() { return treinos; }
    public Integer getPosicao() { return posicao; }
}
