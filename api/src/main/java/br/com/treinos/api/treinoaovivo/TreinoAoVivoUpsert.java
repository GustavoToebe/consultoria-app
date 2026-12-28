package br.com.treinos.api.treinoaovivo;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Gravação do sinal ao vivo em uma instrução só (dois sinais ao mesmo tempo não colidem). SQL nativo permitido no
 * {@code ArquiteturaTest}: consultoria e aluno vão sempre explícitos, vindos da sessão. A sequência menor (sinal que saiu antes
 * e chegou depois) é ignorada só enquanto o gravado for recente: parado, um relógio adiantado não trava o aluno para sempre.
 */
@Component
class TreinoAoVivoUpsert {

    private static final String SINALIZAR = """
            insert into treino_ao_vivo (aluno_id, consultoria_id, plano_versao_id, sessao_uid, data, exercicio_uid,
              iniciado_em, recebido_em, sequencia)
            values (?, ?, ?, ?, ?, ?, ?, ?, ?)
            on conflict (aluno_id) do update set
              plano_versao_id = excluded.plano_versao_id,
              sessao_uid = excluded.sessao_uid,
              data = excluded.data,
              exercicio_uid = excluded.exercicio_uid,
              iniciado_em = coalesce(cast(? as timestamptz),
                case when treino_ao_vivo.plano_versao_id = excluded.plano_versao_id
                  and treino_ao_vivo.sessao_uid = excluded.sessao_uid and treino_ao_vivo.data = excluded.data
                then treino_ao_vivo.iniciado_em end, excluded.iniciado_em),
              recebido_em = excluded.recebido_em,
              encerrado = false,
              sequencia = excluded.sequencia
            where treino_ao_vivo.consultoria_id = excluded.consultoria_id
              and (excluded.sequencia > treino_ao_vivo.sequencia or treino_ao_vivo.recebido_em <= ?)
            """;

    /** Só o mesmo treino: o fim de um não derruba o sinal de outro (dois aparelhos). */
    private static final String ENCERRAR = """
            update treino_ao_vivo set encerrado = true, recebido_em = ?, sequencia = ?
            where consultoria_id = ? and aluno_id = ? and plano_versao_id = ? and sessao_uid = ? and data = ?
              and (sequencia < ? or recebido_em <= ?)
            """;

    /** Trava a linha do aluno até o commit: o desligar espera o sinal em voo (e apaga depois) ou o sinal já o lê desligado. */
    private static final String LIGADO = """
            select 1 from aluno where consultoria_id = ? and id = ? and treino_ao_vivo_desligado_em is null for share
            """;

    private static final String APAGAR = "delete from treino_ao_vivo where consultoria_id = ? and aluno_id = ?";

    private final JdbcTemplate jdbc;

    TreinoAoVivoUpsert(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    boolean ligado(UUID consultoriaId, UUID alunoId) {
        return !jdbc.queryForList(LIGADO, Integer.class, consultoriaId, alunoId).isEmpty();
    }

    void apagar(UUID consultoriaId, UUID alunoId) {
        jdbc.update(APAGAR, consultoriaId, alunoId);
    }

    /** {@code inicio}: o informado pelo aparelho, já conferido, ou nulo (mantém o do mesmo treino, senão agora). */
    void sinalizar(UUID consultoriaId, UUID alunoId, UUID versaoId, UUID sessaoUid, LocalDate data, UUID exercicioUid,
                   Instant inicio, Instant agora, long sequencia, Instant parado) {
        Timestamp informado = inicio == null ? null : Timestamp.from(inicio);
        jdbc.update(SINALIZAR, alunoId, consultoriaId, versaoId, sessaoUid, data, exercicioUid,
                informado == null ? Timestamp.from(agora) : informado, Timestamp.from(agora), sequencia,
                informado, Timestamp.from(parado));
    }

    void encerrar(UUID consultoriaId, UUID alunoId, UUID versaoId, UUID sessaoUid, LocalDate data, Instant agora,
                  long sequencia, Instant parado) {
        jdbc.update(ENCERRAR, Timestamp.from(agora), sequencia, consultoriaId, alunoId, versaoId, sessaoUid, data,
                sequencia, Timestamp.from(parado));
    }
}
