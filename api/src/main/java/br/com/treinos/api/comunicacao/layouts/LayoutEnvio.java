package br.com.treinos.api.comunicacao.layouts;

import br.com.treinos.api.comunicacao.tags.TipoEnvio;
import br.com.treinos.api.comunicacao.tags.TipoLayout;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.TenantId;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/**
 * Layout de comunicação da consultoria (WhatsApp, WhatsApp Oficial, E-mail ou Impressão). Isolado por {@code @TenantId};
 * {@link #toString()} nunca expõe assunto, conteúdo ou variáveis.
 */
@Entity
@Table(name = "layout_envio")
public class LayoutEnvio {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(nullable = false, length = 120)
    private String nome;

    @Enumerated(EnumType.STRING)
    @Column(name = "tipo_layout", nullable = false, length = 40)
    private TipoLayout tipoLayout;

    @Enumerated(EnumType.STRING)
    @Column(name = "tipo_envio", nullable = false, length = 30)
    private TipoEnvio tipoEnvio;

    @Column(length = 200)
    private String assunto;

    @Column(nullable = false)
    private String conteudo;

    @Column(name = "meta_modelo_nome", length = 512)
    private String metaModeloNome;

    @Column(name = "meta_modelo_idioma", length = 16)
    private String metaModeloIdioma;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "meta_variaveis", columnDefinition = "jsonb")
    private String metaVariaveis;

    @Column(nullable = false)
    private boolean ativo = true;

    @Column(nullable = false)
    private boolean padrao = false;

    @Version
    private Long versao;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm;

    protected LayoutEnvio() {
    }

    public LayoutEnvio(String nome, TipoLayout tipoLayout, TipoEnvio tipoEnvio, String assunto, String conteudo,
                       String metaModeloNome, String metaModeloIdioma, String metaVariaveis,
                       boolean ativo, boolean padrao, Instant agora) {
        this.nome = nome;
        this.tipoLayout = tipoLayout;
        this.tipoEnvio = tipoEnvio;
        this.assunto = assunto;
        this.conteudo = conteudo;
        this.metaModeloNome = metaModeloNome;
        this.metaModeloIdioma = metaModeloIdioma;
        this.metaVariaveis = metaVariaveis;
        this.ativo = ativo;
        this.padrao = ativo && padrao;
        this.criadoEm = agora;
        this.atualizadoEm = agora;
    }

    public boolean alterar(String nome, TipoLayout tipoLayout, TipoEnvio tipoEnvio, String assunto, String conteudo,
                           String metaModeloNome, String metaModeloIdioma, String metaVariaveis,
                           boolean ativo, boolean padrao, Instant agora) {
        boolean efetivoPadrao = ativo && padrao;
        boolean mudou = !Objects.equals(this.nome, nome)
                || this.tipoLayout != tipoLayout
                || this.tipoEnvio != tipoEnvio
                || !Objects.equals(this.assunto, assunto)
                || !Objects.equals(this.conteudo, conteudo)
                || !Objects.equals(this.metaModeloNome, metaModeloNome)
                || !Objects.equals(this.metaModeloIdioma, metaModeloIdioma)
                || !Objects.equals(this.metaVariaveis, metaVariaveis)
                || this.ativo != ativo
                || this.padrao != efetivoPadrao;
        if (mudou) {
            this.nome = nome;
            this.tipoLayout = tipoLayout;
            this.tipoEnvio = tipoEnvio;
            this.assunto = assunto;
            this.conteudo = conteudo;
            this.metaModeloNome = metaModeloNome;
            this.metaModeloIdioma = metaModeloIdioma;
            this.metaVariaveis = metaVariaveis;
            this.ativo = ativo;
            this.padrao = efetivoPadrao;
            this.atualizadoEm = agora;
        }
        return mudou;
    }

    public void definirPadrao(boolean padrao, Instant agora) {
        if (this.padrao != padrao) {
            this.padrao = padrao;
            this.atualizadoEm = agora;
        }
    }

    public UUID getId() {
        return id;
    }

    public UUID getConsultoriaId() {
        return consultoriaId;
    }

    public String getNome() {
        return nome;
    }

    public TipoLayout getTipoLayout() {
        return tipoLayout;
    }

    public TipoEnvio getTipoEnvio() {
        return tipoEnvio;
    }

    public String getAssunto() {
        return assunto;
    }

    public String getConteudo() {
        return conteudo;
    }

    public String getMetaModeloNome() {
        return metaModeloNome;
    }

    public String getMetaModeloIdioma() {
        return metaModeloIdioma;
    }

    public String getMetaVariaveis() {
        return metaVariaveis;
    }

    public boolean isAtivo() {
        return ativo;
    }

    public boolean isPadrao() {
        return padrao;
    }

    public Long getVersao() {
        return versao;
    }

    public Instant getCriadoEm() {
        return criadoEm;
    }

    public Instant getAtualizadoEm() {
        return atualizadoEm;
    }

    @Override
    public String toString() {
        return "LayoutEnvio[" + id + "]";
    }
}
