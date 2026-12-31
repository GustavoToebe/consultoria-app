package br.com.treinos.api.inscricoes;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/** Atalhos dos testes do CRM de interessados (para fazer agora, contatos, destaques e primeiros passos). Dados fictícios. */
@AutoConfigureMockMvc
abstract class CrmDoDiaTesteBase extends AbstractIntegrationTest {

    @Autowired protected MockMvc mvc;
    @Autowired protected JsonMapper json;
    @Autowired protected JdbcTemplate banco;

    protected ApiDeTeste api;
    protected JsonNode admin;
    protected String codigo;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        codigo = abrirLink();
    }

    protected final String abrirLink() throws Exception {
        JsonNode atual = api.get("/inscricoes/configuracao", admin, 200);
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("aberta", true);
        corpo.put("responsavelId", null);
        corpo.put("texto", null);
        corpo.put("versao", atual.path("versao").isNull() ? null : atual.path("versao").asLong());
        return api.put("/inscricoes/configuracao", admin, corpo, 200).path("codigo").asString();
    }

    protected static Map<String, Object> mapa(Object... pares) {
        Map<String, Object> m = new HashMap<>();
        for (int i = 0; i < pares.length; i += 2) m.put((String) pares[i], pares[i + 1]);
        return m;
    }

    protected static String usuarioId(JsonNode login) {
        return login.path("usuario").path("id").asString();
    }

    protected final JsonNode membro(String... permissoes) throws Exception {
        return membroComPerfil(false, permissoes);
    }

    protected final JsonNode membroComPerfil(boolean soAlunosProprios, String... permissoes) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + System.nanoTime(),
                "permissoes", Set.of(permissoes), "soAlunosProprios", soAlunosProprios), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    /** Inscreve pelo link e devolve o id (o nome é único em cada teste). */
    protected final String inscrever(String nome) throws Exception {
        return inscrever(mapa("nome", nome, "whatsapp", "119" + (10_000_000 + Math.floorMod(nome.hashCode(), 89_999_999))));
    }

    protected final String inscrever(Map<String, Object> corpo) throws Exception {
        api.post("/publico/inscricoes/" + codigo, null, corpo, 202);
        JsonNode achadas = api.get("/inscricoes?situacao=TODAS&busca=" + corpo.get("nome"), admin, 200).path("itens");
        assertThat(achadas).hasSize(1);
        return achadas.get(0).path("id").asString();
    }

    protected final JsonNode detalhe(String id) throws Exception {
        return api.get("/inscricoes/" + id, admin, 200);
    }

    protected final long versao(String id) throws Exception {
        return detalhe(id).path("versao").asLong();
    }

    protected final void andamento(String id, String pagamento, JsonNode responsavel) throws Exception {
        api.put("/inscricoes/" + id, admin, mapa("situacao", "NOVA", "pagamento", pagamento,
                "responsavelId", responsavel == null ? null : usuarioId(responsavel), "versao", versao(id)), 200);
    }

    protected final void retorno(String id, int dias, JsonNode responsavel) throws Exception {
        api.post("/inscricoes/" + id + "/retornos", admin, mapa("descricao", "Retorno fictício",
                "data", LocalDate.now(Fuso.BRASILIA).plusDays(Math.max(0, dias)).toString(),
                "responsavelId", responsavel == null ? null : usuarioId(responsavel)), 200);
        if (dias < 0) {
            banco.update("update inscricao_retorno set data = ? where inscricao_id = ?::uuid",
                    java.sql.Date.valueOf(LocalDate.now(Fuso.BRASILIA).plusDays(dias)), id);
        }
    }

    protected final void envelhecer(String id, Duration idade) {
        Timestamp antes = Timestamp.from(Instant.now().minus(idade));
        banco.update("update inscricao set criada_em = ?, atualizada_em = ?, ultima_atividade_em = ? where id = ?::uuid",
                antes, antes, antes, id);
    }

    protected final void encerrar(String id, String situacao) throws Exception {
        api.post("/inscricoes/" + id + "/encerrar", admin,
                mapa("situacao", situacao, "motivo", "PRECO", "versao", versao(id)), 200);
    }

    protected static List<String> textos(JsonNode lista, String campo) {
        List<String> textos = new ArrayList<>();
        lista.forEach(i -> textos.add(i.path(campo).asString()));
        return textos;
    }
}
