package br.com.treinos.api.agenda;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Collection;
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

    /**
     * O que a retenção olha: retenções vencidas e reservas antigas. As criadas antes de {@code corte} entram mesmo com
     * {@code fim} posterior: o treinador pode ter movido o evento, e é o horário dele que decide.
     */
    @Query("select r from Reserva r where (r.situacao = br.com.treinos.api.agenda.Reserva.Situacao.PENDENTE and r.expiraEm <= :agora) "
            + "or (r.situacao <> br.com.treinos.api.agenda.Reserva.Situacao.PENDENTE and (r.fim < :corte or r.criadaEm < :corte))")
    List<Reserva> aLimpar(Instant agora, Instant corte);

    /** As reservas de uma pessoa (privacidade do aluno): pela inscrição que virou ele ou por um dos e-mails dele. */
    @Query("select r from Reserva r where r.inscricaoId = :inscricaoId or lower(r.email) in :emails order by r.criadaEm, r.id")
    List<Reserva> daPessoa(UUID inscricaoId, Collection<String> emails);

    @Query("select r.eventoId from Reserva r where r.eventoId is not null")
    List<UUID> eventosDeReservas();
}
