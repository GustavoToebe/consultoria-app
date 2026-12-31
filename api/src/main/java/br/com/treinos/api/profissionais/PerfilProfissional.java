package br.com.treinos.api.profissionais;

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
import java.time.LocalDate;
import java.util.Objects;
import java.util.UUID;

/**
 * Perfil profissional público de um membro da equipe (V290). É dado que a própria pessoa decidiu publicar; mesmo assim nunca vai a
 * log, auditoria nem {@code toString}.
 */
@Entity
@Table(name = "perfil_profissional")
public class PerfilProfissional {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "usuario_id", nullable = false, updatable = false)
    private UUID usuarioId;

    @Column(name = "codigo_publico", nullable = false, updatable = false)
    private String codigoPublico;

    @Column(nullable = false)
    private boolean publicado;

    @Column(name = "nome_publico", nullable = false)
    private String nomePublico;

    private String apresentacao;
    private String formacao;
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

    @Column(name = "preco_mensal_centavos")
    private Long precoMensalCentavos;

    @Column(name = "mostrar_planos", nullable = false)
    private boolean mostrarPlanos;

    @Column(name = "avaliacao_inicial")
    private String avaliacaoInicial;

    private String whatsapp;

    @Column(name = "registro_profissional")
    private String registroProfissional;

    @Column(name = "registro_verificado_em")
    private LocalDate verificadoEm;

    @Column(name = "registro_verificado_ate")
    private LocalDate verificadoAte;

    @Column(name = "registro_verificado_fonte")
    private String verificadoFonte;

    @Column(name = "registro_verificado_por")
    private UUID verificadoPor;

    /** Lista de {@code {icone, texto}} em JSON (V393); nula sem nenhuma linha. Quem converte é o service. */
    @JdbcTypeCode(SqlTypes.JSON)
    private String oferta;

    @Column(name = "plano_destacado_id")
    private UUID planoDestacadoId;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm = Instant.now();

    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm = criadoEm;

    @Version
    private Long versao;

    /** O que o formulário grava, já validado e normalizado. */
    record Dados(String nomePublico, String apresentacao, String formacao, String especialidades, boolean atendeOnline,
                 boolean atendePresencial, String cidade, String uf, Long precoMensalCentavos, boolean mostrarPlanos,
                 String avaliacaoInicial, String whatsapp, String registroProfissional, String oferta, UUID planoDestacadoId) {
    }

    protected PerfilProfissional() {
    }

    PerfilProfissional(UUID usuarioId, String codigoPublico) {
        this.usuarioId = usuarioId;
        this.codigoPublico = codigoPublico;
    }

    /** O estado inteiro do formulário. Trocar o nome ou o registro derruba a verificação: ela vale para os dois juntos. */
    void alterar(Dados d) {
        if (!Objects.equals(nomePublico, d.nomePublico()) || !Objects.equals(registroProfissional, d.registroProfissional())) {
            removerVerificacao();
        }
        this.nomePublico = d.nomePublico();
        this.apresentacao = d.apresentacao();
        this.formacao = d.formacao();
        this.especialidades = d.especialidades();
        this.especialidadesBusca = d.especialidades() == null ? null : Buscas.semAcento(d.especialidades());
        this.atendeOnline = d.atendeOnline();
        this.atendePresencial = d.atendePresencial();
        this.cidade = d.cidade();
        this.cidadeBusca = d.cidade() == null ? null : Buscas.semAcento(d.cidade());
        this.uf = d.uf();
        this.precoMensalCentavos = d.precoMensalCentavos();
        this.mostrarPlanos = d.mostrarPlanos();
        this.avaliacaoInicial = d.avaliacaoInicial();
        this.whatsapp = d.whatsapp();
        this.registroProfissional = d.registroProfissional();
        this.oferta = d.oferta();
        this.planoDestacadoId = d.planoDestacadoId();
        tocar();
    }

    void publicar(boolean publicar) {
        this.publicado = publicar;
        tocar();
    }

    void verificar(LocalDate em, LocalDate ate, String fonte, UUID por) {
        this.verificadoEm = em;
        this.verificadoAte = ate;
        this.verificadoFonte = fonte;
        this.verificadoPor = por;
        tocar();
    }

    void removerVerificacao() {
        this.verificadoEm = null;
        this.verificadoAte = null;
        this.verificadoFonte = null;
        this.verificadoPor = null;
        tocar();
    }

    private void tocar() {
        this.atualizadoEm = Instant.now();
    }

    /** O selo: registro informado e conferência documentada ainda dentro da validade. */
    boolean registroVerificado(LocalDate hoje) {
        return registroProfissional != null && verificadoAte != null && !verificadoAte.isBefore(hoje);
    }

    UUID getId() { return id; }
    UUID getUsuarioId() { return usuarioId; }
    String getCodigoPublico() { return codigoPublico; }
    boolean isPublicado() { return publicado; }
    String getNomePublico() { return nomePublico; }
    String getApresentacao() { return apresentacao; }
    String getFormacao() { return formacao; }
    String getEspecialidades() { return especialidades; }
    boolean isAtendeOnline() { return atendeOnline; }
    boolean isAtendePresencial() { return atendePresencial; }
    String getCidade() { return cidade; }
    String getUf() { return uf; }
    Long getPrecoMensalCentavos() { return precoMensalCentavos; }
    boolean isMostrarPlanos() { return mostrarPlanos; }
    String getAvaliacaoInicial() { return avaliacaoInicial; }
    String getWhatsapp() { return whatsapp; }
    String getRegistroProfissional() { return registroProfissional; }
    LocalDate getVerificadoEm() { return verificadoEm; }
    LocalDate getVerificadoAte() { return verificadoAte; }
    String getVerificadoFonte() { return verificadoFonte; }
    Long getVersao() { return versao; }
    String getOferta() { return oferta; }
    UUID getPlanoDestacadoId() { return planoDestacadoId; }

    @Override
    public String toString() {
        return "PerfilProfissional[" + id + "]";
    }
}
