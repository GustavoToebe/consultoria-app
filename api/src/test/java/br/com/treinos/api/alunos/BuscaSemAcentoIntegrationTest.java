package br.com.treinos.api.alunos;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * A busca por nome ignora caixa e acento (A1 e A2 de {@code docs/planos/ajustes-e-acabamento-21-12.md}) na lista de alunos,
 * nas cobranças (nome do aluno) e nos lançamentos (descrição), sempre dentro da consultoria da sessão. Dados fictícios.
 */
@AutoConfigureMockMvc
class BuscaSemAcentoIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;

    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
    private ApiDeTeste api;
    private JsonNode a;
    private JsonNode b;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        a = api.novoTreinador();
        b = api.novoTreinador();
    }

    /** Aluno com uma cobrança de parcela única; devolve o id do aluno. */
    private String alunoComCobranca(JsonNode quem, String nome) throws Exception {
        String aluno = api.post("/alunos", quem, Map.of("nome", nome), 200).get("id").asString();
        Map<String, Object> plano = new LinkedHashMap<>();
        plano.put("nome", "Plano " + UUID.randomUUID());
        plano.put("valorCentavos", 10_000);
        plano.put("periodicidade", "PARCELA_UNICA");
        String planoId = api.post("/financeiro/planos", quem, plano, 200).get("id").asString();
        Map<String, Object> contratacao = new LinkedHashMap<>();
        contratacao.put("planoComercialId", planoId);
        contratacao.put("inicio", hoje.toString());
        contratacao.put("diaVencimento", hoje.getDayOfMonth());
        api.post("/alunos/" + aluno + "/contratacoes", quem, contratacao, 200);
        return aluno;
    }

    private void lancamento(JsonNode quem, String descricao) throws Exception {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("data", hoje.toString());
        corpo.put("descricao", descricao);
        corpo.put("valorCentavos", 5_000);
        corpo.put("tipo", "SAIDA");
        corpo.put("categoria", null);
        corpo.put("versao", null);
        corpo.put("pedidoId", UUID.randomUUID());
        api.post("/financeiro/lancamentos", quem, corpo, 200);
    }

    private List<String> campo(JsonNode quem, String caminho, String campo) throws Exception {
        List<String> valores = new ArrayList<>();
        api.get(caminho, quem, 200).path("itens").forEach(i -> valores.add(i.path(campo).asString()));
        return valores;
    }

    @Test
    void alunosCobrancasELancamentosIgnoramCaixaEAcento() throws Exception {
        String joao = alunoComCobranca(a, "João Rodrigues");
        alunoComCobranca(a, "Maria Conceição");
        // Outra consultoria com nomes iguais: nunca aparece para a A.
        String joaoDeB = alunoComCobranca(b, "João Rodrigues");
        lancamento(a, "Pagamento da água");
        lancamento(a, "Aluguel da sala");
        lancamento(b, "Pagamento da água");

        for (String termo : List.of("Joao", "joão", "JOAO", "joao rod", "JOÃO")) {
            assertThat(campo(a, "/alunos?situacao=TODOS&busca=" + termo, "nome")).as("alunos " + termo).containsExactly("João Rodrigues");
            assertThat(campo(a, "/financeiro/cobrancas?busca=" + termo, "alunoNome")).as("cobranças " + termo)
                    .containsExactly("João Rodrigues");
        }
        // O termo com acento acha o nome sem ele e a letra com cedilha vira "c".
        assertThat(campo(a, "/alunos?situacao=TODOS&busca=conceicao", "nome")).containsExactly("Maria Conceição");
        assertThat(campo(a, "/alunos?situacao=TODOS&busca=CONCEIÇÃO", "nome")).containsExactly("Maria Conceição");
        assertThat(campo(a, "/alunos?situacao=TODOS&busca=zzz", "nome")).isEmpty();
        // Curingas continuam escapados.
        assertThat(campo(a, "/alunos?situacao=TODOS&busca=100%", "nome")).isEmpty();
        assertThat(campo(a, "/alunos?situacao=TODOS", "nome")).hasSize(2);

        for (String termo : List.of("agua", "ÁGUA", "Pagamento da Agua")) {
            assertThat(campo(a, "/financeiro/lancamentos?busca=" + termo, "descricao")).as("lançamentos " + termo)
                    .containsExactly("Pagamento da água");
        }
        assertThat(campo(a, "/financeiro/lancamentos?busca=100%", "descricao")).isEmpty();

        // A consultoria B só enxerga o que é dela, e o aluno da A é 404 para ela.
        assertThat(campo(b, "/alunos?situacao=TODOS&busca=joao", "nome")).containsExactly("João Rodrigues");
        assertThat(campo(b, "/financeiro/cobrancas?busca=joao", "alunoNome")).containsExactly("João Rodrigues");
        assertThat(campo(b, "/financeiro/lancamentos?busca=agua", "descricao")).containsExactly("Pagamento da água");
        assertThat(campo(b, "/alunos?situacao=TODOS&busca=maria", "nome")).isEmpty();
        api.get("/alunos/" + joao, b, 404);
        api.get("/financeiro/cobrancas?alunoId=" + joao, b, 404);
        api.get("/alunos/" + joaoDeB, a, 404);
    }
}
