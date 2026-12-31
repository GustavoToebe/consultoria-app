package br.com.treinos.api.sessoesconcluidas;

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
 * Gravação idempotente da sessão concluída pelo aluno. SQL nativo permitido no {@code ArquiteturaTest}: o
 * {@code @TenantId} não protege SQL nativo, então consultoria e aluno vão sempre explícitos, vindos da sessão.
 *
 * <p>Upsert pela chave {@code (aluno, versão, sessão, dia)}: o mesmo registro reenviado não duplica, e reabrir é o mesmo
 * registro com {@code concluida = false}. Só atualiza se o {@code alterado_no_aparelho_em} recebido for mais novo (o
 * aparelho é o único autor), como o {@code MobilidadeRegistroUpsert}. Nada aqui entra em log: o comentário e o nome do treino
 * são sensíveis.</p>
 *
 * <p>Também conta, só para leitura, as mídias {@code OK} não apagadas de cada sessão ({@code sessao_midia}, V199), filtrando consultoria e
 * aluno; a entidade e as rotas da mídia são do pacote {@code fotos}.</p>
 *
 * <p>Não público: só o pacote {@code sessoesconcluidas} usa.</p>
 */
@Component
class SessaoConcluidaUpsert {

    record Chave(UUID alunoId, UUID planoVersaoId, UUID sessaoUid, LocalDate data) {
    }

    /** O {@code toString} deixa o comentário e o nome de fora: records imprimem todos os campos. */
    record Linha(UUID id, UUID consultoriaId, UUID alunoId, UUID planoVersaoId, UUID sessaoUid, LocalDate data,
                 boolean concluida, String resultado, Integer duracaoSegundos, String nome, Instant inicioEm,
                 Integer esforco, String comentario, String situacao, String motivo, Instant alteradoNoAparelhoEm,
                 boolean soGuia) {
        @Override
        public String toString() {
            return "Linha[id=" + id + "]";
        }
    }

    private static final String SQL = """
            insert into sessao_concluida (id, consultoria_id, aluno_id, plano_versao_id, sessao_uid, data, concluida,
              resultado, duracao_segundos, nome, inicio_em, esforco, comentario, situacao, motivo, alterado_no_aparelho_em, so_guia)
            values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            on conflict (aluno_id, plano_versao_id, sessao_uid, data) do update set
              concluida = excluded.concluida,
              resultado = excluded.resultado,
              duracao_segundos = excluded.duracao_segundos,
              nome = excluded.nome,
              inicio_em = excluded.inicio_em,
              esforco = excluded.esforco,
              comentario = excluded.comentario,
              situacao = excluded.situacao,
              motivo = excluded.motivo,
              alterado_no_aparelho_em = excluded.alterado_no_aparelho_em,
              -- Salvar de novo um registro que já contava (antigo, sem série) não o tira da contagem.
              so_guia = excluded.so_guia and (sessao_concluida.so_guia or not sessao_concluida.concluida),
              atualizado_em = now()
            where excluded.alterado_no_aparelho_em > sessao_concluida.alterado_no_aparelho_em
              and sessao_concluida.consultoria_id = excluded.consultoria_id
            returning id
            """;

    /**
     * Uma linha em {@code sessao_concluida_transicao} só quando muda o "conta como treino concluído": reenvio e edição de nota
     * preservam o instante da primeira aceitação; reabrir e concluir de novo são transições próprias. A ordem é a do id (o upsert
     * já travou a linha da sessão nesta transação).
     */
    private static final String TRANSICAO = """
            insert into sessao_concluida_transicao (consultoria_id, sessao_concluida_id, treino_concluido, em)
            select s.consultoria_id, s.id, s.concluida and not s.so_guia, s.atualizado_em from sessao_concluida s
            where s.id = ? and s.consultoria_id = ? and s.situacao = 'ACEITO'
              and (s.concluida and not s.so_guia) is distinct from coalesce((select t.treino_concluido
                from sessao_concluida_transicao t where t.consultoria_id = s.consultoria_id and t.sessao_concluida_id = s.id
                order by t.id desc limit 1), false)
            """;

    /** A linha que o upsert vai atualizar, travada em instrução própria: a seguinte já vê a transição de quem esperamos. */
    private static final String TRAVA = """
            select id from sessao_concluida
            where consultoria_id = ? and aluno_id = ? and plano_versao_id = ? and sessao_uid = ? and data = ? for update
            """;

    /**
     * A API anterior (que atende durante o deploy) e os registros antigos gravam sem transição. Antes de sobrescrever a linha, o
     * estado dela que difere da última transição (ou sem nenhuma) é guardado com a hora daquela gravação e {@code em_exato} falso.
     */
    private static final String ESTADO_SEM_TRANSICAO = """
            insert into sessao_concluida_transicao (consultoria_id, sessao_concluida_id, treino_concluido, em, em_exato)
            select s.consultoria_id, s.id, s.concluida and not s.so_guia, s.atualizado_em, false from sessao_concluida s
            where s.id = ? and s.consultoria_id = ? and s.situacao = 'ACEITO'
              and (s.concluida and not s.so_guia) is distinct from (select t.treino_concluido
                from sessao_concluida_transicao t where t.consultoria_id = s.consultoria_id and t.sessao_concluida_id = s.id
                order by t.id desc limit 1)
            """;

    private final JdbcTemplate jdbc;

    SessaoConcluidaUpsert(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** {@code true} se gravou ou atualizou (o registro recebido era o mais recente); {@code false} se era antigo. */
    boolean gravar(Linha l) {
        jdbc.query(TRAVA, (rs, n) -> rs.getObject(1, UUID.class),
                        l.consultoriaId(), l.alunoId(), l.planoVersaoId(), l.sessaoUid(), l.data())
                .forEach(id -> jdbc.update(ESTADO_SEM_TRANSICAO, id, l.consultoriaId()));
        List<UUID> gravados = jdbc.query(SQL, (rs, n) -> rs.getObject(1, UUID.class),
                l.id(), l.consultoriaId(), l.alunoId(), l.planoVersaoId(), l.sessaoUid(), l.data(), l.concluida(),
                l.resultado(), l.duracaoSegundos(), l.nome(), l.inicioEm() == null ? null : Timestamp.from(l.inicioEm()),
                l.esforco(), l.comentario(), l.situacao(), l.motivo(), Timestamp.from(l.alteradoNoAparelhoEm()), l.soGuia());
        gravados.forEach(id -> jdbc.update(TRANSICAO, id, l.consultoriaId()));
        return !gravados.isEmpty();
    }

    /** A sessão do dia já está concluída e aceita: salvar de novo só a atualiza, sem pedir série outra vez. */
    boolean jaConcluida(UUID consultoriaId, UUID alunoId, UUID planoVersaoId, UUID sessaoUid, LocalDate data) {
        return !jdbc.queryForList("select 1 from sessao_concluida where consultoria_id = ? and aluno_id = ? and plano_versao_id = ? "
                        + "and sessao_uid = ? and data = ? and situacao = 'ACEITO' and concluida",
                Integer.class, consultoriaId, alunoId, planoVersaoId, sessaoUid, data).isEmpty();
    }

    /**
     * Ids do lote que já existem no banco, com a chave de cada um (em qualquer consultoria: um id gerado no aparelho
     * que colide com registro de outro aluno precisa ser recusado, não sobrescrito). Só devolve a chave para comparar.
     */
    Map<UUID, Chave> existentes(Collection<UUID> ids) {
        Map<UUID, Chave> mapa = new HashMap<>();
        if (ids.isEmpty()) {
            return mapa;
        }
        jdbc.query("select id, aluno_id, plano_versao_id, sessao_uid, data from sessao_concluida where id = any(?)",
                ps -> ps.setArray(1, ps.getConnection().createArrayOf("uuid", ids.toArray())),
                rs -> {
                    mapa.put(rs.getObject(1, UUID.class), new Chave(rs.getObject(2, UUID.class),
                            rs.getObject(3, UUID.class), rs.getObject(4, UUID.class),
                            rs.getObject(5, LocalDate.class)));
                });
        return mapa;
    }

    /** Quantas mídias {@code OK} cada sessão destes alunos tem (sem linha = zero). Só contagem, nunca a chave do objeto. */
    Map<UUID, Integer> midiasOk(UUID consultoriaId, Collection<UUID> alunoIds, Collection<UUID> sessaoIds) {
        Map<UUID, Integer> mapa = new HashMap<>();
        if (sessaoIds.isEmpty()) {
            return mapa;
        }
        jdbc.query("select sessao_concluida_id, count(*) from sessao_midia where consultoria_id = ? and aluno_id = any(?) "
                        + "and situacao = 'OK' and apagada_em is null and sessao_concluida_id = any(?) group by sessao_concluida_id",
                ps -> {
                    ps.setObject(1, consultoriaId);
                    ps.setArray(2, ps.getConnection().createArrayOf("uuid", alunoIds.toArray()));
                    ps.setArray(3, ps.getConnection().createArrayOf("uuid", sessaoIds.toArray()));
                },
                rs -> {
                    mapa.put(rs.getObject(1, UUID.class), rs.getInt(2));
                });
        return mapa;
    }

    /** A miniatura de cada sessão: a primeira foto {@code OK} ou, sem foto, o vídeo. Consultoria e aluno explícitos. */
    Map<UUID, SessaoConcluidaDtos.Capa> capas(UUID consultoriaId, UUID alunoId, Collection<UUID> sessaoIds) {
        Map<UUID, SessaoConcluidaDtos.Capa> mapa = new HashMap<>();
        jdbc.query("select distinct on (sessao_concluida_id) sessao_concluida_id, id, tipo from sessao_midia "
                        + "where consultoria_id = ? and aluno_id = ? and situacao = 'OK' and apagada_em is null and sessao_concluida_id = any(?) "
                        + "order by sessao_concluida_id, tipo <> 'FOTO', ordem, criado_em",
                ps -> {
                    ps.setObject(1, consultoriaId);
                    ps.setObject(2, alunoId);
                    ps.setArray(3, ps.getConnection().createArrayOf("uuid", sessaoIds.toArray()));
                },
                rs -> {
                    mapa.put(rs.getObject(1, UUID.class), new SessaoConcluidaDtos.Capa(rs.getObject(2, UUID.class), rs.getString(3)));
                });
        return mapa;
    }
}
