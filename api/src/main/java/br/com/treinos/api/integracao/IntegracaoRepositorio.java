package br.com.treinos.api.integracao;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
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

    /** Dado pessoal: {@code toString} sem nada. */
    public record NovoCliente(String email, String nome, String consultoria, String plano) {
        @Override
        public String toString() {
            return "NovoCliente[***]";
        }
    }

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

    // --- boas-vindas ao virar cliente (V215) -------------------------------------------------------------------------

    /**
     * Marca e devolve a quem escrever (o administrador ativo mais antigo), só se a consultoria está ATIVA, tem um e ainda não foi
     * marcada. A conferência está no {@code UPDATE}: de duas chamadas simultâneas, só uma recebe a linha.
     */
    public Optional<NovoCliente> marcarBoasVindasCliente(UUID consultoriaId) {
        return jdbc.query("update direitos_locais d set boas_vindas_cliente_em = now(), atualizado_em = now() "
                        + "from consultoria c, (select u.email, u.nome from usuario u join perfil p on p.consultoria_id = u.consultoria_id "
                        + "and p.id = u.perfil_id where u.consultoria_id = ? and u.papel = 'TREINADOR' and u.ativo and not u.tecnico "
                        + "and p.ativo and p.acesso_total order by u.criado_em, u.id limit 1) a "
                        + "where d.consultoria_id = ? and c.id = d.consultoria_id and d.situacao = 'ATIVA' "
                        + "and d.boas_vindas_cliente_em is null returning a.email, a.nome, c.nome, d.plano_nome",
                (rs, n) -> new NovoCliente(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4)),
                consultoriaId, consultoriaId).stream().findFirst();
    }

    /** Marca sem enviar a consultoria que já era cliente antes desta gravação, qualquer que seja a situação nova. */
    public void dispensarBoasVindasCliente(UUID consultoriaId) {
        jdbc.update("update direitos_locais set boas_vindas_cliente_em = now(), atualizado_em = now() "
                + "where consultoria_id = ? and boas_vindas_cliente_em is null", consultoriaId);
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

    // --- saída durável para a Central (central_saida, V157) -------------------------------------------------------------

    /** Item reservado para entrega. {@code corpo} leva nome e e-mail: o {@code toString} não mostra nada. */
    public record SaidaReservada(UUID id, UUID consultoriaId, String tipo, String corpo, int tentativas, int slugN, String slugBase) {
        @Override
        public String toString() {
            return "SaidaReservada[" + id + "]";
        }
    }

    /** Dentro da transação de quem cria a consultoria: o pedido nasce junto, ou nenhum dos dois. */
    public void inserirSaida(UUID consultoriaId, String tipo, String corpo, String slugBase) {
        jdbc.update("insert into central_saida(id, consultoria_id, tipo, corpo, slug_base) values (?, ?, ?, ?, ?)",
                UUID.randomUUID(), consultoriaId, tipo, corpo, slugBase);
    }

    /** O {@code criado_em} do pedido {@code FALHOU}, travado até o fim da transação (dois reenvios ao mesmo tempo: o segundo não acha). */
    public Optional<Instant> travarSaidaFalhada(UUID consultoriaId, String tipo) {
        return jdbc.query("select criado_em from central_saida where consultoria_id = ? and tipo = ? and situacao = 'FALHOU' for update",
                (rs, n) -> rs.getTimestamp(1).toInstant(), consultoriaId, tipo).stream().findFirst();
    }

    /** De volta à fila, como novo: corpo remontado, sem tentativas e a partir do slug sem sufixo. */
    public void reabrirSaida(UUID consultoriaId, String tipo, String corpo, String slugBase) {
        jdbc.update("update central_saida set situacao = 'PENDENTE', corpo = ?, slug_base = ?, slug_n = 1, tentativas = 0, "
                + "proxima_em = now(), ultimo_codigo = null, atualizado_em = now() "
                + "where consultoria_id = ? and tipo = ? and situacao = 'FALHOU'", corpo, slugBase, consultoriaId, tipo);
    }

    /** Dado pessoal: {@code toString} sem nada. */
    public record Fundador(String nome, String email, String telefone) {
        @Override
        public String toString() {
            return "Fundador[***]";
        }
    }

    /** O treinador mais antigo da consultoria (o mesmo critério de {@link #treinadorPorEmail}). */
    public Optional<Fundador> fundador(UUID consultoriaId) {
        return jdbc.query("select nome, email, telefone from usuario where consultoria_id = ? and papel = 'TREINADOR' and not tecnico "
                + "order by criado_em, id limit 1", (rs, n) -> new Fundador(rs.getString(1), rs.getString(2), rs.getString(3)), consultoriaId)
                .stream().findFirst();
    }

    public record Aceite(String versao, Instant em) { }

    /** O primeiro aceite dos termos do fundador, se foi até {@code limite}: aceite posterior não é o do cadastro. */
    public Optional<Aceite> aceiteDoFundador(UUID consultoriaId, Instant limite) {
        return jdbc.query("select versao, aceito_em from aceite_termo where consultoria_id = ? and aceito_em <= ? and usuario_id = "
                        + "(select id from usuario where consultoria_id = ? and papel = 'TREINADOR' and not tecnico order by criado_em, id limit 1) "
                        + "order by aceito_em limit 1", (rs, n) -> new Aceite(rs.getString(1), rs.getTimestamp(2).toInstant()),
                consultoriaId, java.sql.Timestamp.from(limite), consultoriaId).stream().findFirst();
    }

    /** Falhas terminais de todas as consultorias, com a contratação (se houver) que cada uma ganhou por outro caminho. */
    private static final String FALHADAS = " from central_saida s left join direitos_locais d "
            + "on d.consultoria_id = s.consultoria_id where s.situacao = 'FALHOU' and ";

    public record SaidaFalhada(UUID id, UUID consultoriaId, String tipo, String codigo, Instant em) { }

    /**
     * Métrica do alerta: só o que ainda não tem contratação (o reenvio resolve). A {@code CONTRATACAO_DIVERGENTE} fica de fora:
     * o reenvio a recusa e o alerta não sairia; ela segue no log e no relatório de erros ({@link #saidasFalhadas}).
     */
    public long saidasFalhadasPorResolver() {
        return jdbc.queryForObject("select count(*)" + FALHADAS + "d.contratacao_id is null", Long.class);
    }

    public List<SaidaFalhada> saidasFalhadas() {
        return jdbc.query("select s.id, s.consultoria_id, s.tipo, s.ultimo_codigo, s.atualizado_em" + FALHADAS
                        + "(d.contratacao_id is null or s.ultimo_codigo = 'CONTRATACAO_DIVERGENTE')",
                (rs, n) -> new SaidaFalhada(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getString(3),
                        rs.getString(4), rs.getTimestamp(5).toInstant()));
    }

    /** Retenção: só os encerrados ({@code ENTREGUE} e {@code FALHOU}), nunca um {@code PENDENTE}. */
    public int apagarSaidasEncerradas(Instant antes) {
        return jdbc.update("delete from central_saida where situacao in ('ENTREGUE', 'FALHOU') and atualizado_em < ?",
                Timestamp.from(antes));
    }

    /**
     * Reserva por 5 minutos (mais que uma rodada de 10 itens com o timeout da Central) até {@code limite} itens pendentes e
     * vencidos, de uma vez e sem disputa entre instâncias ({@code skip locked}: no blue-green duas APIs rodam o entregador).
     * Quem reservou entrega fora de transação; reserva que expira (API caiu no meio) volta sozinha à fila. Todo desfecho abaixo
     * só vale para item ainda {@code PENDENTE}: resposta tardia de quem perdeu a reserva nunca desfaz um item já encerrado.
     */
    public List<SaidaReservada> reservarSaidas(int limite) {
        return jdbc.query("update central_saida set reservado_ate = now() + interval '5 minutes', atualizado_em = now() "
                        + "where id in (select id from central_saida where situacao = 'PENDENTE' and proxima_em <= now() "
                        + "and (reservado_ate is null or reservado_ate <= now()) order by proxima_em limit ? for update skip locked) "
                        + "returning id, consultoria_id, tipo, corpo, tentativas, slug_n, slug_base",
                (rs, n) -> new SaidaReservada(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getString(3),
                        rs.getString(4), rs.getInt(5), rs.getInt(6), rs.getString(7)), limite);
    }

    /** Entregue: apaga o corpo (dado pessoal) e encerra. Devolve falso se o item já não estava pendente. */
    public boolean concluirSaida(UUID id, UUID consultoriaId) {
        return jdbc.update("update central_saida set situacao = 'ENTREGUE', corpo = null, reservado_ate = null, ultimo_codigo = null, "
                + "entregue_em = now(), atualizado_em = now() where id = ? and consultoria_id = ? and situacao = 'PENDENTE'",
                id, consultoriaId) == 1;
    }

    /** Falha terminal, com o código curto do motivo (nunca texto da Central): apaga o corpo e não repete mais. Falso se já encerrado. */
    public boolean falharSaida(UUID id, UUID consultoriaId, String codigo) {
        return jdbc.update("update central_saida set situacao = 'FALHOU', corpo = null, reservado_ate = null, ultimo_codigo = ?, "
                + "atualizado_em = now() where id = ? and consultoria_id = ? and situacao = 'PENDENTE'", codigo, id, consultoriaId) == 1;
    }

    /** Repete depois de {@code segundos}, contando a tentativa. */
    public void reagendarSaida(UUID id, UUID consultoriaId, String codigo, long segundos) {
        jdbc.update("update central_saida set tentativas = tentativas + 1, proxima_em = now() + make_interval(secs => ?), "
                + "reservado_ate = null, ultimo_codigo = ?, atualizado_em = now() "
                + "where id = ? and consultoria_id = ? and situacao = 'PENDENTE'",
                (double) segundos, codigo, id, consultoriaId);
    }

    /** SLUG_EM_USO: troca o slug do corpo (o novo número da tentativa) e repete já. */
    public void trocarSlugDaSaida(UUID id, UUID consultoriaId, String corpo, int slugN) {
        jdbc.update("update central_saida set corpo = ?, slug_n = ?, proxima_em = now(), reservado_ate = null, "
                + "ultimo_codigo = 'SLUG_EM_USO', atualizado_em = now() where id = ? and consultoria_id = ? and situacao = 'PENDENTE'",
                corpo, slugN, id, consultoriaId);
    }
}
