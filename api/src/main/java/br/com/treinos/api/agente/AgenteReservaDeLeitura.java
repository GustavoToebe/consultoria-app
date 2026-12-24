package br.com.treinos.api.agente;

import br.com.treinos.api.agente.CreditosDoAgente.Reserva;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** Crédito reservado por uma leitura com IA ainda sem acerto: é o que sobra para devolver se o processo morrer no meio. */
@Entity
@Table(name = "agente_reserva_leitura")
public class AgenteReservaDeLeitura {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "reserva_mensal", nullable = false, updatable = false)
    private long reservaMensal;
    @Column(name = "reserva_avulso", nullable = false, updatable = false)
    private long reservaAvulso;
    @Column(name = "reserva_ciclo", nullable = false, updatable = false)
    private LocalDate reservaCiclo;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    protected AgenteReservaDeLeitura() {
    }

    AgenteReservaDeLeitura(Reserva reserva, Instant agora) {
        this.reservaMensal = reserva.deMensal();
        this.reservaAvulso = reserva.deAvulso();
        this.reservaCiclo = reserva.cicloInicio();
        this.criadoEm = agora;
    }

    Reserva reserva() {
        return new Reserva(reservaMensal, reservaAvulso, reservaCiclo, id);
    }
}
