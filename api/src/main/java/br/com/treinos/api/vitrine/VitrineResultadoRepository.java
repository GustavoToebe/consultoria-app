package br.com.treinos.api.vitrine;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Antes e depois da consultoria da sessão ({@code @TenantId}). Quem lê para mostrar passa por {@link #VISIVEL}: a autorização é conferida
 * de novo a cada leitura, além de o resultado ser apagado quando o aluno a tira. As listas não carregam os bytes.
 */
public interface VitrineResultadoRepository extends JpaRepository<VitrineResultado, UUID> {

    record Linha(UUID id, int intervaloDias, String nomeDoAluno) {
    }

    String VISIVEL = "from VitrineResultado r, Aluno al where al.id = r.alunoId and al.ativo = true and al.anonimizadoEm is null "
            + "and al.fotosNaPaginaEm is not null";
    String LINHA = "select new br.com.treinos.api.vitrine.VitrineResultadoRepository$Linha(r.id, r.intervaloDias, al.nome) ";
    String NA_ORDEM = " order by r.ordem, r.id";

    @Query(LINHA + VISIVEL + NA_ORDEM)
    List<Linha> visiveis();

    @Query(LINHA + VISIVEL + " and r.alunoId = :alunoId" + NA_ORDEM)
    List<Linha> doAluno(UUID alunoId);

    @Query("select r.jpeg " + VISIVEL + " and r.id = :id")
    Optional<byte[]> jpegVisivel(UUID id);

    @Query("select r.jpeg " + VISIVEL + " and r.id = :id and r.alunoId = :alunoId")
    Optional<byte[]> jpegDoAluno(UUID id, UUID alunoId);

    @Query("select coalesce(max(r.ordem), -1) from VitrineResultado r")
    int maiorOrdem();

    @Modifying
    @Query("update VitrineResultado r set r.ordem = :ordem where r.id = :id")
    int posicionar(UUID id, int ordem);

    @Modifying
    @Query("delete from VitrineResultado r where r.id = :id")
    int apagar(UUID id);

    @Modifying
    @Query("delete from VitrineResultado r where r.id = :id and r.alunoId = :alunoId")
    int apagarUmDoAluno(UUID id, UUID alunoId);

    @Modifying
    @Query("delete from VitrineResultado r where r.alunoId = :alunoId")
    int apagarDoAluno(UUID alunoId);

    /** Foto de origem excluída: o que foi feito com ela sai junto. */
    @Modifying
    @Query("delete from VitrineResultado r where r.antesFotoId = :fotoId or r.depoisFotoId = :fotoId")
    int apagarDaFoto(UUID fotoId);
}
