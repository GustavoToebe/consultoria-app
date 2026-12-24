package br.com.treinos.api.agenda;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Reservas online; leitura filtrada pelo {@code @TenantId}. */
public interface ReservaRepository extends JpaRepository<Reserva, UUID> {

    /** As retenções ainda válidas do membro: o horário delas não é oferecido a mais ninguém. */
    @Query("select r from Reserva r where r.membroId = :membroId and r.situacao = br.com.treinos.api.agenda.Reserva.Situacao.PENDENTE "
            + "and r.expiraEm > :agora")
    List<Reserva> retidas(UUID membroId, Instant agora);

    Optional<Reserva> findByTokenHash(String tokenHash);

    /** Reservas confirmadas e ainda por acontecer de um e-mail (teto por pessoa). */
    @Query("select count(r) from Reserva r where r.email = :email and r.situacao = br.com.treinos.api.agenda.Reserva.Situacao.CONFIRMADA "
            + "and r.eventoId is not null and r.fim > :agora")
    long futurasDoEmail(String email, Instant agora);

    /** Retenções vencidas e as antigas (terminadas antes de {@code corte}): o que a retenção apaga. */
    @Query("select r from Reserva r where (r.situacao = br.com.treinos.api.agenda.Reserva.Situacao.PENDENTE and r.expiraEm <= :agora) "
            + "or r.fim < :corte")
    List<Reserva> vencidas(Instant agora, Instant corte);
}
