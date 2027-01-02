package br.com.treinos.api.execucao;

import br.com.treinos.api.execucao.dto.ExecucaoDtos.CargaExtra;
import tools.jackson.databind.json.JsonMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Gravação idempotente do registro do aluno. SQL nativo permitido no {@code ArquiteturaTest}: o
 * {@code @TenantId} não protege SQL nativo, então consultoria e aluno vão sempre explícitos, vindos da sessão.
 *
 * <p>Upsert pela chave {@code (aluno, versão, série, dia)}: mesmo registro reenviado não duplica; só atualiza se o
 * {@code alterado_no_aparelho_em} recebido for mais novo (o aparelho é o único autor). As etapas da série (Cluster,
 * Rest-pause) são trocadas inteiras junto com o resto da linha: nunca uma fusão parcial de duas listas.</p>
 *
 * <p>Não público: só o pacote {@code execucao} usa, inclusive o {@code SeedHistoricoDemo} (dados de demonstração com datas
 * passadas, que a API recusa); nenhuma rota usa.</p>
 */
@Component
class ExecucaoUpsert {

    record Chave(UUID alunoId, UUID planoVersaoId, UUID serieUid, LocalDate data) {
    }

    /** Registro já no banco: a chave (para recusar colisão de id) e o exercício gravado (reenvio de troca já aceita). */
    record Gravado(Chave chave, UUID exercicioId) {
    }

    /**
     * @param etapasJson etapas já conferidas e em ordem de posição, em JSON; nulo = série registrada inteira
     * @param montagemJson montagem do aparelho já conferida, em JSON; nulo = sem aparelho
     */
    record Linha(UUID id, UUID consultoriaId, UUID alunoId, UUID planoVersaoId, UUID sessaoUid, UUID exercicioUid,
                 UUID serieUid, UUID exercicioId, boolean serieTrabalho, LocalDate data, BigDecimal carga,
                 String unidade, Integer repeticoes, boolean concluida, String observacao,
                 Instant alteradoNoAparelhoEm, boolean contaNoProgresso, String etapasJson,
                 BigDecimal referenciaCarga, String referenciaOrigem, Integer placas, BigDecimal pesoDaPlacaKg,
                 CargaExtra cargaExtra, String montagemJson, boolean planoAnterior, UUID ligacaoId) {
    }

    // Placas, peso e carga extra entram também no update: editar de kg para placas, ou remover o extra, não pode deixar valor velho.
    private static final String SQL = """
            insert into execucao_serie (id, consultoria_id, aluno_id, plano_versao_id, sessao_uid, exercicio_uid,
              serie_uid, exercicio_id, serie_trabalho, data, carga, unidade, repeticoes, concluida, observacao,
              alterado_no_aparelho_em, conta_no_progresso, etapas, referencia_carga, referencia_origem, placas,
              peso_da_placa_kg, carga_base_valor, carga_base_unidade, carga_adicional_valor, carga_adicional_unidade,
              montagem, carga_adicional_anilhas, plano_anterior, ligacao_id)
            values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, cast(? as jsonb), ?, ?, ?, ?, ?, ?, ?, ?, cast(? as jsonb), cast(? as jsonb), ?, ?)
            on conflict (aluno_id, plano_versao_id, serie_uid, data) do update set
              exercicio_id = excluded.exercicio_id,
              ligacao_id = excluded.ligacao_id,
              carga = excluded.carga,
              unidade = excluded.unidade,
              repeticoes = excluded.repeticoes,
              concluida = excluded.concluida,
              observacao = excluded.observacao,
              alterado_no_aparelho_em = excluded.alterado_no_aparelho_em,
              conta_no_progresso = excluded.conta_no_progresso,
              etapas = excluded.etapas,
              referencia_carga = excluded.referencia_carga,
              referencia_origem = excluded.referencia_origem,
              placas = excluded.placas,
              peso_da_placa_kg = excluded.peso_da_placa_kg,
              carga_base_valor = excluded.carga_base_valor,
              carga_base_unidade = excluded.carga_base_unidade,
              carga_adicional_valor = excluded.carga_adicional_valor,
              carga_adicional_unidade = excluded.carga_adicional_unidade,
              montagem = excluded.montagem,
              carga_adicional_anilhas = excluded.carga_adicional_anilhas,
              recebido_em = now()
            where excluded.alterado_no_aparelho_em > execucao_serie.alterado_no_aparelho_em
              and execucao_serie.consultoria_id = excluded.consultoria_id
            returning id
            """;

    private static final JsonMapper JSON = JsonMapper.builder().build();

    private final JdbcTemplate jdbc;

    ExecucaoUpsert(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Só tira o ✓: carga, observação e o resto ficam como estão. Marca mais nova que {@code quando} não muda. */
    void desmarcar(UUID consultoriaId, UUID alunoId, UUID planoVersaoId, UUID serieUid, LocalDate data, Instant quando) {
        jdbc.update("update execucao_serie set concluida = false, alterado_no_aparelho_em = ?, recebido_em = now() "
                + "where consultoria_id = ? and aluno_id = ? and plano_versao_id = ? and serie_uid = ? and data = ? "
                + "and concluida and alterado_no_aparelho_em < ?", Timestamp.from(quando), consultoriaId, alunoId, planoVersaoId,
                serieUid, data, Timestamp.from(quando));
    }

    /** @return {@code true} se gravou (novo ou mais recente); {@code false} se o registro recebido era antigo. */
    boolean gravar(Linha l) {
        List<UUID> gravados = jdbc.query(SQL, (rs, n) -> rs.getObject(1, UUID.class),
                l.id(), l.consultoriaId(), l.alunoId(), l.planoVersaoId(), l.sessaoUid(), l.exercicioUid(),
                l.serieUid(), l.exercicioId(), l.serieTrabalho(), l.data(), l.carga(), l.unidade(), l.repeticoes(),
                l.concluida(), l.observacao(), Timestamp.from(l.alteradoNoAparelhoEm()), l.contaNoProgresso(),
                l.etapasJson(), l.referenciaCarga(), l.referenciaOrigem(), l.placas(), l.pesoDaPlacaKg(),
                l.cargaExtra() == null ? null : l.cargaExtra().base().valor(),
                l.cargaExtra() == null ? null : l.cargaExtra().base().unidade(),
                l.cargaExtra() == null ? null : l.cargaExtra().adicional().valor(),
                l.cargaExtra() == null ? null : l.cargaExtra().adicional().unidade(),
                l.montagemJson(),
                l.cargaExtra() == null || l.cargaExtra().anilhas() == null ? null : JSON.writeValueAsString(l.cargaExtra().anilhas()),
                l.planoAnterior(), l.ligacaoId());
        return !gravados.isEmpty();
    }

    /**
     * Ids do lote que já existem no banco, com a chave de cada um (em qualquer consultoria: um id gerado no aparelho
     * que colide com registro de outro aluno precisa ser recusado, não sobrescrito). Só devolve a chave e o exercício gravado,
     * para comparar.
     */
    Map<UUID, Gravado> existentes(Collection<UUID> ids) {
        Map<UUID, Gravado> mapa = new HashMap<>();
        if (ids.isEmpty()) {
            return mapa;
        }
        jdbc.query("select id, aluno_id, plano_versao_id, serie_uid, data, exercicio_id from execucao_serie where id = any(?)",
                ps -> ps.setArray(1, ps.getConnection().createArrayOf("uuid", ids.toArray())),
                rs -> {
                    mapa.put(rs.getObject(1, UUID.class), new Gravado(new Chave(rs.getObject(2, UUID.class),
                            rs.getObject(3, UUID.class), rs.getObject(4, UUID.class),
                            rs.getObject(5, LocalDate.class)), rs.getObject(6, UUID.class)));
                });
        return mapa;
    }
}
