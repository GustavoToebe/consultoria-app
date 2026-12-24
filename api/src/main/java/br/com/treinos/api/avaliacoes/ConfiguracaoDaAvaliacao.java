package br.com.treinos.api.avaliacoes;

import br.com.treinos.api.fotos.VistaDaFoto;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.TenantId;

import java.util.List;
import java.util.UUID;

/** Os blocos do formulário de avaliação da consultoria (uma linha por consultoria; sem linha = os padrões). */
@Entity
@Table(name = "avaliacao_configuracao")
public class ConfiguracaoDaAvaliacao {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    /** Chaves separadas por vírgula, na ordem do catálogo. */
    @Column(nullable = false)
    private String medidas;
    @Column(nullable = false)
    private String vistas;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 3)
    private Unidade unidade;
    @Column(name = "video_url")
    private String videoUrl;
    private String instrucoes;
    @Version
    private Long versao;

    protected ConfiguracaoDaAvaliacao() {
    }

    static ConfiguracaoDaAvaliacao nova() {
        return new ConfiguracaoDaAvaliacao();
    }

    void alterar(Blocos.Validos b) {
        this.medidas = Blocos.juntar(b.medidas());
        this.vistas = Blocos.juntar(b.vistas().stream().map(Enum::name).toList());
        this.unidade = b.unidade();
        this.videoUrl = b.videoUrl();
        this.instrucoes = b.instrucoes();
    }

    public List<String> medidas() { return Blocos.separar(medidas); }
    public List<VistaDaFoto> vistas() { return Blocos.separar(vistas).stream().map(VistaDaFoto::valueOf).toList(); }
    public UUID getId() { return id; }
    public Unidade getUnidade() { return unidade; }
    public String getVideoUrl() { return videoUrl; }
    public String getInstrucoes() { return instrucoes; }
    public Long getVersao() { return versao; }
}
