package br.com.treinos.api.ligacoes;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.Collection;
import java.util.UUID;

/**
 * Põe e tira a etiqueta da ligação nas séries, cardios e notas do aluno, e a trava por aluno entre quem liga e quem
 * sincroniza. SQL nativo permitido no {@code ArquiteturaTest}: consultoria e aluno vão sempre explícitos.
 */
@Component
public class EtiquetaDosRegistros {

    private static final String[] TABELAS = {"execucao_serie", "registro_cardio", "nota_de_exercicio"};

    private final JdbcTemplate jdbc;

    public EtiquetaDosRegistros(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * Até o fim da transação, ligar, desfazer e receber registros do mesmo aluno não se cruzam: senão uma série que chega
     * durante a ligação ficaria sem etiqueta. Quem trava vários, trava em ordem de id.
     */
    public void travar(Collection<UUID> alunoIds) {
        alunoIds.stream().sorted().forEach(id -> jdbc.query("select pg_advisory_xact_lock(hashtextextended(?, 0))",
                rs -> null, "ligacao:" + id));
    }

    /** Só o que ainda está sem exercício nos itens dados. Devolve quantas séries ganharam a etiqueta. */
    public int etiquetar(UUID consultoriaId, UUID alunoId, UUID planoVersaoId, Collection<UUID> exercicioUids,
                         UUID exercicioId, UUID ligacaoId) {
        int series = 0;
        for (String tabela : TABELAS) {
            int linhas = jdbc.update("update " + tabela + " set exercicio_id = ?, ligacao_id = ? where consultoria_id = ? "
                    + "and aluno_id = ? and plano_versao_id = ? and exercicio_uid = any(?) and exercicio_id is null", ps -> {
                ps.setObject(1, exercicioId);
                ps.setObject(2, ligacaoId);
                ps.setObject(3, consultoriaId);
                ps.setObject(4, alunoId);
                ps.setObject(5, planoVersaoId);
                uuids(ps, 6, exercicioUids);
            });
            if ("execucao_serie".equals(tabela)) {
                series = linhas;
            }
        }
        return series;
    }

    /** Volta a só texto o que estas ligações marcaram, e nada além. Devolve quantas séries perderam a etiqueta. */
    public int desetiquetar(UUID consultoriaId, UUID alunoId, Collection<UUID> ligacaoIds) {
        int series = 0;
        for (String tabela : TABELAS) {
            int linhas = jdbc.update("update " + tabela + " set exercicio_id = null, ligacao_id = null where consultoria_id = ? "
                    + "and aluno_id = ? and ligacao_id = any(?)", ps -> {
                ps.setObject(1, consultoriaId);
                ps.setObject(2, alunoId);
                uuids(ps, 3, ligacaoIds);
            });
            if ("execucao_serie".equals(tabela)) {
                series = linhas;
            }
        }
        return series;
    }

    private static void uuids(PreparedStatement ps, int posicao, Collection<UUID> ids) throws SQLException {
        ps.setArray(posicao, ps.getConnection().createArrayOf("uuid", ids.toArray()));
    }
}
