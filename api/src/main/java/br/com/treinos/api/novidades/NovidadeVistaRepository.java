package br.com.treinos.api.novidades;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.UUID;

/** Novidades vistas, já filtradas pela consultoria ({@code @TenantId}); sempre com o usuário da sessão explícito. */
public interface NovidadeVistaRepository extends JpaRepository<NovidadeVista, NovidadeVista.Chave> {

    @Query("select v.novidadeId from NovidadeVista v where v.usuarioId = :usuarioId order by v.novidadeId")
    List<String> idsDoUsuario(UUID usuarioId);
}
