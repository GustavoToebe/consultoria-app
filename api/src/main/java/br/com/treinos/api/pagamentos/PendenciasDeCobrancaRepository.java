package br.com.treinos.api.pagamentos;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Leitura das pendências de cobrança, filtrada pela consultoria da sessão ({@code @TenantId} das três entidades). */
interface PendenciasDeCobrancaRepository extends Repository<CobrancaAluno, UUID> {

    interface Vencida {
        UUID getCobrancaId();

        UUID getAlunoId();

        String getAlunoNome();

        LocalDate getVencimento();

        /** O envio do lembrete DEPOIS, quando ele saiu; nulo sem lembrete enviado. */
        Instant getEnviadoEm();
    }

    /**
     * As cobranças ABERTAS vencidas (antes de {@code hoje}) de alunos ativos e não anonimizados, com o lembrete DEPOIS ENVIADO
     * de cada uma (no máximo um, pelo {@code ux_lembrete_cobranca_tipo}). O escopo "meus" é o mesmo dos inadimplentes. Sem o
     * aviso de atraso ligado só interessam as que têm o lembrete; com ele, também as vencidas até {@code limiteDoAtraso}.
     * Mais antigas primeiro.
     */
    @Query("select c.id as cobrancaId, c.alunoId as alunoId, a.nome as alunoNome, c.vencimento as vencimento, "
            + "l.enviadoEm as enviadoEm "
            + "from CobrancaAluno c join Aluno a on a.id = c.alunoId "
            + "left join LembreteDeCobranca l on l.cobrancaId = c.id and l.tipo = :depois and l.situacao = :enviado "
            + "where c.situacao = :aberta and c.vencimento < :hoje and a.ativo = true and a.anonimizadoEm is null "
            + "and (:responsavelId is null or a.responsavelId = :responsavelId) "
            + "and (l.id is not null or (:atrasoLigado = true and c.vencimento <= :limiteDoAtraso)) "
            + "order by c.vencimento asc, c.id asc")
    List<Vencida> vencidas(CobrancaAluno.Situacao aberta, LocalDate hoje, TipoDeLembrete depois,
                           LembreteDeCobranca.Situacao enviado, boolean atrasoLigado, LocalDate limiteDoAtraso,
                           UUID responsavelId);
}
