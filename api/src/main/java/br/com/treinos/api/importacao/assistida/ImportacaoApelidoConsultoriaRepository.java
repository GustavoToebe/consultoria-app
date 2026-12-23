package br.com.treinos.api.importacao.assistida;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ImportacaoApelidoConsultoriaRepository extends JpaRepository<ImportacaoApelidoConsultoria, UUID> {

    interface ComNomeAtual {
        ImportacaoApelidoConsultoria getApelido();

        String getNomeAtual();
    }

    /** O Dicionário com o nome que o item da biblioteca tem hoje (o {@code @TenantId} filtra as três tabelas). */
    @Query("select a as apelido, coalesce(e.nome, f.nome, a.valorMapeado) as nomeAtual from ImportacaoApelidoConsultoria a "
            + "left join Exercicio e on e.id = a.referenciaId left join Alimento f on f.id = a.referenciaId "
            + "order by a.termoOriginal")
    List<ComNomeAtual> comNomeAtual();

    List<ImportacaoApelidoConsultoria> findByConsultoriaIdAndTipo(UUID consultoriaId, String tipo);

    Optional<ImportacaoApelidoConsultoria> findByConsultoriaIdAndTipoAndTermoNormalizado(UUID consultoriaId,
                                                                                       String tipo,
                                                                                       String termoNormalizado);

    Optional<ImportacaoApelidoConsultoria> findByIdAndConsultoriaId(UUID id, UUID consultoriaId);
}
