package br.com.treinos.api.pagamentos;

import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/**
 * O responsável e a porcentagem de antes de cada troca (V671), para o repasse de um mês fechado não mudar. Toda troca de um
 * dos dois passa por aqui, na mesma transação dela. SQL nativo: a consultoria vai em cada consulta.
 */
@Component
public class HistoricoDoRepasse {

    private final JdbcTemplate banco;

    HistoricoDoRepasse(JdbcTemplate banco) {
        this.banco = banco;
    }

    /** {@code anterior} nulo é "sem responsável". */
    public void responsavelAte(UUID alunoId, UUID anterior) {
        banco.update("insert into repasse_anterior (consultoria_id, ate_mes, aluno_id, responsavel_id) "
                + "values (?, ?, ?, ?) on conflict do nothing", TenantContext.get(), mesFechado(), alunoId, anterior);
    }

    /** {@code anterior} nulo é "sem porcentagem"; {@code desde} é o primeiro mês que a porcentagem nova alcança. */
    void percentualAte(UUID membroId, BigDecimal anterior, YearMonth desde) {
        banco.update("insert into repasse_anterior (consultoria_id, ate_mes, membro_id, percentual) "
                + "values (?, ?, ?, ?) on conflict do nothing", TenantContext.get(), desde.minusMonths(1).atDay(1), membroId,
                anterior);
    }

    /** Já houve troca de porcentagem deste membro (definir a primeira e tirar também contam). */
    boolean trocouPercentual(UUID membroId) {
        return Boolean.TRUE.equals(banco.queryForObject("select exists (select 1 from repasse_anterior "
                + "where consultoria_id = ? and membro_id = ?)", Boolean.class, TenantContext.get(), membroId));
    }

    /** A porcentagem começou em {@code desde}: o que torna seguro repetir o pedido da primeira definição. */
    boolean comecouEm(UUID membroId, YearMonth desde) {
        return Boolean.TRUE.equals(banco.queryForObject("select exists (select 1 from repasse_anterior "
                + "where consultoria_id = ? and membro_id = ? and ate_mes = ? and percentual is null)", Boolean.class,
                TenantContext.get(), membroId, desde.minusMonths(1).atDay(1)));
    }

    /** Alunos cujo responsável no mês não é o de hoje; o valor nulo é "sem responsável". */
    Map<UUID, UUID> responsaveisEm(YearMonth mes) {
        Map<UUID, UUID> valia = new HashMap<>();
        banco.query("select distinct on (aluno_id) aluno_id, responsavel_id from repasse_anterior "
                        + "where consultoria_id = ? and aluno_id is not null and ate_mes >= ? order by aluno_id, ate_mes",
                linha -> { valia.put(linha.getObject(1, UUID.class), linha.getObject(2, UUID.class)); },
                TenantContext.get(), mes.atDay(1));
        return valia;
    }

    /** Membros cuja porcentagem no mês não é a de hoje; o valor nulo é "sem porcentagem". */
    Map<UUID, BigDecimal> percentuaisEm(YearMonth mes) {
        Map<UUID, BigDecimal> valia = new HashMap<>();
        banco.query("select distinct on (membro_id) membro_id, percentual from repasse_anterior "
                        + "where consultoria_id = ? and membro_id is not null and ate_mes >= ? order by membro_id, ate_mes",
                linha -> { valia.put(linha.getObject(1, UUID.class), linha.getBigDecimal(2)); },
                TenantContext.get(), mes.atDay(1));
        return valia;
    }

    /** O último mês que a troca de agora não alcança (a troca vale do mês atual em diante). */
    private static LocalDate mesFechado() {
        return YearMonth.now(Fuso.BRASILIA).minusMonths(1).atDay(1);
    }
}
