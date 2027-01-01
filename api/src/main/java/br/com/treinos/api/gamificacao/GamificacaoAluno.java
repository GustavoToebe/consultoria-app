package br.com.treinos.api.gamificacao;

import br.com.treinos.api.gamificacao.regras.Calculo.Sequencia;
import br.com.treinos.api.gamificacao.regras.EstiloDoElo;
import br.com.treinos.api.gamificacao.regras.Patente;
import br.com.treinos.api.gamificacao.regras.Temporada;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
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

    /** Só a saída é gravada: quem não saiu (ou ainda não tem linha) participa, se puder. */
    @Column(name = "fora_do_ranking", nullable = false)
    private boolean foraDoRanking;

    /** Quando o aluno viu o aviso de que está no ranking. */
    @Column(name = "ranking_avisado_em")
    private Instant rankingAvisadoEm;

    @Column(name = "avisar_emblemas", nullable = false)
    private boolean avisarEmblemas = true;

    @Column(name = "conquistas_atualizadas", nullable = false)
    private boolean conquistasAtualizadas;

    /** XP em que começa a maior patente/divisão já vista comemorada; nulo só em linha anterior à V236. */
    @Column(name = "patente_vista_xp")
    private Long patenteVistaXp;

    /** A temporada que {@code xpTotal} conta; nula pela regra permanente. */
    private Integer temporada;

    /** Última vez que o motor calculou pela temporada: a que fechou depois disso não muda mais. */
    @Column(name = "temporada_calculada_em")
    private Instant temporadaCalculadaEm;

    @Column(name = "patente_vista_temporada")
    private Integer patenteVistaTemporada;

    /** O código do último fim de temporada já mostrado. */
    @Column(name = "temporada_vista")
    private Integer temporadaVista;

    @Column(name = "moldura_de_temporada", nullable = false)
    private boolean molduraDeTemporada;

    /** A escolha, guardada mesmo quando a consultoria desliga o estilo: quem lê passa por {@link EstiloDoElo#efetivo}. */
    @Enumerated(EnumType.STRING)
    @Column(name = "estilo_do_elo", nullable = false)
    private EstiloDoElo estiloDoElo = EstiloDoElo.LAPIDADO;

    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm = Instant.now();

    protected GamificacaoAluno() {
    }

    GamificacaoAluno(UUID alunoId) {
        this.alunoId = alunoId;
    }

    /** {@code atual}: a temporada que {@code xp} conta; a Pré-temporada é a regra permanente. */
    void atualizar(long xp, Sequencia s, Temporada atual) {
        if (xp != xpTotal || s.atual() != sequenciaAtual || s.maior() != sequenciaMaior || s.folgas() != folgas) {
            atualizadoEm = Instant.now();
        }
        temporada = atual.ehPre() ? null : atual.codigo();
        xpTotal = xp;
        sequenciaAtual = s.atual();
        sequenciaMaior = s.maior();
        folgas = s.folgas();
    }

    /** O XP de {@code atual}: na temporada, o que ainda não foi calculado nela é zero. */
    public long xpEm(Temporada atual) {
        return atual.ehPre() || Integer.valueOf(atual.codigo()).equals(temporada) ? xpTotal : 0;
    }

    /** A maior patente/divisão já vista em {@code atual}; nula só em linha anterior à V236. */
    Long vistaEm(Temporada atual) {
        if (atual.ehPre()) {
            return patenteVistaXp;
        }
        return Integer.valueOf(atual.codigo()).equals(patenteVistaTemporada) ? patenteVistaXp : Long.valueOf(0);
    }

    /** Nunca baixa dentro da temporada: quem cai e volta não comemora de novo. Quem chama trava a linha do aluno. */
    void verPatente(long xp, Temporada atual) {
        long inicio = Patente.de(xp, atual.escala()).inicio();
        Long vista = vistaEm(atual);
        patenteVistaXp = vista == null || inicio > vista ? inicio : vista;
        patenteVistaTemporada = atual.ehPre() ? null : atual.codigo();
    }

    void calculadaNaTemporada(Instant quando) { this.temporadaCalculadaEm = quando; }
    void verTemporada(int codigo) { this.temporadaVista = codigo; }
    void usarMolduraDeTemporada(boolean usar) { this.molduraDeTemporada = usar; }

    void usarEstiloDoElo(EstiloDoElo estilo) { this.estiloDoElo = estilo; }

    void participar(boolean participa) { this.foraDoRanking = !participa; }
    void verAvisoDoRanking(Instant quando) {
        if (rankingAvisadoEm == null) {
            rankingAvisadoEm = quando;
        }
    }
    void avisar(boolean avisar) { this.avisarEmblemas = avisar; }
    void marcarConquistasAtualizadas(boolean pendente) { this.conquistasAtualizadas = pendente; }

    public UUID getAlunoId() { return alunoId; }
    public long getXpTotal() { return xpTotal; }
    public int getSequenciaAtual() { return sequenciaAtual; }
    public int getSequenciaMaior() { return sequenciaMaior; }
    public int getFolgas() { return folgas; }
    public boolean isForaDoRanking() { return foraDoRanking; }
    public Instant getRankingAvisadoEm() { return rankingAvisadoEm; }
    public boolean isAvisarEmblemas() { return avisarEmblemas; }
    public boolean isConquistasAtualizadas() { return conquistasAtualizadas; }
    public Long getPatenteVistaXp() { return patenteVistaXp; }
    public Instant getTemporadaCalculadaEm() { return temporadaCalculadaEm; }
    public Integer getTemporadaVista() { return temporadaVista; }
    public boolean isMolduraDeTemporada() { return molduraDeTemporada; }
    public EstiloDoElo getEstiloDoElo() { return estiloDoElo; }
}
