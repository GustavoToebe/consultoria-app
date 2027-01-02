package br.com.treinos.api.cardio;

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
 * Gravação idempotente do registro de cardio. SQL nativo permitido no {@code ArquiteturaTest}: o {@code @TenantId} não protege
 * SQL nativo, então consultoria e aluno vão sempre explícitos, vindos da sessão.
 *
 * <p>Do plano, upsert pela chave natural {@code (consultoria, aluno, versão, série, dia)}; avulso, pelo id. Os dois só atualizam
 * se o {@code alterado_no_aparelho_em} recebido for mais novo. Remover só marca {@code removido}.</p>
 */
@Component
class CardioUpsert {

    /** Identidade de um id gravado: do plano, a chave natural; avulso, só o aluno (a data pode ser corrigida). */
    record Chave(UUID alunoId, UUID planoVersaoId, UUID serieUid, LocalDate data) {
        static Chave de(UUID alunoId, UUID planoVersaoId, UUID serieUid, LocalDate data) {
            return new Chave(alunoId, planoVersaoId, serieUid, serieUid == null ? null : data);
        }
    }

    record Gravado(Chave chave, UUID exercicioId) {
    }

    private static final String INSERIR = """
            insert into registro_cardio (id, consultoria_id, aluno_id, data, tipo, plano_versao_id, sessao_uid, exercicio_uid,
              serie_uid, exercicio_id, duracao_seg, distancia_m, inclinacao, nivel, andares, batimento_medio, calorias, esforco,
              alterado_no_aparelho_em, plano_anterior, ligacao_id)
            values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """;

    private static final String ATUALIZAR = """
             do update set data = excluded.data, tipo = excluded.tipo, sessao_uid = excluded.sessao_uid,
              exercicio_uid = excluded.exercicio_uid, exercicio_id = excluded.exercicio_id, ligacao_id = excluded.ligacao_id,
              duracao_seg = excluded.duracao_seg,
              distancia_m = excluded.distancia_m, inclinacao = excluded.inclinacao, nivel = excluded.nivel,
              andares = excluded.andares, batimento_medio = excluded.batimento_medio, calorias = excluded.calorias,
              esforco = excluded.esforco, removido = false, alterado_no_aparelho_em = excluded.alterado_no_aparelho_em,
              recebido_em = now()
            where excluded.alterado_no_aparelho_em > registro_cardio.alterado_no_aparelho_em
            """;

    private static final String DO_PLANO = INSERIR
            + "on conflict (consultoria_id, aluno_id, plano_versao_id, serie_uid, data) where serie_uid is not null"
            + ATUALIZAR + " returning id";

    private static final String AVULSO = INSERIR + "on conflict (id)" + ATUALIZAR
            + " and registro_cardio.consultoria_id = excluded.consultoria_id and registro_cardio.aluno_id = excluded.aluno_id"
            + " and registro_cardio.serie_uid is null returning id";

    private final JdbcTemplate jdbc;

    CardioUpsert(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** @return {@code true} se gravou (novo ou mais recente); {@code false} se o registro recebido era antigo. */
    boolean gravar(UUID consultoriaId, UUID alunoId, CardioDtos.Registro r, String tipo, UUID exercicioId,
                   LimitesDoCardio.Valores v, boolean planoAnterior, UUID ligacaoId) {
        return !jdbc.query(r.serieUid() == null ? AVULSO : DO_PLANO, (rs, n) -> rs.getObject(1, UUID.class),
                r.id(), consultoriaId, alunoId, r.data(), tipo, r.planoVersaoId(), r.sessaoUid(), r.exercicioUid(),
                r.serieUid(), exercicioId, v.duracaoSeg(), v.distanciaM(), v.inclinacao(), v.nivel(), v.andares(),
                v.batimentoMedio(), v.calorias(), v.esforco(), Timestamp.from(r.alteradoNoAparelhoEm()), planoAnterior, ligacaoId).isEmpty();
    }

    /** Conta também os removidos: apagar e criar de novo não abre espaço. */
    int avulsosDoDia(UUID consultoriaId, UUID alunoId, LocalDate data) {
        return jdbc.queryForObject("select count(*) from registro_cardio where consultoria_id = ? and aluno_id = ? and data = ? "
                + "and serie_uid is null", Integer.class, consultoriaId, alunoId, data);
    }

    boolean existeDoPlano(UUID consultoriaId, UUID alunoId, UUID planoVersaoId, UUID serieUid, LocalDate data) {
        return Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from registro_cardio where consultoria_id = ? "
                + "and aluno_id = ? and plano_versao_id = ? and serie_uid = ? and data = ?)", Boolean.class,
                consultoriaId, alunoId, planoVersaoId, serieUid, data));
    }

    boolean removerDoPlano(UUID consultoriaId, UUID alunoId, UUID planoVersaoId, UUID serieUid, LocalDate data, Instant quando) {
        return jdbc.update("update registro_cardio set removido = true, alterado_no_aparelho_em = ?, recebido_em = now() "
                + "where consultoria_id = ? and aluno_id = ? and plano_versao_id = ? and serie_uid = ? and data = ? "
                + "and alterado_no_aparelho_em < ?", Timestamp.from(quando), consultoriaId, alunoId, planoVersaoId, serieUid, data,
                Timestamp.from(quando)) > 0;
    }

    boolean removerAvulso(UUID consultoriaId, UUID alunoId, UUID id, Instant quando) {
        return jdbc.update("update registro_cardio set removido = true, alterado_no_aparelho_em = ?, recebido_em = now() "
                + "where consultoria_id = ? and aluno_id = ? and id = ? and serie_uid is null and alterado_no_aparelho_em < ?",
                Timestamp.from(quando), consultoriaId, alunoId, id, Timestamp.from(quando)) > 0;
    }

    /**
     * Ids do lote que já existem no banco (em qualquer consultoria: um id gerado no aparelho que colide com registro de outro
     * aluno precisa ser recusado, não sobrescrito). Só devolve a chave e o exercício gravado, para comparar.
     */
    Map<UUID, Gravado> existentes(Collection<UUID> ids) {
        Map<UUID, Gravado> mapa = new HashMap<>();
        if (ids.isEmpty()) {
            return mapa;
        }
        jdbc.query("select id, aluno_id, plano_versao_id, serie_uid, data, exercicio_id from registro_cardio where id = any(?)",
                ps -> ps.setArray(1, ps.getConnection().createArrayOf("uuid", List.copyOf(ids).toArray())),
                rs -> {
                    mapa.put(rs.getObject(1, UUID.class), new Gravado(Chave.de(rs.getObject(2, UUID.class),
                            rs.getObject(3, UUID.class), rs.getObject(4, UUID.class), rs.getObject(5, LocalDate.class)),
                            rs.getObject(6, UUID.class)));
                });
        return mapa;
    }
}
