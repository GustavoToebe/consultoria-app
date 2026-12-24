package br.com.treinos.api.posts;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PostEditorialRepository extends JpaRepository<PostEditorial, UUID> {

    @Query("select p from PostEditorial p order by p.atualizadoEm desc, p.id")
    List<PostEditorial> todos();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from PostEditorial p where p.id = :id")
    Optional<PostEditorial> buscarParaAlterar(UUID id);

    /** Algum aluno da consultoria com o nome completo (duas palavras ou mais) dentro do texto. */
    @Query("select count(a) from Aluno a where a.nome like '% %' and locate(lower(trim(a.nome)), lower(:texto)) > 0")
    long alunosCitados(String texto);
}
