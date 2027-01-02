package br.com.treinos.api.conversas;

import br.com.treinos.api.conversas.ConversasDtos.Origem;
import br.com.treinos.api.conversas.ConversasDtos.SituacaoDaMensagem;
import br.com.treinos.api.conversas.ConversasDtos.Tipo;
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

/** Uma mensagem. O texto só existe cifrado; {@code atualizadoEm} é o cursor de quem acompanha a conversa aberta. */
@Entity
@Table(name = "whatsapp_mensagem")
public class Mensagem {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "conversa_id", nullable = false, updatable = false)
    private UUID conversaId;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false)
    private Origem origem;
    @Column(nullable = false)
    private boolean importada;
    @Column(name = "autor_id", updatable = false)
    private UUID autorId;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Tipo tipo;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private SituacaoDaMensagem situacao;
    private String motivo;
    @Column(name = "texto_cifrado")
    private String textoCifrado;
    @Column(name = "id_meta")
    private String idMeta;
    @Column(name = "id_aparelho", updatable = false)
    private UUID idAparelho;
    @Column(name = "responde_a_id_meta", updatable = false)
    private String respondeAIdMeta;
    @Column(name = "enviada_em", nullable = false, updatable = false)
    private Instant enviadaEm;
    @Column(name = "editada_em")
    private Instant editadaEm;
    @Column(name = "apagada_em")
    private Instant apagadaEm;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;
    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm;

    protected Mensagem() {
    }

    private static Mensagem nova(UUID conversaId, Origem origem, Tipo tipo, String textoCifrado, String respondeA, Instant enviadaEm) {
        Mensagem m = new Mensagem();
        m.conversaId = conversaId;
        m.origem = origem;
        m.tipo = tipo;
        m.textoCifrado = textoCifrado;
        m.respondeAIdMeta = respondeA;
        m.enviadaEm = enviadaEm;
        m.criadoEm = Conversa.agora();
        m.atualizadoEm = m.criadoEm;
        return m;
    }

    /** O que chegou pelo webhook: do contato, ou do próprio número pelo celular. */
    static Mensagem daMeta(UUID conversaId, boolean peloCelular, Tipo tipo, String textoCifrado, String idMeta, String respondeA,
                           Instant enviadaEm) {
        Mensagem m = nova(conversaId, peloCelular ? Origem.CELULAR : Origem.CONTATO, tipo, textoCifrado, respondeA, enviadaEm);
        m.situacao = peloCelular ? SituacaoDaMensagem.ENVIADA : SituacaoDaMensagem.RECEBIDA;
        m.idMeta = idMeta;
        return m;
    }

    /** Das conversas antigas: {@code situacao} vem do que a Meta diz do envio (recebida, se veio do contato). */
    static Mensagem importada(UUID conversaId, boolean peloCelular, Tipo tipo, String textoCifrado, String idMeta, String respondeA,
                              Instant enviadaEm, SituacaoDaMensagem situacao, String motivo) {
        Mensagem m = daMeta(conversaId, peloCelular, tipo, textoCifrado, idMeta, respondeA, enviadaEm);
        m.importada = true;
        m.situacao = situacao;
        m.motivo = motivo;
        return m;
    }

    /** O histórico manda a mídia em dois tempos: primeiro o lugar dela, depois (só a recente) o que ela é. */
    void descobrir(Tipo descoberto, String textoCifradoNovo) {
        tipo = descoberto;
        textoCifrado = textoCifradoNovo;
        atualizadoEm = Conversa.agora();
    }

    void chegouAoVivo() {
        importada = false;
        atualizadoEm = Conversa.agora();
    }

    static Mensagem doApp(UUID conversaId, UUID autorId, UUID idAparelho, Tipo tipo, String textoCifrado, String respondeA) {
        Mensagem m = nova(conversaId, Origem.APP, tipo, textoCifrado, respondeA, Conversa.agora());
        m.situacao = SituacaoDaMensagem.ENVIANDO;
        m.autorId = autorId;
        m.idAparelho = idAparelho;
        return m;
    }

    void editar(String novoTextoCifrado, Instant quando) {
        if (apagadaEm == null && (editadaEm == null || !quando.isBefore(editadaEm))) {
            textoCifrado = novoTextoCifrado;
            editadaEm = quando;
            atualizadoEm = Conversa.agora();
        }
    }

    /** Apagada para todos: o texto sai do banco. */
    void apagar(Instant quando) {
        textoCifrado = null;
        apagadaEm = quando;
        atualizadoEm = Conversa.agora();
    }

    /** O status da Meta só anda para a frente (chega repetido e fora de ordem). */
    void avancar(SituacaoDaMensagem nova) {
        if (origem != Origem.CONTATO && ordem(nova) > ordem(situacao)) {
            mudar(nova, null);
        }
    }

    void falhouNaMeta(String codigo) {
        if (origem != Origem.CONTATO && ordem(situacao) <= ordem(SituacaoDaMensagem.ENVIADA)) {
            mudar(SituacaoDaMensagem.NAO_ENVIADA, codigo);
        }
    }

    /** "Tentar de novo": o id do envio anterior sai, para um status atrasado dele não valer para este. */
    void reenviar() {
        idMeta = null;
        mudar(SituacaoDaMensagem.ENVIANDO, null);
    }

    void aceita(String idNaMeta) {
        idMeta = idNaMeta;
        mudar(SituacaoDaMensagem.ENVIADA, null);
    }

    void mudar(SituacaoDaMensagem nova, String porque) {
        situacao = nova;
        motivo = porque == null || porque.length() <= 40 ? porque : porque.substring(0, 40);
        atualizadoEm = Conversa.agora();
    }

    private static int ordem(SituacaoDaMensagem s) {
        return switch (s) {
            case RECEBIDA, ENVIANDO, CONFERIR -> 0;
            case ENVIADA -> 1;
            case ENTREGUE -> 2;
            case LIDA -> 3;
            case NAO_ENVIADA -> 4; // final: só o reenvio a tira daqui
        };
    }

    UUID getId() { return id; }
    UUID getConsultoriaId() { return consultoriaId; }
    UUID getConversaId() { return conversaId; }
    Origem getOrigem() { return origem; }
    boolean isImportada() { return importada; }
    UUID getAutorId() { return autorId; }
    Tipo getTipo() { return tipo; }
    SituacaoDaMensagem getSituacao() { return situacao; }
    String getMotivo() { return motivo; }
    String getTextoCifrado() { return textoCifrado; }
    String getIdMeta() { return idMeta; }
    UUID getIdAparelho() { return idAparelho; }
    String getRespondeAIdMeta() { return respondeAIdMeta; }
    Instant getEnviadaEm() { return enviadaEm; }
    Instant getEditadaEm() { return editadaEm; }
    Instant getApagadaEm() { return apagadaEm; }
    Instant getAtualizadoEm() { return atualizadoEm; }

    @Override
    public String toString() {
        return "Mensagem[" + id + "]";
    }
}
