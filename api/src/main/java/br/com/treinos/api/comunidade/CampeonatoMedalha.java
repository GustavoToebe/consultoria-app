package br.com.treinos.api.comunidade;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Medalha de 1º, 2º ou 3º de um campeonato de marca (V241), gravada no encerramento. Guarda o próprio nome e data: fica no perfil
 * mesmo que o campeonato saia (excluir o grupo).
 */
@Entity
@Table(name = "campeonato_medalha")
public class CampeonatoMedalha {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;

    @Column(name = "desafio_id", nullable = false, updatable = false)
    private UUID desafioId;

    @Column(nullable = false, updatable = false, length = 80)
    private String titulo;

    @Column(nullable = false, updatable = false)
    private LocalDate data;

    @Column(nullable = false, updatable = false)
    private int posicao;

    /** {@code GERAL}, {@code MASCULINO} ou {@code FEMININO}. */
    @Column(nullable = false, updatable = false, length = 10)
    private String categoria;

    protected CampeonatoMedalha() {}

    CampeonatoMedalha(UUID alunoId, ComunidadeDesafio desafio, int posicao, String categoria) {
        this.alunoId = alunoId;
        this.desafioId = desafio.getId();
        this.titulo = desafio.getTitulo();
        this.data = desafio.getFim();
        this.posicao = posicao;
        this.categoria = categoria;
    }

    public UUID getAlunoId() { return alunoId; }
    public String getTitulo() { return titulo; }
    public LocalDate getData() { return data; }
    public int getPosicao() { return posicao; }
    public String getCategoria() { return categoria; }
}
