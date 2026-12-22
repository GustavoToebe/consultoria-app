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
     * Dá o "visto" ao aviso (só se ainda não tinha: o primeiro vale, idempotente e sem corrida). JPQL em massa: as colunas são só
     * leitura na entidade (como {@code Aluno.podId}) e o {@code visto_em is null} no WHERE decide a corrida. Devolve quantos
     * avisos mudaram (0 ou 1).
     */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update AvisoNotaNoTreino a set a.vistoEm = :agora, a.vistoPor = :usuarioId "
            + "where a.id = :id and a.consultoriaId = :consultoriaId and a.vistoEm is null")
    int marcarVisto(UUID id, UUID consultoriaId, UUID usuarioId, Instant agora);

    /** O mesmo para vários avisos de uma vez ("Marcar todas como vistas"); devolve quantos mudaram. */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update AvisoNotaNoTreino a set a.vistoEm = :agora, a.vistoPor = :usuarioId "
            + "where a.id in :ids and a.consultoriaId = :consultoriaId and a.vistoEm is null")
    int marcarVistos(java.util.Collection<UUID> ids, UUID consultoriaId, UUID usuarioId, Instant agora);

    /** Desfaz o "visto" do aviso (o "Desfazer" logo depois do toque). */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update AvisoNotaNoTreino a set a.vistoEm = null, a.vistoPor = null "
            + "where a.id = :id and a.consultoriaId = :consultoriaId")
    int desmarcarVisto(UUID id, UUID consultoriaId);

    /** O aluno de cada aviso que existe na consultoria da sessão ({@code @TenantId}), um por aviso: id de outra consultoria não vem. */
    @Query("select a.alunoId from AvisoNotaNoTreino a where a.id in :ids")
    List<UUID> alunosDosAvisos(java.util.Collection<UUID> ids);

    /** O texto da nota de cada aviso ({@code @TenantId}), só para o servidor decidir se menciona dor: nunca sai na resposta nem em log. */
    @Query("select new br.com.treinos.api.atencao.AvisoNotaNoTreinoRepository$TextoDoAviso(a.id, n.texto) "
            + "from AvisoNotaNoTreino a join NotaDeExercicio n on n.id = a.notaId where a.id in :ids")
    List<TextoDoAviso> textosDosAvisos(java.util.Collection<UUID> ids);

    /** Quantos destes avisos existem na consultoria da sessão ({@code @TenantId}): id de outra consultoria não conta. */
    @Query("select count(a) from AvisoNotaNoTreino a where a.id in :ids")
    long contarDaConsultoria(java.util.Collection<UUID> ids);

    /** {@code texto} é dado sensível do aluno: fora do {@code toString}. */
    record TextoDoAviso(UUID id, String texto) {
        @Override
        public String toString() {
            return "TextoDoAviso[id=" + id + "]";
        }
    }

    /** {@code texto} é dado sensível do aluno: fora do {@code toString}. */
    record Linha(UUID id, UUID alunoId, String alunoNome, UUID planoVersaoId, UUID sessaoUid, UUID exercicioUid, UUID exercicioId,
                 LocalDate data, Instant criadoEm, Instant vistoEm, String vistoPorNome, String texto) {
        @Override
        public String toString() {
            return "Linha[id=" + id + "]";
        }
    }
}
