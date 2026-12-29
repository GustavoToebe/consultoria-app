package br.com.treinos.api.vitrine;

import br.com.treinos.api.web.Buscas;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.TenantId;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.UUID;

/**
 * Página pública da loja da consultoria (V077, {@code vitrine_configuracao}): o código do link e se a página está ligada. O código
 * nunca vai a log, auditoria nem {@code toString}. A mesma linha guarda a página da consultoria (V631), com a sua própria chave
 * de publicação: ligar a loja não publica a consultoria. O código é um só (trocar o link troca os dois).
 */
@Entity
@Table(name = "vitrine_configuracao")
public class VitrinePagina {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "codigo_publico", nullable = false)
    private String codigoPublico;

    @Column(name = "pagina_ligada", nullable = false)
    private boolean paginaLigada;

    @Column(name = "no_marketplace", nullable = false)
    private boolean noMarketplace;

    @Column(name = "consultoria_publicada", nullable = false)
    private boolean consultoriaPublicada;

    private String apresentacao;
    private String especialidades;

    @Column(name = "especialidades_busca")
    private String especialidadesBusca;

    @Column(name = "atende_online", nullable = false)
    private boolean atendeOnline;

    @Column(name = "atende_presencial", nullable = false)
    private boolean atendePresencial;

    private String cidade;

    @Column(name = "cidade_busca")
    private String cidadeBusca;

    private String uf;

    @Column(name = "atende_desde")
    private Integer atendeDesde;

    @Column(name = "mostrar_alunos", nullable = false)
    private boolean mostrarAlunos;

    @Column(name = "mostrar_preco", nullable = false)
    private boolean mostrarPreco;

    /** Lista de códigos de seção em JSON; nula = a ordem padrão. Quem converte é o service. */
    @JdbcTypeCode(SqlTypes.JSON)
    private String secoes;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm = Instant.now();

    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm = criadoEm;

    @Version
    private Long versao;

    protected VitrinePagina() {
    }

    VitrinePagina(String codigoPublico) {
        this.codigoPublico = codigoPublico;
    }

    public String getCodigoPublico() { return codigoPublico; }
    public boolean isPaginaLigada() { return paginaLigada; }
    public boolean isNoMarketplace() { return noMarketplace; }
    public Long getVersao() { return versao; }

    void ligar(boolean ligada) {
        this.paginaLigada = ligada;
        this.atualizadoEm = Instant.now();
    }

    void entrarNoMarketplace(boolean entra) {
        this.noMarketplace = entra;
        this.atualizadoEm = Instant.now();
    }

    /** O formulário inteiro da página da consultoria, já validado. */
    record Dados(String apresentacao, String especialidades, boolean atendeOnline, boolean atendePresencial, String cidade, String uf,
                 Integer atendeDesde, boolean mostrarAlunos, boolean mostrarPreco, String secoes) {
    }

    void alterarConsultoria(Dados d) {
        this.apresentacao = d.apresentacao();
        this.especialidades = d.especialidades();
        this.especialidadesBusca = d.especialidades() == null ? null : Buscas.semAcento(d.especialidades());
        this.atendeOnline = d.atendeOnline();
        this.atendePresencial = d.atendePresencial();
        this.cidade = d.cidade();
        this.cidadeBusca = d.cidade() == null ? null : Buscas.semAcento(d.cidade());
        this.uf = d.uf();
        this.atendeDesde = d.atendeDesde();
        this.mostrarAlunos = d.mostrarAlunos();
        this.mostrarPreco = d.mostrarPreco();
        this.secoes = d.secoes();
        this.atualizadoEm = Instant.now();
    }

    void publicarConsultoria(boolean publicada) {
        this.consultoriaPublicada = publicada;
        this.atualizadoEm = Instant.now();
    }

    boolean isConsultoriaPublicada() { return consultoriaPublicada; }
    String getApresentacao() { return apresentacao; }
    String getEspecialidades() { return especialidades; }
    boolean isAtendeOnline() { return atendeOnline; }
    boolean isAtendePresencial() { return atendePresencial; }
    String getCidade() { return cidade; }
    String getUf() { return uf; }
    Integer getAtendeDesde() { return atendeDesde; }
    boolean isMostrarAlunos() { return mostrarAlunos; }
    boolean isMostrarPreco() { return mostrarPreco; }
    String getSecoes() { return secoes; }

    void novoCodigo(String codigo) {
        this.codigoPublico = codigo;
        this.atualizadoEm = Instant.now();
    }

    @Override
    public String toString() {
        return "VitrinePagina[" + id + "]";
    }
}
