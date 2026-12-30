package br.com.treinos.api.agenda;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.EmailDeTeste;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.equipe.CatalogoPermissoes;
import br.com.treinos.api.inscricoes.ContatoDaReserva;
import br.com.treinos.api.inscricoes.InscricaoService;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.MuitasRequisicoesException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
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
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.regex.Pattern;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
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
    @Autowired LimiteTentativas limite;
    @Autowired ContatoDaReserva contato;
    @Autowired InscricaoService inscricoes;
    @Autowired ConsultoriaRepository consultorias;
    @Autowired PlatformTransactionManager transacoes;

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
        // Só o contato que nasceu avisa o treinador: nem remarcar, nem cancelar, nem reservar de novo.
        assertThat(jdbc.queryForObject("select count(*) from notificacao where consultoria_id = ? and tipo = 'INSCRICAO_NOVA'",
                Integer.class, consultoria())).isEqualTo(1);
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
        assertThat(total("evento_agenda")).isZero();
    }

    // ---- Revisão de segurança ----

    /** Um pedido vindo de {@code ip}; devolve o status e o corpo. */
    private String[] de(String ip, String caminho, Object corpo) throws Exception {
        var r = mvc.perform(MockMvcRequestBuilders.post(caminho).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(corpo)).with(p -> {
                    p.setRemoteAddr(ip);
                    return p;
                })).andReturn().getResponse();
        return new String[]{String.valueOf(r.getStatus()), r.getContentAsString()};
    }

    private String reter(String inicio, String email, String anterior) throws Exception {
        Map<String, Object> corpo = new HashMap<>(pedido(inicio, email));
        corpo.put("anterior", anterior);
        return api.post("/publico/agenda/" + codigo, null, corpo, 202).get("reserva").asString();
    }

    private JsonNode gerenciar(String acao, String credencial, int esperado) throws Exception {
        return api.post("/publico/agenda/gerenciar" + acao, null, Map.of("credencial", credencial), esperado);
    }

    private <T> T com(Object bean, String campo, Object valor, java.util.concurrent.Callable<T> acao) throws Exception {
        Object antes = ReflectionTestUtils.getField(bean, campo);
        ReflectionTestUtils.setField(bean, campo, valor);
        try {
            return acao.call();
        } finally {
            ReflectionTestUtils.setField(bean, campo, antes);
        }
    }

    @Test
    void o_codigo_por_email_tem_teto_de_24_horas_e_o_pedido_so_troca_a_propria_retencao() throws Exception {
        List<String> livres = horarios();
        String email = ApiDeTeste.emailUnico("teto");
        String primeira = reter(livres.get(0), email, null);
        // Sem o id, o pedido não apaga a retenção que está lá, nem do mesmo e-mail: o horário segue ocupado e nada conta.
        api.post("/publico/agenda/" + codigo, null, pedido(livres.get(0), email), 409);
        assertThat(total("reserva")).isEqualTo(1);
        String segunda = reter(livres.get(0), email, primeira);
        String terceira = reter(livres.get(1), email, segunda);
        Map<String, Object> quarta = new HashMap<>(pedido(livres.get(2), email));
        quarta.put("anterior", terceira);
        api.post("/publico/agenda/" + codigo, null, quarta, 429);
        assertThat(total("reserva")).isEqualTo(1);

        Map<String, Object> outro = pedido(livres.get(3), ApiDeTeste.emailUnico("teto"));
        com(limite, "reservaConsultoriaDia", 3, () -> api.post("/publico/agenda/" + codigo, null, outro, 429));
        com(limite, "reservaDiaTotal", 0, () -> api.post("/publico/agenda/" + codigo, null, outro, 429));
        api.post("/publico/agenda/" + codigo, null, outro, 202);
    }

    @Test
    void uma_pessoa_sozinha_nao_fecha_a_agenda() throws Exception {
        List<String> livres = horarios();
        String caminho = "/publico/agenda/" + codigo;
        for (int i = 0; i < 2; i++) {
            assertThat(de("10.1.0.1", caminho, pedido(livres.get(i), ApiDeTeste.emailUnico("ip")))[0]).isEqualTo("202");
        }
        assertThat(de("10.1.0.1", caminho, pedido(livres.get(2), ApiDeTeste.emailUnico("ip")))[0]).isEqualTo("429");
        assertThat(de("10.1.0.2", caminho, pedido(livres.get(2), ApiDeTeste.emailUnico("ip")))[0]).isEqualTo("202");

        com(limite, "reservaConfirmadasDia", 1, () -> {
            for (int i = 0; i < 2; i++) {
                String email = ApiDeTeste.emailUnico("confirma");
                String[] retida = de("10.1.0.3", caminho, pedido(livres.get(3 + i), email));
                String status = de("10.1.0.3", caminho + "/confirmar", Map.of("reserva",
                        json.readTree(retida[1]).get("reserva").asString(), "codigo", codigoDoEmail(email, 0)))[0];
                assertThat(status).isEqualTo(i == 0 ? "200" : "429");
            }
            return null;
        });
        assertThat(total("evento_agenda")).isEqualTo(1);
    }

    @Test
    void o_crm_grava_a_ciencia_so_junta_por_whatsapp_quem_nao_tem_email_e_tem_teto_proprio() throws Exception {
        List<String> livres = horarios();
        String ciencia = api.get("/publico/agenda/" + codigo, null, 200).get("ciencia").asString();
        assertThat(ciencia).contains("Seu nome, WhatsApp e e-mail");

        reservar(livres.get(0), ApiDeTeste.emailUnico("crm"));
        assertThat(jdbc.queryForList("select ciencia_texto from reserva where consultoria_id = ?", String.class, consultoria()))
                .containsOnly(ciencia);
        assertThat(jdbc.queryForList("select ciencia_texto from inscricao where consultoria_id = ?", String.class, consultoria()))
                .containsOnly(ciencia);
        // Mesmo WhatsApp e outro e-mail: a inscrição de quem tem e-mail não é tocada.
        reservar(livres.get(1), ApiDeTeste.emailUnico("crm"));
        assertThat(total("inscricao")).isEqualTo(2);

        jdbc.update("update inscricao set email = null where consultoria_id = ?", consultoria());
        String terceiro = ApiDeTeste.emailUnico("crm");
        reservar(livres.get(2), terceiro);
        assertThat(total("inscricao")).isEqualTo(2);
        assertThat(jdbc.queryForObject("select count(*) from inscricao where consultoria_id = ? and email = ?", Integer.class,
                consultoria(), terceiro)).isEqualTo(1);

        // As duas da reserva não gastam o teto diário do link público (aqui reduzido a 1), que segue valendo para ele.
        UUID dono = UUID.fromString(treinador.path("usuario").path("id").asString());
        UUID consultoria = consultoria();
        com(org.springframework.test.util.AopTestUtils.getUltimateTargetObject(inscricoes), "limiteDiario", 1, () -> {
            Runnable interesse = () -> TenantContext.executarComo(consultoria, () -> {
                inscricoes.registrarInteresse("Pessoa Fictícia", "(45) 98888-" + (1000 + (int) (Math.random() * 8999)),
                        "Autorizo o contato.", dono, "Profissional");
                return null;
            });
            interesse.run();
            assertThatThrownBy(interesse::run).isInstanceOf(MuitasRequisicoesException.class);
            return null;
        });

        // Teto próprio: com ele cheio, contato novo não entra; quem já está no CRM segue reservando.
        jdbc.update("update inscricao set email = 'outro@exemplo.test' where consultoria_id = ? and email is null", consultoria());
        String novo = ApiDeTeste.emailUnico("crm");
        String retida = reter(livres.get(3), novo, null);
        com(contato, "novasPorDia", 0, () -> api.post("/publico/agenda/" + codigo + "/confirmar", null,
                Map.of("reserva", retida, "codigo", codigoDoEmail(novo, 0)), 429));
    }

    @Test
    void anonimizar_o_aluno_apaga_as_reservas_tira_o_nome_e_a_exportacao_as_leva() throws Exception {
        String email = ApiDeTeste.emailUnico("aluno");
        String inicio = horarios().getFirst();
        reservar(inicio, email);
        // Uma cópia do evento, como a que sobra quando o treinador divide uma série.
        jdbc.update("insert into evento_agenda (id, consultoria_id, dono_id, agenda_id, titulo, data_inicio) "
                + "select gen_random_uuid(), consultoria_id, dono_id, agenda_id, titulo, data_inicio + 30 from evento_agenda "
                + "where consultoria_id = ?", consultoria());
        UUID aluno = api.criarAluno(treinador, "Maria Teste");
        jdbc.update("update aluno set email = ? where id = ?", email, aluno);

        JsonNode exportada = api.get("/alunos/" + aluno + "/exportacao", treinador, 200).get("reservas").get("itens");
        assertThat(exportada).hasSize(1);
        assertThat(exportada.get(0).get("email").asString()).isEqualTo(email);
        assertThat(exportada.get(0).get("cienciaTexto").asString()).contains("WhatsApp");

        api.patch("/alunos/" + aluno + "/situacao", treinador, Map.of("ativo", false), 200);
        api.post("/alunos/" + aluno + "/anonimizar", treinador, Map.of("nomeConfirmado", "Maria Teste"), 200);

        assertThat(total("reserva")).isZero();
        assertThat(jdbc.queryForList("select titulo from evento_agenda where consultoria_id = ?", String.class, consultoria()))
                .containsExactly("Reserva", "Reserva");
    }

    @Test
    void evento_que_virou_serie_nao_e_mexido_pelo_visitante_e_a_retencao_segue_o_horario_atual() throws Exception {
        String credencial = reservar(horarios().getFirst(), ApiDeTeste.emailUnico("serie"));
        String evento = jdbc.queryForObject("select evento_id::text from reserva where consultoria_id = ?", String.class, consultoria());
        JsonNode atual = api.get("/agenda/eventos/" + evento, treinador, 200);
        api.put("/agenda/eventos/" + evento, treinador, Map.of("agendaId", atual.get("agendaId").asString(),
                "titulo", atual.get("titulo").asString(), "data", atual.get("data").asString(), "diaInteiro", false,
                "hora", atual.get("hora").asString(), "duracaoMinutos", 60, "versao", atual.get("versao").asLong(),
                "repeticao", Map.of("tipo", "SEMANAL", "diasDaSemana", List.of(
                        LocalDate.parse(atual.get("data").asString()).getDayOfWeek().name()))), 200);

        JsonNode minha = gerenciar("", credencial, 200);
        assertThat(minha.get("podeCancelar").asBoolean()).isFalse();
        assertThat(minha.get("remarcacoesRestantes").asInt()).isZero();
        gerenciar("/cancelar", credencial, 409);
        api.post("/publico/agenda/gerenciar/remarcar", null,
                Map.of("credencial", credencial, "inicio", horarios().getFirst()), 409);

        // Atendimento original há 100 dias, mas o evento hoje está no futuro: fica.
        jdbc.update("update reserva set inicio = now() - interval '100 days', fim = now() - interval '99 days' "
                + "where consultoria_id = ?", consultoria());
        retencao.limpar(Instant.now());
        assertThat(total("reserva")).isEqualTo(1);
        // Série antiga: os dados da pessoa saem; a série é do treinador e fica, sem o nome.
        jdbc.update("update evento_agenda set data_inicio = current_date - 100 where consultoria_id = ?", consultoria());
        retencao.limpar(Instant.now());
        assertThat(total("reserva")).isZero();
        assertThat(jdbc.queryForList("select titulo from evento_agenda where consultoria_id = ?", String.class, consultoria()))
                .containsExactly("Reserva");
    }

    @Test
    void sem_a_permissao_de_agenda_o_link_do_membro_some() throws Exception {
        String perfil = api.post("/perfis", treinador, Map.of("nome", "Agenda " + UUID.randomUUID(),
                "permissoes", CatalogoPermissoes.comDependencias(Set.of("AGENDA_ALTERAR"))), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", treinador, Map.of("nome", "Membro Fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        JsonNode membro = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        String dele = api.post("/agenda/reservas/links", membro, Map.of("nome", "Retorno", "duracaoMinutos", 30,
                "intervaloMinutos", 0, "antecedenciaHoras", 1, "diasAFrente", 7), 201).get("codigo").asString();
        api.get("/publico/agenda/" + dele, null, 200);

        String soLeitura = api.post("/perfis", treinador, Map.of("nome", "Leitura " + UUID.randomUUID(),
                "permissoes", CatalogoPermissoes.comDependencias(Set.of("AGENDA_LER"))), 200).get("id").asString();
        api.put("/usuarios/" + membro.path("usuario").path("id").asString(), treinador,
                Map.of("nome", "Membro Fictício", "perfilId", soLeitura, "ativo", true), 200);
        api.get("/publico/agenda/" + dele, null, 404);
    }

    @Test
    void criar_e_alterar_evento_pessoal_esperam_a_trava_da_consultoria() throws Exception {
        String agenda = api.post("/agenda/agendas", treinador, Map.of("nome", "Pessoal", "cor", "AZUL"), 200).get("id").asString();
        Map<String, Object> evento = new HashMap<>(Map.of("agendaId", agenda, "titulo", "Reunião",
                "data", LocalDate.now(BRASILIA).plusDays(2).toString(), "diaInteiro", false, "hora", "10:00",
                "duracaoMinutos", 60));
        JsonNode criado = comAConsultoriaTravada(() -> api.post("/agenda/eventos", treinador, evento, 200));
        evento.put("versao", criado.get("versao").asLong());
        comAConsultoriaTravada(() -> api.put("/agenda/eventos/" + criado.get("id").asString(), treinador, evento, 200));
    }

    private JsonNode comAConsultoriaTravada(java.util.concurrent.Callable<JsonNode> escrita) throws Exception {
        UUID id = consultoria();
        var travada = new CountDownLatch(1);
        var soltar = new CountDownLatch(1);
        var dona = CompletableFuture.runAsync(() -> new TransactionTemplate(transacoes).executeWithoutResult(s -> {
            consultorias.travar(id);
            travada.countDown();
            try {
                soltar.await();
            } catch (InterruptedException e) {
                throw new IllegalStateException(e);
            }
        }));
        assertThat(travada.await(10, TimeUnit.SECONDS)).isTrue();
        var feita = CompletableFuture.supplyAsync(() -> {
            try {
                return escrita.call();
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        });
        try {
            assertThatThrownBy(() -> feita.get(1, TimeUnit.SECONDS)).isInstanceOf(TimeoutException.class);
        } finally {
            soltar.countDown();
        }
        dona.get(10, TimeUnit.SECONDS);
        return feita.get(30, TimeUnit.SECONDS);
    }

    @Test
    void disponibilidade_so_existe_para_usuario_da_consultoria() {
        assertThatThrownBy(() -> jdbc.update("insert into reserva_disponibilidade (id, consultoria_id, membro_id, fuso, janelas, "
                + "excecoes) values (gen_random_uuid(), ?, gen_random_uuid(), 'America/Sao_Paulo', '[]', '[]')", consultoria()))
                .isInstanceOf(DataIntegrityViolationException.class).hasMessageContaining("fk_reserva_disponibilidade_membro");
    }
}
