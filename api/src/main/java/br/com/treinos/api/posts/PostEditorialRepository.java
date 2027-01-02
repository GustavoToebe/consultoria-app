package br.com.treinos.api.posts;

import br.com.treinos.api.posts.PostDtos.Situacao;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PostEditorialRepository extends JpaRepository<PostEditorial, UUID> {

    @Query("select p from PostEditorial p order by p.atualizadoEm desc, p.id")
    List<PostEditorial> todos();

    @Query("select p.id from PostEditorial p")
    List<UUID> ids();

    /** Sem carregar o post: quem for encerrá-lo trava e lê depois. */
    @Query("select count(p) > 0 from PostEditorial p where p.id = :id and p.geracaoSituacao = :gerando and p.geracaoEm < :limite")
    boolean geracaoParada(UUID id, Situacao gerando, Instant limite);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from PostEditorial p where p.id = :id")
    Optional<PostEditorial> buscarParaAlterar(UUID id);

    /**
     * Nomes dos alunos da consultoria, para recusar texto que os cite antes de ir à IA.
     * shortcut: compara em Java, lendo todos os nomes; levar à consulta quando uma consultoria passar de alguns milhares.
     */
    @Query("select a.nome from Aluno a where a.anonimizadoEm is null")
    List<String> nomesDeAlunos();
}
