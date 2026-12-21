package br.com.treinos.api.atencao;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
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
            + "n.sessaoUid, n.exercicioUid, n.exercicioId, n.data, a.criadoEm, a.vistoEm, u.nome, "
            + "case when :comTexto = true then n.texto else null end) "
            + "from AvisoNotaNoTreino a join NotaDeExercicio n on n.id = a.notaId join Aluno al on al.id = a.alunoId "
            + "left join Usuario u on u.id = a.vistoPor and u.consultoriaId = a.consultoriaId "
            + "where al.ativo = true and n.situacao = 'ACEITO' and n.texto is not null and a.criadoEm >= :desde "
            + "and (:responsavelId is null or al.responsavelId = :responsavelId) order by a.criadoEm desc, a.id asc")
    List<Linha> recentes(Instant desde, UUID responsavelId, boolean comTexto, Pageable limite);

    /**
     * Dá o "visto" ao aviso (só se ainda não tinha: o primeiro vale, idempotente e sem corrida). SQL nativo, então o filtro da
     * consultoria é explícito. Devolve quantos avisos mudaram (0 ou 1).
     */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = "update aviso_nota_no_treino set visto_em = :agora, visto_por = :usuarioId "
            + "where id = :id and consultoria_id = :consultoriaId and visto_em is null", nativeQuery = true)
    int marcarVisto(UUID id, UUID consultoriaId, UUID usuarioId, Instant agora);

    /** O mesmo para vários avisos de uma vez ("Marcar todas como vistas"); devolve quantos mudaram. */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = "update aviso_nota_no_treino set visto_em = :agora, visto_por = :usuarioId "
            + "where id in (:ids) and consultoria_id = :consultoriaId and visto_em is null", nativeQuery = true)
    int marcarVistos(java.util.Collection<UUID> ids, UUID consultoriaId, UUID usuarioId, Instant agora);

    /** Desfaz o "visto" do aviso (o "Desfazer" logo depois do toque). */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = "update aviso_nota_no_treino set visto_em = null, visto_por = null "
            + "where id = :id and consultoria_id = :consultoriaId", nativeQuery = true)
    int desmarcarVisto(UUID id, UUID consultoriaId);

    /** Quantos destes avisos existem na consultoria da sessão ({@code @TenantId}): id de outra consultoria não conta. */
    @Query("select count(a) from AvisoNotaNoTreino a where a.id in :ids")
    long contarDaConsultoria(java.util.Collection<UUID> ids);

    /** {@code texto} é dado sensível do aluno: fora do {@code toString}. */
    record Linha(UUID id, UUID alunoId, String alunoNome, UUID planoVersaoId, UUID sessaoUid, UUID exercicioUid, UUID exercicioId,
                 LocalDate data, Instant criadoEm, Instant vistoEm, String vistoPorNome, String texto) {
        @Override
        public String toString() {
            return "Linha[id=" + id + "]";
        }
    }
}
