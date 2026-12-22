package br.com.treinos.api.agente;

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
import java.util.UUID;

/** Mensagem da conversa. O texto pode citar aluno e plano: nunca vai a log nem a auditoria. */
@Entity
@Table(name = "agente_mensagem")
public class AgenteMensagem {

    public static final String USUARIO = "USUARIO";
    public static final String ASSISTENTE = "ASSISTENTE";
    public static final int TEXTO_MAXIMO = 8000;

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "conversa_id", nullable = false, updatable = false)
    private UUID conversaId;
    @Column(name = "aluno_id", updatable = false)
    private UUID alunoId;
    @Column(nullable = false, updatable = false, length = 10)
    private String papel;
    @Column(nullable = false)
    private String texto;
    @Column(name = "creditos_consumidos", nullable = false)
    private int creditosConsumidos;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;
    /** Cartões "Publicar" desta resposta (lista de {@code ContextoDoAgente.Publicacao}). */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private String publicacoes;
    /** Ids dos alunos que as ferramentas tocaram: a anonimização deles apaga a conversa. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "alunos_citados", columnDefinition = "jsonb")
    private String alunosCitados;

    protected AgenteMensagem() {
    }

    AgenteMensagem(UUID conversaId, UUID alunoId, String papel, String texto, Instant agora) {
        this.conversaId = conversaId;
        this.alunoId = alunoId;
        this.papel = papel;
        this.texto = limitar(texto);
        this.criadoEm = agora;
    }

    private static String limitar(String t) {
        String s = t == null ? "" : t;
        return s.length() <= TEXTO_MAXIMO ? s : s.substring(0, TEXTO_MAXIMO);
    }

    void concluir(String texto, int creditos, String publicacoes, String alunosCitados) {
        this.texto = limitar(texto);
        this.creditosConsumidos = creditos;
        this.publicacoes = publicacoes;
        this.alunosCitados = alunosCitados;
    }

    public String getPublicacoes() {
        return publicacoes;
    }

    public UUID getId() {
        return id;
    }

    public UUID getConversaId() {
        return conversaId;
    }

    public String getPapel() {
        return papel;
    }

    public String getTexto() {
        return texto;
    }

    public int getCreditosConsumidos() {
        return creditosConsumidos;
    }

    public Instant getCriadoEm() {
        return criadoEm;
    }
}
