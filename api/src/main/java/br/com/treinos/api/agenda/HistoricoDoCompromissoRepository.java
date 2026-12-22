package br.com.treinos.api.agenda;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** Histórico dos compromissos. Leitura filtrada pelo {@code @TenantId}; o que apaga em lote leva a consultoria explícita. */
public interface HistoricoDoCompromissoRepository extends JpaRepository<HistoricoDoCompromisso, UUID> {

    /** Do mais antigo ao mais novo. */
    @Query("select h from HistoricoDoCompromisso h where h.compromissoId = :compromissoId order by h.em, h.ordem")
    List<HistoricoDoCompromisso> doCompromisso(UUID compromissoId);

    /** Quais destes já tiveram realizado ou falta (atendimento que aconteceu não se apaga). */
    @Query("select h.compromissoId from HistoricoDoCompromisso h where h.compromissoId in :compromissoIds "
            + "and h.tipo in (br.com.treinos.api.agenda.TipoDoHistorico.REALIZADO, br.com.treinos.api.agenda.TipoDoHistorico.FALTOU)")
    Set<UUID> comPresenca(Collection<UUID> compromissoIds);

    /** Anonimização e "Excluir minha conta": as linhas em que o aluno aparece (realizado e falta) saem. */
    @Modifying
    @Query("delete from HistoricoDoCompromisso h where h.consultoriaId = :consultoriaId and h.alunoId = :alunoId")
    int apagarDoAluno(UUID consultoriaId, UUID alunoId);
}
