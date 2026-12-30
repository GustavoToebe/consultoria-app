package br.com.treinos.api.pagamentos;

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
import java.time.LocalDate;
import java.util.UUID;

/** Onde o dinheiro está, segundo o que foi registrado no app (não é o saldo do banco). O nome é texto do treinador: nunca em log. */
@Entity
@Table(name = "conta_financeira")
public class ContaFinanceira {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(nullable = false)
    private String nome;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private TipoDeConta tipo;
    @Column(name = "saldo_inicial_centavos", nullable = false)
    private long saldoInicialCentavos;
    @Column(name = "data_inicial", nullable = false)
    private LocalDate dataInicial;
    @Column(name = "arquivada_em")
    private Instant arquivadaEm;
    @Version
    private Long versao;

    void preencher(String nome, TipoDeConta tipo, long saldoInicialCentavos, LocalDate dataInicial) {
        this.nome = nome;
        this.tipo = tipo;
        this.saldoInicialCentavos = saldoInicialCentavos;
        this.dataInicial = dataInicial;
    }

    void arquivar(boolean arquivar) {
        this.arquivadaEm = arquivar ? Instant.now() : null;
    }

    public UUID getId() { return id; }
    public String getNome() { return nome; }
    public TipoDeConta getTipo() { return tipo; }
    public long getSaldoInicialCentavos() { return saldoInicialCentavos; }
    public LocalDate getDataInicial() { return dataInicial; }
    public boolean arquivada() { return arquivadaEm != null; }
    public Long getVersao() { return versao; }

    @Override
    public String toString() {
        return "ContaFinanceira[" + id + "]";
    }
}
