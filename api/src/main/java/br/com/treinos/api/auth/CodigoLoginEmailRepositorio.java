package br.com.treinos.api.auth;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/**
 * SQL do código de 6 dígitos que o aluno recebe no e-mail ({@code codigo_login_email}, V139): tabela global, sem {@code @TenantId},
 * porque o pedido começa antes de saber a consultoria. Guarda só o hash do código, um por usuário e finalidade. Nenhuma consulta
 * lê {@code aluno} nem tabela de consultoria: o que depende da consultoria é conferido pelo {@code Usuario} (global) e pelo
 * {@code TenantContext} de quem chama. Liberada no {@code ArquiteturaTest}.
 */
@Component
public class CodigoLoginEmailRepositorio {

    /** Para que o código vale: o de uma finalidade nunca serve em outra. */
    public enum Finalidade { LOGIN, EXCLUIR_CONTA, CRIAR_SENHA }

    /** Linha travada para a conferência. {@code toString} não mostra o hash. */
    public record Codigo(String hash, int tentativas, Instant expiraEm) {
        @Override
        public String toString() {
            return "Codigo[***]";
        }
    }

    private final JdbcTemplate jdbc;

    public CodigoLoginEmailRepositorio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * Grava o código do usuário na finalidade, trocando o anterior (o antigo deixa de valer e as tentativas voltam a zero). Uma
     * instrução só, sem corrida entre dois pedidos.
     */
    public void substituir(UUID usuarioId, Finalidade finalidade, String codigoHash, Instant expiraEm) {
        jdbc.update("insert into codigo_login_email(id, usuario_id, finalidade, codigo_hash, expira_em) values (?, ?, ?, ?, ?) "
                        + "on conflict (usuario_id, finalidade) do update set codigo_hash = excluded.codigo_hash, tentativas = 0, "
                        + "expira_em = excluded.expira_em, criado_em = now()",
                UUID.randomUUID(), usuarioId, finalidade.name(), codigoHash, Timestamp.from(expiraEm));
    }

    /** O código do usuário na finalidade, travado até o fim da transação de quem chama (duas conferências ficam em série). */
    public Optional<Codigo> travar(UUID usuarioId, Finalidade finalidade) {
        return jdbc.query("select codigo_hash, tentativas, expira_em from codigo_login_email where usuario_id = ? and finalidade = ? for update",
                (rs, n) -> new Codigo(rs.getString(1).strip(), rs.getInt(2), rs.getTimestamp(3).toInstant()),
                usuarioId, finalidade.name()).stream().findFirst();
    }

    /** Uso único: apaga o código que acabou de valer. */
    public void apagar(UUID usuarioId, Finalidade finalidade) {
        jdbc.update("delete from codigo_login_email where usuario_id = ? and finalidade = ?", usuarioId, finalidade.name());
    }

    /**
     * Soma uma tentativa errada; ao chegar em {@code maximo} o código é apagado (quem errou tanto pede outro). Chamado depois de
     * {@link #travar} na mesma transação, que não pode terminar em erro: a tentativa precisa ficar gravada.
     */
    public void registrarErro(UUID usuarioId, Finalidade finalidade, int maximo) {
        jdbc.update("update codigo_login_email set tentativas = tentativas + 1 where usuario_id = ? and finalidade = ?",
                usuarioId, finalidade.name());
        jdbc.update("delete from codigo_login_email where usuario_id = ? and finalidade = ? and tentativas >= ?",
                usuarioId, finalidade.name(), maximo);
    }

    /** Há código pedido e não usado, em qualquer finalidade, vencido ou não (o "Desfazer" da planilha completa trata a conta como tentada). */
    public boolean existe(UUID usuarioId) {
        return Boolean.TRUE.equals(jdbc.queryForObject("select exists (select 1 from codigo_login_email where usuario_id = ?)",
                Boolean.class, usuarioId));
    }

    /** Apaga todos os códigos do usuário (anonimização: o {@code usuario} fica, então o cascade do banco não roda). */
    public void apagarDoUsuario(UUID usuarioId) {
        jdbc.update("delete from codigo_login_email where usuario_id = ?", usuarioId);
    }
}
