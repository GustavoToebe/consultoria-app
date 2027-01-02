package br.com.treinos.api.notas;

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
 * Gravação idempotente da nota do aluno num exercício. SQL nativo permitido no {@code ArquiteturaTest}: o {@code @TenantId} não
 * protege SQL nativo, então consultoria e aluno vão sempre explícitos, vindos da sessão.
 *
 * <p>Upsert pela chave {@code (aluno, versão, exercício do plano, dia)}: o mesmo registro reenviado não duplica, e apagar é o
 * mesmo registro com texto nulo. Só atualiza se o {@code alterado_no_aparelho_em} recebido for mais novo (o aparelho é o único
 * autor), como o {@code SessaoConcluidaUpsert}. Nada aqui entra em log: o texto é sensível.</p>
 *
 * <p>Não público: só o pacote {@code notas} usa.</p>
 */
@Component
class NotaDeExercicioUpsert {

    record Chave(UUID alunoId, UUID planoVersaoId, UUID exercicioUid, LocalDate data) {
    }

    /** O {@code toString} deixa o texto de fora: records imprimem todos os campos. */
    record Linha(UUID id, UUID consultoriaId, UUID alunoId, UUID planoVersaoId, UUID sessaoUid, UUID exercicioUid,
                 UUID exercicioId, LocalDate data, String texto, Instant alteradoNoAparelhoEm, UUID ligacaoId) {
        @Override
        public String toString() {
            return "Linha[id=" + id + "]";
        }
    }

    private static final String SQL = """
            insert into nota_de_exercicio (id, consultoria_id, aluno_id, plano_versao_id, sessao_uid, exercicio_uid,
              exercicio_id, data, texto, alterado_no_aparelho_em, ligacao_id)
            values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            on conflict (aluno_id, plano_versao_id, exercicio_uid, data) do update set
              sessao_uid = excluded.sessao_uid,
              exercicio_id = excluded.exercicio_id,
              ligacao_id = excluded.ligacao_id,
              texto = excluded.texto,
              visto_em = case when excluded.texto is distinct from nota_de_exercicio.texto then null else nota_de_exercicio.visto_em end,
              alterado_no_aparelho_em = excluded.alterado_no_aparelho_em,
              atualizado_em = now()
            where excluded.alterado_no_aparelho_em > nota_de_exercicio.alterado_no_aparelho_em
              and nota_de_exercicio.consultoria_id = excluded.consultoria_id
            returning (xmax = 0) as inserido
            """;

    private final JdbcTemplate jdbc;

    NotaDeExercicioUpsert(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** O que o upsert fez: criou a linha, atualizou uma que já existia (o registro era o mais novo) ou não mexeu (era antigo). */
    enum Resultado { INSERIDO, ATUALIZADO, IGNORADO_ANTIGO }

    /**
     * Texto novo (28/12): o "Visto" do aviso "Nota no treino" também volta a não visto. Antes do upsert, enquanto a linha ainda
     * tem o texto antigo; reenvio, registro antigo e texto igual não mexem.
     */
    private static final String REABRIR_AVISO = """
            update aviso_nota_no_treino a set visto_em = null, visto_por = null
            from nota_de_exercicio n
            where a.nota_id = n.id and a.consultoria_id = ? and n.consultoria_id = ? and n.aluno_id = ?
              and n.plano_versao_id = ? and n.exercicio_uid = ? and n.data = ?
              and n.texto is distinct from ? and n.alterado_no_aparelho_em < ?
            """;

    Resultado gravar(Linha l) {
        if (l.texto() != null) {
            jdbc.update(REABRIR_AVISO, l.consultoriaId(), l.consultoriaId(), l.alunoId(), l.planoVersaoId(), l.exercicioUid(),
                    l.data(), l.texto(), Timestamp.from(l.alteradoNoAparelhoEm()));
        }
        // xmax = 0 só na linha recém-inserida (numa atualização por ON CONFLICT a linha nova leva o xmax da transação).
        List<Boolean> gravados = jdbc.query(SQL, (rs, n) -> rs.getBoolean(1),
                l.id(), l.consultoriaId(), l.alunoId(), l.planoVersaoId(), l.sessaoUid(), l.exercicioUid(), l.exercicioId(),
                l.data(), l.texto(), Timestamp.from(l.alteradoNoAparelhoEm()), l.ligacaoId());
        if (gravados.isEmpty()) {
            return Resultado.IGNORADO_ANTIGO;
        }
        return gravados.get(0) ? Resultado.INSERIDO : Resultado.ATUALIZADO;
    }

    /**
     * Marca o "Visto" das notas com texto de uma sessão (versão, sessão do plano e dia) que ainda não tinham, e o do aviso "Nota no
     * treino" delas (com quem abriu, {@code usuarioId}). Idempotente: o que já estava visto fica com o instante de antes. Devolve quantas notas marcou agora.
     */
    int marcarVistas(UUID consultoriaId, UUID alunoId, UUID planoVersaoId, UUID sessaoUid, LocalDate data, Instant agora, UUID usuarioId) {
        int marcadas = jdbc.update("""
                update nota_de_exercicio set visto_em = ?
                where consultoria_id = ? and aluno_id = ? and plano_versao_id = ? and sessao_uid = ? and data = ?
                  and situacao = 'ACEITO' and texto is not null and visto_em is null
                """, Timestamp.from(agora), consultoriaId, alunoId, planoVersaoId, sessaoUid, data);
        jdbc.update("""
                update aviso_nota_no_treino a set visto_em = n.visto_em, visto_por = ?
                from nota_de_exercicio n
                where a.nota_id = n.id and a.consultoria_id = ? and a.aluno_id = ? and a.visto_em is null
                  and n.consultoria_id = ? and n.aluno_id = ? and n.plano_versao_id = ? and n.sessao_uid = ? and n.data = ?
                  and n.visto_em is not null
                """, usuarioId, consultoriaId, alunoId, consultoriaId, alunoId, planoVersaoId, sessaoUid, data);
        return marcadas;
    }

    /**
     * Ids do lote que já existem no banco, com a chave de cada um (em qualquer consultoria: um id gerado no aparelho que colide
     * com registro de outro aluno precisa ser recusado, não sobrescrito). Só devolve a chave para comparar.
     */
    Map<UUID, Chave> existentes(Collection<UUID> ids) {
        Map<UUID, Chave> mapa = new HashMap<>();
        if (ids.isEmpty()) {
            return mapa;
        }
        jdbc.query("select id, aluno_id, plano_versao_id, exercicio_uid, data from nota_de_exercicio where id = any(?)",
                ps -> ps.setArray(1, ps.getConnection().createArrayOf("uuid", ids.toArray())),
                rs -> {
                    mapa.put(rs.getObject(1, UUID.class), new Chave(rs.getObject(2, UUID.class),
                            rs.getObject(3, UUID.class), rs.getObject(4, UUID.class), rs.getObject(5, LocalDate.class)));
                });
        return mapa;
    }
}
