package br.com.treinos.api.googleagenda;

import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.inscricoes.SituacaoInscricao;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.security.SecureRandom;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Time;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Calendar;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.TimeZone;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * SQL nativo do Google Agenda (as tabelas {@code google_agenda_*} e o destravamento dos eventos copiados do Google), permitido no
 * {@code ArquiteturaTest}: o job reserva e envia de todas as consultorias, sem {@code TenantContext}. Toda consulta e escrita
 * leva {@code consultoria_id} explícito; as globais ({@link #conectadas}, {@link #paraEncerrar} e {@link #reservar}) só
 * devolvem ids, o token cifrado e o andamento. A fila nasce pelos gatilhos da V233 (compromisso) e da V235 (evento pessoal,
 * ocorrência alterada e retorno de interessado).
 */
@Component
class GoogleAgendaRepositorio {

    /**
     * A linha do membro. {@code tokenCifrado} nulo = não conectado; {@code encerrando} = desconexão em andamento;
     * {@code autorizando} = há um pedido de autorização ainda no prazo; {@code outrasToken} nulo = "outras agendas" desligada;
     * {@code outrasAgendas} = hashes das escolhidas.
     */
    record Conexao(UUID id, UUID consultoriaId, UUID usuarioId, String tokenCifrado, String agendaId, String erro,
                   boolean encerrando, boolean mostrarTitulo, String syncToken, Instant sincronizadoEm, Instant conectadoEm,
                   String falha, String falhaCodigo, boolean autorizando, String outrasToken, String outrasAgendas) {

        boolean conectada() {
            return tokenCifrado != null && !encerrando;
        }

        Set<String> escolhidas() {
            return outrasAgendas == null || outrasAgendas.isEmpty() ? Set.of() : Set.of(outrasAgendas.split(","));
        }

        @Override
        public String toString() {
            return "Conexao[" + id + "]";
        }
    }

    /** {@code compromissoId} é o id do item da {@code origem} (compromisso, evento, ocorrência ou retorno). */
    record Item(UUID consultoriaId, UUID conexaoId, UUID compromissoId, long geracao, String origem) { }

    /**
     * O que liga um item daqui a um evento de lá. {@code origem}: COMPROMISSO, EVENTO, OCORRENCIA, RETORNO, FORA (cópia só de
     * leitura) ou FORA_SERIE (o evento "pai" dela, sem item). {@code retrato} nulo = o app manda (enviar de novo).
     * {@code serieId}: o "pai" no Google de uma ocorrência ou cópia.
     */
    record Vinculo(String eventoId, String origem, UUID itemId, boolean nasceuNoGoogle, String serieId,
                   RetratoDoGoogle retrato) {

        Vinculo com(RetratoDoGoogle novo) {
            return new Vinculo(eventoId, origem, itemId, nasceuNoGoogle, serieId, novo);
        }
    }

    /** A mudança do Google que espera decisão; nada preenchido quando {@code apagado}. */
    record Divergencia(UUID itemId, String origem, boolean apagado, LocalDate data, LocalTime hora, Integer duracao,
                       String local) {

        @Override
        public String toString() {
            return "Divergencia[" + itemId + "]";
        }
    }

    /** Só o que vai ao Google: nem aluno nem observação são lidos. */
    record Compromisso(Instant inicio, Instant fim, String tipo, String local, String link) { }

    /** Evento pessoal sem a descrição, que nunca é lida. {@code hora} nula = dia inteiro; {@code titulo} nulo = não vai. */
    record Serie(LocalDate data, LocalTime hora, Integer duracao, String local, String recorrencia, int dias, LocalDate ate,
                 Integer vezes, String titulo) {

        Serie semTitulo() {
            return new Serie(data, hora, duracao, local, recorrencia, dias, ate, vezes, null);
        }

        @Override
        public String toString() {
            return "Serie[" + data + "]";
        }
    }

    /** Alteração de uma ocorrência: campo nulo herda da série. */
    record Excecao(LocalDate dataOriginal, boolean cancelada, LocalDate dataNova, Boolean diaInteiro, LocalTime hora,
                   Integer duracao, String local, String titulo) {

        Excecao semTitulo() {
            return new Excecao(dataOriginal, cancelada, dataNova, diaInteiro, hora, duracao, local, null);
        }

        @Override
        public String toString() {
            return "Excecao[" + dataOriginal + "]";
        }
    }

    record Ocorrencia(UUID eventoId, Serie serie, Excecao excecao) { }

    private static final String COLUNAS = "c.id, c.consultoria_id, c.usuario_id, c.token_cifrado, c.agenda_id, c.erro, "
            + "c.encerrar_em is not null as encerrando, c.mostrar_titulo, c.sync_token, c.sincronizado_em, "
            + "coalesce(c.conectado_em, c.criado_em) as conectado_em, c.falha, c.falha_codigo, "
            + "coalesce(c.estado_hash is not null and c.estado_expira_em > now(), false) as autorizando, "
            + "c.outras_token_cifrado, c.outras_agendas";

    /** O evento de uma reserva online leva o nome de quem reservou no título: para o Google vai só "Reserva". */
    private static final String SERIE = "e.data_inicio, e.hora_inicio, e.duracao_minutos, e.local, e.recorrencia, "
            + "e.dias_da_semana, e.repete_ate, e.repete_vezes, case when e.titulo like 'Reserva: %' or exists (select 1 "
            + "from reserva r where r.consultoria_id = e.consultoria_id and r.evento_id = e.id) then 'Reserva' "
            + "else e.titulo end as titulo";
    private static final String EXCECAO = "x.data_original, x.cancelada, x.data_nova, x.dia_inteiro, "
            + "x.hora_inicio as x_hora, x.duracao_minutos as x_duracao, x.local as x_local, case when x.titulo is not null "
            + "and (x.titulo like 'Reserva: %' or exists (select 1 from reserva r where r.consultoria_id = x.consultoria_id "
            + "and r.evento_id = x.evento_id)) then 'Reserva' else x.titulo end as x_titulo";
    private static final String VINCULO = "evento_id, origem, item_id, nasceu_no_google, serie_id, titulo_hash, local_hash, "
            + "quando";
    /** Letras e números que não se confundem, para o código ser ditado ou digitado. */
    private static final String ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom SORTEIO = new SecureRandom();
    private static final String HOJE = "(now() at time zone 'America/Sao_Paulo')::date";
    private static final String ABERTAS = SituacaoInscricao.ABERTAS.stream().map(s -> "'" + s.name() + "'")
            .collect(Collectors.joining(", "));

    private static final Logger LOG = LoggerFactory.getLogger(GoogleAgendaRepositorio.class);

    private final JdbcTemplate jdbc;

    GoogleAgendaRepositorio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    private List<Conexao> conexoes(String sql, Object... parametros) {
        return jdbc.query(sql, (rs, n) -> new Conexao(rs.getObject("id", UUID.class), rs.getObject("consultoria_id", UUID.class),
                rs.getObject("usuario_id", UUID.class), rs.getString("token_cifrado"), rs.getString("agenda_id"),
                rs.getString("erro"), rs.getBoolean("encerrando"), rs.getBoolean("mostrar_titulo"), rs.getString("sync_token"),
                instante(rs, "sincronizado_em"), instante(rs, "conectado_em"), rs.getString("falha"),
                rs.getString("falha_codigo"), rs.getBoolean("autorizando"), rs.getString("outras_token_cifrado"),
                rs.getString("outras_agendas")), parametros);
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
    void iniciar(UUID consultoriaId, UUID usuarioId, String estadoHash, Instant expiraEm, boolean outras) {
        jdbc.update("insert into google_agenda_conexao (consultoria_id, usuario_id, estado_hash, estado_expira_em, estado_outras) "
                + "values (?, ?, ?, ?, ?) on conflict (consultoria_id, usuario_id) do update set estado_hash = excluded.estado_hash, "
                + "estado_expira_em = excluded.estado_expira_em, estado_outras = excluded.estado_outras", consultoriaId, usuarioId,
                estadoHash, OffsetDateTime.ofInstant(expiraEm, ZoneOffset.UTC), outras);
    }

    /**
     * Uso único: só vale para o mesmo membro e consultoria, dentro do prazo, e sai na mesma instrução. Vazio = não vale; senão, se
     * o pedido era das outras agendas.
     */
    Optional<Boolean> consumirEstado(UUID consultoriaId, UUID usuarioId, String estadoHash) {
        return jdbc.query("update google_agenda_conexao set estado_hash = null, estado_expira_em = null "
                + "where consultoria_id = ? and usuario_id = ? and estado_hash = ? and estado_expira_em > now() "
                + "returning estado_outras", (rs, n) -> rs.getBoolean(1), consultoriaId, usuarioId, estadoHash)
                .stream().findFirst();
    }

    /** O Google devolveu a pessoa sem autorizar: o pedido acabou, sem esperar o prazo. A conexão já ligada não é tocada. */
    void abandonarEstado(UUID consultoriaId, UUID usuarioId) {
        jdbc.update("update google_agenda_conexao set estado_hash = null, estado_expira_em = null "
                + "where consultoria_id = ? and usuario_id = ? and (token_cifrado is null or estado_outras)", consultoriaId,
                usuarioId);
    }

    /**
     * Só com a ida e volta ainda na mesma conexão ({@code tokenPrincipal}) e sem a opção ter sido desligada depois do pedido
     * ({@code estado_outras}): {@code false} = não ligou.
     */
    boolean ligarOutras(UUID consultoriaId, UUID id, String tokenDasOutras, String tokenPrincipal) {
        return jdbc.update("update google_agenda_conexao set outras_token_cifrado = ?, outras_agendas = null "
                + "where consultoria_id = ? and id = ? and token_cifrado = ? and encerrar_em is null and estado_outras",
                tokenDasOutras,
                consultoriaId, id, tokenPrincipal) == 1;
    }

    void escolherOutras(UUID consultoriaId, UUID id, String hashes) {
        jdbc.update("update google_agenda_conexao set outras_agendas = ? where consultoria_id = ? and id = ? "
                + "and outras_token_cifrado is not null", hashes, consultoriaId, id);
    }

    /** Só se o token que o Google recusou ainda é o guardado: quem religou no meio da leitura não perde o novo. */
    boolean apagarOutrasRecusadas(UUID consultoriaId, UUID id, String tokenRecusado) {
        return jdbc.update("update google_agenda_conexao set outras_token_cifrado = null, outras_agendas = null "
                + "where consultoria_id = ? and id = ? and outras_token_cifrado = ?", consultoriaId, id, tokenRecusado) == 1;
    }

    /**
     * Token, escolhas e o pedido em andamento da opção saem juntos; a ida e volta continua. Com a desconexão em andamento não
     * mexe: o token ainda vai ser revogado.
     */
    void desligarOutras(UUID consultoriaId, UUID id) {
        jdbc.update("update google_agenda_conexao set outras_token_cifrado = null, outras_agendas = null, "
                + "estado_hash = case when estado_outras then null else estado_hash end, estado_outras = false "
                + "where consultoria_id = ? and id = ? and encerrar_em is null", consultoriaId, id);
    }

    /** Só liga a linha sem token: quem ainda guarda um (ligado ou encerrando) não é sobrescrito. {@code false} = não ligou. */
    boolean conectar(UUID consultoriaId, UUID id, String tokenCifrado, String agendaId) {
        return jdbc.update("update google_agenda_conexao set token_cifrado = ?, agenda_id = ?, erro = null, encerrar_em = null, "
                + "tentativas = 0, proxima_tentativa = now(), conectado_em = now(), proxima_leitura = now(), "
                + "ocupada_ate = null, falha = null, falha_codigo = null where consultoria_id = ? and id = ? "
                + "and token_cifrado is null", tokenCifrado, agendaId, consultoriaId, id) == 1;
    }

    /** Agenda nova ou perdida: os vínculos, as pendências e o token de leitura eram da antiga. */
    void esquecerAgenda(UUID consultoriaId, UUID id) {
        jdbc.update("delete from google_agenda_vinculo where consultoria_id = ? and conexao_id = ?", consultoriaId, id);
        jdbc.update("update google_agenda_conexao set sync_token = null, sincronizado_em = null where consultoria_id = ? "
                + "and id = ?", consultoriaId, id);
    }

    /** Sem Google para editar lá, o que era só de leitura passa a ser editável aqui. */
    void destravarEventos(UUID consultoriaId, UUID usuarioId) {
        jdbc.update("update evento_agenda set somente_google = false where consultoria_id = ? and dono_id = ? "
                + "and somente_google", consultoriaId, usuarioId);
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
                + "outras_agendas = null, tentativas = 0, proxima_tentativa = now() "
                + "where consultoria_id = ? and id = ?", consultoriaId, id);
        esvaziarFila(consultoriaId, id);
        porId(consultoriaId, id).ifPresent(c -> destravarEventos(consultoriaId, c.usuarioId()));
        jdbc.update("update google_agenda_vinculo set mudou_em = null where consultoria_id = ? and conexao_id = ?",
                consultoriaId, id);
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
        if (jdbc.update("update google_agenda_conexao set token_cifrado = null, outras_token_cifrado = null, "
                + "outras_agendas = null, agenda_id = case when ? then agenda_id end, erro = ? "
                + "where consultoria_id = ? and id = ? and token_cifrado is not distinct from ?",
                manterAgenda, erro, c.consultoriaId(), c.id(), c.tokenCifrado()) != 1) {
            return;
        }
        if (manterAgenda) {
            jdbc.update("update google_agenda_fila set reservado_ate = null where consultoria_id = ? and conexao_id = ?",
                    c.consultoriaId(), c.id());
        } else {
            esvaziarFila(c.consultoriaId(), c.id());
            esquecerAgenda(c.consultoriaId(), c.id());
            destravarEventos(c.consultoriaId(), c.usuarioId());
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
        return reservar(limite, segundos, null);
    }

    /** {@code conexaoId} nulo = de todas. Passa na frente da espera quando é a pessoa que pede. */
    List<Item> reservar(int limite, int segundos, UUID conexaoId) {
        return jdbc.query("update google_agenda_fila f set reservado_ate = now() + make_interval(secs => ?) "
                + "where (f.conexao_id, f.compromisso_id) in (select g.conexao_id, g.compromisso_id from google_agenda_fila g "
                + "where (g.proxima_tentativa <= now() or g.conexao_id = ?::uuid) "
                + "and (?::uuid is null or g.conexao_id = ?::uuid) and (g.reservado_ate is null or g.reservado_ate < now()) "
                + "and exists (select 1 from google_agenda_conexao c where c.consultoria_id = g.consultoria_id "
                + "and c.id = g.conexao_id and c.token_cifrado is not null and c.encerrar_em is null) "
                + "and not " + ContaLocalRepositorio.suspensaSql("g.consultoria_id")
                + " order by g.proxima_tentativa limit ? for update skip locked) "
                + "returning f.consultoria_id, f.conexao_id, f.compromisso_id, f.geracao, f.origem",
                (rs, n) -> new Item(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class),
                        rs.getLong(4), rs.getString(5)), (double) segundos, conexaoId, conexaoId, conexaoId, limite);
    }

    /** Não deu para enviar agora (outra rodada com a conexão): volta à fila sem gastar tentativa. */
    void devolver(List<Item> itens) {
        itens.forEach(i -> jdbc.update("update google_agenda_fila set reservado_ate = null where consultoria_id = ? "
                + "and conexao_id = ? and compromisso_id = ?", i.consultoriaId(), i.conexaoId(), i.compromissoId()));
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
        return jdbc.query("select x.evento_id, " + SERIE + ", " + EXCECAO + " from evento_agenda_excecao x join evento_agenda e "
                + "on e.consultoria_id = x.consultoria_id and e.id = x.evento_id "
                + "where x.consultoria_id = ? and x.id = ? and e.dono_id = ?",
                (rs, n) -> new Ocorrencia(rs.getObject("evento_id", UUID.class), serie(rs), excecao(rs)), consultoriaId,
                excecaoId, usuarioId).stream().findFirst();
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
                rs.getObject("repete_vezes", Integer.class), rs.getString("titulo"));
    }

    private static Excecao excecao(ResultSet rs) throws SQLException {
        return new Excecao(rs.getObject("data_original", LocalDate.class), rs.getBoolean("cancelada"),
                rs.getObject("data_nova", LocalDate.class), rs.getObject("dia_inteiro", Boolean.class),
                hora(rs, "x_hora"), rs.getObject("x_duracao", Integer.class), rs.getString("x_local"),
                rs.getString("x_titulo"));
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
     * erro que a tela mostra, até conectar de novo ({@code true}).
     */
    boolean falhou(Item item, int maximo) {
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
            return true;
        }
        return false;
    }

    // ---- uma rodada por vez em cada conexão ----

    boolean ocupar(Conexao c, int segundos) {
        return jdbc.update("update google_agenda_conexao set ocupada_ate = now() + make_interval(secs => ?) "
                + "where consultoria_id = ? and id = ? and (ocupada_ate is null or ocupada_ate < now())", (double) segundos,
                c.consultoriaId(), c.id()) == 1;
    }

    void liberar(Conexao c) {
        jdbc.update("update google_agenda_conexao set ocupada_ate = null where consultoria_id = ? and id = ?",
                c.consultoriaId(), c.id());
    }

    /** As ligadas (e não suspensas) cuja hora de ler chegou. */
    List<Conexao> paraLer(int limite) {
        return conexoes("select " + COLUNAS + " from google_agenda_conexao c where c.token_cifrado is not null "
                + "and c.encerrar_em is null and c.proxima_leitura <= now() and not "
                + ContaLocalRepositorio.suspensaSql("c.consultoria_id") + " order by c.proxima_leitura limit ?", limite);
    }

    void adiarLeitura(Conexao c, int segundos) {
        jdbc.update("update google_agenda_conexao set proxima_leitura = now() + make_interval(secs => ?) "
                + "where consultoria_id = ? and id = ?", (double) segundos, c.consultoriaId(), c.id());
    }

    /** Só depois de tudo aplicado: o token novo não pode passar na frente do que ainda não entrou. */
    void concluirLeitura(Conexao c, String syncToken) {
        jdbc.update("update google_agenda_conexao set sync_token = ?, sincronizado_em = now() where consultoria_id = ? "
                + "and id = ? and agenda_id = ?", syncToken, c.consultoriaId(), c.id(), c.agendaId());
    }

    /** Marca o pedido de agora, a não ser que a última leitura tenha sido há menos de {@code limite} segundos. */
    boolean pedirLeitura(Conexao c, int intervalo, int limite) {
        return jdbc.update("update google_agenda_conexao set proxima_leitura = now() where consultoria_id = ? and id = ? "
                + "and proxima_leitura <= now() + make_interval(secs => ?)", c.consultoriaId(), c.id(),
                (double) (intervalo - limite)) == 1;
    }

    /** Evento criado por uma reserva online: o que mudar nele no Google não vale aqui. */
    boolean deReserva(Conexao c, UUID eventoId) {
        return Boolean.TRUE.equals(jdbc.queryForObject("select exists (select 1 from reserva where consultoria_id = ? "
                + "and evento_id = ?)", Boolean.class, c.consultoriaId(), eventoId));
    }

    // ---- preferência, fila à mão e vínculos ----

    /** Guarda a opção e põe na fila todo evento pessoal que já está no Google, para o título entrar ou sair. */
    void preferirTitulo(Conexao c, boolean mostrar) {
        jdbc.update("update google_agenda_conexao set mostrar_titulo = ? where consultoria_id = ? and id = ?", mostrar,
                c.consultoriaId(), c.id());
        jdbc.update("insert into google_agenda_fila (consultoria_id, conexao_id, compromisso_id, origem) "
                + "select consultoria_id, conexao_id, item_id, origem from google_agenda_vinculo "
                + "where consultoria_id = ? and conexao_id = ? and origem in ('EVENTO', 'OCORRENCIA') "
                + "on conflict (conexao_id, compromisso_id) do update set geracao = google_agenda_fila.geracao + 1, "
                + "tentativas = 0, proxima_tentativa = now()", c.consultoriaId(), c.id());
    }

    void enfileirar(Conexao c, UUID itemId, String origem) {
        jdbc.update("insert into google_agenda_fila (consultoria_id, conexao_id, compromisso_id, origem) values (?, ?, ?, ?) "
                + "on conflict (conexao_id, compromisso_id) do update set geracao = google_agenda_fila.geracao + 1, "
                + "tentativas = 0, proxima_tentativa = now()", c.consultoriaId(), c.id(), itemId, origem);
    }

    boolean naFila(Conexao c, UUID itemId) {
        return Boolean.TRUE.equals(jdbc.queryForObject("select exists (select 1 from google_agenda_fila where consultoria_id = ? "
                + "and conexao_id = ? and compromisso_id = ?)", Boolean.class, c.consultoriaId(), c.id(), itemId));
    }

    void descartarDaFila(Conexao c, UUID itemId) {
        jdbc.update("delete from google_agenda_fila where consultoria_id = ? and conexao_id = ? and compromisso_id = ?",
                c.consultoriaId(), c.id(), itemId);
    }

    private List<Vinculo> vinculos(String onde, Object... parametros) {
        return jdbc.query("select " + VINCULO + " from google_agenda_vinculo where consultoria_id = ? and conexao_id = ? and "
                + onde, (rs, n) -> new Vinculo(rs.getString("evento_id"), rs.getString("origem"),
                rs.getObject("item_id", UUID.class), rs.getBoolean("nasceu_no_google"), rs.getString("serie_id"),
                rs.getString("quando") == null ? null : new RetratoDoGoogle(rs.getString("titulo_hash"),
                        rs.getString("local_hash"), rs.getString("quando"))), parametros);
    }

    Optional<Vinculo> vinculo(Conexao c, String eventoId) {
        return vinculos("evento_id = ?", c.consultoriaId(), c.id(), eventoId).stream().findFirst();
    }

    Optional<Vinculo> vinculoDoItem(Conexao c, UUID itemId) {
        return vinculos("item_id = ?", c.consultoriaId(), c.id(), itemId).stream().findFirst();
    }

    /** As cópias só de leitura de um evento do Google. */
    List<Vinculo> copias(Conexao c, String serieId) {
        return vinculos("serie_id = ? and origem = 'FORA'", c.consultoriaId(), c.id(), serieId);
    }

    List<Vinculo> vinculosComItem(Conexao c) {
        return vinculos("item_id is not null", c.consultoriaId(), c.id());
    }

    /** Séries só de leitura copiadas há mais de um mês: o futuro delas precisa ser completado. */
    List<String> seriesParaRecopiar(Conexao c) {
        return jdbc.queryForList("select evento_id from google_agenda_vinculo where consultoria_id = ? and conexao_id = ? "
                + "and origem = 'FORA_SERIE' and quando like '%|%' and expandido_em < " + HOJE + " - 30", String.class,
                c.consultoriaId(), c.id());
    }

    /** Os dias de uma série cuja alteração já é uma instância no Google: não viram data de exceção. */
    Set<LocalDate> diasQueSaoInstancia(Conexao c, UUID eventoId) {
        return new HashSet<>(jdbc.query("select x.data_original from evento_agenda_excecao x join google_agenda_vinculo v "
                + "on v.consultoria_id = x.consultoria_id and v.item_id = x.id and v.serie_id is not null "
                + "where x.consultoria_id = ? and v.conexao_id = ? and x.evento_id = ?",
                (rs, n) -> rs.getObject(1, LocalDate.class), c.consultoriaId(), c.id(), eventoId));
    }

    /** Um item tem um vínculo só: o anterior dele sai. */
    void gravarVinculo(Conexao c, Vinculo v) {
        if (v.itemId() != null) {
            jdbc.update("delete from google_agenda_vinculo where consultoria_id = ? and conexao_id = ? and item_id = ? "
                    + "and evento_id <> ?", c.consultoriaId(), c.id(), v.itemId(), v.eventoId());
        }
        RetratoDoGoogle r = v.retrato();
        jdbc.update("insert into google_agenda_vinculo (consultoria_id, conexao_id, " + VINCULO + ", expandido_em) "
                + "values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, " + HOJE + ") on conflict (conexao_id, evento_id) do update set "
                + "origem = excluded.origem, item_id = excluded.item_id, nasceu_no_google = excluded.nasceu_no_google, "
                + "serie_id = excluded.serie_id, titulo_hash = excluded.titulo_hash, local_hash = excluded.local_hash, "
                + "quando = excluded.quando, expandido_em = excluded.expandido_em", c.consultoriaId(), c.id(), v.eventoId(),
                v.origem(), v.itemId(), v.nasceuNoGoogle(), v.serieId(), r == null ? null : r.titulo(),
                r == null ? null : r.local(), r == null ? null : r.quando());
    }

    void removerVinculo(Conexao c, String eventoId) {
        jdbc.update("delete from google_agenda_vinculo where consultoria_id = ? and conexao_id = ? and evento_id = ?",
                c.consultoriaId(), c.id(), eventoId);
    }

    /** O item deste membro com este id, de qualquer origem (o que o app mandou antes de haver vínculo). */
    Optional<String> origemDoItem(Conexao c, UUID itemId) {
        return jdbc.queryForList("select origem from ("
                + "select 'COMPROMISSO' as origem from compromisso where consultoria_id = ? and id = ? and responsavel_id = ? "
                + "union all select 'EVENTO' from evento_agenda where consultoria_id = ? and id = ? and dono_id = ? "
                + "union all select 'OCORRENCIA' from evento_agenda_excecao x join evento_agenda e "
                + "on e.consultoria_id = x.consultoria_id and e.id = x.evento_id "
                + "where x.consultoria_id = ? and x.id = ? and e.dono_id = ? "
                + "union all select 'RETORNO' from inscricao_retorno where consultoria_id = ? and id = ? and responsavel_id = ?"
                + ") o", String.class, c.consultoriaId(), itemId, c.usuarioId(), c.consultoriaId(), itemId, c.usuarioId(),
                c.consultoriaId(), itemId, c.usuarioId(), c.consultoriaId(), itemId, c.usuarioId()).stream().findFirst();
    }

    // ---- mudanças do Google à espera de decisão ----

    List<Divergencia> divergencias(Conexao c) {
        return jdbc.query("select item_id, origem, mudou_apagado, mudou_data, mudou_hora, mudou_duracao, mudou_local "
                + "from google_agenda_vinculo where consultoria_id = ? and conexao_id = ? and mudou_em is not null "
                + "order by mudou_em, item_id",
                (rs, n) -> new Divergencia(rs.getObject("item_id", UUID.class), rs.getString("origem"),
                        rs.getBoolean("mudou_apagado"), rs.getObject("mudou_data", LocalDate.class),
                        rs.getObject("mudou_hora", LocalTime.class), rs.getObject("mudou_duracao", Integer.class),
                        rs.getString("mudou_local")), c.consultoriaId(), c.id());
    }

    void gravarDivergencia(Conexao c, Divergencia d) {
        jdbc.update("update google_agenda_vinculo set mudou_em = coalesce(mudou_em, now()), mudou_apagado = ?, mudou_data = ?, "
                + "mudou_hora = ?, mudou_duracao = ?, mudou_local = ? where consultoria_id = ? and conexao_id = ? "
                + "and item_id = ?", d.apagado(), d.data(), d.hora(), d.duracao(), d.local(), c.consultoriaId(), c.id(),
                d.itemId());
    }

    void removerDivergencia(Conexao c, UUID itemId) {
        jdbc.update("update google_agenda_vinculo set mudou_em = null where consultoria_id = ? and conexao_id = ? "
                + "and item_id = ?", c.consultoriaId(), c.id(), itemId);
    }

    // ---- falhas e o código curto ----

    /** Registra um erro e devolve o código dele. Só o tipo: nada da conta, do evento ou da pessoa. */
    String registrarErro(UUID consultoriaId, UUID usuarioId, String tipo) {
        StringBuilder codigo = new StringBuilder("GA-");
        for (int i = 0; i < 6; i++) {
            codigo.append(ALFABETO.charAt(SORTEIO.nextInt(ALFABETO.length())));
        }
        jdbc.update("insert into google_agenda_erro (codigo, consultoria_id, usuario_id, tipo) values (?, ?, ?, ?)",
                codigo.toString(), consultoriaId, usuarioId, tipo);
        LOG.warn("Google Agenda {} registrado como {}.", tipo, codigo);
        return codigo.toString();
    }

    /** A falha que a tela mostra. A mesma, ainda de pé, mantém o código. */
    void marcarFalha(Conexao c, FalhaDoGoogle falha) {
        // A falha de envio fica de pé até conectar de novo: um tropeço da leitura não a encobre.
        boolean igual = porId(c.consultoriaId(), c.id()).map(a -> falha.name().equals(a.falha())
                || ("FALHA_NO_ENVIO".equals(a.falha()) && falha != FalhaDoGoogle.REVOGADO
                && falha != FalhaDoGoogle.AGENDA_APAGADA)).orElse(true);
        if (igual) {
            return;
        }
        String codigo = registrarErro(c.consultoriaId(), c.usuarioId(), falha.name());
        jdbc.update("update google_agenda_conexao set falha = ?, falha_codigo = ? where consultoria_id = ? and id = ?",
                falha.name(), codigo, c.consultoriaId(), c.id());
    }

    void limparFalha(Conexao c, List<FalhaDoGoogle> quais) {
        quais.forEach(f -> jdbc.update("update google_agenda_conexao set falha = null, falha_codigo = null "
                + "where consultoria_id = ? and id = ? and falha = ?", c.consultoriaId(), c.id(), f.name()));
    }

    void apagarErrosAntigos() {
        jdbc.update("delete from google_agenda_erro where criado_em < now() - interval '180 days'");
    }

    private static Instant instante(ResultSet rs, String coluna) throws SQLException {
        OffsetDateTime v = rs.getObject(coluna, OffsetDateTime.class);
        return v == null ? null : v.toInstant();
    }
}
