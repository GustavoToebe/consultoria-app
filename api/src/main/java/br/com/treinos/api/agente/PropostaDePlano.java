package br.com.treinos.api.agente;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.TenantId;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.UUID;

/**
 * Prévia de alteração no rascunho de UM plano, à espera da pessoa. Imutável no conteúdo: só a situação muda, uma vez. O plano novo
 * ({@code novo}) é a exceção: os itens não encontrados mudam pela escolha da pessoa e {@code planoId}, provisório, vira o do
 * rascunho criado ao aplicar. O conteúdo, as diferenças e a explicação podem ter dieta: nunca vão a log nem à auditoria.
 */
@Entity
@Table(name = "agente_proposta_de_plano")
public class PropostaDePlano {

    public enum Situacao { ABERTA, APLICADA, RECUSADA }

    /** O que a pessoa fez com a prévia; só o nome do resultado, para medir. Nulo = ainda não decidida. */
    public enum Resultado { COMO_VEIO, EDITADA, RECUSADA, VENCIDA }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "conversa_id", nullable = false, updatable = false)
    private UUID conversaId;
    @Column(name = "mensagem_id", nullable = false, updatable = false)
    private UUID mensagemId;
    @Column(name = "usuario_id", nullable = false, updatable = false)
    private UUID usuarioId;
    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;
    @Column(nullable = false, updatable = false, length = 6)
    private String tipo;
    @Column(name = "plano_id", nullable = false)
    private UUID planoId;
    @Column(name = "versao_base", nullable = false, updatable = false)
    private long versaoBase;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "conteudo_depois", nullable = false, columnDefinition = "jsonb")
    private String conteudoDepois;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, updatable = false, columnDefinition = "jsonb")
    private String diferencas;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 8)
    private Situacao situacao = Situacao.ABERTA;
    @Column(name = "expira_em", nullable = false)
    private Instant expiraEm;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;
    @Column(name = "decidida_em")
    private Instant decididaEm;
    @Column(nullable = false, updatable = false)
    private boolean novo;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private String explicacao;
    @Enumerated(EnumType.STRING)
    @Column(length = 10)
    private Resultado resultado;

    protected PropostaDePlano() {
    }

    PropostaDePlano(UUID conversaId, UUID mensagemId, UUID usuarioId, UUID alunoId, String tipo, UUID planoId, long versaoBase,
                    String conteudoDepois, String diferencas, Instant agora, Instant expiraEm) {
        this.conversaId = conversaId;
        this.mensagemId = mensagemId;
        this.usuarioId = usuarioId;
        this.alunoId = alunoId;
        this.tipo = tipo;
        this.planoId = planoId;
        this.versaoBase = versaoBase;
        this.conteudoDepois = conteudoDepois;
        this.diferencas = diferencas;
        this.criadoEm = agora;
        this.expiraEm = expiraEm;
    }

    /** Plano que ainda não existe: sem versão base e com um identificador provisório no lugar do plano. */
    static PropostaDePlano planoNovo(UUID conversaId, UUID mensagemId, UUID usuarioId, UUID alunoId, String tipo, String conteudo,
                                     String diferencas, String explicacao, Instant agora, Instant expiraEm) {
        PropostaDePlano p = new PropostaDePlano(conversaId, mensagemId, usuarioId, alunoId, tipo, UUID.randomUUID(), 0, conteudo,
                diferencas, agora, expiraEm);
        p.novo = true;
        p.explicacao = explicacao;
        return p;
    }

    void escolher(String conteudo, String explicacao, Instant expiraEm) {
        this.conteudoDepois = conteudo;
        this.explicacao = explicacao;
        this.expiraEm = expiraEm;
        this.resultado = Resultado.EDITADA;
    }

    void criouPlano(UUID planoId) {
        this.planoId = planoId;
    }

    void decidir(Situacao situacao, Instant agora) {
        this.situacao = situacao;
        this.decididaEm = agora;
        if (situacao == Situacao.RECUSADA) resultado = Resultado.RECUSADA;
        else if (situacao == Situacao.APLICADA && resultado == null) resultado = Resultado.COMO_VEIO;
    }

    /** Mexeram no que foi aplicado. */
    void editada() {
        this.resultado = Resultado.EDITADA;
    }

    /** Aplicada e desfeita em seguida: a pessoa não quis. */
    void desfeita() {
        this.resultado = Resultado.RECUSADA;
    }

    /** O prazo acabou sem decisão. */
    void venceu() {
        this.resultado = Resultado.VENCIDA;
    }

    public Resultado getResultado() {
        return resultado;
    }

    Instant getDecididaEm() {
        return decididaEm;
    }

    public UUID getId() {
        return id;
    }

    public UUID getConversaId() {
        return conversaId;
    }

    public UUID getMensagemId() {
        return mensagemId;
    }

    public UUID getAlunoId() {
        return alunoId;
    }

    public String getTipo() {
        return tipo;
    }

    public UUID getPlanoId() {
        return planoId;
    }

    public long getVersaoBase() {
        return versaoBase;
    }

    public String getConteudoDepois() {
        return conteudoDepois;
    }

    public String getDiferencas() {
        return diferencas;
    }

    public Situacao getSituacao() {
        return situacao;
    }

    public Instant getExpiraEm() {
        return expiraEm;
    }

    public boolean isNovo() {
        return novo;
    }

    public String getExplicacao() {
        return explicacao;
    }
}
