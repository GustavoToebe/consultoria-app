package br.com.treinos.api.agenda;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Histórico do compromisso (V123, A4): criado, remarcado (com o início anterior), realizado e falta (com o aluno), cancelado e
 * reativado, um registro por compromisso afetado numa série, a ordem (mais antigo primeiro), só nomes que a equipe já vê
 * (nunca observação nem local), a permissão {@code AGENDA_LER}, 404 de outra consultoria, o compromisso anterior à migration
 * sem histórico e a anonimização do aluno. Só dados fictícios; toda consulta direta filtra pelo compromisso ou aluno do teste.
 */
@AutoConfigureMockMvc
class HistoricoDoCompromissoIntegrationTest extends AbstractIntegrationTest {

    private static final String OBSERVACAO = "Observação fictícia do histórico";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;

    private ApiDeTeste api;
    private JsonNode admin;
    private UUID aluno;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        aluno = api.criarAluno(admin, "Aluno Fictício do Histórico");
    }

    // ---- auxiliares ----

    private String responsavel() {
        return admin.path("usuario").path("id").asString();
    }

    private String nomeDoAdmin() {
        return banco.queryForObject("select nome from usuario where id = ?::uuid", String.class, responsavel());
    }

    private static LocalDate hoje() {
        return LocalDate.now(Fuso.BRASILIA);
    }

    private Map<String, Object> pedido(List<UUID> alunos, LocalDate data, String hora) {
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("alunoIds", alunos);
        corpo.put("responsavelId", responsavel());
        corpo.put("data", data.toString());
        corpo.put("hora", hora);
        corpo.put("duracaoMinutos", 30);
        corpo.put("local", "Sala fictícia 7");
        corpo.put("observacao", OBSERVACAO);
        return corpo;
    }

    private JsonNode marcar(List<UUID> alunos, LocalDate data, String hora) throws Exception {
        return api.post("/agenda/compromissos", admin, pedido(alunos, data, hora), 200);
    }

    private JsonNode marcar(LocalDate data, String hora) throws Exception {
        return marcar(List.of(aluno), data, hora);
    }

    private JsonNode historico(JsonNode compromisso) throws Exception {
        return historico(compromisso.path("id").asString());
    }

    private JsonNode historico(String id) throws Exception {
        return api.get("/agenda/compromissos/" + id + "/historico", admin, 200).path("eventos");
    }

    private static List<String> tipos(JsonNode eventos) {
        List<String> tipos = new ArrayList<>();
        eventos.forEach(e -> tipos.add(e.path("tipo").asString()));
        return tipos;
    }

    private JsonNode atual(JsonNode compromisso) throws Exception {
        return api.get("/agenda/compromissos/" + compromisso.path("id").asString(), admin, 200);
    }

    private JsonNode cancelar(JsonNode c, boolean cancelado, String escopo) throws Exception {
        return api.post("/agenda/compromissos/" + c.path("id").asString() + "/situacao?escopo=" + escopo, admin,
                Map.of("cancelado", cancelado, "versao", c.path("versao").asLong()), 200);
    }

    private JsonNode situacao(JsonNode c, UUID alunoId, String situacao) throws Exception {
        return api.post("/agenda/compromissos/" + c.path("id").asString() + "/alunos/" + alunoId + "/situacao", admin,
                Map.of("situacao", situacao, "versao", c.path("versao").asLong()), 200);
    }

    /** PUT no compromisso com a data dele, a hora pedida e a versão lida na hora. */
    private JsonNode alterar(JsonNode c, List<UUID> alunos, String hora, String escopo) throws Exception {
        JsonNode lido = atual(c);
        Map<String, Object> corpo = pedido(alunos, LocalDate.parse(lido.path("data").asString()), hora);
        corpo.put("versao", lido.path("versao").asLong());
        return api.put("/agenda/compromissos/" + c.path("id").asString() + "?escopo=" + escopo, admin, corpo, 200);
    }

    private long linhasDoAluno(UUID alunoId) {
        Long total = banco.queryForObject("select count(*) from compromisso_historico where aluno_id = ?", Long.class, alunoId);
        return total == null ? 0 : total;
    }

    /** As três ocorrências da série (o dia e os dois seguintes), em ordem de início. */
    private List<JsonNode> ocorrencias(LocalDate dia) throws Exception {
        List<JsonNode> r = new ArrayList<>();
        api.get("/agenda/compromissos?de=" + dia + "&ate=" + dia.plusDays(2), admin, 200).forEach(r::add);
        r.sort(Comparator.comparing(c -> c.path("inicio").asString()));
        assertThat(r).hasSize(3);
        return r;
    }

    // ---- fatos ----

    @Test
    void criarRemarcarCancelarEReativarGravamCadaUmEmOrdemEComQuemFez() throws Exception {
        JsonNode c = marcar(hoje().plusDays(3), "09:00");
        JsonNode criado = historico(c);
        assertThat(tipos(criado)).containsExactly("CRIADO");
        assertThat(criado.get(0).path("porNome").asString()).isEqualTo(nomeDoAdmin());
        assertThat(criado.get(0).path("em").isString()).isTrue();
        assertThat(criado.get(0).path("de").isNull()).isTrue();
        assertThat(criado.get(0).path("alunoNome").isNull()).isTrue();

        // Remarcar o início grava o anterior; mexer só no local não é fato.
        JsonNode remarcado = alterar(c, List.of(aluno), "11:00", "ESTA");
        JsonNode mudouSoOLocal = atual(remarcado);
        Map<String, Object> soLocal = pedido(List.of(aluno), LocalDate.parse(mudouSoOLocal.path("data").asString()), "11:00");
        soLocal.put("local", "Outra sala fictícia");
        soLocal.put("versao", mudouSoOLocal.path("versao").asLong());
        api.put("/agenda/compromissos/" + c.path("id").asString(), admin, soLocal, 200);
        JsonNode comRemarcacao = historico(c);
        assertThat(tipos(comRemarcacao)).containsExactly("CRIADO", "REMARCADO");
        assertThat(Instant.parse(comRemarcacao.get(1).path("de").asString())).isEqualTo(Instant.parse(c.path("inicio").asString()));

        JsonNode cancelado = cancelar(atual(c), true, "ESTA");
        // A mesma situação de novo não muda nada, nem o histórico.
        cancelar(cancelado, true, "ESTA");
        JsonNode reaberto = cancelar(atual(c), false, "ESTA");
        assertThat(reaberto.path("cancelado").asBoolean()).isFalse();

        JsonNode tudo = historico(c);
        assertThat(tipos(tudo)).containsExactly("CRIADO", "REMARCADO", "CANCELADO", "REATIVADO");
        for (int i = 1; i < tudo.size(); i++) {
            assertThat(Instant.parse(tudo.get(i).path("em").asString()))
                    .isAfterOrEqualTo(Instant.parse(tudo.get(i - 1).path("em").asString()));
        }
        // Só o REMARCADO tem "de".
        assertThat(tudo.valueStream().filter(e -> !e.path("de").isNull()).map(e -> e.path("tipo").asString()).toList())
                .containsExactly("REMARCADO");
    }

    @Test
    void realizadoEFaltaGravamOAlunoEVoltarParaAgendadoNaoGrava() throws Exception {
        UUID bruna = api.criarAluno(admin, "Bruna Fictícia do Histórico");
        JsonNode c = marcar(List.of(aluno, bruna), hoje().minusDays(2), "09:00");

        JsonNode depoisDoRealizado = situacao(c, aluno, "REALIZADO");
        JsonNode depoisDaFalta = situacao(depoisDoRealizado, bruna, "FALTOU");
        situacao(depoisDaFalta, aluno, "AGENDADO");

        JsonNode h = historico(c);
        assertThat(tipos(h)).containsExactly("CRIADO", "REALIZADO", "FALTOU");
        assertThat(h.get(1).path("alunoNome").asString()).isEqualTo("Aluno Fictício do Histórico");
        assertThat(h.get(2).path("alunoNome").asString()).isEqualTo("Bruna Fictícia do Histórico");
        assertThat(h.get(0).path("alunoNome").isNull()).isTrue();
    }

    @Test
    void cancelarOUltimoAlunoCancelaOCompromissoEDesfazerReativa() throws Exception {
        UUID bruna = api.criarAluno(admin, "Bruna Fictícia do Histórico");
        JsonNode c = marcar(List.of(aluno, bruna), hoje().plusDays(4), "09:00");

        JsonNode umCancelado = situacao(c, aluno, "CANCELADO");
        // Só um aluno saiu: o compromisso continua e não há fato de cancelamento.
        assertThat(tipos(historico(c))).containsExactly("CRIADO");

        JsonNode todosCancelados = situacao(umCancelado, bruna, "CANCELADO");
        assertThat(todosCancelados.path("cancelado").asBoolean()).isTrue();
        assertThat(tipos(historico(c))).containsExactly("CRIADO", "CANCELADO");

        situacao(todosCancelados, bruna, "AGENDADO");
        assertThat(tipos(historico(c))).containsExactly("CRIADO", "CANCELADO", "REATIVADO");
    }

    @Test
    void realizadoNumCompromissoCanceladoOReabreEOHistoricoDizOsDoisFatosEmOrdem() throws Exception {
        JsonNode c = marcar(hoje().minusDays(2), "09:00");
        JsonNode cancelado = cancelar(c, true, "ESTA");
        assertThat(cancelado.path("cancelado").asBoolean()).isTrue();
        JsonNode realizado = situacao(cancelado, aluno, "REALIZADO");
        assertThat(realizado.path("cancelado").asBoolean()).isFalse();
        JsonNode h = historico(c);
        assertThat(tipos(h)).containsExactly("CRIADO", "CANCELADO", "REATIVADO", "REALIZADO");
        assertThat(h.get(3).path("alunoNome").asString()).isEqualTo("Aluno Fictício do Histórico");
        assertThat(h.get(2).path("alunoNome").isNull()).isTrue();
    }

    @Test
    void serieGravaUmRegistroPorOcorrenciaAfetada() throws Exception {
        LocalDate dia = hoje().plusDays(3);
        Map<String, Object> criar = pedido(List.of(aluno), dia, "08:00");
        criar.put("repeticao", Map.of("tipo", "DIARIA", "vezes", 3));
        api.post("/agenda/compromissos", admin, criar, 200);
        List<JsonNode> serie = ocorrencias(dia);
        serie.forEach(o -> assertThatTipos(o).containsExactly("CRIADO"));

        // ESTA: só a primeira.
        alterar(serie.get(0), List.of(aluno), "09:00", "ESTA");
        assertThatTipos(serie.get(0)).containsExactly("CRIADO", "REMARCADO");
        assertThatTipos(serie.get(1)).containsExactly("CRIADO");

        // SEGUINTES a partir da segunda: a segunda e a terceira, cada uma com o seu início anterior.
        alterar(serie.get(1), List.of(aluno), "10:00", "SEGUINTES");
        assertThatTipos(serie.get(0)).containsExactly("CRIADO", "REMARCADO");
        assertThatTipos(serie.get(1)).containsExactly("CRIADO", "REMARCADO");
        assertThatTipos(serie.get(2)).containsExactly("CRIADO", "REMARCADO");
        assertThat(Instant.parse(historico(serie.get(2)).get(1).path("de").asString()))
                .isEqualTo(Instant.parse(serie.get(2).path("inicio").asString()));

        // Cancelar TODAS: um CANCELADO em cada uma.
        cancelar(atual(serie.get(0)), true, "TODAS");
        serie.forEach(o -> assertThatTipos(o).endsWith("CANCELADO"));
        assertThat(tipos(historico(serie.get(0)))).containsExactly("CRIADO", "REMARCADO", "CANCELADO");
    }

    private org.assertj.core.api.ListAssert<String> assertThatTipos(JsonNode c) {
        try {
            return assertThat(tipos(historico(c)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    @Test
    void inativarOAlunoCancelaOCompromissoFuturoDeleENoHistorico() throws Exception {
        JsonNode c = marcar(hoje().plusDays(5), "09:00");
        api.patch("/alunos/" + aluno + "/situacao", admin, Map.of("ativo", false), 200);
        JsonNode h = historico(c);
        assertThat(tipos(h)).containsExactly("CRIADO", "CANCELADO");
        assertThat(h.get(1).path("porNome").asString()).isEqualTo(nomeDoAdmin());
    }

    // ---- o que o histórico mostra ----

    @Test
    void soTemOsCincoCamposENuncaObservacaoNemLocal() throws Exception {
        JsonNode c = marcar(hoje().minusDays(1), "09:00");
        situacao(c, aluno, "REALIZADO");
        JsonNode resposta = api.get("/agenda/compromissos/" + c.path("id").asString() + "/historico", admin, 200);
        assertThat(resposta.propertyNames()).containsExactly("eventos");
        resposta.path("eventos").forEach(e -> assertThat(e.propertyNames())
                .containsExactlyInAnyOrder("tipo", "porNome", "em", "de", "alunoNome"));
        assertThat(resposta.toString()).doesNotContain(OBSERVACAO).doesNotContain("Sala fictícia 7");
    }

    @Test
    void membroQueSaiuFicaSemNomeECompromissoAnteriorAMigrationVemVazio() throws Exception {
        JsonNode c = marcar(hoje().plusDays(3), "09:00");
        String id = c.path("id").asString();
        banco.update("update compromisso_historico set usuario_id = null where compromisso_id = ?::uuid", id);
        JsonNode h = historico(id);
        assertThat(tipos(h)).containsExactly("CRIADO");
        assertThat(h.get(0).path("porNome").isNull()).isTrue();

        // Sem retroativo: o compromisso de antes da V123 não tem linha nenhuma.
        banco.update("delete from compromisso_historico where compromisso_id = ?::uuid", id);
        assertThat(historico(id)).isEmpty();
    }

    @Test
    void apagarOCompromissoLevaOHistoricoJuntoPeloBanco() throws Exception {
        JsonNode c = marcar(hoje().plusDays(3), "09:00");
        String id = c.path("id").asString();
        assertThat(banco.queryForObject("select count(*) from compromisso_historico where compromisso_id = ?::uuid",
                Long.class, id)).isEqualTo(1L);
        banco.update("delete from compromisso where id = ?::uuid", id);
        assertThat(banco.queryForObject("select count(*) from compromisso_historico where compromisso_id = ?::uuid",
                Long.class, id)).isZero();
    }

    // ---- permissão e isolamento ----

    @Test
    void semAgendaLerE403EOutraConsultoriaE404() throws Exception {
        JsonNode c = marcar(hoje().plusDays(3), "09:00");
        String id = c.path("id").asString();

        JsonNode outra = api.novoTreinador();
        api.get("/agenda/compromissos/" + id + "/historico", outra, 404);

        JsonNode loginDoAluno = api.convidarEEntrar(admin, aluno);
        api.get("/agenda/compromissos/" + id + "/historico", loginDoAluno, 403);

        banco.update("delete from perfil_permissao where codigo = 'AGENDA_LER' and perfil_id = "
                + "(select id from perfil where consultoria_id = (select consultoria_id from usuario where id = ?::uuid) "
                + "and nome = 'Assistente')", responsavel());
        banco.update("update usuario u set perfil_id = p.id from perfil p where u.id = ?::uuid "
                + "and p.consultoria_id = u.consultoria_id and p.nome = 'Assistente'", responsavel());
        api.get("/agenda/compromissos/" + id + "/historico", admin, 403);
    }

    // ---- privacidade ----

    @Test
    void anonimizarOAlunoApagaAsLinhasDeRealizadoEFaltaDeleEMantemAsDosOutros() throws Exception {
        UUID bruna = api.criarAluno(admin, "Bruna Fictícia do Histórico");
        JsonNode c = marcar(List.of(aluno, bruna), hoje().minusDays(2), "09:00");
        situacao(situacao(c, aluno, "REALIZADO"), bruna, "FALTOU");
        assertThat(linhasDoAluno(aluno)).isEqualTo(1);
        assertThat(linhasDoAluno(bruna)).isEqualTo(1);

        api.patch("/alunos/" + aluno + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + aluno + "/anonimizar", admin, Map.of("nomeConfirmado", "Aluno Fictício do Histórico"), 200);

        assertThat(linhasDoAluno(aluno)).isZero();
        assertThat(linhasDoAluno(bruna)).isEqualTo(1);
        JsonNode h = historico(c);
        assertThat(tipos(h)).containsExactly("CRIADO", "FALTOU");
        assertThat(h.toString()).doesNotContain("Aluno Fictício do Histórico");
    }

    @Test
    void anonimizarOUltimoNaoCanceladoDoGrupoCancelaOCompromissoEGravaOFatoSemAutor() throws Exception {
        UUID bruna = api.criarAluno(admin, "Bruna Fictícia do Histórico");
        // No passado: inativar não mexe; só a anonimização tira o aluno, e quem sobra (Bruna) já estava cancelada.
        JsonNode c = marcar(List.of(aluno, bruna), hoje().minusDays(2), "09:00");
        situacao(c, bruna, "CANCELADO");
        assertThat(tipos(historico(c))).containsExactly("CRIADO");

        api.patch("/alunos/" + aluno + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + aluno + "/anonimizar", admin, Map.of("nomeConfirmado", "Aluno Fictício do Histórico"), 200);

        assertThat(atual(c).path("cancelado").asBoolean()).isTrue();
        JsonNode h = historico(c);
        assertThat(tipos(h)).containsExactly("CRIADO", "CANCELADO");
        assertThat(h.get(1).path("porNome").isNull()).isTrue();
        assertThat(h.get(1).path("alunoNome").isNull()).isTrue();
    }
}
