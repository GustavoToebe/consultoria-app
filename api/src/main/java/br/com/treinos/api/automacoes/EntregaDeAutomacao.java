package br.com.treinos.api.automacoes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/**
 * Uma ocorrência de uma regra para um aluno (V222). A linha nasce por {@link AutomacoesRepositorio#inserir} (idempotente pela
 * ocorrência). {@code PENDENTE} é o aviso privado do treinador: o aluno não o vê; ele só vê {@code ENVIADA}.
 */
@Entity
@Table(name = "automacao_entrega")
public class EntregaDeAutomacao {

    public enum Situacao { PENDENTE, ENVIADA, MANUAL, DESCARTADA, CANCELADA, IGNORADA }

    /** Por que o aviso {@code CANCELADA} saiu da fila sem ser enviado (V295). */
    public enum Motivo { VOLTOU_A_TREINAR, FORA_DO_PUBLICO, SEM_ACESSO, REGRA_PAUSADA, REGRA_ALTERADA, SUBSTITUIDA }

    @Id
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "regra_id", nullable = false, updatable = false)
    private UUID regraId;
    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;
    @Column(nullable = false, updatable = false)
    private String ocorrencia;
    @Enumerated(EnumType.STRING)
    private Situacao situacao;
    @Enumerated(EnumType.STRING)
    private Motivo motivo;
    private String texto;
    @Column(name = "aguarda_equipe", nullable = false)
    private boolean aguardaEquipe;
    @Column(name = "lida_pelo_aluno_em")
    private Instant lidaPeloAlunoEm;
    @Column(name = "criada_em", nullable = false, updatable = false)
    private Instant criadaEm;
    @Column(name = "enviada_em")
    private Instant enviadaEm;
    @Column(name = "resolvida_por")
    private UUID resolvidaPor;

    protected EntregaDeAutomacao() {
    }

    void enviar(String texto, UUID por) {
        this.texto = texto;
        this.situacao = Situacao.ENVIADA;
        this.enviadaEm = Instant.now();
        this.resolvidaPor = por;
    }

    void encerrar(Situacao situacao, UUID por) {
        this.situacao = situacao;
        this.resolvidaPor = por;
    }

    /** Saiu da fila sem envio e sem ninguém decidir. */
    void cancelar(Motivo motivo) {
        this.situacao = Situacao.CANCELADA;
        this.motivo = motivo;
    }

    /** O aluno respondeu: a equipe precisa ver. */
    void respondeuOAluno() {
        aguardaEquipe = true;
    }

    /** A equipe viu a conversa. */
    void vistaPelaEquipe() {
        aguardaEquipe = false;
    }

    /** A equipe respondeu: volta a ser novidade para o aluno. */
    void respondeuAEquipe() {
        aguardaEquipe = false;
        lidaPeloAlunoEm = null;
    }

    void lidaPeloAluno() {
        if (lidaPeloAlunoEm == null) {
            lidaPeloAlunoEm = Instant.now();
        }
    }

    public UUID getId() { return id; }
    public UUID getConsultoriaId() { return consultoriaId; }
    public UUID getRegraId() { return regraId; }
    public UUID getAlunoId() { return alunoId; }
    public String getOcorrencia() { return ocorrencia; }
    public Situacao getSituacao() { return situacao; }
    public Motivo getMotivo() { return motivo; }
    public String getTexto() { return texto; }
    public boolean isAguardaEquipe() { return aguardaEquipe; }
    public Instant getLidaPeloAlunoEm() { return lidaPeloAlunoEm; }
    public Instant getCriadaEm() { return criadaEm; }
    public Instant getEnviadaEm() { return enviadaEm; }

    @Override
    public String toString() {
        return "EntregaDeAutomacao[id=" + id + "]";
    }
}
