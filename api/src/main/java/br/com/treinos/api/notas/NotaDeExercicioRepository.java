package br.com.treinos.api.notas;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

/** Leituras das notas. Já filtradas pela consultoria ({@code @TenantId}); sempre com o aluno explícito. */
public interface NotaDeExercicioRepository extends JpaRepository<NotaDeExercicio, UUID> {

    /** As notas aceitas do período, inclusive as apagadas (texto nulo): o aparelho precisa saber que a nota saiu. */
    List<NotaDeExercicio> findByAlunoIdAndSituacaoAndDataBetweenOrderByDataDescIdAsc(UUID alunoId, String situacao,
                                                                                      LocalDate de, LocalDate ate);

    /** Só as com texto, para o treinador. */
    List<NotaDeExercicio> findByAlunoIdAndSituacaoAndTextoIsNotNullAndDataBetweenOrderByDataDescIdAsc(
            UUID alunoId, String situacao, LocalDate de, LocalDate ate);

    /** Sessões (versão, sessão e dia) que têm ao menos uma nota com texto no período: só chaves, sem o texto. */
    @Query("select distinct new br.com.treinos.api.notas.NotaDeExercicioRepository$ChaveDaSessao(n.planoVersaoId, n.sessaoUid, n.data) "
            + "from NotaDeExercicio n where n.alunoId = :alunoId and n.situacao = 'ACEITO' and n.texto is not null "
            + "and n.data between :de and :ate")
    List<ChaveDaSessao> sessoesComNota(UUID alunoId, LocalDate de, LocalDate ate);

    record ChaveDaSessao(UUID planoVersaoId, UUID sessaoUid, LocalDate data) {
    }

    /** {@link #sessoesComNota} de vários alunos de uma vez (a versão já é de um aluno só): só chaves, sem o texto. */
    @Query("select distinct new br.com.treinos.api.notas.NotaDeExercicioRepository$ChaveDaSessao(n.planoVersaoId, n.sessaoUid, n.data) "
            + "from NotaDeExercicio n where n.alunoId in :alunoIds and n.situacao = 'ACEITO' and n.texto is not null "
            + "and n.data between :de and :ate")
    List<ChaveDaSessao> sessoesComNotaDosAlunos(Collection<UUID> alunoIds, LocalDate de, LocalDate ate);

    /**
     * As notas com texto do dia mais recente de cada exercício da biblioteca (empate no mesmo dia: o serviço fica com a mais
     * nova pelo horário do aparelho). Usa o índice parcial {@code ix_nota_de_exercicio_aluno_exercicio}.
     */
    @Query("select n from NotaDeExercicio n where n.alunoId = :alunoId and n.situacao = 'ACEITO' and n.texto is not null "
            + "and n.exercicioId is not null and n.data = (select max(m.data) from NotaDeExercicio m where m.alunoId = n.alunoId "
            + "and m.exercicioId = n.exercicioId and m.situacao = 'ACEITO' and m.texto is not null)")
    List<NotaDeExercicio> ultimasPorExercicio(UUID alunoId);
}
