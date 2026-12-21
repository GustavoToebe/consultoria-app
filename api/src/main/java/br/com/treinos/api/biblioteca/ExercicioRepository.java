package br.com.treinos.api.biblioteca;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

/** Já filtrado pela consultoria da sessão ({@code @TenantId}). */
public interface ExercicioRepository extends JpaRepository<Exercicio, UUID> {

    interface NomeAtivo { UUID getId(); String getNome(); String getGrupo(); }

    @Query("select e.id as id, e.nome as nome, e.grupoMuscular as grupo from Exercicio e where e.ativo = true and (:cardio is null or (:cardio = true and e.modalidade = CARDIO) or (:cardio = false and e.modalidade <> CARDIO)) order by lower(e.nome), e.id")
    List<NomeAtivo> nomesParaSugerir(Boolean cardio);

    @Query("select e from Exercicio e where e.ativo = true and lower(e.nome) like :padrao escape '\\' "
            + "order by lower(e.nome)")
    List<Exercicio> buscarAtivos(String padrao);

    /** Todos os ativos da consultoria (o isolamento é do {@code @TenantId}); a página filtra em memória, sem acento. */
    @Query("select e from Exercicio e where e.ativo = true order by lower(e.nome), e.id")
    List<Exercicio> todosAtivos();

    @Query("select count(e) > 0 from Exercicio e where e.ativo = true and lower(e.nome) = :nome and e.id <> :exceto")
    boolean existeNomeAtivo(String nome, UUID exceto);

    @Query("select lower(e.nome) from Exercicio e where e.ativo = true")
    List<String> nomesAtivos();

    /** Todos os nomes, inclusive os excluídos (inativos), em minúsculas: o cardio padrão não volta o que o treinador excluiu. */
    @Query("select lower(e.nome) from Exercicio e")
    List<String> todosOsNomes();

    List<Exercicio> findByIdIn(Collection<UUID> ids);

    /** Ativos e arquivados com o grupo (sem espaço nas pontas, como a tela o vê) em {@code origem} e diferente do destino. */
    @Query("select e from Exercicio e where trim(e.grupoMuscular) in :origem and trim(e.grupoMuscular) <> :destino")
    List<Exercicio> comGrupoParaUnir(Collection<String> origem, String destino);
}
