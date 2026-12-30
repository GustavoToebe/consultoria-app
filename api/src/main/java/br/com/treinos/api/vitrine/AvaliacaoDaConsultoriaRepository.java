package br.com.treinos.api.vitrine;

import br.com.treinos.api.comunidade.RegrasDoPerfil;
import br.com.treinos.api.vitrine.AvaliacaoDaConsultoria.Exibicao;
import br.com.treinos.api.web.FaixaDeData;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Avaliações da consultoria da sessão ({@code @TenantId}: outra consultoria não aparece, nem por id). */
public interface AvaliacaoDaConsultoriaRepository extends JpaRepository<AvaliacaoDaConsultoria, UUID> {

    record PorNota(int nota, long quantas) {
    }

    /** O nome do aluno só serve para montar como ele aparece; quem monta é {@link NomeNaPagina}. */
    record Linha(UUID id, int nota, String texto, Exibicao exibicao, boolean textoEscolhido, Instant atualizadaEm, String nomeDoAluno,
                 Instant alunoDesde, LocalDate nascimento) {

        /** Menor de idade, ou sem data de nascimento, é anônimo em toda leitura, mesmo que o guardado tenha nome. */
        Exibicao comoAparece() {
            return RegrasDoPerfil.maiorDeIdade(nascimento, FaixaDeData.hoje()) ? exibicao : Exibicao.ANONIMO;
        }
    }

    Optional<AvaliacaoDaConsultoria> findByAlunoId(UUID alunoId);

    @Modifying
    @Query("delete from AvaliacaoDaConsultoria a where a.alunoId = :alunoId")
    int apagarDoAluno(UUID alunoId);

    /** Se o aluno já teve algum plano publicado, de treino, dieta ou mobilidade. */
    @Query("select count(a) > 0 from Aluno a where a.id = :alunoId and ("
            + "exists (select t.id from PlanoTreino t where t.alunoId = a.id and t.versaoPublicada > 0) "
            + "or exists (select d.id from PlanoDieta d where d.alunoId = a.id and d.versaoPublicada > 0) "
            + "or exists (select m.id from PlanoMobilidade m where m.alunoId = a.id and m.versaoPublicada > 0))")
    boolean temPlanoPublicado(UUID alunoId);

    /** Grava ou (com nulos) revoga o link de retirada; 0 = o aluno não tem avaliação. Não mexe em {@code atualizadaEm}. */
    @Modifying
    @Query("update AvaliacaoDaConsultoria a set a.retiradaHash = :hash, a.retiradaExpiraEm = :expiraEm where a.alunoId = :alunoId")
    int guardarLink(UUID alunoId, String hash, Instant expiraEm);

    @Query("select a.alunoId from AvaliacaoDaConsultoria a where a.retiradaHash = :hash and a.retiradaExpiraEm > :agora")
    Optional<UUID> alunoDoLink(String hash, Instant agora);

    /** Todas as publicadas pelo aluno contam, com o texto escolhido ou não: a escolha da equipe não muda a nota. */
    @Query("select new br.com.treinos.api.vitrine.AvaliacaoDaConsultoriaRepository$PorNota(a.nota, count(a)) "
            + "from AvaliacaoDaConsultoria a where a.publicar = true group by a.nota")
    List<PorNota> porNota();

    String LINHA = "select new br.com.treinos.api.vitrine.AvaliacaoDaConsultoriaRepository$Linha(a.id, a.nota, a.texto, a.exibicao, "
            + "a.textoEscolhido, a.atualizadaEm, al.nome, al.criadoEm, al.dataNascimento) "
            + "from AvaliacaoDaConsultoria a, Aluno al where al.id = a.alunoId and a.publicar = true ";
    /**
     * O texto à mostra: escolhido pela equipe, de aluno ativo. Com o acesso desativado a avaliação fica: quem não entra mais no app a
     * retira pelo link enviado ao e-mail.
     */
    String A_MOSTRA = "and a.textoEscolhido = true and a.texto is not null and al.ativo = true and al.anonimizadoEm is null ";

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
