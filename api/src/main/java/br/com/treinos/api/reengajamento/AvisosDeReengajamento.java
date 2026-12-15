package br.com.treinos.api.reengajamento;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Os avisos de reengajamento ({@code reengajamento_aviso}), em SQL com {@code consultoria_id} explícito: a reserva é
 * {@code insert ... on conflict do nothing} (a chave única {@code (aluno_id, ultimo_registro)} é o "um aviso por sumiço" mesmo
 * com duas instâncias da API rodando a rotina) e a liberação apaga só a linha reservada. A linha guarda só ids e datas.
 */
@Repository
public class AvisosDeReengajamento {

    private final JdbcTemplate jdbc;

    AvisosDeReengajamento(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Reserva o aviso deste sumiço; falso se já existia (já avisado). */
    boolean reservar(UUID consultoriaId, UUID alunoId, LocalDate ultimoRegistro, Instant agora) {
        return jdbc.update("insert into reengajamento_aviso (id, consultoria_id, aluno_id, ultimo_registro, enviado_em) "
                + "values (?, ?, ?, ?, ?) on conflict (aluno_id, ultimo_registro) do nothing",
                UUID.randomUUID(), consultoriaId, alunoId, ultimoRegistro, Timestamp.from(agora)) == 1;
    }

    /** O push não chegou a nenhum aparelho: libera a reserva para tentar na próxima rodada. */
    void liberar(UUID consultoriaId, UUID alunoId, LocalDate ultimoRegistro) {
        jdbc.update("delete from reengajamento_aviso where consultoria_id = ? and aluno_id = ? and ultimo_registro = ?",
                consultoriaId, alunoId, ultimoRegistro);
    }

    /** Quantos avisos saíram desde {@code desde} para estes alunos ("Aviso automático enviado (7 dias)" da tela Sem registro). */
    public long enviadosDesde(UUID consultoriaId, Collection<UUID> alunoIds, Instant desde) {
        if (alunoIds.isEmpty()) {
            return 0L;
        }
        Long n = jdbc.query("select count(*) from reengajamento_aviso where consultoria_id = ? and aluno_id = any (?) and enviado_em >= ?",
                ps -> {
                    ps.setObject(1, consultoriaId);
                    ps.setArray(2, ps.getConnection().createArrayOf("uuid", alunoIds.toArray()));
                    ps.setTimestamp(3, Timestamp.from(desde));
                },
                rs -> rs.next() ? rs.getLong(1) : 0L);
        return n == null ? 0L : n;
    }

    /**
     * Painel: o {@code enviado_em} do aviso do sumiço ATUAL de cada aluno (o aviso cujo {@code ultimo_registro} é o último registro
     * de hoje). Uma consulta só para todos; aluno sem aviso desse sumiço fica fora do mapa.
     */
    public Map<UUID, Instant> doSumicoAtual(UUID consultoriaId, Map<UUID, LocalDate> ultimoPorAluno) {
        Map<UUID, Instant> enviados = new HashMap<>();
        if (ultimoPorAluno.isEmpty()) {
            return enviados;
        }
        Collection<UUID> ids = ultimoPorAluno.keySet();
        jdbc.query("select aluno_id, ultimo_registro, enviado_em from reengajamento_aviso "
                + "where consultoria_id = ? and aluno_id = any (?)",
                ps -> {
                    ps.setObject(1, consultoriaId);
                    ps.setArray(2, ps.getConnection().createArrayOf("uuid", ids.toArray()));
                },
                rs -> {
                    UUID aluno = rs.getObject(1, UUID.class);
                    if (rs.getObject(2, LocalDate.class).equals(ultimoPorAluno.get(aluno))) {
                        enviados.put(aluno, rs.getTimestamp(3).toInstant());
                    }
                });
        return enviados;
    }
}
