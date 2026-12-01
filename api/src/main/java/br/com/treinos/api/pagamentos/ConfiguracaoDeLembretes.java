package br.com.treinos.api.pagamentos;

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

/** Os lembretes de cobrança por e-mail da consultoria (uma linha por consultoria; sem linha = desligados, com os padrões). */
@Entity
@Table(name = "lembrete_configuracao")
public class ConfiguracaoDeLembretes {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(nullable = false)
    private boolean ligado;
    @Column(name = "dias_antes", nullable = false)
    private int diasAntes;
    @Column(name = "no_dia", nullable = false)
    private boolean noDia;
    @Column(name = "dias_depois", nullable = false)
    private int diasDepois;
    /** V124: avisa o treinador (pendência no Início) quando uma cobrança passa de {@code atrasoAvisoDias} dias vencida. Padrão desligado. */
    @Column(name = "atraso_aviso_ligado", nullable = false)
    private boolean atrasoAvisoLigado;
    @Column(name = "atraso_aviso_dias", nullable = false)
    private int atrasoAvisoDias = 3;
    /** V124: pausa o acesso do aluno depois de {@code pausaAutomaticaDias} dias de atraso. Padrão desligada. */
    @Column(name = "pausa_automatica_ligada", nullable = false)
    private boolean pausaAutomaticaLigada;
    @Column(name = "pausa_automatica_dias", nullable = false)
    private int pausaAutomaticaDias = 10;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;
    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm;
    @Version
    private Long versao;

    protected ConfiguracaoDeLembretes() {
    }

    ConfiguracaoDeLembretes(RegraDosLembretes.Configuracao c, RegraDaPausaAutomatica.Opcoes o, Instant agora) {
        aplicar(c, o);
        this.criadoEm = agora;
        this.atualizadoEm = agora;
    }

    /** Devolve se algo mudou. */
    boolean alterar(RegraDosLembretes.Configuracao c, RegraDaPausaAutomatica.Opcoes o, Instant agora) {
        if (c.equals(configuracao()) && o.equals(opcoes())) {
            return false;
        }
        aplicar(c, o);
        this.atualizadoEm = agora;
        return true;
    }

    private void aplicar(RegraDosLembretes.Configuracao c, RegraDaPausaAutomatica.Opcoes o) {
        this.ligado = c.ligado();
        this.diasAntes = c.diasAntes();
        this.noDia = c.noDia();
        this.diasDepois = c.diasDepois();
        this.atrasoAvisoLigado = o.atrasoAvisoLigado();
        this.atrasoAvisoDias = o.atrasoAvisoDias();
        this.pausaAutomaticaLigada = o.pausaAutomaticaLigada();
        this.pausaAutomaticaDias = o.pausaAutomaticaDias();
    }

    RegraDosLembretes.Configuracao configuracao() {
        return new RegraDosLembretes.Configuracao(ligado, diasAntes, noDia, diasDepois);
    }

    RegraDaPausaAutomatica.Opcoes opcoes() {
        return new RegraDaPausaAutomatica.Opcoes(atrasoAvisoLigado, atrasoAvisoDias, pausaAutomaticaLigada, pausaAutomaticaDias);
    }

    public UUID getId() { return id; }
    public UUID getConsultoriaId() { return consultoriaId; }
    public Long getVersao() { return versao; }
    public boolean isAtrasoAvisoLigado() { return atrasoAvisoLigado; }
    public int getAtrasoAvisoDias() { return atrasoAvisoDias; }
    public boolean isPausaAutomaticaLigada() { return pausaAutomaticaLigada; }
    public int getPausaAutomaticaDias() { return pausaAutomaticaDias; }

    @Override
    public String toString() {
        return "ConfiguracaoDeLembretes[" + id + "]";
    }
}
