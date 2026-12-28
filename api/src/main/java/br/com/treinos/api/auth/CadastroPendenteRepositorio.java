package br.com.treinos.api.auth;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/**
 * SQL do pedido de cadastro de treinador ({@code cadastro_pendente}, tabela global, sem {@code @TenantId}). O e-mail chega já
 * normalizado ({@code Emails.normalizar}); a unicidade é em {@code lower(email)}. Liberada no {@code ArquiteturaTest}.
 */
@Component
public class CadastroPendenteRepositorio {

    /**
     * Pedido travado para a confirmação. Leva e-mail, nomes e o JSON dos dados de cobrança ({@code dadosCobranca}, nulo no pedido
     * gravado antes da V158): {@code toString} não mostra nada.
     */
    public record Pendente(UUID id, String email, String nomeConsultoria, String nome, String dadosCobranca) {
        @Override
        public String toString() {
            return "Pendente[***]";
        }
    }

    private final JdbcTemplate jdbc;

    public CadastroPendenteRepositorio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * Grava o pedido do e-mail, trocando o anterior por inteiro, dados de cobrança inclusive (código novo: o link antigo deixa de
     * valer). Uma instrução só, sem corrida.
     */
    public void substituir(String email, String nomeConsultoria, String nome, String dadosCobranca, String codigoHash, Instant expiraEm) {
        jdbc.update("insert into cadastro_pendente(id, email, nome_consultoria, nome, dados_cobranca, codigo_hash, expira_em) "
                        + "values (?, ?, ?, ?, ?, ?, ?) on conflict ((lower(email))) do update set nome_consultoria = excluded.nome_consultoria, "
                        + "nome = excluded.nome, dados_cobranca = excluded.dados_cobranca, codigo_hash = excluded.codigo_hash, "
                        + "expira_em = excluded.expira_em, criado_em = now()",
                UUID.randomUUID(), email, nomeConsultoria, nome, dadosCobranca, codigoHash, Timestamp.from(expiraEm));
    }

    /** Pedido vigente do código, travado até o fim da transação de quem chama (duas confirmações ficam em série). */
    public Optional<Pendente> travarVigente(String codigoHash, Instant agora) {
        return jdbc.query("select id, email, nome_consultoria, nome, dados_cobranca from cadastro_pendente "
                        + "where codigo_hash = ? and expira_em > ? for update",
                (rs, n) -> new Pendente(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5)),
                codigoHash, Timestamp.from(agora)).stream().findFirst();
    }

    /** O nome de quem fez o pedido vigente do código, sem travar nem consumir. */
    public Optional<String> nomeVigente(String codigoHash, Instant agora) {
        return jdbc.query("select nome from cadastro_pendente where codigo_hash = ? and expira_em > ?",
                (rs, n) -> rs.getString(1), codigoHash, Timestamp.from(agora)).stream().findFirst();
    }

    /**
     * O aceite dos termos dado na confirmação, na mesma transação que cria a conta. SQL porque a transação é global (a consultoria
     * ainda está nascendo, sem {@code TenantContext}); a consultoria e o usuário são os recém-criados.
     */
    public void gravarAceite(UUID consultoriaId, UUID usuarioId, String versao, Instant aceitoEm) {
        jdbc.update("insert into aceite_termo(id, consultoria_id, usuario_id, versao, aceito_em) values (?, ?, ?, ?, ?)",
                UUID.randomUUID(), consultoriaId, usuarioId, versao, Timestamp.from(aceitoEm));
    }

    /**
     * Uma criação de consultoria por vez, até o fim da transação de quem chama: sem isso duas com o mesmo nome escolhem o mesmo
     * slug. A chave é única, e não por nome, porque "Ana" com sufixo colide com a consultoria "Ana 2".
     */
    public void travarSlugsDeConsultoria() {
        jdbc.query("select pg_advisory_xact_lock(hashtextextended('consultoria-slug', 0))", rs -> null);
    }

    public void apagar(UUID id) {
        jdbc.update("delete from cadastro_pendente where id = ?", id);
    }

    /** Apaga os pedidos que venceram até {@code limite}; devolve quantos saíram. */
    public int apagarVencidosAte(Instant limite) {
        return jdbc.update("delete from cadastro_pendente where expira_em <= ?", Timestamp.from(limite));
    }

    /**
     * Há convite do sistema da Central ({@code criado_por} nulo) ainda não aceito, vencido ou não, para o e-mail: a mesma noção de
     * "convite pendente do administrador" do provisionamento. Sem filtro de consultoria de propósito: o cadastro público cria uma
     * consultoria nova e a contratação em andamento pode ser de qualquer uma; a resposta é só sim ou não, nada da consultoria sai daqui.
     */
    public boolean conviteDaCentralPendente(String email) {
        Boolean existe = jdbc.queryForObject("select exists(select 1 from usuario_convite where criado_por is null and usado_em is null "
                + "and lower(email) = ?)", Boolean.class, email);
        return Boolean.TRUE.equals(existe);
    }
}
