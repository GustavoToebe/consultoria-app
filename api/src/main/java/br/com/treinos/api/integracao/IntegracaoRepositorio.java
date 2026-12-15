package br.com.treinos.api.integracao;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/**
 * SQL da integração com a Central. As tabelas são globais e a integração roda fora do contexto de qualquer consultoria,
 * então toda consulta filtra {@code consultoria_id} explicitamente (nada vem de {@code TenantContext}). É a única classe
 * da integração com SQL nativo (liberada no {@code ArquiteturaTest}). O perfil Administrador de uma consultoria tem id
 * determinístico ({@code md5(consultoria_id || ':Administrador')}).
 */
@Component
public class IntegracaoRepositorio {

    public record Operacao(String hashCorpo, int statusHttp, String resposta) { }

    public record TreinadorExistente(UUID usuarioId, UUID consultoriaId, boolean administrador, boolean ativo, boolean fundador) { }

    public record ConsultoriaResumo(String nome, String slug) { }

    public record ConviteDoAdministrador(UUID id, String nome, String email) { }

    private final JdbcTemplate jdbc;

    public IntegracaoRepositorio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // --- nonce -----------------------------------------------------------------------------------------------------

    /** {@code false} = já existia (repetição). */
    public boolean registrarNonce(String chaveId, String nonce) {
        return jdbc.update("insert into integracao_nonce(chave_id, nonce) values (?, ?) on conflict do nothing",
                chaveId, nonce) == 1;
    }

    public int limparNonces(Instant antes) {
        return jdbc.update("delete from integracao_nonce where recebido_em < ?", Timestamp.from(antes));
    }

    // --- operações idempotentes --------------------------------------------------------------------------------------

    public Optional<Operacao> operacao(UUID chave) {
        return jdbc.query("select hash_corpo, status_http, resposta::text from integracao_operacao where idempotency_key = ?",
                (rs, n) -> new Operacao(rs.getString(1), rs.getInt(2), rs.getString(3)), chave).stream().findFirst();
    }

    public void gravarOperacao(UUID chave, String tipo, String hashCorpo, int statusHttp, String respostaJson) {
        jdbc.update("insert into integracao_operacao(idempotency_key, tipo, hash_corpo, status_http, resposta) "
                + "values (?, ?, ?, ?, ?::jsonb)", chave, tipo, hashCorpo, statusHttp, respostaJson);
    }

    // --- consultoria e usuário -------------------------------------------------------------------------------------

    public Optional<ConsultoriaResumo> consultoria(UUID id) {
        return jdbc.query("select nome, slug from consultoria where id = ?",
                (rs, n) -> new ConsultoriaResumo(rs.getString(1), rs.getString(2)), id).stream().findFirst();
    }

    /**
     * {@code email} já normalizado (minúsculas). Só contas TREINADOR (D7, V146): o e-mail pode ter uma conta em cada consultoria, e
     * a de aluno não impede a contratação de ganhar consultoria e usuário novos. Com mais de uma conta treinador, vem a fundadora
     * administradora ativa, se houver; senão a mais antiga, que quem chama recusa (não administrador, inativa ou não fundadora).
     */
    public Optional<TreinadorExistente> treinadorPorEmail(String email) {
        // Fundador na mesma instrução que acha o usuário (retrato coerente): o treinador mais antigo da consultoria. Não depende de
        // linha apagável (convite usado some com o perfil) nem de e-mail: treinador nunca é apagado e criado_em não muda.
        return jdbc.query("select * from (select u.id, u.consultoria_id, coalesce(p.acesso_total, false) as administrador, u.ativo, "
                        + "not exists (select 1 from usuario o where o.consultoria_id = u.consultoria_id and o.papel = 'TREINADOR' and not o.tecnico "
                        + "and (o.criado_em, o.id) < (u.criado_em, u.id)) as fundador, u.criado_em from usuario u "
                        + "left join perfil p on p.consultoria_id = u.consultoria_id and p.id = u.perfil_id "
                        + "where lower(u.email) = ? and u.papel = 'TREINADOR' and not u.tecnico) t "
                        + "order by (t.administrador and t.ativo and t.fundador) desc, t.criado_em, t.id limit 1",
                (rs, n) -> new TreinadorExistente(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class),
                        rs.getBoolean(3), rs.getBoolean(4), rs.getBoolean(5)), email).stream().findFirst();
    }

    /**
     * Treinador ativo (não técnico) cujo perfil ativo tem {@code CONTA_LER} (acesso total ou a permissão): quem assina no teste
     * encerrado ({@link AcessoPorDireitos}). JDBC e não JPA: o login e a renovação rodam sem consultoria no contexto.
     */
    public boolean podeVerConta(UUID consultoriaId, UUID usuarioId) {
        return Boolean.TRUE.equals(jdbc.queryForObject("select exists (select 1 from usuario u join perfil p "
                + "on p.consultoria_id = u.consultoria_id and p.id = u.perfil_id where u.id = ? and u.consultoria_id = ? "
                + "and u.papel = 'TREINADOR' and u.ativo and not u.tecnico and p.ativo and (p.acesso_total or exists "
                + "(select 1 from perfil_permissao pp where pp.perfil_id = p.id and pp.codigo = 'CONTA_LER')))",
                Boolean.class, usuarioId, consultoriaId));
    }

    public long alunosAtivos(UUID consultoriaId) {
        Long total = jdbc.queryForObject("select count(*) from aluno where consultoria_id = ? and ativo", Long.class, consultoriaId);
        return total == null ? 0 : total;
    }

    /** Treinadores ativos mais convites ainda válidos, como a Minha conta conta. */
    public long membrosDaEquipe(UUID consultoriaId) {
        Long total = jdbc.queryForObject("select (select count(*) from usuario where consultoria_id = ? and papel = 'TREINADOR' and ativo and not tecnico) "
                + "+ (select count(*) from usuario_convite where consultoria_id = ? and usado_em is null and expira_em > now())",
                Long.class, consultoriaId, consultoriaId);
        return total == null ? 0 : total;
    }

    // --- convite do primeiro administrador ---------------------------------------------------------------------------

    public void inserirConviteDoAdministrador(UUID consultoriaId, String nome, String email, String codigoHash, Instant expiraEm) {
        jdbc.update("insert into usuario_convite(id, consultoria_id, email, nome, perfil_id, codigo_hash, expira_em, criado_por) "
                        + "values (?, ?, ?, ?, md5(?::text || ':Administrador')::uuid, ?, ?, null)",
                UUID.randomUUID(), consultoriaId, email, nome, consultoriaId.toString(), codigoHash, Timestamp.from(expiraEm));
    }

    /** Convite do sistema ({@code criado_por} nulo) ainda não aceito, vencido ou não: base da reemissão. */
    public Optional<ConviteDoAdministrador> convitePendenteDoAdministrador(UUID consultoriaId) {
        return jdbc.query("select id, nome, email from usuario_convite where consultoria_id = ? and criado_por is null "
                        + "and usado_em is null order by criado_em desc limit 1",
                (rs, n) -> new ConviteDoAdministrador(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3)),
                consultoriaId).stream().findFirst();
    }

    public void apagarConvitesPendentesDoAdministrador(UUID consultoriaId) {
        jdbc.update("delete from usuario_convite where consultoria_id = ? and criado_por is null and usado_em is null", consultoriaId);
    }
}
