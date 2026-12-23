package br.com.treinos.api.agente;

import br.com.treinos.api.pagamentos.FormaDePagamento;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Uma ação sensível proposta pelo assistente numa mensagem, à espera das duas confirmações de quem pediu. A situação só muda por
 * {@code UPDATE} condicional ({@link AgentePropostaRepository}): dois envios ao mesmo tempo nunca avançam os dois.
 */
@Entity
@Table(name = "agente_proposta")
public class AgenteProposta {

    /** {@code EXPIRADA} nunca é gravada: sai do prazo, na leitura. */
    public enum Situacao { PROPOSTA, CONFIRMADA, LIBERADA, EXECUTANDO, EXECUTADA, FALHOU, RECUSADA, EXPIRADA }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "mensagem_id", nullable = false, updatable = false)
    private UUID mensagemId;
    @Column(name = "usuario_id", nullable = false, updatable = false)
    private UUID usuarioId;
    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false, length = 24)
    private AcaoSensivel acao;
    @Column(name = "alvo_id", nullable = false, updatable = false)
    private UUID alvoId;
    @Column(name = "versao_vista")
    private Long versaoVista;
    @Column(updatable = false)
    private LocalDate data;
    @Enumerated(EnumType.STRING)
    @Column(updatable = false, length = 20)
    private FormaDePagamento forma;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private Situacao situacao;
    @Column(name = "expira_em", nullable = false, updatable = false)
    private Instant expiraEm;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    protected AgenteProposta() {
    }

    AgenteProposta(UUID mensagemId, UUID usuarioId, UUID alunoId, AcaoSensivel acao, UUID alvoId, LocalDate data, FormaDePagamento forma,
                   Instant agora, Instant expiraEm) {
        this.mensagemId = mensagemId;
        this.usuarioId = usuarioId;
        this.alunoId = alunoId;
        this.acao = acao;
        this.alvoId = alvoId;
        this.data = data;
        this.forma = forma;
        this.situacao = Situacao.PROPOSTA;
        this.criadoEm = agora;
        this.expiraEm = expiraEm;
    }

    /** A situação de agora: a que ainda esperava alguém e passou do prazo é {@code EXPIRADA}. */
    Situacao situacaoEm(Instant agora) {
        boolean aberta = situacao == Situacao.PROPOSTA || situacao == Situacao.CONFIRMADA || situacao == Situacao.LIBERADA;
        return aberta && !expiraEm.isAfter(agora) ? Situacao.EXPIRADA : situacao;
    }

    public UUID getId() {
        return id;
    }

    public UUID getMensagemId() {
        return mensagemId;
    }

    public UUID getUsuarioId() {
        return usuarioId;
    }

    public UUID getAlunoId() {
        return alunoId;
    }

    public AcaoSensivel getAcao() {
        return acao;
    }

    public UUID getAlvoId() {
        return alvoId;
    }

    public Long getVersaoVista() {
        return versaoVista;
    }

    public LocalDate getData() {
        return data;
    }

    public FormaDePagamento getForma() {
        return forma;
    }

    public Instant getExpiraEm() {
        return expiraEm;
    }
}
