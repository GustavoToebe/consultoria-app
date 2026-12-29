package br.com.treinos.api.vitrine;

import br.com.treinos.api.vitrine.AvaliacaoDaConsultoria.Exibicao;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Avaliações da consultoria da sessão ({@code @TenantId}: outra consultoria não aparece, nem por id). */
public interface AvaliacaoDaConsultoriaRepository extends JpaRepository<AvaliacaoDaConsultoria, UUID> {

    record PorNota(int nota, long quantas) {
    }

    /** O nome do aluno só serve para montar como ele aparece; quem monta é {@link NomeNaPagina}. */
    record Linha(UUID id, int nota, String texto, Exibicao exibicao, boolean publicar, boolean textoOculto, Instant atualizadaEm,
                 String nomeDoAluno, boolean alunoAtivo, Instant alunoDesde) {
    }

    Optional<AvaliacaoDaConsultoria> findByAlunoId(UUID alunoId);

    @Modifying
    @Query("delete from AvaliacaoDaConsultoria a where a.alunoId = :alunoId")
    int apagarDoAluno(UUID alunoId);

    /** Todas as publicadas pelo aluno contam, com texto à mostra ou não: ocultar o texto não muda a nota. */
    @Query("select new br.com.treinos.api.vitrine.AvaliacaoDaConsultoriaRepository$PorNota(a.nota, count(a)) "
            + "from AvaliacaoDaConsultoria a where a.publicar = true group by a.nota")
    List<PorNota> porNota();

    String LINHA = "select new br.com.treinos.api.vitrine.AvaliacaoDaConsultoriaRepository$Linha(a.id, a.nota, a.texto, a.exibicao, "
            + "a.publicar, a.textoOculto, a.atualizadaEm, al.nome, al.ativo, al.criadoEm) "
            + "from AvaliacaoDaConsultoria a, Aluno al where al.id = a.alunoId ";
    String A_MOSTRA = "a.publicar = true and a.textoOculto = false and a.texto is not null";
    String NA_ORDEM = " order by a.ordem asc nulls last, a.atualizadaEm desc, a.id";

    @Query(LINHA + "and " + A_MOSTRA + NA_ORDEM)
    List<Linha> aMostra(Pageable pagina);

    @Query("select count(a) from AvaliacaoDaConsultoria a where " + A_MOSTRA)
    long quantasAMostra();

    @Query(LINHA + NA_ORDEM)
    List<Linha> daEquipe();
}
