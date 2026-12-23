package br.com.treinos.api.agenda;

import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Agenda, etapa 4: link da chamada, "Vou" / "Não posso" do aluno e as agendas extras de leitura (cobranças a vencer, fim de
 * contrato e aniversários), com as permissões e o isolamento. Só dados fictícios.
 */
@AutoConfigureMockMvc
class AgendaEtapaQuatroIntegrationTest extends AbstractIntegrationTest {

    private static final String LINK = "https://chamada.exemplo.invalid/sala-ficticia";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;

    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
    private ApiDeTeste api;
    private JsonNode admin;
    private UUID aluno;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        aluno = api.criarAluno(admin, "Aluno Fictício da Etapa");
    }

    private Map<String, Object> pedido(LocalDate data, String link) {
        Map<String, Object> corpo = new HashMap<>(Map.of("alunoIds", List.of(aluno),
                "responsavelId", admin.path("usuario").path("id").asString(), "data", data.toString(), "hora", "07:00",
                "duracaoMinutos", 30));
        if (link != null) corpo.put("linkChamada", link);
        return corpo;
    }

    private JsonNode editar(JsonNode c, LocalDate data, String link, int status) throws Exception {
        Map<String, Object> corpo = pedido(data, link);
        corpo.put("versao", c.path("versao").asLong());
        return api.put("/agenda/compromissos/" + c.path("id").asString(), admin, corpo, status);
    }

    /** Responde com o {@code inicio} de {@code c}, o horário que o aluno "viu". */
    private JsonNode confirmar(JsonNode login, JsonNode c, String resposta, int status) throws Exception {
        return api.post("/aluno/compromissos/" + c.path("id").asString() + "/confirmacao", login,
                Map.of("resposta", resposta, "inicio", c.path("inicio").asString()), status);
    }

    private JsonNode detalhe(JsonNode c) throws Exception {
        return api.get("/agenda/compromissos/" + c.path("id").asString(), admin, 200);
    }

    private JsonNode extras(JsonNode login, LocalDate de, LocalDate ate, String tipos, int status) throws Exception {
        return api.get("/agenda/extras?de=" + de + "&ate=" + ate + "&tipo=" + tipos, login, status);
    }

    private static List<String> resumo(JsonNode itens) {
        List<String> lista = new ArrayList<>();
        itens.forEach(i -> lista.add(i.path("tipo").asString() + " " + i.path("data").asString()));
        return lista;
    }

    /** O treinador vira um membro com só estas permissões. */
    private void comPermissoes(JsonNode login, String... codigos) {
        String usuario = login.path("usuario").path("id").asString();
        UUID consultoria = banco.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class, usuario);
        UUID perfil = UUID.randomUUID();
        banco.update("insert into perfil(id, consultoria_id, nome) values (?, ?, ?)", perfil, consultoria, "Perfil " + perfil);
        for (String codigo : codigos) {
            banco.update("insert into perfil_permissao(perfil_id, codigo) values (?, ?)", perfil, codigo);
        }
        banco.update("update usuario set perfil_id = ? where id = ?::uuid", perfil, usuario);
    }

    @Test
    void linkDaChamadaGravaMantemApagaValidaEChegaAoAluno() throws Exception {
        JsonNode c = api.post("/agenda/compromissos", admin, pedido(hoje.plusDays(2), LINK), 200);
        assertThat(c.path("linkChamada").asString()).isEqualTo(LINK);
        JsonNode mantido = editar(c, hoje.plusDays(2), null, 200);
        assertThat(mantido.path("linkChamada").asString()).isEqualTo(LINK);
        JsonNode doAluno = api.convidarEEntrar(admin, aluno);
        assertThat(api.get("/aluno/compromissos", doAluno, 200).get(0).path("linkChamada").asString()).isEqualTo(LINK);
        // Cancelado continua na lista do aluno, mas sem o link; reaberto, volta.
        JsonNode cancelado = api.post("/agenda/compromissos/" + c.path("id").asString() + "/situacao", admin,
                Map.of("cancelado", true, "versao", mantido.path("versao").asLong()), 200);
        JsonNode visto = api.get("/aluno/compromissos", doAluno, 200).get(0);
        assertThat(visto.path("situacao").asString()).isEqualTo("CANCELADO");
        assertThat(visto.path("linkChamada").isNull()).isTrue();
        mantido = api.post("/agenda/compromissos/" + c.path("id").asString() + "/situacao", admin,
                Map.of("cancelado", false, "versao", cancelado.path("versao").asLong()), 200);
        assertThat(editar(mantido, hoje.plusDays(2), "", 200).path("linkChamada").isNull()).isTrue();
        for (String ruim : List.of("http://chamada.exemplo.invalid", "chamada.exemplo.invalid", "javascript:alert(1)",
                "https://usuario@chamada.exemplo.invalid", "https:// com espaco")) {
            JsonNode erro = api.post("/agenda/compromissos", admin, pedido(hoje.plusDays(5), ruim), 400);
            assertThat(erro.toString()).contains("linkChamada").doesNotContain(ruim);
        }
    }

    @Test
    void confirmacaoSoDoProprioAlunoAntesDoInicioEZeraAoRemarcar() throws Exception {
        JsonNode doAluno = api.convidarEEntrar(admin, aluno);
        UUID outro = api.criarAluno(admin, "Outro Aluno Fictício");
        JsonNode doOutro = api.convidarEEntrar(admin, outro);
        JsonNode c = api.post("/agenda/compromissos", admin, pedido(hoje.plusDays(2), null), 200);

        confirmar(doOutro, c, "VOU", 404);
        confirmar(admin, c, "VOU", 403);
        confirmar(doAluno, c, "NAO_VOU", 204);
        confirmar(doAluno, c, "VOU", 204);
        JsonNode visto = detalhe(c);
        assertThat(visto.path("participantes").get(0).path("confirmacao").asString()).isEqualTo("VOU");
        assertThat(visto.path("participantes").get(0).path("situacao").asString()).isEqualTo("AGENDADO");
        // A resposta não sobe a versão: a edição que a equipe tinha aberta continua valendo.
        assertThat(visto.path("versao").asLong()).isEqualTo(c.path("versao").asLong());
        assertThat(api.get("/aluno/compromissos", doAluno, 200).get(0).path("confirmacao").asString()).isEqualTo("VOU");
        // Só a duração muda: o início é o mesmo que o aluno confirmou.
        Map<String, Object> maisLongo = pedido(hoje.plusDays(2), null);
        maisLongo.put("duracaoMinutos", 45);
        maisLongo.put("versao", c.path("versao").asLong());
        JsonNode mesmoInicio = api.put("/agenda/compromissos/" + c.path("id").asString(), admin, maisLongo, 200);
        assertThat(mesmoInicio.path("participantes").get(0).path("confirmacao").asString()).isEqualTo("VOU");
        JsonNode remarcado = editar(mesmoInicio, hoje.plusDays(3), null, 200);
        assertThat(remarcado.path("participantes").get(0).path("confirmacao").isNull()).isTrue();
        // A tela do aluno ainda com o horário antigo: a resposta não vale para o novo.
        assertThat(confirmar(doAluno, c, "VOU", 409).path("codigo").asString()).isEqualTo("COMPROMISSO_REMARCADO");
        assertThat(detalhe(c).path("participantes").get(0).path("confirmacao").isNull()).isTrue();
        confirmar(doAluno, remarcado, "VOU", 204);

        JsonNode passado = api.post("/agenda/compromissos", admin, pedido(hoje.minusDays(2), null), 200);
        confirmar(doAluno, passado, "VOU", 409);
        api.post("/agenda/compromissos/" + remarcado.path("id").asString() + "/situacao", admin,
                Map.of("cancelado", true, "versao", remarcado.path("versao").asLong()), 200);
        confirmar(doAluno, remarcado, "VOU", 409);
        JsonNode vizinho = api.novoTreinador();
        confirmar(api.convidarEEntrar(vizinho, api.criarAluno(vizinho, "Aluno Fictício de Fora")), c, "VOU", 404);
    }

    @Test
    void extrasTrazemCobrancaContratoEAniversarioComAPermissaoDeCadaUm() throws Exception {
        banco.update("update aluno set data_nascimento = ? where id = ?", hoje.minusYears(30).plusDays(4), aluno);
        Map<String, Object> avulsa = new LinkedHashMap<>();
        avulsa.put("pedidoId", UUID.randomUUID().toString());
        avulsa.put("alunoIds", List.of(aluno.toString()));
        avulsa.put("descricao", "Avulsa fictícia");
        avulsa.put("valorCentavos", 5_000);
        avulsa.put("primeiroVencimento", hoje.plusDays(3).toString());
        avulsa.put("parcelas", 1);
        api.post("/financeiro/cobrancas-avulsas", admin, avulsa, 201);
        String plano = api.post("/financeiro/planos", admin,
                Map.of("nome", "Plano fictício", "valorCentavos", 30_000, "periodicidade", "TRIMESTRAL"), 200)
                .path("id").asString();
        api.post("/alunos/" + aluno + "/contratacoes", admin,
                Map.of("planoComercialId", plano, "inicio", hoje.toString(), "diaVencimento", hoje.getDayOfMonth()), 200);

        LocalDate ate = hoje.plusMonths(4);
        JsonNode tudo = extras(admin, hoje, ate, "COBRANCA,CONTRATO,ANIVERSARIO", 200);
        assertThat(resumo(tudo)).contains("COBRANCA " + hoje.plusDays(3), "ANIVERSARIO " + hoje.plusDays(4),
                "CONTRATO " + hoje.plusMonths(3).minusDays(1));
        assertThat(resumo(extras(admin, hoje, ate, "ANIVERSARIO", 200))).containsExactly("ANIVERSARIO " + hoje.plusDays(4));
        assertThat(extras(api.novoTreinador(), hoje, ate, "COBRANCA,CONTRATO,ANIVERSARIO", 200).size()).isZero();
        extras(admin, hoje, hoje.plusDays(400), "ANIVERSARIO", 400);
        extras(api.convidarEEntrar(admin, aluno), hoje, ate, "COBRANCA", 403);

        comPermissoes(admin, "AGENDA_LER", "ALUNO_LER");
        assertThat(resumo(extras(admin, hoje, ate, "COBRANCA,CONTRATO,ANIVERSARIO", 200)))
                .containsExactly("ANIVERSARIO " + hoje.plusDays(4));
    }
}
