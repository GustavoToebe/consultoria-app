package br.com.treinos.api.googleagenda;

import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.inscricoes.SituacaoInscricao;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Time;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Calendar;
import java.util.List;
import java.util.Optional;
import java.util.TimeZone;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * SQL nativo do Google Agenda ({@code google_agenda_conexao} e {@code google_agenda_fila}), permitido no
 * {@code ArquiteturaTest}: o job reserva e envia de todas as consultorias, sem {@code TenantContext}. Toda consulta e escrita
 * leva {@code consultoria_id} explícito; as globais ({@link #conectadas}, {@link #paraEncerrar} e {@link #reservar}) só
 * devolvem ids, o token cifrado e o andamento. A fila nasce pelos gatilhos da V233 (compromisso) e da V235 (evento pessoal,
 * ocorrência alterada e retorno de interessado).
 */
@Component
class GoogleAgendaRepositorio {

    /** A linha do membro. {@code tokenCifrado} nulo = não conectado; {@code encerrando} = desconexão em andamento. */
    record Conexao(UUID id, UUID consultoriaId, UUID usuarioId, String tokenCifrado, String agendaId, String erro,
                   boolean encerrando) {

        boolean conectada() {
            return tokenCifrado != null && !encerrando;
        }

        @Override
        public String toString() {
            return "Conexao[" + id + "]";
        }
    }

    /** {@code compromissoId} é o id do item da {@code origem} (compromisso, evento, ocorrência ou retorno). */
    record Item(UUID consultoriaId, UUID conexaoId, UUID compromissoId, long geracao, String origem) { }

    /** Só o que vai ao Google: nem aluno nem observação são lidos. */
    record Compromisso(Instant inicio, Instant fim, String tipo, String local, String link) { }

    /** Evento pessoal sem título nem descrição, que nunca são lidos. {@code hora} nula = dia inteiro. */
    record Serie(LocalDate data, LocalTime hora, Integer duracao, String local, String recorrencia, int dias, LocalDate ate,
                 Integer vezes) { }

    /** Alteração de uma ocorrência: campo nulo herda da série. */
    record Excecao(LocalDate dataOriginal, boolean cancelada, LocalDate dataNova, Boolean diaInteiro, LocalTime hora,
                   Integer duracao, String local) { }

    record Ocorrencia(Serie serie, Excecao excecao) { }

    private static final String COLUNAS = "c.id, c.consultoria_id, c.usuario_id, c.token_cifrado, c.agenda_id, c.erro, "
            + "c.encerrar_em is not null as encerrando";

    private static final String SERIE = "e.data_inicio, e.hora_inicio, e.duracao_minutos, e.local, e.recorrencia, "
            + "e.dias_da_semana, e.repete_ate, e.repete_vezes";
    private static final String EXCECAO = "x.data_original, x.cancelada, x.data_nova, x.dia_inteiro, "
            + "x.hora_inicio as x_hora, x.duracao_minutos as x_duracao, x.local as x_local";
    private static final String HOJE = "(now() at time zone 'America/Sao_Paulo')::date";
    private static final String ABERTAS = SituacaoInscricao.ABERTAS.stream().map(s -> "'" + s.name() + "'")
            .collect(Collectors.joining(", "));

    private final JdbcTemplate jdbc;

    GoogleAgendaRepositorio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    private List<Conexao> conexoes(String sql, Object... parametros) {
        return jdbc.query(sql, (rs, n) -> new Conexao(rs.getObject("id", UUID.class), rs.getObject("consultoria_id", UUID.class),
                rs.getObject("usuario_id", UUID.class), rs.getString("token_cifrado"), rs.getString("agenda_id"),
                rs.getString("erro"), rs.getBoolean("encerrando")), parametros);
    }

    Optional<Conexao> doUsuario(UUID consultoriaId, UUID usuarioId) {
        return conexoes("select " + COLUNAS + " from google_agenda_conexao c where c.consultoria_id = ? and c.usuario_id = ?",
                consultoriaId, usuarioId).stream().findFirst();
    }

    Optional<Conexao> porId(UUID consultoriaId, UUID id) {
        return conexoes("select " + COLUNAS + " from google_agenda_conexao c where c.consultoria_id = ? and c.id = ?",
                consultoriaId, id).stream().findFirst();
    }

    /** Guarda o hash do "state" do pedido de autorização; um pedido novo substitui o anterior. */
    void iniciar(UUID consultoriaId, UUID usuarioId, String estadoHash, Instant expiraEm) {
        jdbc.update("insert into google_agenda_conexao (consultoria_id, usuario_id, estado_hash, estado_expira_em) "
                + "values (?, ?, ?, ?) on conflict (consultoria_id, usuario_id) do update set estado_hash = excluded.estado_hash, "
                + "estado_expira_em = excluded.estado_expira_em", consultoriaId, usuarioId, estadoHash,
                OffsetDateTime.ofInstant(expiraEm, ZoneOffset.UTC));
    }

    /** Uso único: só vale para o mesmo membro e consultoria, dentro do prazo, e sai na mesma instrução. */
    boolean consumirEstado(UUID consultoriaId, UUID usuarioId, String estadoHash) {
        return jdbc.update("update google_agenda_conexao set estado_hash = null, estado_expira_em = null "
                + "where consultoria_id = ? and usuario_id = ? and estado_hash = ? and estado_expira_em > now()",
                consultoriaId, usuarioId, estadoHash) == 1;
    }

    /** Só liga a linha sem token: quem ainda guarda um (ligado ou encerrando) não é sobrescrito. {@code false} = não ligou. */
    boolean conectar(UUID consultoriaId, UUID id, String tokenCifrado, String agendaId) {
        return jdbc.update("update google_agenda_conexao set token_cifrado = ?, agenda_id = ?, erro = null, encerrar_em = null, "
                + "tentativas = 0, proxima_tentativa = now() where consultoria_id = ? and id = ? and token_cifrado is null",
                tokenCifrado, agendaId, consultoriaId, id) == 1;
    }

    /**
     * Copia para a fila o que o membro ainda tem pela frente: compromissos, eventos pessoais (a série que ainda não acabou
     * vai inteira), ocorrências alteradas e retornos pendentes de inscrições abertas.
     */
    void enfileirarFuturos(UUID consultoriaId, UUID id) {
        jdbc.update("insert into google_agenda_fila (consultoria_id, conexao_id, compromisso_id, origem) "
                + "select c.consultoria_id, c.id, f.id, f.origem from google_agenda_conexao c join ("
                + "select consultoria_id, responsavel_id as usuario_id, id, 'COMPROMISSO' as origem from compromisso "
                + "where not cancelado and fim > now() "
                + "union all select consultoria_id, dono_id, id, 'EVENTO' from evento_agenda "
                + "where case when recorrencia = 'NENHUMA' then data_inicio >= " + HOJE
                + " else repete_ate is null or repete_ate >= " + HOJE + " end "
                + "union all select x.consultoria_id, e.dono_id, x.id, 'OCORRENCIA' from evento_agenda_excecao x "
                + "join evento_agenda e on e.consultoria_id = x.consultoria_id and e.id = x.evento_id "
                + "where not x.cancelada and coalesce(x.data_nova, x.data_original) >= " + HOJE + " "
                + "union all select r.consultoria_id, r.responsavel_id, r.id, 'RETORNO' from inscricao_retorno r "
                + "join inscricao i on i.consultoria_id = r.consultoria_id and i.id = r.inscricao_id "
                + "where r.concluido_em is null and i.situacao in (" + ABERTAS + ") and r.data >= " + HOJE
                + ") f on f.consultoria_id = c.consultoria_id and f.usuario_id = c.usuario_id "
                + "where c.consultoria_id = ? and c.id = ? "
                + "on conflict (conexao_id, compromisso_id) do update set geracao = google_agenda_fila.geracao + 1, "
                + "tentativas = 0, proxima_tentativa = now()", consultoriaId, id);
    }

    void pedirEncerramento(UUID consultoriaId, UUID id) {
        jdbc.update("update google_agenda_conexao set encerrar_em = now(), estado_hash = null, estado_expira_em = null, "
                + "tentativas = 0, proxima_tentativa = now() where consultoria_id = ? and id = ?", consultoriaId, id);
        esvaziarFila(consultoriaId, id);
    }

    /** As ligadas de todas as consultorias: o job confere quais ainda podem continuar ligadas. */
    List<Conexao> conectadas() {
        return conexoes("select " + COLUNAS
                + " from google_agenda_conexao c where c.token_cifrado is not null and c.encerrar_em is null");
    }

    /** Desconexões pedidas, de todas as consultorias. */
    List<Conexao> paraEncerrar(int limite) {
        return conexoes("select " + COLUNAS + " from google_agenda_conexao c "
                + "where c.token_cifrado is not null and c.encerrar_em is not null "
                + "and c.proxima_tentativa <= now() order by c.proxima_tentativa limit ?", limite);
    }

    void apagarAgendaId(UUID consultoriaId, UUID id, String tokenCifrado) {
        jdbc.update("update google_agenda_conexao set agenda_id = null where consultoria_id = ? and id = ? and token_cifrado = ?",
                consultoriaId, id, tokenCifrado);
    }

    /** Falhou ao encerrar: espera (de 1 min a 6 h) e devolve quantas vezes já tentou. */
    int adiarEncerramento(UUID consultoriaId, UUID id) {
        Integer n = jdbc.query("update google_agenda_conexao set tentativas = tentativas + 1, "
                + "proxima_tentativa = now() + least(interval '6 hours', interval '1 minute' * power(2, least(tentativas, 9))) "
                + "where consultoria_id = ? and id = ? returning tentativas", rs -> rs.next() ? rs.getInt(1) : null,
                consultoriaId, id);
        return n == null ? 0 : n;
    }

    /**
     * Apaga a linha só se o token ainda é o que foi encerrado ({@code null} = sem token): quem conectou de novo no meio do
     * caminho não perde a conexão nova.
     */
    void remover(UUID consultoriaId, UUID id, String tokenCifrado) {
        jdbc.update("delete from google_agenda_conexao where consultoria_id = ? and id = ? and token_cifrado is not distinct from ?",
                consultoriaId, id, tokenCifrado);
    }

    /**
     * Parou de sincronizar (acesso retirado ou agenda apagada no Google): o token sai e a tela pede para conectar de novo.
     * Com {@code manterAgenda} a agenda continua no Google, então o id fica e a fila segue anotando o que mudar.
     */
    void interromper(Conexao c, String erro, boolean manterAgenda) {
        if (jdbc.update("update google_agenda_conexao set token_cifrado = null, "
                + "agenda_id = case when ? then agenda_id end, erro = ? "
                + "where consultoria_id = ? and id = ? and token_cifrado is not distinct from ?",
                manterAgenda, erro, c.consultoriaId(), c.id(), c.tokenCifrado()) != 1) {
            return;
        }
        if (manterAgenda) {
            jdbc.update("update google_agenda_fila set reservado_ate = null where consultoria_id = ? and conexao_id = ?",
                    c.consultoriaId(), c.id());
        } else {
            esvaziarFila(c.consultoriaId(), c.id());
        }
    }

    private void esvaziarFila(UUID consultoriaId, UUID conexaoId) {
        jdbc.update("delete from google_agenda_fila where consultoria_id = ? and conexao_id = ?", consultoriaId, conexaoId);
    }

    /**
     * Arrenda um lote num comando só ({@code skip locked}); quem não concluir devolve à fila quando o arrendamento vence. Só de
     * conexão ligada e de consultoria não suspensa (a fila espera).
     */
    List<Item> reservar(int limite, int segundos) {
        return jdbc.query("update google_agenda_fila f set reservado_ate = now() + make_interval(secs => ?) "
                + "where (f.conexao_id, f.compromisso_id) in (select g.conexao_id, g.compromisso_id from google_agenda_fila g "
                + "where g.proxima_tentativa <= now() and (g.reservado_ate is null or g.reservado_ate < now()) "
                + "and exists (select 1 from google_agenda_conexao c where c.consultoria_id = g.consultoria_id "
                + "and c.id = g.conexao_id and c.token_cifrado is not null and c.encerrar_em is null) "
                + "and not " + ContaLocalRepositorio.suspensaSql("g.consultoria_id")
                + " order by g.proxima_tentativa limit ? for update skip locked) "
                + "returning f.consultoria_id, f.conexao_id, f.compromisso_id, f.geracao, f.origem",
                (rs, n) -> new Item(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class),
                        rs.getLong(4), rs.getString(5)), (double) segundos, limite);
    }

    /** O compromisso que deve estar no Google deste membro; vazio = apagado, cancelado ou de outro responsável. */
    Optional<Compromisso> compromisso(UUID consultoriaId, UUID usuarioId, UUID compromissoId) {
        return jdbc.query("select inicio, fim, tipo, local, link_chamada from compromisso "
                + "where consultoria_id = ? and id = ? and responsavel_id = ? and not cancelado",
                (rs, n) -> new Compromisso(rs.getObject(1, OffsetDateTime.class).toInstant(),
                        rs.getObject(2, OffsetDateTime.class).toInstant(), rs.getString(3), rs.getString(4), rs.getString(5)),
                consultoriaId, compromissoId, usuarioId).stream().findFirst();
    }

    /** O evento pessoal deste membro; vazio = apagado ou de outro dono. */
    Optional<Serie> serie(UUID consultoriaId, UUID usuarioId, UUID eventoId) {
        return jdbc.query("select " + SERIE + " from evento_agenda e where e.consultoria_id = ? and e.id = ? and e.dono_id = ?",
                (rs, n) -> serie(rs), consultoriaId, eventoId, usuarioId).stream().findFirst();
    }

    List<Excecao> excecoes(UUID consultoriaId, UUID eventoId) {
        return jdbc.query("select " + EXCECAO + " from evento_agenda_excecao x where x.consultoria_id = ? and x.evento_id = ? "
                + "order by x.data_original", (rs, n) -> excecao(rs), consultoriaId, eventoId);
    }

    Optional<Ocorrencia> ocorrencia(UUID consultoriaId, UUID usuarioId, UUID excecaoId) {
        return jdbc.query("select " + SERIE + ", " + EXCECAO + " from evento_agenda_excecao x join evento_agenda e "
                + "on e.consultoria_id = x.consultoria_id and e.id = x.evento_id "
                + "where x.consultoria_id = ? and x.id = ? and e.dono_id = ?",
                (rs, n) -> new Ocorrencia(serie(rs), excecao(rs)), consultoriaId, excecaoId, usuarioId).stream().findFirst();
    }

    /** A data do retorno pendente, de inscrição aberta, com este responsável. A descrição nunca é lida. */
    Optional<LocalDate> retorno(UUID consultoriaId, UUID usuarioId, UUID retornoId) {
        return jdbc.query("select r.data from inscricao_retorno r join inscricao i "
                + "on i.consultoria_id = r.consultoria_id and i.id = r.inscricao_id "
                + "where r.consultoria_id = ? and r.id = ? and r.responsavel_id = ? and r.concluido_em is null "
                + "and i.situacao in (" + ABERTAS + ")",
                (rs, n) -> rs.getObject(1, LocalDate.class), consultoriaId, retornoId, usuarioId).stream().findFirst();
    }

    /** O Hibernate grava a coluna {@code time} em UTC ({@code hibernate.jdbc.time_zone}): lê igual, em qualquer fuso da JVM. */
    private static LocalTime hora(ResultSet rs, String coluna) throws SQLException {
        Time t = rs.getTime(coluna, Calendar.getInstance(TimeZone.getTimeZone("UTC")));
        return t == null ? null : t.toLocalTime();
    }

    private static Serie serie(ResultSet rs) throws SQLException {
        return new Serie(rs.getObject("data_inicio", LocalDate.class), hora(rs, "hora_inicio"),
                rs.getObject("duracao_minutos", Integer.class), rs.getString("local"), rs.getString("recorrencia"),
                rs.getInt("dias_da_semana"), rs.getObject("repete_ate", LocalDate.class),
                rs.getObject("repete_vezes", Integer.class));
    }

    private static Excecao excecao(ResultSet rs) throws SQLException {
        return new Excecao(rs.getObject("data_original", LocalDate.class), rs.getBoolean("cancelada"),
                rs.getObject("data_nova", LocalDate.class), rs.getObject("dia_inteiro", Boolean.class),
                hora(rs, "x_hora"), rs.getObject("x_duracao", Integer.class), rs.getString("x_local"));
    }

    /** Sai da fila, a menos que o compromisso tenha mudado enquanto era enviado (aí volta já). */
    void concluir(Item item) {
        jdbc.update("delete from google_agenda_fila where consultoria_id = ? and conexao_id = ? and compromisso_id = ? "
                + "and geracao = ?", item.consultoriaId(), item.conexaoId(), item.compromissoId(), item.geracao());
        jdbc.update("update google_agenda_fila set reservado_ate = null where consultoria_id = ? and conexao_id = ? "
                + "and compromisso_id = ?", item.consultoriaId(), item.conexaoId(), item.compromissoId());
    }

    /**
     * Falhou: espera (de 1 min a 6 h) e tenta de novo; depois de {@code maximo} tentativas a linha sai e a conexão guarda o
     * erro que a tela mostra, até conectar de novo.
     */
    void falhou(Item item, int maximo) {
        jdbc.update("update google_agenda_fila set tentativas = tentativas + 1, reservado_ate = null, "
                + "proxima_tentativa = now() + least(interval '6 hours', interval '1 minute' * power(2, least(tentativas, 9))) "
                + "where consultoria_id = ? and conexao_id = ? and compromisso_id = ? and geracao = ?",
                item.consultoriaId(), item.conexaoId(), item.compromissoId(), item.geracao());
        jdbc.update("update google_agenda_fila set reservado_ate = null where consultoria_id = ? and conexao_id = ? "
                + "and compromisso_id = ?", item.consultoriaId(), item.conexaoId(), item.compromissoId());
        if (jdbc.update("delete from google_agenda_fila where consultoria_id = ? and conexao_id = ? and compromisso_id = ? "
                + "and tentativas >= ?", item.consultoriaId(), item.conexaoId(), item.compromissoId(), maximo) == 1) {
            jdbc.update("update google_agenda_conexao set erro = 'FALHA_NO_ENVIO' where consultoria_id = ? and id = ? "
                    + "and token_cifrado is not null", item.consultoriaId(), item.conexaoId());
        }
    }
}
