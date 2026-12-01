package br.com.treinos.api.alunos;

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

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * {@code GET /alunos} com {@code emAtraso}, {@code ordem=ATRASO} e {@code diasDeAtraso} (inadimplência, item 2): filtro e ordem no
 * servidor, paginação certa, só a cobrança ABERTA com vencimento anterior a hoje (Brasília) conta, 403 sem {@code FINANCEIRO_LER},
 * 400 na ordem desconhecida, {@code meus} e isolamento entre consultorias. Cada teste cria a própria consultoria. Dados fictícios.
 */
@AutoConfigureMockMvc
class ListaDeAlunosEmAtrasoIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;
    private ApiDeTeste api;
    private JsonNode admin;
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    private UUID aluno(String nome) throws Exception {
        return api.criarAluno(admin, nome);
    }

    /** Cobrança avulsa gravada direto no banco, com o vencimento a {@code diasAtras} de hoje (negativo = no futuro). */
    private void cobranca(UUID aluno, int diasAtras, String situacao) {
        UUID consultoria = banco.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, aluno);
        UUID acordo = null;
        if ("RENEGOCIADA".equals(situacao)) {
            acordo = UUID.randomUUID();
            banco.update("insert into acordo_de_cobranca (id, consultoria_id, aluno_id, pedido_id, renegociadas, parcelas, total_centavos) "
                    + "values (?, ?, ?, ?, 1, 1, 1000)", acordo, consultoria, aluno, UUID.randomUUID());
        }
        boolean comBaixa = Set.of("PAGA", "ESTORNADA", "CONTESTADA").contains(situacao);
        banco.update("insert into cobranca_aluno (id, consultoria_id, aluno_id, valor_centavos, vencimento, situacao, tipo, descricao, "
                        + "pago_em, forma, acordo_id) values (?, ?, ?, 1000, ?, ?, 'AVULSA', 'Cobrança fictícia', "
                        + (comBaixa ? "now(), 'PIX'" : "null, null") + ", ?)",
                UUID.randomUUID(), consultoria, aluno, hoje.minusDays(diasAtras), situacao, acordo);
    }

    private void vencida(UUID aluno, int diasAtras) {
        cobranca(aluno, diasAtras, "ABERTA");
    }

    private JsonNode listar(JsonNode quem, String consulta) throws Exception {
        return api.get("/alunos?situacao=TODOS&" + consulta, quem, 200);
    }

    private static List<String> nomes(JsonNode pagina) {
        List<String> nomes = new ArrayList<>();
        pagina.path("itens").forEach(i -> nomes.add(i.path("nome").asString()));
        return nomes;
    }

    /** Nome → diasDeAtraso ({@code null} quando o campo vem nulo). */
    private static Map<String, Integer> dias(JsonNode pagina) {
        Map<String, Integer> dias = new HashMap<>();
        pagina.path("itens").forEach(i -> dias.put(i.path("nome").asString(),
                i.path("diasDeAtraso").isNull() ? null : i.path("diasDeAtraso").asInt()));
        return dias;
    }

    private JsonNode membroCom(Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes), 200)
                .path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    @Test
    void soCobrancaAbertaVencidaAntesDeHojeConta() throws Exception {
        UUID ana = aluno("Ana dez dias");
        vencida(ana, 10);
        vencida(ana, 2); // o maior atraso é o da mais antiga
        UUID bruno = aluno("Bruno três dias");
        vencida(bruno, 3);
        cobranca(bruno, -5, "ABERTA"); // a vencer não conta
        aluno("Carla sem cobrança");
        cobranca(aluno("Davi vence hoje"), 0, "ABERTA");
        UUID edu = aluno("Edu quitado");
        for (String s : List.of("PAGA", "CANCELADA", "RENEGOCIADA", "ESTORNADA", "CONTESTADA")) cobranca(edu, 30, s);

        JsonNode emAtraso = listar(admin, "emAtraso=true");
        assertThat(nomes(emAtraso)).containsExactly("Ana dez dias", "Bruno três dias");
        assertThat(emAtraso.path("total").asLong()).isEqualTo(2);

        JsonNode todos = listar(admin, "emAtraso=false");
        assertThat(todos.path("total").asLong()).isEqualTo(5);
        assertThat(nomes(todos)).isEqualTo(nomes(listar(admin, "busca=")));
        Map<String, Integer> dias = dias(todos);
        assertThat(dias).containsEntry("Ana dez dias", 10).containsEntry("Bruno três dias", 3)
                .containsEntry("Carla sem cobrança", null).containsEntry("Davi vence hoje", null).containsEntry("Edu quitado", null);
    }

    @Test
    void ordemPorAtrasoComDesempatePorNomeEPaginacao() throws Exception {
        UUID zeca = aluno("Zeca cinco");
        vencida(zeca, 5);
        UUID ana = aluno("Ana cinco");
        vencida(ana, 5);
        UUID bia = aluno("Bia vinte");
        vencida(bia, 20);
        aluno("Caio em dia");

        // Sem emAtraso, quem não está atrasado vai para o fim, por nome.
        assertThat(nomes(listar(admin, "ordem=ATRASO"))).containsExactly("Bia vinte", "Ana cinco", "Zeca cinco", "Caio em dia");
        assertThat(nomes(listar(admin, "ordem=atraso&emAtraso=true"))).containsExactly("Bia vinte", "Ana cinco", "Zeca cinco");
        // Sem a ordem, a lista segue por nome.
        assertThat(nomes(listar(admin, "emAtraso=true"))).containsExactly("Ana cinco", "Bia vinte", "Zeca cinco");

        JsonNode primeira = listar(admin, "emAtraso=true&ordem=ATRASO&tamanho=2&pagina=0");
        assertThat(nomes(primeira)).containsExactly("Bia vinte", "Ana cinco");
        assertThat(primeira.path("total").asLong()).isEqualTo(3);
        JsonNode segunda = listar(admin, "emAtraso=true&ordem=ATRASO&tamanho=2&pagina=1");
        assertThat(nomes(segunda)).containsExactly("Zeca cinco");
        assertThat(segunda.path("total").asLong()).isEqualTo(3);

        // Com filtro calculado (último registro, em memória) a ordem e o total continuam os do servidor.
        JsonNode calculado = listar(admin, "registro=NUNCA&ordem=ATRASO&emAtraso=true&tamanho=2&pagina=0");
        assertThat(nomes(calculado)).containsExactly("Bia vinte", "Ana cinco");
        assertThat(calculado.path("total").asLong()).isEqualTo(3);
    }

    @Test
    void combinaComOutrosFiltrosEComMeus() throws Exception {
        JsonNode membro = membroCom(Set.of("ALUNO_LER"));
        UUID doMembro = UUID.fromString(api.post("/alunos", admin, Map.of("nome", "Aluno do membro atrasado",
                "responsavelId", membro.path("usuario").path("id").asString()), 200).path("id").asString());
        vencida(doMembro, 4);
        UUID doAdmin = aluno("Aluno do admin atrasado");
        vencida(doAdmin, 6);
        aluno("Aluno do admin em dia");

        assertThat(nomes(listar(admin, "meus=true&emAtraso=true"))).containsExactly("Aluno do admin atrasado");
        assertThat(nomes(listar(admin, "responsavel=" + membro.path("usuario").path("id").asString() + "&emAtraso=true")))
                .containsExactly("Aluno do membro atrasado");
        JsonNode busca = listar(admin, "busca=membro&emAtraso=true");
        assertThat(nomes(busca)).containsExactly("Aluno do membro atrasado");
        assertThat(busca.path("total").asLong()).isEqualTo(1);
        assertThat(nomes(listar(admin, "acesso=SEM&emAtraso=true&ordem=ATRASO")))
                .containsExactly("Aluno do admin atrasado", "Aluno do membro atrasado");
    }

    @Test
    void semFinanceiroLer403NoFiltroENaOrdemEDiasNulosNaLista() throws Exception {
        vencida(aluno("Aluno atrasado"), 7);
        JsonNode soAlunos = membroCom(Set.of("ALUNO_LER"));

        assertThat(api.get("/alunos?emAtraso=true", soAlunos, 403).path("codigo").asString()).isEqualTo("PERMISSAO_NEGADA");
        assertThat(api.get("/alunos?ordem=ATRASO", soAlunos, 403).path("codigo").asString()).isEqualTo("PERMISSAO_NEGADA");
        JsonNode lista = listar(soAlunos, "emAtraso=false");
        assertThat(nomes(lista)).containsExactly("Aluno atrasado");
        assertThat(lista.path("itens").get(0).path("diasDeAtraso").isNull()).isTrue();

        JsonNode financeiro = membroCom(Set.of("ALUNO_LER", "FINANCEIRO_LER"));
        assertThat(dias(listar(financeiro, "emAtraso=true"))).containsExactly(Map.entry("Aluno atrasado", 7));
    }

    @Test
    void ordemDesconhecidaDa400() throws Exception {
        assertThat(api.get("/alunos?ordem=NOME", admin, 400).path("codigo").asString()).isEqualTo("FILTRO_INVALIDO");
        api.get("/alunos?ordem=qualquer", admin, 400);
        api.get("/alunos?ordem=", admin, 200); // vazio = sem ordem
    }

    @Test
    void outraConsultoriaNaoAparece() throws Exception {
        vencida(aluno("Aluno desta consultoria"), 3);
        JsonNode outro = api.novoTreinador();
        UUID deFora = api.criarAluno(outro, "Aluno de fora");
        vencida(deFora, 50);

        JsonNode minha = listar(admin, "emAtraso=true&ordem=ATRASO");
        assertThat(nomes(minha)).containsExactly("Aluno desta consultoria");
        assertThat(minha.path("total").asLong()).isEqualTo(1);
        assertThat(dias(listar(outro, "emAtraso=true"))).containsExactly(Map.entry("Aluno de fora", 50));
    }
}
