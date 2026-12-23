package br.com.treinos.api.comunidade;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ComunidadeMuralPostRepository extends JpaRepository<ComunidadeMuralPost, UUID> {

    /**
     * O mural visível. {@code tipos} vem sempre preenchido (todos, se não houve filtro); {@code busca} é o padrão de LIKE já sem
     * acento ({@code Buscas.padraoSemAcento}, {@code %} = tudo); {@code soDenunciados} (só a equipe) deixa os que têm denúncia.
     * Dois modos de mural (V082): {@code todosOsPods} (só a fila da equipe) não filtra o pod; senão {@code soGeral} traz
     * {@code pod_id is null} e, sem ele, só o {@code podId} (o chamador passa o UUID zero quando {@code soGeral}: sentinela em
     * vez de parâmetro nulo, que o JPQL não compara). {@code desde} (exclusivo) e {@code ate} (inclusivo) recortam por
     * {@code criadoEm}, também com sentinelas.
     */
    String DO_MURAL = " from ComunidadeMuralPost p where p.oculto = false and p.tipo in :tipos "
            + "and p.textoBusca like :busca escape '\\' "
            + "and (:todosOsPods = true or (:soGeral = true and p.podId is null) or (:soGeral = false and p.podId = :podId)) "
            + "and (:soDenunciados = false or exists (select 1 from ComunidadeMuralDenuncia d where d.postId = p.id)) "
            + "and p.criadoEm > :desde and p.criadoEm <= :ate";

    /** Fixados primeiro, depois os mais novos. */
    @Query(value = "select p" + DO_MURAL + " order by p.fixado desc, p.criadoEm desc, p.id desc",
            countQuery = "select count(p)" + DO_MURAL)
    Page<ComunidadeMuralPost> mural(Collection<String> tipos, String busca, boolean soDenunciados, boolean todosOsPods,
                                    boolean soGeral, UUID podId, Instant desde, Instant ate, Pageable pageable);

    /** Mais reações primeiro (todos os códigos somados), sem privilégio do fixado. */
    @Query(value = "select p" + DO_MURAL + " order by (select count(r) from ComunidadeMuralReacao r where r.postId = p.id) desc, "
            + "p.criadoEm desc, p.id desc", countQuery = "select count(p)" + DO_MURAL)
    Page<ComunidadeMuralPost> muralPorReacoes(Collection<String> tipos, String busca, boolean soDenunciados, boolean todosOsPods,
                                              boolean soGeral, UUID podId, Instant desde, Instant ate, Pageable pageable);

    /** Publicações por pod (qualquer uma, inclusive oculta, pois todas somem com o grupo); só as contagens saem daqui. */
    interface ContagemDoPod {
        UUID getPodId();
        long getTotal();
    }

    @Query("select p.podId as podId, count(p) as total from ComunidadeMuralPost p where p.podId is not null group by p.podId")
    List<ContagemDoPod> contagensDosPods();

    /**
     * Apaga em definitivo os posts do pod (excluir o grupo). Comentário, reação, foto, denúncia, enquete e capa saem em cascata
     * (V065, V068, V071, V072) e foto e capa do mural são bytea no banco, então não há objeto no R2 nem fila {@code foto_remocao}.
     */
    @Modifying(flushAutomatically = true)
    @Query("delete from ComunidadeMuralPost p where p.consultoriaId = :consultoriaId and p.podId = :podId")
    int apagarDoPod(UUID consultoriaId, UUID podId);

    /** Exportação LGPD: o que o usuário publicou, inclusive o que a moderação ocultou. */
    List<ComunidadeMuralPost> findTop5000ByAutorIdOrderByCriadoEmDesc(UUID autorId);

    /**
     * Trava a linha do post até o fim da transação (voto de enquete): serializa quem vota no mesmo post. O que depende do
     * estado (votos atuais) só é lido depois dele.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from ComunidadeMuralPost p where p.id = :id")
    Optional<ComunidadeMuralPost> travar(UUID id);
}
