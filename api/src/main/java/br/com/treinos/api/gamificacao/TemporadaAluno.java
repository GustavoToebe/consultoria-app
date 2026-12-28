package br.com.treinos.api.gamificacao;

import br.com.treinos.api.gamificacao.regras.Patente;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/** O resultado de um aluno numa temporada. O motor só a regrava enquanto a temporada está aberta; fechada, fica como está. */
@Entity
@Table(name = "temporada_aluno")
public class TemporadaAluno {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;

    @Column(nullable = false, updatable = false)
    private int temporada;

    @Column(nullable = false)
    private long xp;

    @Column(nullable = false)
    private String patente;

    private Integer divisao;

    @Column(name = "semanas_cumpridas", nullable = false)
    private int semanasCumpridas;

    @Column(nullable = false)
    private int treinos;

    @Column(nullable = false)
    private int recordes;

    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm = Instant.now();

    protected TemporadaAluno() {
    }

    TemporadaAluno(UUID alunoId, int temporada) {
        this.alunoId = alunoId;
        this.temporada = temporada;
    }

    /** O rank sai do XP na escala da temporada e fica gravado: mudar limite depois não mexe no histórico. */
    void apurar(Patente.Posto posto, long xpFinal, int semanas, int dias, int recordesFeitos) {
        String nova = posto.patente().name();
        if (xpFinal != xp || !nova.equals(patente) || semanas != semanasCumpridas || dias != treinos || recordesFeitos != recordes) {
            atualizadoEm = Instant.now();
        }
        xp = xpFinal;
        patente = nova;
        divisao = posto.divisao();
        semanasCumpridas = semanas;
        treinos = dias;
        recordes = recordesFeitos;
    }

    public int getTemporada() { return temporada; }
    public long getXp() { return xp; }
    public Patente getPatente() { return Patente.valueOf(patente); }
    public Integer getDivisao() { return divisao; }
    public int getSemanasCumpridas() { return semanasCumpridas; }
    public int getTreinos() { return treinos; }
    public int getRecordes() { return recordes; }
}
