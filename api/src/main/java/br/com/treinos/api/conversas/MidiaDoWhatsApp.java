package br.com.treinos.api.conversas;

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
 * O arquivo de uma mensagem. O {@code id} é o nome do objeto no bucket. {@code proximaEm}: quando o job volta a olhar (próxima
 * tentativa, prazo do envio ou quando pode apagar). Sem {@code mensagemId} a linha só espera o objeto sair. Toda escrita trava a
 * consultoria antes, como o resto das conversas.
 */
@Entity
@Table(name = "whatsapp_midia")
class MidiaDoWhatsApp {

    /** {@code BAIXAR}: falta trazer da Meta; {@code ENVIAR}: falta o app subir e concluir; {@code PRONTA}: está no bucket. */
    enum Situacao { BAIXAR, ENVIAR, PRONTA }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "mensagem_id")
    private UUID mensagemId;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Situacao situacao;
    @Column(name = "tipo_mime", nullable = false, updatable = false)
    private String tipoMime;
    @Column(nullable = false)
    private long bytes;
    @Column(name = "nome_cifrado", updatable = false)
    private String nomeCifrado;
    @Column(name = "id_meta", updatable = false)
    private String idMeta;
    @Column(nullable = false)
    private int tentativas;
    @Column(name = "proxima_em", nullable = false)
    private Instant proximaEm;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    protected MidiaDoWhatsApp() {
    }

    private static MidiaDoWhatsApp nova(UUID mensagemId, Situacao situacao, String tipoMime, String nomeCifrado, Instant proximaEm) {
        MidiaDoWhatsApp m = new MidiaDoWhatsApp();
        m.mensagemId = mensagemId;
        m.situacao = situacao;
        m.tipoMime = tipoMime;
        m.nomeCifrado = nomeCifrado;
        m.criadoEm = Conversa.agora();
        m.proximaEm = proximaEm;
        return m;
    }

    static MidiaDoWhatsApp aBaixar(UUID mensagemId, String idMeta, String tipoMime, String nomeCifrado) {
        MidiaDoWhatsApp m = nova(mensagemId, Situacao.BAIXAR, tipoMime, nomeCifrado, Conversa.agora());
        m.idMeta = idMeta;
        return m;
    }

    static MidiaDoWhatsApp aEnviar(UUID mensagemId, String tipoMime, long bytes, String nomeCifrado, Instant prazo) {
        MidiaDoWhatsApp m = nova(mensagemId, Situacao.ENVIAR, tipoMime, nomeCifrado, prazo);
        m.bytes = bytes;
        return m;
    }

    /** No bucket. O {@code proximaEm} do envio fica: enquanto a URL de envio vale, o objeto provisório ainda pode ser regravado. */
    void pronta(long tamanho) {
        situacao = Situacao.PRONTA;
        bytes = tamanho;
    }

    void adiar(Instant quando) {
        proximaEm = quando;
    }

    void tentar(Instant reserva) {
        tentativas++;
        proximaEm = reserva;
    }

    /** A mensagem foi apagada: o objeto sai na próxima rodada do job. */
    void soltar() {
        mensagemId = null;
    }

    UUID getId() { return id; }
    UUID getConsultoriaId() { return consultoriaId; }
    UUID getMensagemId() { return mensagemId; }
    Situacao getSituacao() { return situacao; }
    String getTipoMime() { return tipoMime; }
    long getBytes() { return bytes; }
    String getNomeCifrado() { return nomeCifrado; }
    String getIdMeta() { return idMeta; }
    int getTentativas() { return tentativas; }
    Instant getProximaEm() { return proximaEm; }
    Instant getCriadoEm() { return criadoEm; }

    @Override
    public String toString() {
        return "MidiaDoWhatsApp[" + id + "]";
    }
}
