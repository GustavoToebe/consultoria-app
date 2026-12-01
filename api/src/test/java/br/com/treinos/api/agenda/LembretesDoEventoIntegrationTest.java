package br.com.treinos.api.agenda;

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

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Lembretes do evento pessoal (V123, A3): vazio ao criar sem o campo, lista própria de 0 a 5 itens de 1 a 40320 sem repetir,
 * 422 {@code EVENTO_INVALIDO} no campo certo sem repetir o valor, o evento e a ocorrência devolvem a lista, alterar sem o campo
 * mantém, o lembrete vale para a série inteira (TODAS troca, SEGUINTES leva à série nova, ESTA só repete o gravado) e o CHECK do
 * banco. Só dados fictícios; uma consultoria por teste.
 */
@AutoConfigureMockMvc
class LembretesDoEventoIntegrationTest extends AbstractIntegrationTest {

    /** Uma segunda-feira: 03/03/2031. */
    private static final LocalDate SEGUNDA = LocalDate.of(2031, 3, 3);

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;

    private ApiDeTeste api;
    private JsonNode admin;
    private String agendaId;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        agendaId = api.post("/agenda/agendas", admin, Map.of("nome", "Pessoal", "cor", "AZUL"), 200).path("id").asString();
    }

    // ---- auxiliares ----

    private Map<String, Object> corpo(String titulo, LocalDate data, Map<String, Object> repeticao, Object lembretes) {
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("agendaId", agendaId);
        corpo.put("titulo", titulo);
        corpo.put("data", data.toString());
        corpo.put("diaInteiro", false);
        corpo.put("hora", "10:00");
        corpo.put("duracaoMinutos", 60);
        corpo.put("repeticao", repeticao);
        if (lembretes != null) corpo.put("lembretesMinutos", lembretes);
        return corpo;
    }

    private static Map<String, Object> semanal() {
        return Map.of("tipo", "SEMANAL", "diasDaSemana", List.of(DayOfWeek.MONDAY.name()));
    }

    private JsonNode criar(Object lembretes, int status) throws Exception {
        return api.post("/agenda/eventos", admin, corpo("Evento fictício", SEGUNDA, null, lembretes), status);
    }

    private JsonNode criarSerie(Object lembretes) throws Exception {
        return api.post("/agenda/eventos", admin, corpo("Série fictícia", SEGUNDA, semanal(), lembretes), 200);
    }

    private JsonNode detalhe(String id) throws Exception {
        return api.get("/agenda/eventos/" + id, admin, 200);
    }

    private JsonNode alterar(String id, Map<String, Object> corpo, String escopo, LocalDate ocorrencia, int status)
            throws Exception {
        corpo.put("versao", detalhe(id).path("versao").asLong());
        return api.put("/agenda/eventos/" + id + "?escopo=" + escopo
                + (ocorrencia == null ? "" : "&ocorrencia=" + ocorrencia), admin, corpo, status);
    }

    private static List<Integer> lista(JsonNode no) {
        List<Integer> r = new ArrayList<>();
        no.path("lembretesMinutos").forEach(n -> r.add(n.asInt()));
        return r;
    }

    private static List<String> camposDoErro(JsonNode erro) {
        List<String> campos = new ArrayList<>();
        erro.path("fieldErrors").forEach(f -> campos.add(f.path("field").asString()));
        return campos;
    }

    private long eventosDoMembro() {
        Long total = banco.queryForObject("select count(*) from evento_agenda where agenda_id = ?::uuid", Long.class, agendaId);
        return total == null ? 0 : total;
    }

    // ---- criar ----

    @Test
    void semOCampoNasceVazioEAListaPropriaFicaComoVeioNoEventoENaOcorrencia() throws Exception {
        JsonNode padrao = criar(null, 200);
        assertThat(padrao.path("lembretesMinutos").isArray()).isTrue();
        assertThat(lista(padrao)).isEmpty();

        JsonNode propria = criar(List.of(1440, 10, 40320, 1, 60), 200);
        String id = propria.path("id").asString();
        assertThat(lista(propria)).containsExactly(1440, 10, 40320, 1, 60);
        assertThat(lista(propria.path("ocorrencia"))).containsExactly(1440, 10, 40320, 1, 60);
        assertThat(lista(detalhe(id))).containsExactly(1440, 10, 40320, 1, 60);
        assertThat(lista(detalhe(id).path("ocorrencia"))).containsExactly(1440, 10, 40320, 1, 60);

        JsonNode naLista = api.get("/agenda/eventos?de=" + SEGUNDA + "&ate=" + SEGUNDA, admin, 200);
        JsonNode daLista = naLista.valueStream().filter(o -> o.path("eventoId").asString().equals(id)).findFirst().orElseThrow();
        assertThat(lista(daLista)).containsExactly(1440, 10, 40320, 1, 60);

        assertThat(lista(criar(List.of(), 200))).isEmpty();
    }

    @Test
    void listaInvalidaDa422NoCampoCertoSemRepetirOValorENadaEGravado() throws Exception {
        JsonNode seis = criar(List.of(1, 2, 3, 4, 5, 6), 422);
        assertThat(seis.path("codigo").asString()).isEqualTo("EVENTO_INVALIDO");
        assertThat(seis.path("message").asString()).isEqualTo("Confira os lembretes do evento.");
        assertThat(camposDoErro(seis)).containsExactly("lembretesMinutos");

        assertThat(camposDoErro(criar(List.of(30, 0), 422))).containsExactly("lembretesMinutos[1]");

        JsonNode alto = criar(List.of(40321), 422);
        assertThat(camposDoErro(alto)).containsExactly("lembretesMinutos[0]");
        assertThat(alto.toString()).doesNotContain("40321");

        assertThat(camposDoErro(criar(List.of(15, 60, 15), 422))).containsExactly("lembretesMinutos");

        List<Integer> comNulo = new ArrayList<>(List.of(30));
        comNulo.add(null);
        assertThat(camposDoErro(criar(comNulo, 422))).containsExactly("lembretesMinutos[1]");

        JsonNode enorme = criar(Collections.nCopies(2000, 0), 422);
        assertThat(camposDoErro(enorme)).containsExactly("lembretesMinutos");
        assertThat(enorme.toString().length()).isLessThan(1000);

        // Os limites exatos passam: 5 itens, de 1 a 40320.
        assertThat(lista(criar(List.of(1, 40320, 2, 3, 4), 200))).containsExactly(1, 40320, 2, 3, 4);
        assertThat(eventosDoMembro()).isEqualTo(1);
    }

    // ---- alterar um evento avulso ----

    @Test
    void alterarSemOCampoMantemComOCampoTrocaEInvalidoNaoMuda() throws Exception {
        String id = criar(List.of(5, 120), 200).path("id").asString();

        JsonNode mantido = alterar(id, corpo("Evento renomeado", SEGUNDA, null, null), "ESTA", null, 200);
        assertThat(lista(mantido)).containsExactly(5, 120);
        assertThat(lista(mantido.path("ocorrencia"))).containsExactly(5, 120);

        assertThat(lista(alterar(id, corpo("Evento renomeado", SEGUNDA, null, List.of(45)), "ESTA", null, 200)))
                .containsExactly(45);
        assertThat(lista(alterar(id, corpo("Evento renomeado", SEGUNDA, null, List.of()), "ESTA", null, 200))).isEmpty();

        alterar(id, corpo("Evento renomeado", SEGUNDA, null, List.of(30)), "ESTA", null, 200);
        JsonNode invalido = alterar(id, corpo("Evento renomeado", SEGUNDA, null, List.of(0)), "ESTA", null, 422);
        assertThat(camposDoErro(invalido)).containsExactly("lembretesMinutos[0]");
        assertThat(lista(detalhe(id))).containsExactly(30);
    }

    // ---- série: o lembrete é do evento, não da exceção ----

    @Test
    void todasTrocaAListaDaSerieInteiraESemOCampoMantem() throws Exception {
        String id = criarSerie(List.of(15, 60)).path("id").asString();
        LocalDate dia10 = SEGUNDA.plusDays(7);
        assertThat(lista(detalhe(id).path("ocorrencia"))).containsExactly(15, 60);

        JsonNode trocada = alterar(id, corpo("Série fictícia", SEGUNDA, semanal(), List.of(10)), "TODAS", null, 200);
        assertThat(lista(trocada)).containsExactly(10);
        assertThat(lista(api.get("/agenda/eventos/" + id + "?ocorrencia=" + dia10, admin, 200).path("ocorrencia")))
                .containsExactly(10);

        JsonNode mantida = alterar(id, corpo("Série renomeada", SEGUNDA, semanal(), null), "TODAS", null, 200);
        assertThat(lista(mantida)).containsExactly(10);
    }

    @Test
    void seguintesLevaAListaPedidaParaASerieNovaEMantemAAntigaESemOCampoHerda() throws Exception {
        String id = criarSerie(List.of(15, 60)).path("id").asString();
        LocalDate dia17 = SEGUNDA.plusDays(14);
        LocalDate dia24 = SEGUNDA.plusDays(21);

        JsonNode nova = alterar(id, corpo("Série fictícia", dia17, semanal(), List.of(20)), "SEGUINTES", dia17, 200);
        String idNova = nova.path("id").asString();
        assertThat(idNova).isNotEqualTo(id);
        assertThat(lista(nova)).containsExactly(20);
        assertThat(lista(detalhe(id))).containsExactly(15, 60);

        // Sem o campo, a série que nasce da divisão herda a lista da que foi cortada.
        JsonNode herdeira = alterar(idNova, corpo("Série fictícia", dia24, semanal(), null), "SEGUINTES", dia24, 200);
        assertThat(herdeira.path("id").asString()).isNotEqualTo(idNova);
        assertThat(lista(herdeira)).containsExactly(20);
        assertThat(lista(detalhe(idNova))).containsExactly(20);
    }

    @Test
    void estaSoAceitaARepeticaoDoQueJaEstaGravadoEOutraListaDa400ComTextoFixo() throws Exception {
        String id = criarSerie(List.of(15, 60)).path("id").asString();
        LocalDate dia10 = SEGUNDA.plusDays(7);

        JsonNode recusado = alterar(id, corpo("Só esta", dia10, null, List.of(15)), "ESTA", dia10, 400);
        assertThat(recusado.path("codigo").asString()).isEqualTo("LEMBRETES_SO_NA_SERIE");
        assertThat(recusado.path("message").asString())
                .isEqualTo("Os lembretes valem para a série inteira: escolha 'Este e os seguintes' ou 'Todos'.");
        assertThat(lista(detalhe(id))).containsExactly(15, 60);
        assertThat(excecoes(id)).isZero();

        // A mesma lista (em outra ordem) e o campo ausente passam; o título só desta ocorrência vira exceção.
        alterar(id, corpo("Só esta", dia10, null, List.of(60, 15)), "ESTA", dia10, 200);
        alterar(id, corpo("Só esta de novo", dia10, null, null), "ESTA", dia10, 200);
        assertThat(lista(detalhe(id))).containsExactly(15, 60);
        assertThat(lista(api.get("/agenda/eventos/" + id + "?ocorrencia=" + dia10, admin, 200).path("ocorrencia")))
                .containsExactly(15, 60);
        assertThat(excecoes(id)).isEqualTo(1);
    }

    private long excecoes(String eventoId) {
        Long total = banco.queryForObject("select count(*) from evento_agenda_excecao where evento_id = ?::uuid", Long.class,
                eventoId);
        return total == null ? 0 : total;
    }

    // ---- isolamento e banco ----

    @Test
    void outraConsultoriaRecebe404EOLembreteNaoMuda() throws Exception {
        String id = criar(List.of(15), 200).path("id").asString();
        JsonNode outra = api.novoTreinador();
        String agendaDaOutra = api.post("/agenda/agendas", outra, Map.of("nome", "Pessoal", "cor", "AZUL"), 200)
                .path("id").asString();

        Map<String, Object> corpo = corpo("Invasor", SEGUNDA, null, List.of(99));
        corpo.put("agendaId", agendaDaOutra);
        corpo.put("versao", 0);
        api.put("/agenda/eventos/" + id, outra, corpo, 404);
        api.get("/agenda/eventos/" + id, outra, 404);
        assertThat(lista(detalhe(id))).containsExactly(15);
    }

    @Test
    void oBancoRecusaListaForaDoLimiteEAceitaOLimite() throws Exception {
        String id = criar(List.of(30), 200).path("id").asString();
        for (String invalida : List.of("{0}", "{40321}", "{1,2,3,4,5,6}", "{NULL}", "{30,NULL}")) {
            assertThatThrownBy(() -> banco.update("update evento_agenda set lembretes_minutos = ?::integer[] where id = ?::uuid",
                    invalida, id)).as(invalida).hasMessageContaining("ck_evento_agenda_lembretes");
        }
        banco.update("update evento_agenda set lembretes_minutos = '{1,40320,2,3,4}' where id = ?::uuid", id);
        banco.update("update evento_agenda set lembretes_minutos = '{}' where id = ?::uuid", id);
        assertThat(lista(detalhe(id))).isEmpty();
    }
}
