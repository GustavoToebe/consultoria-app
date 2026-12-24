package br.com.treinos.api.gamificacao;

import br.com.treinos.api.gamificacao.regras.Calculo.Sequencia;
import br.com.treinos.api.gamificacao.regras.Patente;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.DynamicUpdate;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/**
 * O total e as escolhas do aluno na gamificação: uma linha por aluno. O motor grava com a linha do aluno travada; as escolhas
 * (ranking, aviso, visto) não travam, por isso o {@code @DynamicUpdate}: cada UPDATE leva só as colunas que mudaram.
 */
@Entity
@DynamicUpdate
@Table(name = "gamificacao_aluno")
public class GamificacaoAluno {

    @Id
    @Column(name = "aluno_id")
    private UUID alunoId;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "xp_total", nullable = false)
    private long xpTotal;

    @Column(name = "sequencia_atual", nullable = false)
    private int sequenciaAtual;

    @Column(name = "sequencia_maior", nullable = false)
    private int sequenciaMaior;

    @Column(nullable = false)
    private int folgas;

    @Column(name = "participa_do_ranking", nullable = false)
    private boolean participaDoRanking;

    @Column(name = "avisar_emblemas", nullable = false)
    private boolean avisarEmblemas = true;

    @Column(name = "conquistas_atualizadas", nullable = false)
    private boolean conquistasAtualizadas;

    /** XP em que começa a maior patente/divisão já vista comemorada; nulo só em linha anterior à V236. */
    @Column(name = "patente_vista_xp")
    private Long patenteVistaXp;

    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm = Instant.now();

    protected GamificacaoAluno() {
    }

    GamificacaoAluno(UUID alunoId) {
        this.alunoId = alunoId;
    }

    void atualizar(long xp, Sequencia s) {
        if (xp != xpTotal || s.atual() != sequenciaAtual || s.maior() != sequenciaMaior || s.folgas() != folgas) {
            atualizadoEm = Instant.now();
        }
        xpTotal = xp;
        sequenciaAtual = s.atual();
        sequenciaMaior = s.maior();
        folgas = s.folgas();
    }

    /** Nunca baixa: quem cai e volta não comemora de novo. Quem chama trava a linha do aluno. */
    void verPatente(long xp) {
        long inicio = Patente.de(xp).inicio();
        if (patenteVistaXp == null || inicio > patenteVistaXp) {
            patenteVistaXp = inicio;
        }
    }

    void participar(boolean participa) { this.participaDoRanking = participa; }
    void avisar(boolean avisar) { this.avisarEmblemas = avisar; }
    void marcarConquistasAtualizadas(boolean pendente) { this.conquistasAtualizadas = pendente; }

    public UUID getAlunoId() { return alunoId; }
    public long getXpTotal() { return xpTotal; }
    public int getSequenciaAtual() { return sequenciaAtual; }
    public int getSequenciaMaior() { return sequenciaMaior; }
    public int getFolgas() { return folgas; }
    public boolean isParticipaDoRanking() { return participaDoRanking; }
    public boolean isAvisarEmblemas() { return avisarEmblemas; }
    public boolean isConquistasAtualizadas() { return conquistasAtualizadas; }
    public Long getPatenteVistaXp() { return patenteVistaXp; }
}
