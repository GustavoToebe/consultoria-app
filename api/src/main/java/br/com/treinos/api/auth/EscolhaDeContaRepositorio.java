package br.com.treinos.api.auth;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * SQL da escolha da conta ({@code escolha_de_conta}, V146): a senha ou o código do e-mail bateu em mais de uma conta e a pessoa
 * escolhe em qual entrar. Tabela global, sem {@code @TenantId}, porque o login começa antes de saber a consultoria. Guarda só o
 * hash do token, uma linha por conta que bateu, com a versão das credenciais daquele momento; não lê tabela de consultoria.
 * Liberada no {@code ArquiteturaTest}.
 */
@Component
public class EscolhaDeContaRepositorio {

    /** Por onde a credencial foi verificada: a escolha abre a sessão pelo mesmo caminho (senha com MFA, ou código). */
    public enum Canal { SENHA, CODIGO }

    /** Uma conta do token (sem o token). */
    public record Opcao(UUID usuarioId, long versao, Canal canal, Instant expiraEm) {
    }

    private final JdbcTemplate jdbc;

    public EscolhaDeContaRepositorio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Grava as contas do token (usuário → versão das credenciais) e aproveita para apagar as escolhas vencidas. */
    public void gravar(String tokenHash, Canal canal, Instant expiraEm, Map<UUID, Long> contas) {
        jdbc.update("delete from escolha_de_conta where expira_em < now()");
        jdbc.batchUpdate("insert into escolha_de_conta(token_hash, usuario_id, credenciais_versao, canal, expira_em) values (?, ?, ?, ?, ?)",
                contas.entrySet().stream().map(c -> new Object[]{tokenHash, c.getKey(), c.getValue(), canal.name(), Timestamp.from(expiraEm)})
                        .toList());
    }

    /** A conta {@code usuarioId} dentro do token, ainda no prazo; vazio se o token não existe, venceu ou não tem essa conta. */
    public Optional<Opcao> buscar(String tokenHash, UUID usuarioId) {
        return jdbc.query("select usuario_id, credenciais_versao, canal, expira_em from escolha_de_conta "
                        + "where token_hash = ? and usuario_id = ? and expira_em > now()",
                (rs, n) -> new Opcao(rs.getObject(1, UUID.class), rs.getLong(2), Canal.valueOf(rs.getString(3)),
                        rs.getTimestamp(4).toInstant()), tokenHash, usuarioId).stream().findFirst();
    }

    /**
     * Uso único: apaga todas as contas do token numa instrução. Só quem apagou alguma linha abre a sessão; a segunda chamada
     * concorrente espera a primeira e não acha mais nada.
     */
    public boolean consumir(String tokenHash) {
        return jdbc.update("delete from escolha_de_conta where token_hash = ? and expira_em > now()", tokenHash) > 0;
    }
}
