package br.com.treinos.api.comunidade;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Já filtrado pela consultoria ({@code @TenantId}). */
public interface CampeonatoTentativaRepository extends JpaRepository<CampeonatoTentativa, UUID> {

    List<CampeonatoTentativa> findByDesafioIdInOrderByCriadaEmAsc(Collection<UUID> desafioIds);

    List<CampeonatoTentativa> findByDesafioIdAndAlunoIdOrderByCriadaEmAsc(UUID desafioId, UUID alunoId);

    List<CampeonatoTentativa> findByAlunoIdOrderByCriadaEmAsc(UUID alunoId);

    /** Campeonatos com envio começado antes do limite; quem limpa trava cada um e confere de novo. */
    @Query("select distinct t.desafioId from CampeonatoTentativa t where t.situacao = ENVIANDO and t.criadaEm < :limite")
    List<UUID> campeonatosComEnvioAbandonado(Instant limite);

    /** Só a coluna, para travar o campeonato antes de carregar a tentativa (que assim vem fresca). */
    @Query("select t.desafioId from CampeonatoTentativa t where t.id = :id")
    Optional<UUID> desafioDaTentativa(UUID id);

    /** A fila "Para validar": o que aguarda, em campeonato que ainda aceita decisão, da mais antiga para a mais nova. */
    @Query("select t from CampeonatoTentativa t where t.situacao = AGUARDANDO and t.desafioId in "
            + "(select d.id from ComunidadeDesafio d where d.canceladoEm is null and d.encerradoEm is null) "
            + "order by t.enviadaEm, t.id")
    List<CampeonatoTentativa> fila();
}
