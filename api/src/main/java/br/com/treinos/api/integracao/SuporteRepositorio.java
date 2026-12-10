package br.com.treinos.api.integracao;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * SQL do código de suporte ({@code suporte_codigo}, V149). Tabela global, sem {@code @TenantId}: o filtro JWT a lê antes de saber
 * a consultoria. Guarda só o hash do código; toda consulta é por id ou hash e devolve a consultoria da própria linha, nunca uma
 * vinda do cliente. Liberada no {@code ArquiteturaTest}.
 */
@Component
public class SuporteRepositorio {

    /** Operador e motivo de uma sessão de suporte (para a auditoria e a faixa do app). */
    public record Sessao(UUID id, UUID consultoriaId, String operadorNome, String operadorEmail, String motivo, Instant expiraEm) {
        /** Sem nome, e-mail nem motivo: este objeto pode ir parar num log. */
        @Override
        public String toString() {
            return "Sessao[id=" + id + ", consultoriaId=" + consultoriaId + "]";
        }
    }

    private final JdbcTemplate jdbc;

    public SuporteRepositorio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public void criar(UUID id, UUID consultoriaId, String hash, String operadorId, String operadorNome, String operadorEmail,
                      String motivo, Instant expiraEm) {
        jdbc.update("insert into suporte_codigo(id, consultoria_id, hash_codigo, operador_id, operador_nome, operador_email, motivo, "
                        + "expira_em) values (?, ?, ?, ?, ?, ?, ?, ?)",
                id, consultoriaId, hash, operadorId, operadorNome, operadorEmail, motivo, Timestamp.from(expiraEm));
    }

    /**
     * Uso único: marca o código como usado numa instrução só, se ainda não foi usado e não venceu. A segunda troca concorrente
     * espera a primeira e não acha mais a linha livre. {@code validade} é a da sessão que nasce da troca.
     */
    public Optional<Sessao> consumir(String hash, Duration validade) {
        return jdbc.query("update suporte_codigo set usado_em = now() where hash_codigo = ? and usado_em is null and expira_em > now() "
                        + "returning id, consultoria_id, operador_nome, operador_email, motivo, usado_em",
                (rs, n) -> new Sessao(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getString(3), rs.getString(4),
                        rs.getString(5), rs.getTimestamp(6).toInstant().plus(validade)), hash).stream().findFirst();
    }

    /** A sessão ainda vale: código trocado há menos que {@code validade} e não encerrado pelo "Sair". */
    public Optional<Sessao> ativa(UUID id, Duration validade) {
        return jdbc.query("select id, consultoria_id, operador_nome, operador_email, motivo, usado_em from suporte_codigo "
                        + "where id = ? and encerrado_em is null and usado_em is not null and usado_em > ?",
                (rs, n) -> new Sessao(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getString(3), rs.getString(4),
                        rs.getString(5), rs.getTimestamp(6).toInstant().plus(validade)),
                id, Timestamp.from(Instant.now().minus(validade))).stream().findFirst();
    }

    public void encerrar(UUID id) {
        jdbc.update("update suporte_codigo set encerrado_em = now() where id = ? and encerrado_em is null", id);
    }

    /** Operador e motivo de cada sessão citada na auditoria, só as da consultoria pedida. */
    public Map<UUID, Sessao> daConsultoria(UUID consultoriaId, Collection<UUID> ids) {
        Map<UUID, Sessao> resultado = new HashMap<>();
        if (ids.isEmpty()) {
            return resultado;
        }
        Object[] parametros = new Object[ids.size() + 1];
        parametros[0] = consultoriaId;
        System.arraycopy(ids.toArray(), 0, parametros, 1, ids.size());
        jdbc.query("select id, consultoria_id, operador_nome, operador_email, motivo, expira_em from suporte_codigo "
                        + "where consultoria_id = ? and id in (" + String.join(",", java.util.Collections.nCopies(ids.size(), "?")) + ")",
                rs -> {
                    var s = new Sessao(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getString(3), rs.getString(4),
                            rs.getString(5), rs.getTimestamp(6).toInstant());
                    resultado.put(s.id(), s);
                }, parametros);
        return resultado;
    }
}
