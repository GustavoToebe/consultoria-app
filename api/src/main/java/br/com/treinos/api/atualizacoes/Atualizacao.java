package br.com.treinos.api.atualizacoes;
import jakarta.persistence.*;
import org.hibernate.annotations.TenantId;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** Respostas sensíveis: nunca incluir conteúdo em logs, exceções ou toString. */
@Entity @Table(name = "atualizacao")
public class Atualizacao {
    @Id @GeneratedValue(strategy = GenerationType.UUID) private UUID id;
    @TenantId @Column(name = "consultoria_id", nullable = false, updatable = false) private UUID consultoriaId;
    @Column(name = "aluno_id", nullable = false, updatable = false) private UUID alunoId;
    @Column(name = "pasta_id", nullable = false, updatable = false) private UUID pastaId;
    /** O item da pasta de que esta linha é uma ocorrência (V152); a FK composta garante que é da mesma pasta. */
    @Column(name = "item_id", nullable = false, updatable = false) private UUID itemId;
    /** 0 em FIM e DATA e o k da recorrente (1..n); o ciclo novo sobre um já respondido ganha o próximo número livre do item. */
    @Column(nullable = false, updatable = false) private int sequencia;
    @Column(name = "data_atualizacao", nullable = false) private LocalDate dataAtualizacao;
    /** Versão publicada do questionário respondida; nula enquanto ABERTA (a versão vigente é resolvida na hora). */
    @Column(name = "questionario_versao_id") private UUID questionarioVersaoId;
    @Column(nullable = false) private String estado;
    @JdbcTypeCode(SqlTypes.JSON) @Column(columnDefinition = "jsonb", nullable = false) private String respostas;
    @Column(name = "enviada_em") private Instant enviadaEm;
    @Column(name = "atraso_ate") private LocalDate atrasoAte;
    @Column(name = "atraso_motivo") private String atrasoMotivo;
    @Column(name = "atraso_avisado_em") private Instant atrasoAvisadoEm;
     private String feedback;
    @Column(name = "feedback_em") private Instant feedbackEm;
    @Column(name = "feedback_editado_em") private Instant feedbackEditadoEm;
    @Column(name = "feedback_por") private UUID feedbackPor;
    @Column(name = "feedback_visto_em") private Instant feedbackVistoEm;
    @Version private Long versao;
    protected Atualizacao() { }
    /** A ocorrência nasce ABERTA pelo {@code AtualizacoesDaPasta.sincronizar}. */
    public Atualizacao(UUID alunoId, UUID pastaId, UUID itemId, int sequencia, LocalDate data) {
        this.alunoId = alunoId; this.pastaId = pastaId; this.itemId = itemId; this.sequencia = sequencia; this.dataAtualizacao = data;
        this.estado = "ABERTA"; this.respostas = "{}";
    }
    /** Só a ABERTA acompanha o período da pasta (quem chama confere o estado). */
    void moverData(LocalDate data) { this.dataAtualizacao = data; }
    /** Enviou, foi revisada ou avisou atraso: é dado do aluno (histórico, exportação, "Desfazer"); a ABERTA vazia não é. */
    public boolean isDadoDoAluno() { return !"ABERTA".equals(estado) || atrasoAvisadoEm != null; }
    public void enviar(String respostas, Instant quando, UUID questionarioVersaoId) {
        // Microssegundos, como o banco guarda: a resposta do envio e a do reenvio dão o mesmo instante.
        this.respostas = respostas; this.enviadaEm = quando.truncatedTo(java.time.temporal.ChronoUnit.MICROS); this.estado = "ENVIADA";
        this.questionarioVersaoId = questionarioVersaoId;
    }
    public void avisarAtraso(LocalDate data, String motivo, Instant quando) { this.atrasoAte = data; this.atrasoMotivo = motivo; this.atrasoAvisadoEm = quando; }
    public void responder(String texto, UUID usuarioId, Instant quando) {
        if (feedbackEm != null) feedbackEditadoEm = quando;
        else feedbackEm = quando;
        feedback = texto; feedbackPor = usuarioId; feedbackVistoEm = null; estado = "REVISADA";
    }
    /** Revisada sem feedback: sai de "Para revisar" e o aluno não recebe texto (quem marcou fica na auditoria). */
    public void marcarRevisada() { estado = "REVISADA"; }
    /** Anonimização do aluno: apaga o que ele respondeu e o que o treinador escreveu; estado e datas ficam para as contagens. */
    public void limparDadosPessoais() { respostas = "{}"; atrasoMotivo = null; feedback = null; }
    public UUID getId() { return id; }
    public UUID getConsultoriaId() { return consultoriaId; }
    public UUID getAlunoId() { return alunoId; }
    public UUID getPastaId() { return pastaId; }
    public UUID getItemId() { return itemId; }
    public int getSequencia() { return sequencia; }
    public LocalDate getDataAtualizacao() { return dataAtualizacao; }
    public UUID getQuestionarioVersaoId() { return questionarioVersaoId; }
    public String getEstado() { return estado; }
    public String getRespostas() { return respostas; }
    public Instant getEnviadaEm() { return enviadaEm; }
    public LocalDate getAtrasoAte() { return atrasoAte; }
    public String getAtrasoMotivo() { return atrasoMotivo; }
    public Instant getAtrasoAvisadoEm() { return atrasoAvisadoEm; }
    public String getFeedback() { return feedback; }
    public Instant getFeedbackEm() { return feedbackEm; }
    public Instant getFeedbackEditadoEm() { return feedbackEditadoEm; }
    public UUID getFeedbackPor() { return feedbackPor; }
    public Instant getFeedbackVistoEm() { return feedbackVistoEm; }
    public Long getVersao() { return versao; }
}
