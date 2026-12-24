package br.com.treinos.api.agenda;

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

import java.util.UUID;

/** Quando um membro atende por reserva online (V252): fuso, janelas da semana e datas sem atendimento. Uma linha por membro. */
@Entity
@Table(name = "reserva_disponibilidade")
public class ReservaDisponibilidade {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "membro_id", nullable = false, updatable = false)
    private UUID membroId;

    @Column(nullable = false)
    private String fuso;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false)
    private String janelas;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false)
    private String excecoes;

    @Version
    private Long versao;

    protected ReservaDisponibilidade() {
    }

    ReservaDisponibilidade(UUID membroId) {
        this.membroId = membroId;
    }

    public String getFuso() { return fuso; }
    public String getJanelas() { return janelas; }
    public String getExcecoes() { return excecoes; }
    public Long getVersao() { return versao; }

    void alterar(String fuso, String janelas, String excecoes) {
        this.fuso = fuso;
        this.janelas = janelas;
        this.excecoes = excecoes;
    }
}
