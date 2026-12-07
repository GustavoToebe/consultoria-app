package br.com.treinos.api.atencao;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** JPQL: o {@code @TenantId} recorta pela consultoria da sessão em todas as entidades da consulta. */
public interface AvisoNotaNoTreinoRepository extends JpaRepository<AvisoNotaNoTreino, UUID> {

    boolean existsByNotaId(UUID notaId);

    /** Marcador "atencao" da lista do treinador: quais destas notas do aluno têm aviso. */
    List<AvisoNotaNoTreino> findByAlunoIdAndNotaIdIn(UUID alunoId, java.util.Collection<UUID> notaIds);

    /** Exportação LGPD do aluno: só datas. */
    List<AvisoNotaNoTreino> findByAlunoIdOrderByCriadoEmAsc(UUID alunoId);

    /**
     * Os avisos mais novos de alunos ATIVOS, de notas ainda com texto (a nota apagada leva o aviso embora da lista); com
     * {@code responsavelId} só os alunos dele ("Meus alunos"). O texto da nota só é selecionado com {@code comTexto} (quem tem
     * {@code ALUNO_SENSIVEL_LER}); sem ele a coluna vem nula do banco.
     */
    @Query("select new br.com.treinos.api.atencao.AvisoNotaNoTreinoRepository$Linha(a.id, a.alunoId, al.nome, n.planoVersaoId, "
            + "n.sessaoUid, n.exercicioUid, n.exercicioId, n.data, a.criadoEm, a.vistoEm, "
            + "case when :comTexto = true then n.texto else null end) "
            + "from AvisoNotaNoTreino a join NotaDeExercicio n on n.id = a.notaId join Aluno al on al.id = a.alunoId "
            + "where al.ativo = true and n.situacao = 'ACEITO' and n.texto is not null and a.criadoEm >= :desde "
            + "and (:responsavelId is null or al.responsavelId = :responsavelId) order by a.criadoEm desc, a.id asc")
    List<Linha> recentes(Instant desde, UUID responsavelId, boolean comTexto, Pageable limite);

    /** {@code texto} é dado sensível do aluno: fora do {@code toString}. */
    record Linha(UUID id, UUID alunoId, String alunoNome, UUID planoVersaoId, UUID sessaoUid, UUID exercicioUid, UUID exercicioId,
                 LocalDate data, Instant criadoEm, Instant vistoEm, String texto) {
        @Override
        public String toString() {
            return "Linha[id=" + id + "]";
        }
    }
}
