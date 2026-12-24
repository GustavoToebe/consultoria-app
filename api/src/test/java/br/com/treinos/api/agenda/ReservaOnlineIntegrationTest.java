package br.com.treinos.api.agenda;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.EmailDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CyclicBarrier;
import java.util.regex.Pattern;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

/** A reserva online de ponta a ponta: horários livres sem motivo, disputa, código, gerenciar, revogação e retenção. */
@AutoConfigureMockMvc
class ReservaOnlineIntegrationTest extends AbstractIntegrationTest {

    private static final ZoneId BRASILIA = ZoneId.of("America/Sao_Paulo");
    private static final Pattern SEIS = Pattern.compile("\\b\\d{6}\\b");

    @Autowired MockMvc mvc;
    @Autowired JsonMapper json;
    @Autowired JdbcTemplate jdbc;
    @Autowired ReservaRetencao retencao;

    private ApiDeTeste api;
    private JsonNode treinador;
    private String codigo;
    private String linkId;

    @BeforeEach
    void link() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        List<Map<String, Object>> janelas = IntStream.rangeClosed(1, 7)
                .mapToObj(d -> Map.<String, Object>of("dia", d, "inicio", "08:00", "fim", "18:00")).toList();
        api.put("/agenda/reservas/disponibilidade", treinador,
                Map.of("fuso", "America/Sao_Paulo", "janelas", janelas, "excecoes", List.of()), 200);
        JsonNode link = api.post("/agenda/reservas/links", treinador, Map.of("nome", "Avaliação", "duracaoMinutos", 60,
                "intervaloMinutos", 0, "antecedenciaHoras", 1, "diasAFrente", 7, "local", "Sala 1"), 201);
        codigo = link.get("codigo").asString();
        linkId = link.get("id").asString();
    }

    private List<String> horarios() throws Exception {
        return lista(api.get("/publico/agenda/" + codigo, null, 200).get("horarios"));
    }

    private static List<String> lista(JsonNode n) {
        List<String> itens = new ArrayList<>();
        n.forEach(i -> itens.add(i.asString()));
        return itens;
    }

    private static Map<String, Object> pedido(String inicio, String email) {
        return Map.of("inicio", inicio, "nome", "Maria Teste", "whatsapp", "(45) 99999-0000", "email", email);
    }

    /** O código do último e-mail que o endereço recebeu depois de {@code antes} mensagens. */
    private static String codigoDoEmail(String email, int antes) {
        await().until(() -> EmailDeTeste.para(email).size() > antes);
        var m = SEIS.matcher(EmailDeTeste.para(email).getLast().texto());
        assertThat(m.find()).isTrue();
        return m.group();
    }

    private String reservar(String inicio, String email) throws Exception {
        int antes = EmailDeTeste.para(email).size();
        String reserva = api.post("/publico/agenda/" + codigo, null, pedido(inicio, email), 202).get("reserva").asString();
        return api.post("/publico/agenda/" + codigo + "/confirmar", null,
                Map.of("reserva", reserva, "codigo", codigoDoEmail(email, antes)), 200).get("credencial").asString();
    }

    private UUID consultoria() {
        return jdbc.queryForObject("select consultoria_id from reserva_link where id = ?::uuid", UUID.class, linkId);
    }

    private int total(String tabela) {
        return jdbc.queryForObject("select count(*) from " + tabela + " where consultoria_id = ?", Integer.class, consultoria());
    }

    @Test
    void reserva_remarca_e_cancela_registrando_o_contato_uma_vez() throws Exception {
        String email = ApiDeTeste.emailUnico("reserva");
        List<String> livres = horarios();
        String inicio = livres.getFirst();

        String credencial = reservar(inicio, email);

        assertThat(horarios()).doesNotContain(inicio);
        assertThat(total("inscricao")).isEqualTo(1);
        assertThat(jdbc.queryForObject("select titulo from evento_agenda where consultoria_id = ?", String.class, consultoria()))
                .isEqualTo("Reserva: Maria Teste");
        await().until(() -> EmailDeTeste.para(email).size() == 2);
        assertThat(EmailDeTeste.para(email).getLast().texto()).contains("/reservar/gerenciar#token=" + credencial);
        // Nada de contato na auditoria nem o token em claro no banco.
        assertThat(jdbc.queryForObject("select count(*) from reserva where token_hash = ?", Integer.class, credencial)).isZero();

        JsonNode minha = api.post("/publico/agenda/gerenciar", null, Map.of("credencial", credencial), 200);
        assertThat(minha.get("cancelada").asBoolean()).isFalse();
        assertThat(minha.get("remarcacoesRestantes").asInt()).isEqualTo(3);

        String outro = lista(minha.get("horarios")).get(3);
        JsonNode remarcada = api.post("/publico/agenda/gerenciar/remarcar", null,
                Map.of("credencial", credencial, "inicio", outro), 200);
        assertThat(remarcada.get("inicio").asString()).isEqualTo(outro);
        assertThat(remarcada.get("remarcacoesRestantes").asInt()).isEqualTo(2);
        assertThat(horarios()).contains(inicio).doesNotContain(outro);

        JsonNode cancelada = api.post("/publico/agenda/gerenciar/cancelar", null, Map.of("credencial", credencial), 200);
        assertThat(cancelada.get("cancelada").asBoolean()).isTrue();
        assertThat(total("evento_agenda")).isZero();
        assertThat(horarios()).contains(outro);
        api.post("/publico/agenda/gerenciar/remarcar", null, Map.of("credencial", credencial, "inicio", outro), 409);

        // Reservar de novo com o mesmo e-mail não duplica o interessado.
        reservar(inicio, email);
        assertThat(total("inscricao")).isEqualTo(1);
        api.post("/publico/agenda/gerenciar", null, Map.of("credencial", "inexistente"), 404);
    }

    @Test
    void duas_pessoas_no_mesmo_horario_geram_uma_reserva_e_a_outra_recebe_opcoes_novas() throws Exception {
        String inicio = horarios().getFirst();
        var largada = new CyclicBarrier(2);
        List<CompletableFuture<String>> envios = IntStream.range(0, 2).mapToObj(i -> CompletableFuture.supplyAsync(() -> {
            try {
                largada.await();
                var resposta = mvc.perform(MockMvcRequestBuilders.post("/publico/agenda/" + codigo)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(json.writeValueAsString(pedido(inicio, ApiDeTeste.emailUnico("disputa")))))
                        .andReturn().getResponse();
                return resposta.getStatus() + " " + resposta.getContentAsString();
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        })).toList();

        List<String> respostas = envios.stream().map(CompletableFuture::join).sorted().toList();

        assertThat(respostas.get(0)).startsWith("202 ");
        assertThat(respostas.get(1)).startsWith("409 ").contains("HORARIO_INDISPONIVEL");
        assertThat(total("reserva")).isEqualTo(1);
        assertThat(horarios()).isNotEmpty().doesNotContain(inicio);
    }

    @Test
    void evento_privado_recorrente_compromisso_e_excecao_somem_sem_dizer_o_motivo() throws Exception {
        List<String> antes = horarios();
        ZonedDateTime primeiro = Instant.parse(antes.getFirst()).atZone(BRASILIA);
        String agenda = api.post("/agenda/agendas", treinador, Map.of("nome", "Pessoal", "cor", "AZUL"), 200).get("id").asString();
        Map<String, Object> evento = new HashMap<>(Map.of("agendaId", agenda, "titulo", "Segredo médico",
                "data", primeiro.toLocalDate().toString(), "diaInteiro", false, "hora", primeiro.toLocalTime().toString(),
                "duracaoMinutos", 60));
        evento.put("repeticao", Map.of("tipo", "DIARIA", "vezes", 3));
        api.post("/agenda/eventos", treinador, evento, 200);
        ZonedDateTime segundo = Instant.parse(antes.get(1)).atZone(BRASILIA);
        UUID aluno = api.criarAluno(treinador, "Aluno Teste");
        api.post("/agenda/compromissos", treinador, Map.of("alunoIds", List.of(aluno),
                "responsavelId", treinador.path("usuario").path("id").asString(), "data", segundo.toLocalDate().toString(),
                "hora", segundo.toLocalTime().toString(), "duracaoMinutos", 60), 200);

        String publico = api.get("/publico/agenda/" + codigo, null, 200).toString();

        assertThat(publico).doesNotContain("Segredo").doesNotContain("Aluno Teste").doesNotContain(antes.getFirst())
                .doesNotContain(antes.get(1)).doesNotContain(primeiro.plusDays(1).toInstant().toString());

        LocalDate folga = primeiro.toLocalDate().plusDays(4);
        JsonNode config = api.get("/agenda/reservas", treinador, 200).get("disponibilidade");
        api.put("/agenda/reservas/disponibilidade", treinador, Map.of("fuso", "America/Sao_Paulo",
                "janelas", json.treeToValue(config.get("janelas"), List.class),
                "excecoes", List.of(Map.of("de", folga.toString(), "ate", folga.toString())),
                "versao", config.get("versao").asLong()), 200);
        assertThat(horarios()).noneMatch(h -> Instant.parse(h).atZone(BRASILIA).toLocalDate().equals(folga));
    }

    @Test
    void codigo_errado_demais_ou_vencido_libera_o_horario() throws Exception {
        String inicio = horarios().getFirst();
        String email = ApiDeTeste.emailUnico("codigo");
        String reserva = api.post("/publico/agenda/" + codigo, null, pedido(inicio, email), 202).get("reserva").asString();
        String certo = codigoDoEmail(email, 0);
        String errado = certo.equals("000000") ? "111111" : "000000";
        for (int i = 0; i < 5; i++) {
            api.post("/publico/agenda/" + codigo + "/confirmar", null, Map.of("reserva", reserva, "codigo", errado), 400);
        }
        api.post("/publico/agenda/" + codigo + "/confirmar", null, Map.of("reserva", reserva, "codigo", certo), 400);
        assertThat(total("reserva")).isZero();

        String outra = api.post("/publico/agenda/" + codigo, null, pedido(inicio, email), 202).get("reserva").asString();
        String novo = codigoDoEmail(email, 1);
        assertThat(horarios()).doesNotContain(inicio);
        jdbc.update("update reserva set expira_em = now() - interval '1 minute' where id = ?::uuid", outra);
        assertThat(horarios()).contains(inicio);
        api.post("/publico/agenda/" + codigo + "/confirmar", null, Map.of("reserva", outra, "codigo", novo), 400);
        assertThat(total("inscricao")).isZero();
        retencao.limpar(Instant.now());
        assertThat(total("reserva")).isZero();
    }

    @Test
    void revogado_vencido_e_de_outra_consultoria_respondem_404_e_a_retencao_tira_o_nome() throws Exception {
        String credencial = reservar(horarios().getFirst(), ApiDeTeste.emailUnico("revoga"));
        JsonNode outro = api.novoTreinador();
        api.post("/agenda/reservas/links/" + linkId + "/revogar", outro, null, 404);
        assertThat(api.get("/agenda/reservas", outro, 200).get("links")).isEmpty();

        api.post("/agenda/reservas/links/" + linkId + "/revogar", treinador, null, 200);
        api.get("/publico/agenda/" + codigo, null, 404);
        api.post("/publico/agenda/" + codigo, null, pedido(Instant.now().plusSeconds(86400).toString(),
                ApiDeTeste.emailUnico("revoga")), 404);
        JsonNode minha = api.post("/publico/agenda/gerenciar", null, Map.of("credencial", credencial), 200);
        assertThat(minha.get("podeCancelar").asBoolean()).isTrue();
        assertThat(minha.get("horarios")).isEmpty();

        jdbc.update("update evento_agenda set data_inicio = current_date - 100 where consultoria_id = ?", consultoria());
        api.post("/publico/agenda/gerenciar", null, Map.of("credencial", credencial), 404);
        jdbc.update("update reserva set inicio = now() - interval '100 days', fim = now() - interval '99 days' "
                + "where consultoria_id = ?", consultoria());
        retencao.limpar(Instant.now());
        assertThat(total("reserva")).isZero();
        assertThat(jdbc.queryForObject("select titulo from evento_agenda where consultoria_id = ?", String.class, consultoria()))
                .isEqualTo("Reserva");
    }
}
