package br.com.treinos.api.agenda;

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
import java.util.UUID;

/**
 * Uma reserva feita pelo link público (V351). {@code PENDENTE} é a retenção temporária do horário enquanto o código do
 * e-mail não chega; confirmada, vira um evento na agenda do membro, que passa a valer como o horário dela (o treinador pode
 * movê-lo; apagá-lo cancela a reserva). Nome, WhatsApp e e-mail nunca vão a log nem à auditoria. Toda escrita acontece com a
 * consultoria travada.
 */
@Entity
@Table(name = "reserva")
public class Reserva {

    enum Situacao { PENDENTE, CONFIRMADA, CANCELADA }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "link_id", nullable = false, updatable = false)
    private UUID linkId;

    @Column(name = "membro_id", nullable = false, updatable = false)
    private UUID membroId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Situacao situacao = Situacao.PENDENTE;

    @Column(nullable = false)
    private Instant inicio;

    @Column(nullable = false)
    private Instant fim;

    @Column(nullable = false, updatable = false)
    private String nome;

    @Column(nullable = false, updatable = false)
    private String whatsapp;

    @Column(nullable = false, updatable = false)
    private String email;

    @Column(name = "codigo_hash")
    private String codigoHash;

    @Column(nullable = false)
    private short tentativas;

    @Column(name = "expira_em")
    private Instant expiraEm;

    @Column(name = "token_hash")
    private String tokenHash;

    @Column(nullable = false)
    private short alteracoes;

    @Column(name = "evento_id")
    private UUID eventoId;

    @Column(name = "inscricao_id")
    private UUID inscricaoId;

    @Column(name = "origem_hash", nullable = false, updatable = false)
    private String origemHash;

    @Column(name = "ciencia_texto", nullable = false, updatable = false)
    private String cienciaTexto;

    @Column(name = "criada_em", nullable = false, updatable = false)
    private Instant criadaEm = Instant.now();

    protected Reserva() {
    }

    Reserva(ReservaLink link, Instant inicio, String nome, String whatsapp, String email, Instant expiraEm,
            String origemHash, String cienciaTexto) {
        this.origemHash = origemHash;
        this.cienciaTexto = cienciaTexto;
        this.linkId = link.getId();
        this.membroId = link.getMembroId();
        this.inicio = inicio;
        this.fim = Compromisso.fimDe(inicio, link.getDuracaoMinutos());
        this.nome = nome;
        this.whatsapp = whatsapp;
        this.email = email;
        this.expiraEm = expiraEm;
    }

    public UUID getId() { return id; }
    UUID getLinkId() { return linkId; }
    UUID getMembroId() { return membroId; }
    Situacao getSituacao() { return situacao; }
    Instant getInicio() { return inicio; }
    Instant getFim() { return fim; }
    String getNome() { return nome; }
    String getWhatsapp() { return whatsapp; }
    String getEmail() { return email; }
    String getCodigoHash() { return codigoHash; }
    Instant getExpiraEm() { return expiraEm; }
    int getAlteracoes() { return alteracoes; }
    UUID getEventoId() { return eventoId; }
    UUID getInscricaoId() { return inscricaoId; }
    String getOrigemHash() { return origemHash; }
    String getCienciaTexto() { return cienciaTexto; }
    Instant getCriadaEm() { return criadaEm; }

    void definirCodigo(String hash) {
        this.codigoHash = hash;
    }

    /** Conta um código errado e devolve o total. */
    int errar() {
        return ++tentativas;
    }

    void confirmar(UUID eventoId, UUID inscricaoId, String tokenHash) {
        this.situacao = Situacao.CONFIRMADA;
        this.eventoId = eventoId;
        this.inscricaoId = inscricaoId;
        this.tokenHash = tokenHash;
        this.codigoHash = null;
        this.expiraEm = null;
    }

    void remarcar(Instant inicio, Instant fim) {
        this.inicio = inicio;
        this.fim = fim;
        this.alteracoes++;
    }

    void cancelar() {
        this.situacao = Situacao.CANCELADA;
        this.eventoId = null;
    }
}
