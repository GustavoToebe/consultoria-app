package br.com.treinos.api.contratos;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

import java.time.Instant;
import java.util.Set;
import java.util.UUID;

/** Só as perguntas da trava (D5), separada do {@link ContratoAlunoRepository}. O {@code @TenantId} filtra por consultoria. */
public interface ContratoPendenteRepository extends Repository<ContratoAluno, UUID> {

    /** Pendente com {@code prazo_ate} já passado (prazo nulo nunca vence: a comparação com nulo não casa). */
    boolean existsByAlunoIdAndSituacaoAndPrazoAteBefore(UUID alunoId, ContratoAluno.Situacao situacao, Instant agora);

    @Query("select c.alunoId from ContratoAluno c where c.situacao = :situacao and c.prazoAte < :agora")
    Set<UUID> alunosComPrazoVencido(ContratoAluno.Situacao situacao, Instant agora);
}
