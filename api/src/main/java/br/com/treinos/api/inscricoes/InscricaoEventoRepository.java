package br.com.treinos.api.inscricoes;

import br.com.treinos.api.inscricoes.Crm.TipoEvento;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

/** Eventos da consultoria da sessão ({@code @TenantId}). */
public interface InscricaoEventoRepository extends JpaRepository<InscricaoEvento, UUID> {

    /** Os mais recentes primeiro (o detalhe mostra até o limite pedido). */
    List<InscricaoEvento> findByInscricaoIdOrderByCriadoEmDesc(UUID inscricaoId, Pageable limite);

    boolean existsByInscricaoIdAndDetalheAndCriadoEmAfter(UUID inscricaoId, String detalhe, Instant desde);

    /** Contagem por tipo, para (situação/encerramento) e motivo no período (indicadores). */
    record PorChave(String para, String motivo, long quantidade) {
    }

    /** Entrada e primeiro contato registrado de uma inscrição. */
    record PrimeiroContato(Instant criadaEm, Instant contatoEm) {
    }

    /** Entradas do período com mensagem preparada ou saída de "Nova" para atendimento no primeiro ciclo. */
    @Query("select new br.com.treinos.api.inscricoes.InscricaoEventoRepository$PrimeiroContato(i.criadaEm, min(e.criadoEm)) "
            + "from Inscricao i join InscricaoEvento e on e.inscricaoId = i.id and e.consultoriaId = i.consultoriaId "
            + "where i.criadaEm >= :inicio and i.criadaEm < :fim and e.ciclo = 1 and (e.tipo = :mensagem "
            + "or (e.tipo = :etapa and e.de = 'NOVA' and e.para in ('EM_CONTATO', 'EM_NEGOCIACAO'))) "
            + "group by i.id, i.criadaEm")
    List<PrimeiroContato> primeirosContatos(Instant inicio, Instant fim, TipoEvento mensagem, TipoEvento etapa,
                                            Pageable limite);

    /** Quais destas têm um evento deste tipo no ciclo atual. */
    @Query("select e.inscricaoId from InscricaoEvento e join Inscricao i on i.id = e.inscricaoId "
            + "and i.consultoriaId = e.consultoriaId where i.id in :ids and e.ciclo = i.ciclo and e.tipo = :tipo")
    List<UUID> comEventoNoCiclo(TipoEvento tipo, Collection<UUID> ids);

    @Query("select new br.com.treinos.api.inscricoes.InscricaoEventoRepository$PorChave(e.para, e.motivo, count(e)) "
            + "from InscricaoEvento e where e.tipo = :tipo and e.criadoEm >= :inicio and e.criadoEm < :fim "
            + "group by e.para, e.motivo")
    List<PorChave> contarNoPeriodo(TipoEvento tipo, Instant inicio, Instant fim);
}
