package br.com.treinos.api.posts;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PostImagemRepository extends JpaRepository<PostImagem, UUID> {

    @Query("select i from PostImagem i where i.id = :id and i.postId = :postId")
    Optional<PostImagem> doPost(UUID postId, UUID id);

    @Query("select i.id from PostImagem i where i.postId = :postId")
    List<UUID> idsDoPost(UUID postId);

    /** As que nenhuma página usa. Só as antigas: a recém-enviada pode ser de uma edição que ainda não foi salva. */
    @Modifying
    @Query("delete from PostImagem i where i.postId = :postId and i.criadaEm < :antesDe and i.id not in :usadas")
    int apagarSemUso(UUID postId, Collection<UUID> usadas, Instant antesDe);
}
