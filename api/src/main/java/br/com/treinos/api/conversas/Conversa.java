package br.com.treinos.api.conversas;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.TenantId;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

/**
 * A conversa com um contato pelo número conectado. {@code donoId} é quem conectou o número quando ela nasceu: sem aluno nem
 * interessado, só ele a vê. Desativado, ela passa ao Administrador que reconectar o mesmo número (só por
 * {@code ConversaRepository.passarDeDonoDesativado}; a entidade nunca regrava o dono). Nome e telefone são dados pessoais: nunca em
 * log, auditoria, endereço ou erro.
 */
@Entity
@Table(name = "whatsapp_conversa")
public class Conversa {

    /** A janela de resposta livre da Meta, contada da última mensagem recebida. */
    static final Duration JANELA = Duration.ofHours(24);

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "phone_number_id", nullable = false, updatable = false)
    private String phoneNumberId;
    @Column(name = "dono_id", nullable = false, updatable = false)
    private UUID donoId;
    @Column(name = "contato_telefone")
    private String contatoTelefone;
    @Column(name = "contato_usuario_meta")
    private String contatoUsuarioMeta;
    @Column(name = "contato_nome")
    private String contatoNome;
    @Column(name = "aluno_id")
    private UUID alunoId;
    @Column(name = "inscricao_id")
    private UUID inscricaoId;
    @Column(name = "nao_lidas", nullable = false)
    private int naoLidas;
    @Column(name = "ultima_mensagem_em")
    private Instant ultimaMensagemEm;
    @Column(name = "ultima_recebida_em")
    private Instant ultimaRecebidaEm;
    @Column(name = "arquivada_em")
    private Instant arquivadaEm;
    @Version
    private Long versao;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;
    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm;

    protected Conversa() {
    }

    static Conversa nova(String phoneNumberId, UUID donoId, String telefone, String usuarioMeta, Instant quando) {
        Conversa c = new Conversa();
        c.phoneNumberId = phoneNumberId;
        c.donoId = donoId;
        c.contatoTelefone = telefone;
        c.contatoUsuarioMeta = usuarioMeta;
        c.ultimaMensagemEm = quando;
        c.criadoEm = agora();
        c.atualizadoEm = c.criadoEm;
        return c;
    }

    static Instant agora() {
        return Instant.now().truncatedTo(ChronoUnit.MICROS);
    }

    /** O que a Meta omitiu antes (telefone, id de usuário) e o nome do perfil. */
    void identificar(String telefone, String usuarioMeta, String nome) {
        if (contatoTelefone == null) {
            contatoTelefone = telefone;
        }
        if (contatoUsuarioMeta == null) {
            contatoUsuarioMeta = usuarioMeta;
        }
        if (nome != null) {
            contatoNome = nome;
        }
        atualizadoEm = agora();
    }

    /** Mensagem do contato. Reação abre a janela, mas não conta como não lida nem sobe a conversa. */
    void recebeu(Instant quando, boolean reacao) {
        ultimaRecebidaEm = maior(ultimaRecebidaEm, quando);
        if (!reacao) {
            ultimaMensagemEm = maior(ultimaMensagemEm, quando);
            naoLidas++;
            arquivadaEm = null;
        }
        atualizadoEm = agora();
    }

    /** Mensagem que saiu (pelo app ou pelo celular). */
    void enviou(Instant quando) {
        ultimaMensagemEm = maior(ultimaMensagemEm, quando);
        arquivadaEm = null;
        atualizadoEm = agora();
    }

    /** Do histórico: não conta como não lida, não abre a janela de 24 horas nem desarquiva. */
    void importou(Instant quando, boolean reacao) {
        if (!reacao) {
            ultimaMensagemEm = maior(ultimaMensagemEm, quando);
        }
        atualizadoEm = agora();
    }

    /** O nome que está na lista de contatos do celular. */
    void renomear(String nome) {
        if (nome.equals(contatoNome)) {
            return; // o contato volta a ser aplicado: sem mudança não mexe no cursor
        }
        contatoNome = nome;
        atualizadoEm = agora();
    }

    void vincularAluno(UUID aluno) {
        alunoId = aluno;
        inscricaoId = null;
        atualizadoEm = agora();
    }

    void vincularInteressado(UUID inscricao) {
        inscricaoId = inscricao;
        atualizadoEm = agora();
    }

    /** Volta a ser sem cadastro: só o dono vê. */
    void desvincular() {
        alunoId = null;
        inscricaoId = null;
        atualizadoEm = agora();
    }

    void marcarLida(boolean lida) {
        naoLidas = lida ? 0 : Math.max(1, naoLidas);
        atualizadoEm = agora();
    }

    void arquivar(boolean arquivar) {
        arquivadaEm = arquivar ? agora() : null;
        atualizadoEm = agora();
    }

    /** Até quando dá para responder com texto livre; nulo ou no passado = só modelo aprovado. */
    Instant respostaLivreAte() {
        return ultimaRecebidaEm == null ? null : ultimaRecebidaEm.plus(JANELA);
    }

    boolean janelaAberta() {
        return ultimaRecebidaEm != null && Instant.now().isBefore(respostaLivreAte());
    }

    private static Instant maior(Instant a, Instant b) {
        return a == null || b.isAfter(a) ? b : a;
    }

    UUID getId() { return id; }
    UUID getConsultoriaId() { return consultoriaId; }
    String getPhoneNumberId() { return phoneNumberId; }
    UUID getDonoId() { return donoId; }
    String getContatoTelefone() { return contatoTelefone; }
    String getContatoUsuarioMeta() { return contatoUsuarioMeta; }
    String getContatoNome() { return contatoNome; }
    UUID getAlunoId() { return alunoId; }
    UUID getInscricaoId() { return inscricaoId; }
    int getNaoLidas() { return naoLidas; }
    Instant getUltimaMensagemEm() { return ultimaMensagemEm; }
    boolean isArquivada() { return arquivadaEm != null; }

    @Override
    public String toString() {
        return "Conversa[" + id + "]";
    }
}
