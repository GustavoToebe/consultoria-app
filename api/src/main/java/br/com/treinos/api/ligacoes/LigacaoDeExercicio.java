package br.com.treinos.api.ligacoes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.TenantId;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

/** Uma ligação por nome num plano do aluno ({@code planoId}) ou num modelo ({@code receitaId}). Nunca é apagada ao desfazer. */
@Entity
@Table(name = "ligacao_de_exercicio")
public class LigacaoDeExercicio {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "aluno_id", updatable = false)
    private UUID alunoId;

    @Column(name = "plano_id", updatable = false)
    private UUID planoId;

    @Column(name = "receita_id", updatable = false)
    private UUID receitaId;

    @Column(nullable = false, updatable = false, length = 160)
    private String nome;

    @Column(name = "nome_chave", nullable = false, updatable = false, length = 160)
    private String nomeChave;

    @Column(nullable = false, updatable = false)
    private boolean cardio;

    @Column(name = "exercicio_id", nullable = false, updatable = false)
    private UUID exercicioId;

    @Column(name = "criada_por", nullable = false, updatable = false)
    private UUID criadaPor;

    @Column(name = "criada_em", nullable = false, updatable = false)
    private Instant criadaEm;

    /** Só no modelo: os uids dos itens que esta ligação marcou. */
    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(columnDefinition = "uuid[]")
    private List<UUID> itens;

    @Column(name = "desfeita_por")
    private UUID desfeitaPor;

    @Column(name = "desfeita_em")
    private Instant desfeitaEm;

    protected LigacaoDeExercicio() {
    }

    private LigacaoDeExercicio(UUID alunoId, UUID planoId, UUID receitaId, String nome, String nomeChave, boolean cardio,
                               UUID exercicioId, UUID criadaPor, Instant criadaEm) {
        this.alunoId = alunoId;
        this.planoId = planoId;
        this.receitaId = receitaId;
        this.nome = nome;
        this.nomeChave = nomeChave;
        this.cardio = cardio;
        this.exercicioId = exercicioId;
        this.criadaPor = criadaPor;
        this.criadaEm = criadaEm;
    }

    static LigacaoDeExercicio noPlano(UUID alunoId, UUID planoId, String nome, String nomeChave, boolean cardio,
                                      UUID exercicioId, UUID quem, Instant quando) {
        return new LigacaoDeExercicio(alunoId, planoId, null, nome, nomeChave, cardio, exercicioId, quem, quando);
    }

    static LigacaoDeExercicio noModelo(UUID receitaId, String nome, String nomeChave, boolean cardio, UUID exercicioId,
                                       UUID quem, Instant quando) {
        return new LigacaoDeExercicio(null, null, receitaId, nome, nomeChave, cardio, exercicioId, quem, quando);
    }

    /** A cópia de um plano nasce ligada, com registro próprio; quem e quando seguem os da original (o dia vale para os pontos). */
    LigacaoDeExercicio para(UUID outroAlunoId, UUID outroPlanoId) {
        return noPlano(outroAlunoId, outroPlanoId, nome, nomeChave, cardio, exercicioId, criadaPor, criadaEm);
    }

    void marcar(Collection<UUID> uids) {
        List<UUID> todos = new ArrayList<>(getItens());
        todos.addAll(uids);
        this.itens = todos;
    }

    List<UUID> getItens() {
        return itens == null ? List.of() : itens;
    }

    void desfazer(UUID quem, Instant quando) {
        this.desfeitaPor = quem;
        this.desfeitaEm = quando;
    }

    public RegrasDeLigacao.Ligacao regra() {
        return new RegrasDeLigacao.Ligacao(id, nomeChave, cardio, exercicioId, desfeitaEm == null);
    }

    public UUID getId() {
        return id;
    }

    public UUID getAlunoId() {
        return alunoId;
    }

    public UUID getPlanoId() {
        return planoId;
    }

    public UUID getReceitaId() {
        return receitaId;
    }

    public String getNome() {
        return nome;
    }

    public String getNomeChave() {
        return nomeChave;
    }

    public boolean isCardio() {
        return cardio;
    }

    public UUID getExercicioId() {
        return exercicioId;
    }

    public Instant getCriadaEm() {
        return criadaEm;
    }

    public Instant getDesfeitaEm() {
        return desfeitaEm;
    }
}
