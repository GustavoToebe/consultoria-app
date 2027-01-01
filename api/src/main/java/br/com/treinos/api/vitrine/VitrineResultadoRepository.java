package br.com.treinos.api.vitrine;

import br.com.treinos.api.comunidade.RegrasDoPerfil;
import br.com.treinos.api.web.FaixaDeData;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Antes e depois da consultoria da sessão ({@code @TenantId}). Quem lê para mostrar passa por {@link #VISIVEL}: a autorização é conferida
 * de novo a cada leitura, além de o resultado ser apagado quando o aluno a tira. Menor de idade ou aluno sem data de nascimento nunca
 * aparece ({@code nascidoAte}, ver {@link #adultos}), nem foto tirada antes dos 18. Com o acesso desativado o que já está na página fica
 * (quem não entra mais retira pelo link do e-mail). As listas não carregam os bytes.
 */
public interface VitrineResultadoRepository extends JpaRepository<VitrineResultado, UUID> {

    record Linha(UUID id, UUID alunoId, int intervaloDias, boolean comRosto, String nomeDoAluno) {
    }

    String VISIVEL = "from VitrineResultado r, Aluno al where al.id = r.alunoId and al.ativo = true and al.anonimizadoEm is null "
            + "and al.fotosNaPaginaEm is not null and al.dataNascimento <= :nascidoAte "
            // Maior também no dia da foto mais antiga: a data de nascimento corrigida depois não republica.
            + "and al.dataNascimento <= r.antesEm - 18 year "
            + "and (r.comRosto = false or al.rostoNaPagina = true)";
    String LINHA = "select new br.com.treinos.api.vitrine.VitrineResultadoRepository$Linha(r.id, r.alunoId, r.intervaloDias, "
            + "r.comRosto, al.nome) ";
    String NA_ORDEM = " order by r.ordem, r.id";

    /** O {@code nascidoAte} de hoje: foto de corpo só de maior de idade. */
    static LocalDate adultos() {
        return RegrasDoPerfil.nascidoAte(FaixaDeData.hoje());
    }

    @Query(LINHA + VISIVEL + NA_ORDEM)
    List<Linha> visiveis(LocalDate nascidoAte);

    @Query(LINHA + VISIVEL + " and r.alunoId = :alunoId" + NA_ORDEM)
    List<Linha> doAluno(UUID alunoId, LocalDate nascidoAte);

    @Query("select r.jpeg " + VISIVEL + " and r.id = :id")
    Optional<byte[]> jpegVisivel(UUID id, LocalDate nascidoAte);

    @Query("select r.jpeg " + VISIVEL + " and r.id = :id and r.alunoId = :alunoId")
    Optional<byte[]> jpegDoAluno(UUID id, UUID alunoId, LocalDate nascidoAte);

    boolean existsByAntesFotoIdAndDepoisFotoId(UUID antesFotoId, UUID depoisFotoId);

    /** O teto conta só o que aparece: o escondido a equipe não vê nem consegue remover. */
    @Query("select count(r.id) " + VISIVEL)
    long quantosVisiveis(LocalDate nascidoAte);

    @Query("select coalesce(max(r.ordem), -1) from VitrineResultado r")
    int maiorOrdem();

    @Modifying
    @Query("update VitrineResultado r set r.ordem = :ordem where r.id = :id")
    int posicionar(UUID id, int ordem);

    @Modifying
    @Query("delete from VitrineResultado r where r.id = :id and r.alunoId = :alunoId")
    int apagarUmDoAluno(UUID id, UUID alunoId);

    @Modifying
    @Query("delete from VitrineResultado r where r.alunoId = :alunoId")
    int apagarDoAluno(UUID alunoId);

    /** O aluno tirou o rosto: o que foi feito contando com ele sai de vez. */
    @Modifying
    @Query("delete from VitrineResultado r where r.alunoId = :alunoId and r.comRosto = true")
    int apagarComRostoDoAluno(UUID alunoId);

    /** Foto de origem excluída: o que foi feito com ela sai junto. */
    @Modifying
    @Query("delete from VitrineResultado r where r.antesFotoId = :fotoId or r.depoisFotoId = :fotoId")
    int apagarDaFoto(UUID fotoId);

    @Query("select new br.com.treinos.api.vitrine.ConsultoriaPublicaDtos$AlunoAutorizado(al.id, al.nome, al.rostoNaPagina) "
            + "from Aluno al where al.fotosNaPaginaEm is not null and al.ativo = true and al.anonimizadoEm is null "
            + "and al.dataNascimento <= :nascidoAte and (al.acessoDesativadoMotivo is null "
            + "or al.acessoDesativadoMotivo <> br.com.treinos.api.alunos.MotivoDoAcessoDesativado.MANUAL) order by lower(al.nome), al.id")
    List<ConsultoriaPublicaDtos.AlunoAutorizado> autorizados(LocalDate nascidoAte);

    /** Exportação do titular: o que existe dele, sem a imagem. */
    record Exportado(int intervaloDias, boolean comRosto, Instant criadoEm) {
    }

    @Query("select new br.com.treinos.api.vitrine.VitrineResultadoRepository$Exportado(r.intervaloDias, r.comRosto, r.criadoEm) "
            + "from VitrineResultado r where r.alunoId = :alunoId order by r.criadoEm, r.id")
    List<Exportado> paraExportar(UUID alunoId);
}
