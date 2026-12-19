package br.com.treinos.api.marcacaodieta;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Gravação idempotente da marcação do dia e da preferência do aluno. SQL nativo permitido no {@code ArquiteturaTest}: o
 * {@code @TenantId} não protege SQL nativo, então consultoria e aluno vão sempre explícitos, vindos da sessão.
 *
 * <p>Upsert pela chave {@code (aluno, dia)}: o dia inteiro é regravado e só vale se o {@code alterado_no_aparelho_em}
 * recebido for mais novo (o aparelho é o único autor), como a água. A preferência tem a mesma regra, pela chave
 * {@code aluno}. Também apaga as linhas do aluno na anonimização (as entidades são imutáveis). Os jsonb chegam já como texto.</p>
 *
 * <p>Não público: só o pacote {@code marcacaodieta} usa.</p>
 */
@Component
class MarcacaoDaDietaUpsert {

    record Chave(UUID alunoId, LocalDate data) {
    }

    private static final String SQL_DIA = """
            insert into marcacao_da_dieta (id, consultoria_id, aluno_id, data, refeicoes_marcadas, refeicoes, alterado_no_aparelho_em)
            values (?, ?, ?, ?, cast(? as jsonb), cast(? as jsonb), ?)
            on conflict (aluno_id, data) do update set
              refeicoes_marcadas = excluded.refeicoes_marcadas,
              refeicoes = excluded.refeicoes,
              alterado_no_aparelho_em = excluded.alterado_no_aparelho_em,
              atualizado_em = now()
            where excluded.alterado_no_aparelho_em > marcacao_da_dieta.alterado_no_aparelho_em
              and marcacao_da_dieta.consultoria_id = excluded.consultoria_id
            returning id
            """;

    private static final String SQL_PREFERENCIA = """
            insert into preferencia_de_marcacao (aluno_id, consultoria_id, ativa, alterado_no_aparelho_em)
            values (?, ?, ?, ?)
            on conflict (aluno_id) do update set
              ativa = excluded.ativa,
              alterado_no_aparelho_em = excluded.alterado_no_aparelho_em,
              atualizado_em = now()
            where excluded.alterado_no_aparelho_em > preferencia_de_marcacao.alterado_no_aparelho_em
              and preferencia_de_marcacao.consultoria_id = excluded.consultoria_id
            """;

    private final JdbcTemplate jdbc;

    MarcacaoDaDietaUpsert(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** {@code true} se gravou ou atualizou (o registro recebido era o mais recente); {@code false} se era antigo. */
    boolean gravar(UUID id, UUID consultoriaId, UUID alunoId, LocalDate data, String refeicoesMarcadasJson, String refeicoesJson,
                   Instant alteradoNoAparelhoEm) {
        List<UUID> gravados = jdbc.query(SQL_DIA, (rs, n) -> rs.getObject(1, UUID.class),
                id, consultoriaId, alunoId, data, refeicoesMarcadasJson, refeicoesJson, Timestamp.from(alteradoNoAparelhoEm));
        return !gravados.isEmpty();
    }

    /** Último a chegar vence; uma preferência mais antiga que a gravada é ignorada em silêncio. */
    void gravarPreferencia(UUID consultoriaId, UUID alunoId, boolean ativa, Instant alteradoNoAparelhoEm) {
        jdbc.update(SQL_PREFERENCIA, alunoId, consultoriaId, ativa, Timestamp.from(alteradoNoAparelhoEm));
    }

    /**
     * Ids do lote que já existem no banco, com a chave de cada um (em qualquer consultoria: um id gerado no aparelho que
     * colide com registro de outro aluno precisa ser recusado, não sobrescrito). Só devolve a chave para comparar.
     */
    Map<UUID, Chave> existentes(Collection<UUID> ids) {
        Map<UUID, Chave> mapa = new HashMap<>();
        if (ids.isEmpty()) {
            return mapa;
        }
        jdbc.query("select id, aluno_id, data from marcacao_da_dieta where id = any(?)",
                ps -> ps.setArray(1, ps.getConnection().createArrayOf("uuid", ids.toArray())),
                rs -> {
                    mapa.put(rs.getObject(1, UUID.class),
                            new Chave(rs.getObject(2, UUID.class), rs.getObject(3, LocalDate.class)));
                });
        return mapa;
    }

    /** Anonimização e "Excluir minha conta": a marcação e a preferência são dado de dieta e saem inteiras. */
    void apagarDoAluno(UUID consultoriaId, UUID alunoId) {
        jdbc.update("delete from marcacao_da_dieta where consultoria_id = ? and aluno_id = ?", consultoriaId, alunoId);
        jdbc.update("delete from preferencia_de_marcacao where consultoria_id = ? and aluno_id = ?", consultoriaId, alunoId);
    }
}
