package br.com.treinos.api.comunicacao.layouts;

import br.com.treinos.api.comunicacao.tags.TipoEnvio;
import br.com.treinos.api.comunicacao.tags.TipoLayout;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface LayoutEnvioRepository extends JpaRepository<LayoutEnvio, UUID> {

    @Query("select l from LayoutEnvio l order by l.padrao desc, lower(l.nome) asc")
    List<LayoutEnvio> listarTodos();

    @Query("select l from LayoutEnvio l where l.ativo = true order by l.padrao desc, lower(l.nome) asc")
    List<LayoutEnvio> listarAtivos();

    Optional<LayoutEnvio> findByTipoLayoutAndTipoEnvioAndPadraoTrue(TipoLayout tipoLayout, TipoEnvio tipoEnvio);

    boolean existsByNomeIgnoreCase(String nome);

    boolean existsByNomeIgnoreCaseAndIdNot(String nome, UUID id);
}
