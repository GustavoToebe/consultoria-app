package br.com.treinos.api.cuidados;

import br.com.treinos.api.cuidados.CuidadoSaude.Nivel;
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

/** O que a consultoria escreveu para uma alergia, uma região ou uma condição (V681). O sistema não sugere conteúdo. */
@Entity
@Table(name = "cuidado_orientacao")
public class OrientacaoDeCuidado {

    public enum Alvo { ALERGENO, REGIAO, CONDICAO }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Enumerated(EnumType.STRING)
    @Column(name = "alvo_tipo", nullable = false, updatable = false)
    private Alvo alvoTipo;

    @Column(name = "alvo_codigo", nullable = false, updatable = false)
    private String alvoCodigo;

    private String texto;

    @Enumerated(EnumType.STRING)
    @Column(name = "nivel_padrao")
    private Nivel nivelPadrao;

    private String evitar;

    private String preferir;

    @Column(name = "evitar_marcas")
    private String evitarMarcas;

    /** Ids de exercícios da biblioteca separados por vírgula (V682): os a evitar geram aviso; os preferidos só aparecem. */
    @Column(name = "evitar_exercicios")
    private String evitarExercicios;

    @Column(name = "preferir_exercicios")
    private String preferirExercicios;

    @Column(name = "alterado_por", nullable = false)
    private UUID alteradoPor;

    @Column(name = "alterado_em", nullable = false)
    private Instant alteradoEm;

    @Version
    private long versao;

    protected OrientacaoDeCuidado() {
    }

    OrientacaoDeCuidado(Alvo alvoTipo, String alvoCodigo) {
        this.alvoTipo = alvoTipo;
        this.alvoCodigo = alvoCodigo;
    }

    void escrever(String texto, Nivel nivelPadrao, String evitar, String preferir, String evitarMarcas, UUID usuarioId) {
        this.texto = texto;
        this.nivelPadrao = nivelPadrao;
        this.evitar = evitar;
        this.preferir = preferir;
        this.evitarMarcas = evitarMarcas;
        this.alteradoPor = usuarioId;
        this.alteradoEm = Instant.now();
    }

    void ligar(String evitar, String preferir) {
        this.evitarExercicios = evitar;
        this.preferirExercicios = preferir;
    }

    String getEvitarExercicios() {
        return evitarExercicios;
    }

    String getPreferirExercicios() {
        return preferirExercicios;
    }

    Alvo getAlvoTipo() {
        return alvoTipo;
    }

    String getAlvoCodigo() {
        return alvoCodigo;
    }

    String getTexto() {
        return texto;
    }

    Nivel getNivelPadrao() {
        return nivelPadrao;
    }

    String getEvitar() {
        return evitar;
    }

    String getPreferir() {
        return preferir;
    }

    String getEvitarMarcas() {
        return evitarMarcas;
    }

    long getVersao() {
        return versao;
    }
}
