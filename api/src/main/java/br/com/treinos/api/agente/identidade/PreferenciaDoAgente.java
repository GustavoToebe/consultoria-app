package br.com.treinos.api.agente.identidade;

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

import java.time.Instant;
import java.util.UUID;

/** Preferência ou apelido da consultoria que o assistente lembra (texto curto do treinador; sem dado pessoal de aluno). */
@Entity
@Table(name = "agente_preferencia")
public class PreferenciaDoAgente {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(nullable = false, length = 10)
    private String categoria;
    @Column(nullable = false, length = 240)
    private String texto;
    @Column(name = "texto_normalizado", nullable = false, length = 240)
    private String textoNormalizado;
    /** Nula = gravada sem seção: vale o grupo da categoria. */
    @Enumerated(EnumType.STRING)
    @Column(length = 16)
    private Secao secao;
    @Column(name = "criado_por", updatable = false)
    private UUID criadoPor;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;
    @Version
    private Long versao;

    protected PreferenciaDoAgente() {
    }

    PreferenciaDoAgente(String categoria, Secao secao, String texto, String textoNormalizado, UUID criadoPor, Instant agora) {
        this.secao = secao;
        this.categoria = categoria;
        this.texto = texto;
        this.textoNormalizado = textoNormalizado;
        this.criadoPor = criadoPor;
        this.criadoEm = agora;
    }

    /** Seção nula mantém a que está. */
    void alterar(String categoria, Secao secao, String texto, String textoNormalizado) {
        if (secao != null) this.secao = secao;
        this.categoria = categoria;
        this.texto = texto;
        this.textoNormalizado = textoNormalizado;
    }

    public UUID getId() {
        return id;
    }

    public String getCategoria() {
        return categoria;
    }

    public String getTexto() {
        return texto;
    }

    public String getTextoNormalizado() {
        return textoNormalizado;
    }

    /** A seção em que aparece: a gravada ou a da categoria. */
    public Secao secaoEfetiva() {
        return secao != null ? secao : Secao.daCategoria(categoria);
    }

    /** Como vai ao modelo: o título da seção ou, sem ela, a categoria. */
    String rotulo() {
        return secao != null ? secao.titulo() : categoria;
    }

    public Instant getCriadoEm() {
        return criadoEm;
    }
}
