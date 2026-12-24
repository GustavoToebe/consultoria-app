package br.com.treinos.api.agente.fontes;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Filtrado pela consultoria da sessão ({@code @TenantId}), também nas consultas abaixo. */
public interface AgenteFonteRepository extends JpaRepository<AgenteFonte, UUID> {

    List<AgenteFonte> findAllByOrderByEnviadaEmDesc();

    Optional<AgenteFonte> findByPedidoId(UUID pedidoId);

    long countByTarefaIsNotNull();

    @Query("select coalesce(sum(f.caracteres), 0) from AgenteFonte f")
    long somaDeCaracteres();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select f from AgenteFonte f where f.id = :id")
    Optional<AgenteFonte> travar(UUID id);

    /** Os nomes que a limpeza tira do texto (D3). */
    @Query("select a.nome from Aluno a where a.anonimizadoEm is null")
    List<String> nomesDeAlunos();
}
