package br.com.treinos.api.conversas;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/** Um texto que a equipe escreveu para reusar nas conversas. As variáveis ({@code {primeiro_nome}}) são preenchidas no app. */
@Entity
@Table(name = "whatsapp_resposta_pronta")
public class RespostaPronta {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(nullable = false)
    private String titulo;
    @Column(nullable = false)
    private String texto;
    @Version
    private Long versao;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;
    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm;

    protected RespostaPronta() {
    }

    static RespostaPronta nova(String titulo, String texto) {
        RespostaPronta r = new RespostaPronta();
        r.criadoEm = Conversa.agora();
        r.mudar(titulo, texto);
        return r;
    }

    void mudar(String novoTitulo, String novoTexto) {
        titulo = novoTitulo;
        texto = novoTexto;
        atualizadoEm = Conversa.agora();
    }

    UUID getId() { return id; }
    String getTitulo() { return titulo; }
    String getTexto() { return texto; }
    Long getVersao() { return versao; }
}
