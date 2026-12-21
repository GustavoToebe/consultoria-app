package br.com.treinos.api.agua;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/**
 * Meta de água que o treinador definiu no cadastro do aluno, sem precisar de dieta (V167,
 * {@code docs/planos/agua-meta-do-treinador-21-12.md}). Uma linha por aluno; sem linha = sem meta do treinador. É dado de
 * dieta: o valor nunca vai a log nem à auditoria, e some na anonimização e em "Excluir minha conta".
 */
@Entity
@Table(name = "meta_de_agua_do_aluno")
public class MetaDeAguaDoAluno {

    @Id
    @Column(name = "aluno_id")
    private UUID alunoId;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "meta_ml", nullable = false)
    private int metaMl;

    @Column(name = "atualizada_por")
    private UUID atualizadaPor;

    @Column(name = "atualizada_em", nullable = false)
    private Instant atualizadaEm;

    protected MetaDeAguaDoAluno() {
    }

    MetaDeAguaDoAluno(UUID alunoId, int metaMl, UUID atualizadaPor, Instant atualizadaEm) {
        this.alunoId = alunoId;
        this.metaMl = metaMl;
        this.atualizadaPor = atualizadaPor;
        this.atualizadaEm = atualizadaEm;
    }

    /** Troca o valor; devolve se mudou (só então quem e quando também mudam). */
    boolean alterar(int novaMetaMl, UUID por, Instant quando) {
        if (novaMetaMl == metaMl) {
            return false;
        }
        metaMl = novaMetaMl;
        atualizadaPor = por;
        atualizadaEm = quando;
        return true;
    }

    public UUID getAlunoId() { return alunoId; }
    public int getMetaMl() { return metaMl; }
    public Instant getAtualizadaEm() { return atualizadaEm; }

    @Override
    public String toString() {
        return "MetaDeAguaDoAluno[***]";
    }
}
