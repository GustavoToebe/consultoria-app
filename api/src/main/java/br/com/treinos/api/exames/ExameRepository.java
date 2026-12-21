package br.com.treinos.api.exames;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Filtrado pela consultoria da sessão ({@code @TenantId}); a limpeza da anonimização leva a consultoria explícita. */
interface ExameRepository extends JpaRepository<Exame, UUID> {

    List<Exame> findByAlunoIdOrderByDataColetaDescCriadoEmDesc(UUID alunoId);

    Optional<Exame> findByIdAndAlunoId(UUID id, UUID alunoId);

    long countByAlunoId(UUID alunoId);

    @Query("select e.id from Exame e where e.consultoriaId = :consultoriaId and e.alunoId = :alunoId and e.arquivoTipo is not null")
    List<UUID> idsComArquivoDoAluno(UUID consultoriaId, UUID alunoId);

    // Sem clearAutomatically: roda no meio da anonimização e não pode desligar o aluno já travado do contexto.
    @Modifying(flushAutomatically = true)
    @Query("delete from Exame e where e.consultoriaId = :consultoriaId and e.alunoId = :alunoId")
    int apagarDoAluno(UUID consultoriaId, UUID alunoId);
}
