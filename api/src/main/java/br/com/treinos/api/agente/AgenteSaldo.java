package br.com.treinos.api.agente;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** Créditos de IA da consultoria (uma linha): uso do ciclo mensal e saldo avulso (não expira). */
@Entity
@Table(name = "agente_saldo")
public class AgenteSaldo {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "ciclo_inicio", nullable = false)
    private LocalDate cicloInicio;
    @Column(name = "ciclo_fim", nullable = false)
    private LocalDate cicloFim;
    @Column(name = "usados_no_ciclo", nullable = false)
    private long usadosNoCiclo;
    @Column(name = "saldo_avulso", nullable = false)
    private long saldoAvulso;
    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm;
    @Version
    private Long versao;

    protected AgenteSaldo() {
    }

    AgenteSaldo(LocalDate cicloInicio, LocalDate cicloFim, Instant agora) {
        this.cicloInicio = cicloInicio;
        this.cicloFim = cicloFim;
        this.atualizadoEm = agora;
    }

    /** Virada de ciclo: zera o uso do mês e preserva o saldo avulso. */
    void novoCiclo(LocalDate inicio, LocalDate fim, Instant agora) {
        this.cicloInicio = inicio;
        this.cicloFim = fim;
        this.usadosNoCiclo = 0;
        this.atualizadoEm = agora;
    }

    void usarDoMes(long creditos, Instant agora) {
        this.usadosNoCiclo += creditos;
        this.atualizadoEm = agora;
    }

    void usarDoAvulso(long creditos, Instant agora) {
        this.saldoAvulso -= creditos;
        this.atualizadoEm = agora;
    }

    void devolverAoMes(long creditos, Instant agora) {
        this.usadosNoCiclo = Math.max(0, usadosNoCiclo - creditos);
        this.atualizadoEm = agora;
    }

    void devolverAoAvulso(long creditos, Instant agora) {
        this.saldoAvulso += creditos;
        this.atualizadoEm = agora;
    }

    public UUID getId() { return id; }
    public LocalDate getCicloInicio() { return cicloInicio; }
    public LocalDate getCicloFim() { return cicloFim; }
    public long getUsadosNoCiclo() { return usadosNoCiclo; }
    public long getSaldoAvulso() { return saldoAvulso; }

    @Override
    public String toString() {
        return "AgenteSaldo[" + id + "]";
    }
}
