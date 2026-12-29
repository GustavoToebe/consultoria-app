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
    record Linha(UUID id, int nota, String texto, Exibicao exibicao, boolean textoEscolhido, Instant atualizadaEm, String nomeDoAluno,
                 Instant alunoDesde) {
    }

    Optional<AvaliacaoDaConsultoria> findByAlunoId(UUID alunoId);

    @Modifying
    @Query("delete from AvaliacaoDaConsultoria a where a.alunoId = :alunoId")
    int apagarDoAluno(UUID alunoId);

    /** Todas as publicadas pelo aluno contam, com o texto escolhido ou não: a escolha da equipe não muda a nota. */
    @Query("select new br.com.treinos.api.vitrine.AvaliacaoDaConsultoriaRepository$PorNota(a.nota, count(a)) "
            + "from AvaliacaoDaConsultoria a where a.publicar = true group by a.nota")
    List<PorNota> porNota();

    String LINHA = "select new br.com.treinos.api.vitrine.AvaliacaoDaConsultoriaRepository$Linha(a.id, a.nota, a.texto, a.exibicao, "
            + "a.textoEscolhido, a.atualizadaEm, al.nome, al.criadoEm) "
            + "from AvaliacaoDaConsultoria a, Aluno al where al.id = a.alunoId and a.publicar = true ";
    /**
     * O texto à mostra: escolhido pela equipe, de aluno que continua ativo e com acesso (quem não entra mais no app não tem como
     * retirar; o atraso no pagamento não conta, porque o aluno pausado segue entrando e pode retirar).
     */
    String A_MOSTRA = "and a.textoEscolhido = true and a.texto is not null and al.ativo = true and al.anonimizadoEm is null "
            + "and (al.acessoDesativadoMotivo is null "
            + "or al.acessoDesativadoMotivo <> br.com.treinos.api.alunos.MotivoDoAcessoDesativado.MANUAL) ";

    @Query(LINHA + A_MOSTRA + "order by a.ordem asc nulls last, a.atualizadaEm desc, a.id")
    List<Linha> aMostra(Pageable pagina);

    @Query("select count(a) from AvaliacaoDaConsultoria a, Aluno al where al.id = a.alunoId and a.publicar = true " + A_MOSTRA)
    long quantasAMostra();

    /** As que o aluno publicou e têm texto: as escolhidas na ordem escolhida, depois as demais da mais nova para a mais antiga. */
    @Query(LINHA + "and a.texto is not null order by a.ordem asc nulls last, a.atualizadaEm desc, a.id")
    List<Linha> daEquipe();

    @Query("select a from AvaliacaoDaConsultoria a where a.publicar = true and a.texto is not null")
    List<AvaliacaoDaConsultoria> comTextoPublicado();
}
