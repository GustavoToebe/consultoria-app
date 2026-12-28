package br.com.treinos.api.comunidade;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Já filtrado pela consultoria ({@code @TenantId}). */
public interface ComunidadeDesafioRepository extends JpaRepository<ComunidadeDesafio, UUID> {

    List<ComunidadeDesafio> findAllByOrderByInicioDescIdAsc();

    /** Trava a linha: adesão, mudança de situação e apuração do mesmo desafio ficam em série. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select d from ComunidadeDesafio d where d.id = :id")
    Optional<ComunidadeDesafio> travar(UUID id);

    /** Só a coluna, sem carregar a entidade (que precisa vir fresca do {@link #travar}); vazio se é de todos. */
    @Query("select d.podId from ComunidadeDesafio d where d.id = :id")
    Optional<UUID> podDoDesafio(UUID id);

    /** Constâncias publicadas, ainda não congeladas, cujo último dia já passou (a tolerância é conferida depois). A Marca quem encerra é o treinador. */
    @Query("select d.id from ComunidadeDesafio d where d.publicadoEm is not null and d.canceladoEm is null "
            + "and d.encerradoEm is null and d.fim < :hoje and d.tipo = CONSTANCIA")
    List<UUID> terminados(LocalDate hoje);

    List<ComunidadeDesafio> findByPodId(UUID podId);
}
