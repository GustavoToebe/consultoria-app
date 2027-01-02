package br.com.treinos.api.conversas;

import br.com.treinos.api.conta.ContaLocalRepositorio;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * SQL nativo das conversas, permitido no {@code ArquiteturaTest}: o webhook e os jobs rodam sem consultoria. Só enxergam todas as
 * consultorias a busca da conexão pelo {@code phone_number_id} (que a Meta informa, assinando com o app secret), a escolha do que
 * está pronto na fila (ids) e a conferência das chaves (ids de chave); toda escrita leva {@code consultoria_id}.
 */
@Component
class FilaDasConversas {

    record Evento(UUID id, UUID consultoriaId, String phoneNumberId, String campo, String corpoCifrado, Instant recebidoEm) {
        @Override
        public String toString() {
            return "Evento[" + id + "]";
        }
    }

    record Envio(UUID mensagemId, UUID consultoriaId, Instant criadoEm) {
    }

    private final JdbcTemplate jdbc;

    FilaDasConversas(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Vazio também para a consultoria suspensa: o que chega para ela não é guardado. */
    Optional<UUID> consultoriaDoNumero(String phoneNumberId) {
        return jdbc.queryForList("select c.consultoria_id from whatsapp_conversas_conexao c where c.phone_number_id = ? "
                + "and c.token_cifrado is not null and not " + ContaLocalRepositorio.suspensaSql("c.consultoria_id"),
                UUID.class, phoneNumberId).stream().findFirst();
    }

    // ---- caixa de eventos ----

    void guardarEvento(UUID consultoriaId, String phoneNumberId, String campo, String corpoCifrado) {
        jdbc.update("insert into whatsapp_conversas_evento (id, consultoria_id, phone_number_id, campo, corpo_cifrado) "
                + "values (?, ?, ?, ?, ?)", UUID.randomUUID(), consultoriaId, phoneNumberId, campo, corpoCifrado);
    }

    /** Ids e campo do que chegou ao vivo e está pronto, na ordem de chegada; o conteúdo só se lê travando a linha. */
    List<Evento> eventosProntos(int limite) {
        return jdbc.query("select id, consultoria_id, campo from whatsapp_conversas_evento where proxima_em <= now() "
                + "and campo not in ('history', 'smb_app_state_sync') order by recebido_em, id limit ?", this::pronto, limite);
    }

    /** As conversas antigas: os contatos e, depois, poucos eventos de histórico por rodada (são grandes). */
    List<Evento> eventosDasAntigas(int contatos, int historico) {
        return jdbc.query("(select id, consultoria_id, campo from whatsapp_conversas_evento where proxima_em <= now() "
                + "and campo = 'smb_app_state_sync' order by recebido_em, id limit ?) union all "
                + "(select id, consultoria_id, campo from whatsapp_conversas_evento where proxima_em <= now() "
                + "and campo = 'history' order by recebido_em, id limit ?)", this::pronto, contatos, historico);
    }

    private Evento pronto(ResultSet rs, int linha) throws SQLException {
        return new Evento(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), null, rs.getString(3), null, null);
    }

    /**
     * Trava o evento e devolve a marca do conteúdo, sem trazê-lo de novo: o histórico anda em várias transações, e a anonimização
     * troca o corpo no meio. Vazio se o evento já saiu ou está com outra instância.
     */
    Optional<String> travarMarca(UUID consultoriaId, UUID id) {
        return jdbc.queryForList("select md5(corpo_cifrado) from whatsapp_conversas_evento where consultoria_id = ? and id = ? "
                + "for update skip locked", String.class, consultoriaId, id).stream().findFirst();
    }

    /** Vazio se outra instância já o pegou. Vale dentro da transação de quem chama. */
    Optional<Evento> travarEvento(UUID consultoriaId, UUID id) {
        return jdbc.query("select id, consultoria_id, phone_number_id, campo, corpo_cifrado, recebido_em from whatsapp_conversas_evento "
                + "where consultoria_id = ? and id = ? for update skip locked", (rs, i) -> new Evento(rs.getObject(1, UUID.class),
                rs.getObject(2, UUID.class), rs.getString(3), rs.getString(4), rs.getString(5), instante(rs, 6)),
                consultoriaId, id).stream().findFirst();
    }

    /** A caixa de uma consultoria, travada, para a anonimização; quem chama já travou a consultoria, como o job. */
    List<Evento> eventosDaConsultoria(UUID consultoriaId) {
        return jdbc.query("select id, consultoria_id, phone_number_id, campo, corpo_cifrado, recebido_em from whatsapp_conversas_evento "
                + "where consultoria_id = ? for update", (rs, i) -> new Evento(rs.getObject(1, UUID.class),
                rs.getObject(2, UUID.class), rs.getString(3), rs.getString(4), rs.getString(5), instante(rs, 6)), consultoriaId);
    }

    void trocarCorpo(UUID consultoriaId, UUID id, String corpoCifrado) {
        jdbc.update("update whatsapp_conversas_evento set corpo_cifrado = ? where consultoria_id = ? and id = ?", corpoCifrado,
                consultoriaId, id);
    }

    void apagarEvento(UUID consultoriaId, UUID id) {
        jdbc.update("delete from whatsapp_conversas_evento where consultoria_id = ? and id = ?", consultoriaId, id);
    }

    /** Espera que dobra a cada tentativa, até uma hora: uma falha que dura horas não perde a mensagem. */
    void adiarEvento(UUID consultoriaId, UUID id, int segundos) {
        jdbc.update("update whatsapp_conversas_evento set tentativas = tentativas + 1, "
                + "proxima_em = now() + make_interval(secs => least(3600, ? * power(2, least(tentativas, 12)))) "
                + "where consultoria_id = ? and id = ?", segundos, consultoriaId, id);
    }

    /** Evento que só falha (ou espera o que nunca vem) não fica guardado para sempre. */
    void apagarEventosVencidos() {
        jdbc.update("delete from whatsapp_conversas_evento where recebido_em < now() - interval '7 days'");
    }

    // ---- conversas antigas (um pedido por consultoria) ----

    record Sincronizacao(String phoneNumberId, String situacao, int progresso, int fase, int contatos, int conversas,
                         Instant conectadaEm, Instant historicoPedidoEm) {
        boolean emAndamento() {
            return "PENDENTE".equals(situacao) || "PEDIDA".equals(situacao) || "TRAZENDO".equals(situacao);
        }
    }

    /** Conexão nova: o pedido anterior não vale mais. */
    void novaSincronizacao(UUID consultoriaId, String phoneNumberId, Instant conectadaEm) {
        jdbc.update("insert into whatsapp_conversas_sincronizacao (consultoria_id, phone_number_id, situacao, conectada_em) "
                + "values (?, ?, 'PENDENTE', ?) on conflict (consultoria_id) do update set phone_number_id = excluded.phone_number_id, "
                + "situacao = 'PENDENTE', progresso = 0, fase = 0, contatos = 0, conversas = 0, conectada_em = excluded.conectada_em, "
                + "iniciado_em = null, historico_pedido_em = null, atualizado_em = now()", consultoriaId, phoneNumberId,
                Timestamp.from(conectadaEm));
    }

    void esquecerSincronizacaoDeOutroNumero(UUID consultoriaId, String phoneNumberId) {
        jdbc.update("delete from whatsapp_conversas_sincronizacao where consultoria_id = ? and phone_number_id <> ?", consultoriaId,
                phoneNumberId);
    }

    Optional<Sincronizacao> sincronizacao(UUID consultoriaId) {
        return jdbc.query("select phone_number_id, situacao, progresso, fase, contatos, conversas, conectada_em, historico_pedido_em "
                + "from whatsapp_conversas_sincronizacao where consultoria_id = ?", (rs, i) -> new Sincronizacao(rs.getString(1),
                rs.getString(2), rs.getInt(3), rs.getInt(4), rs.getInt(5), rs.getInt(6), instante(rs, 7),
                rs.getObject(8) == null ? null : instante(rs, 8)), consultoriaId).stream().findFirst();
    }

    /** Consultorias com pedido a fazer (ou começado e não concluído há {@code segundos}). */
    List<UUID> sincronizacoesPendentes(boolean interrompidas, int segundos) {
        return interrompidas
                ? jdbc.queryForList("select consultoria_id from whatsapp_conversas_sincronizacao where situacao = 'PENDENTE' "
                        + "and iniciado_em < now() - make_interval(secs => ?) limit 20", UUID.class, segundos)
                : jdbc.queryForList("select consultoria_id from whatsapp_conversas_sincronizacao where situacao = 'PENDENTE' "
                        + "and iniciado_em is null limit 20", UUID.class);
    }

    boolean iniciarSincronizacao(UUID consultoriaId) {
        return jdbc.update("update whatsapp_conversas_sincronizacao set iniciado_em = now() where consultoria_id = ? "
                + "and situacao = 'PENDENTE' and iniciado_em is null", consultoriaId) == 1;
    }

    /** Antes de chamar: o histórico pode chegar antes de a resposta da chamada ser gravada. */
    void marcarHistoricoPedido(UUID consultoriaId) {
        jdbc.update("update whatsapp_conversas_sincronizacao set historico_pedido_em = now(), atualizado_em = now() "
                + "where consultoria_id = ?", consultoriaId);
    }

    /** Só se o webhook ainda não andou com ela. */
    void concluirPedido(UUID consultoriaId, String situacao) {
        jdbc.update("update whatsapp_conversas_sincronizacao set situacao = ?, atualizado_em = now() where consultoria_id = ? "
                + "and situacao = 'PENDENTE'", situacao, consultoriaId);
    }

    /** O progresso nunca volta, e concluída não deixa de ser (os blocos chegam fora de ordem). */
    void andarHistorico(UUID consultoriaId, int progresso, int fase, int conversasNovas) {
        jdbc.update("update whatsapp_conversas_sincronizacao set progresso = greatest(progresso, ?), fase = greatest(fase, ?), "
                + "conversas = conversas + ?, "
                + "situacao = case when situacao = 'CONCLUIDA' or greatest(progresso, ?) >= 100 then 'CONCLUIDA' else 'TRAZENDO' end, "
                + "atualizado_em = now() where consultoria_id = ?", progresso, fase, conversasNovas, progresso, consultoriaId);
    }

    /** A pessoa recusou compartilhar, ou a Meta desistiu. */
    void encerrarHistorico(UUID consultoriaId, String situacao) {
        jdbc.update("update whatsapp_conversas_sincronizacao set situacao = ?, atualizado_em = now() where consultoria_id = ? "
                + "and situacao in ('PENDENTE', 'PEDIDA', 'TRAZENDO')", situacao, consultoriaId);
    }

    void contarContatos(UUID consultoriaId, int quantos) {
        jdbc.update("update whatsapp_conversas_sincronizacao set contatos = contatos + ?, atualizado_em = now() "
                + "where consultoria_id = ?", quantos, consultoriaId);
    }

    // ---- quem foi removido (só o hash, ver RemovidosDasConversas) ----

    void guardarRemovidos(UUID consultoriaId, List<String> marcas) {
        jdbc.batchUpdate("insert into whatsapp_conversas_removido (consultoria_id, marca) values (?, ?) on conflict do nothing",
                marcas.stream().map(m -> new Object[] {consultoriaId, m}).toList());
    }

    Set<String> removidos(UUID consultoriaId) {
        return new HashSet<>(jdbc.queryForList("select marca from whatsapp_conversas_removido where consultoria_id = ?",
                String.class, consultoriaId));
    }

    // ---- fila de envio ----

    /** A mensagem já precisa estar gravada (FK). Reenvio volta ao fim da fila da conversa. */
    void enfileirarEnvio(UUID consultoriaId, UUID mensagemId) {
        jdbc.update("insert into whatsapp_conversas_envio (mensagem_id, consultoria_id) values (?, ?) on conflict (mensagem_id) "
                + "do nothing", mensagemId, consultoriaId);
    }

    /** Começou a chamar a Meta e não concluiu a tempo (processo caiu, conclusão falhou). */
    List<Envio> enviosInterrompidos(int segundos) {
        return jdbc.query("select mensagem_id, consultoria_id, criado_em from whatsapp_conversas_envio "
                + "where iniciado_em < now() - make_interval(secs => ?) limit 100", this::envio, segundos);
    }

    /** O mais antigo de cada conversa, se não está em andamento nem esperando: a ordem dentro da conversa se mantém. */
    List<Envio> enviosProntos(int limite) {
        return jdbc.query("select mensagem_id, consultoria_id, criado_em from ("
                + "select distinct on (m.consultoria_id, m.conversa_id) e.mensagem_id, e.consultoria_id, e.criado_em, e.iniciado_em, "
                + "e.proxima_em from whatsapp_conversas_envio e join whatsapp_mensagem m on m.consultoria_id = e.consultoria_id "
                + "and m.id = e.mensagem_id order by m.consultoria_id, m.conversa_id, e.criado_em, e.mensagem_id) primeiro "
                + "where iniciado_em is null and proxima_em <= now() order by criado_em limit ?", this::envio, limite);
    }

    boolean iniciarEnvio(Envio e) {
        return jdbc.update("update whatsapp_conversas_envio set iniciado_em = now() where consultoria_id = ? and mensagem_id = ? "
                + "and iniciado_em is null", e.consultoriaId(), e.mensagemId()) == 1;
    }

    /** Só quando é certo que não saiu. */
    void soltarEnvio(Envio e, int segundos) {
        jdbc.update("update whatsapp_conversas_envio set iniciado_em = null, proxima_em = now() + make_interval(secs => ?) "
                + "where consultoria_id = ? and mensagem_id = ?", segundos, e.consultoriaId(), e.mensagemId());
    }

    void apagarEnvio(Envio e) {
        jdbc.update("delete from whatsapp_conversas_envio where consultoria_id = ? and mensagem_id = ?", e.consultoriaId(),
                e.mensagemId());
    }

    // ---- subida ----

    /** Os ids de chave (nunca o valor cifrado) de tudo o que está gravado. */
    List<String> idsDasChavesGravadas() {
        return jdbc.queryForList("select split_part(token_cifrado, ':', 2) from whatsapp_conversas_conexao where token_cifrado is not null "
                + "union select split_part(texto_cifrado, ':', 2) from whatsapp_mensagem where texto_cifrado is not null "
                + "union select split_part(corpo_cifrado, ':', 2) from whatsapp_conversas_evento "
                + "union select split_part(nome_cifrado, ':', 2) from whatsapp_midia where nome_cifrado is not null "
                + "union select split_part(variaveis_cifradas, ':', 2) from whatsapp_conversas_modelo", String.class);
    }

    private Envio envio(ResultSet rs, int linha) throws SQLException {
        return new Envio(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), instante(rs, 3));
    }

    private static Instant instante(ResultSet rs, int coluna) throws SQLException {
        return rs.getObject(coluna, OffsetDateTime.class).toInstant();
    }
}
