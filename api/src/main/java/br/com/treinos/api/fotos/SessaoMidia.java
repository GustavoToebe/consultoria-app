package br.com.treinos.api.fotos;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/**
 * Foto ou vídeo que o aluno anexa a um treino concluído (V199, D6; dado sensível, LGPD). O id nasce no aparelho (reenviar não
 * duplica). O arquivo fica no bucket das fotos em {@code consultorias/<consultoriaId>/treino/<id>.jpg|.mp4}; aqui só metadados.
 * Foto nasce {@code PENDENTE} e vira {@code OK} quando o objeto foi gravado; vídeo nasce {@code PENDENTE} com a URL assinada e vira
 * {@code OK} quando o servidor confere o objeto. Apagada pelo aluno ganha {@code apagadaEm} (V611): a linha fica só para o mesmo id não
 * voltar a gravar; não é mídia (fora das listas, dos links e dos limites do treino; no limite do dia conta) e sai com a sessão ou com o
 * aluno.
 * Nunca em log, auditoria, erro nem {@code toString}.
 */
@Entity
@Table(name = "sessao_midia")
public class SessaoMidia {

    public static final String FOTO = "FOTO";
    public static final String VIDEO = "VIDEO";
    public static final String PENDENTE = "PENDENTE";
    public static final String OK = "OK";

    @Id
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;
    @Column(name = "sessao_concluida_id", nullable = false, updatable = false)
    private UUID sessaoConcluidaId;
    @Column(nullable = false, updatable = false)
    private String tipo;
    @Column(nullable = false, updatable = false)
    private short ordem;
    @Column(nullable = false)
    private int tamanho;
    @Column(name = "content_type", nullable = false)
    private String contentType;
    @Column(name = "duracao_segundos")
    private Short duracaoSegundos;
    @Column(nullable = false)
    private String situacao;
    @Column(name = "objeto_chave", nullable = false, updatable = false)
    private String objetoChave;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;
    @Column(name = "apagada_em")
    private Instant apagadaEm;

    protected SessaoMidia() {
    }

    SessaoMidia(UUID id, UUID alunoId, UUID sessaoConcluidaId, String tipo, short ordem, int tamanho, String contentType,
                Short duracaoSegundos, String objetoChave, Instant criadoEm) {
        this.id = id;
        this.alunoId = alunoId;
        this.sessaoConcluidaId = sessaoConcluidaId;
        this.tipo = tipo;
        this.ordem = ordem;
        this.tamanho = tamanho;
        this.contentType = contentType;
        this.duracaoSegundos = duracaoSegundos;
        this.situacao = PENDENTE;
        this.objetoChave = objetoChave;
        this.criadoEm = criadoEm;
    }

    void ficarOk() {
        this.situacao = OK;
    }

    void apagar() {
        this.apagadaEm = Instant.now();
    }

    /** Novo pedido de URL para o mesmo vídeo ainda pendente: vale o que o cliente declarou agora. */
    void redeclarar(int tamanho, String contentType, short duracaoSegundos) {
        this.tamanho = tamanho;
        this.contentType = contentType;
        this.duracaoSegundos = duracaoSegundos;
    }

    void atualizarTamanho(int tamanho) {
        this.tamanho = tamanho;
    }

    boolean ehDaSessao(UUID alunoId, UUID sessaoConcluidaId) {
        return this.alunoId.equals(alunoId) && this.sessaoConcluidaId.equals(sessaoConcluidaId);
    }

    /** Pronta e não apagada: o que se lista, abre e baixa. */
    boolean estaOk() {
        return OK.equals(situacao) && !foiApagada();
    }

    /** O objeto ainda pode chegar: vídeo (URL de envio) ou foto sem a gravação confirmada. */
    boolean podeReceberBytes() {
        return VIDEO.equals(tipo) || !OK.equals(situacao);
    }

    boolean foiApagada() {
        return apagadaEm != null;
    }

    public UUID getId() { return id; }
    public UUID getConsultoriaId() { return consultoriaId; }
    public UUID getAlunoId() { return alunoId; }
    public UUID getSessaoConcluidaId() { return sessaoConcluidaId; }
    public String getTipo() { return tipo; }
    public short getOrdem() { return ordem; }
    public int getTamanho() { return tamanho; }
    public String getContentType() { return contentType; }
    public Short getDuracaoSegundos() { return duracaoSegundos; }
    public String getSituacao() { return situacao; }
    public String getObjetoChave() { return objetoChave; }
    public Instant getCriadoEm() { return criadoEm; }

    @Override
    public String toString() {
        return "SessaoMidia[" + id + "]";
    }
}
