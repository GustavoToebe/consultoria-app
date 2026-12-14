package br.com.treinos.api.biblioteca;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

/**
 * ETag das listas da biblioteca e do catálogo: 304 sem corpo com o {@code If-None-Match} da mesma consultoria e do mesmo
 * conteúdo; outra consultoria nunca casa o ETag (mesmo com a biblioteca padrão igual) e mudar a biblioteca troca o ETag.
 * Dados fictícios.
 */
@AutoConfigureMockMvc
class EtagDaBibliotecaIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;

    @Test
    void mesmoConteudoDa304OutraConsultoriaNaoCasaEMudarTrocaOEtag() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode admin = api.novoTreinador();
        JsonNode outra = api.novoTreinador();

        MvcResult primeira = pedir("/exercicios", admin, null);
        assertThat(primeira.getResponse().getStatus()).isEqualTo(200);
        String etag = primeira.getResponse().getHeader(HttpHeaders.ETAG);
        assertThat(etag).startsWith("\"").endsWith("\"");
        assertThat(primeira.getResponse().getHeader(HttpHeaders.CACHE_CONTROL)).isEqualTo("private, no-cache");

        MvcResult igual = pedir("/exercicios", admin, etag);
        assertThat(igual.getResponse().getStatus()).isEqualTo(304);
        assertThat(igual.getResponse().getContentAsByteArray()).isEmpty();

        MvcResult daOutra = pedir("/exercicios", outra, etag);
        assertThat(daOutra.getResponse().getStatus()).isEqualTo(200);
        assertThat(daOutra.getResponse().getHeader(HttpHeaders.ETAG)).isNotEqualTo(etag);

        api.criarExercicio(admin, "Exercício fictício do ETag");
        MvcResult depois = pedir("/exercicios", admin, etag);
        assertThat(depois.getResponse().getStatus()).isEqualTo(200);
        assertThat(depois.getResponse().getHeader(HttpHeaders.ETAG)).isNotEqualTo(etag);
    }

    /**
     * Prova que a consultoria entra no hash: o catálogo de duas consultorias novas sai byte a byte igual, então só ela separa
     * os ETags (sem ela, o {@code If-None-Match} de uma daria 304 na outra).
     */
    @Test
    void corpoIdenticoEmDuasConsultoriasDaEtagsDiferentes() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode uma = api.novoTreinador();
        JsonNode outra = api.novoTreinador();

        MvcResult daUma = pedir("/catalogo/alimentos", uma, null);
        MvcResult daOutra = pedir("/catalogo/alimentos", outra, null);
        assertThat(daOutra.getResponse().getContentAsByteArray()).isEqualTo(daUma.getResponse().getContentAsByteArray());
        String etag = daUma.getResponse().getHeader(HttpHeaders.ETAG);
        assertThat(daOutra.getResponse().getHeader(HttpHeaders.ETAG)).isNotBlank().isNotEqualTo(etag);

        MvcResult cruzado = pedir("/catalogo/alimentos", outra, etag);
        assertThat(cruzado.getResponse().getStatus()).isEqualTo(200);
        assertThat(cruzado.getResponse().getContentAsByteArray()).isNotEmpty();
    }

    @Test
    void alimentosECatalogoTambemRevalidam() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode admin = api.novoTreinador();
        for (String rota : new String[] {"/alimentos", "/exercicios/pagina", "/catalogo/exercicios", "/catalogo/alimentos"}) {
            String etag = pedir(rota, admin, null).getResponse().getHeader(HttpHeaders.ETAG);
            assertThat(etag).as(rota).isNotBlank();
            assertThat(pedir(rota, admin, etag).getResponse().getStatus()).as(rota).isEqualTo(304);
        }
    }

    private MvcResult pedir(String rota, JsonNode login, String etag) throws Exception {
        var pedido = get(rota).header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login));
        if (etag != null) {
            pedido = pedido.header(HttpHeaders.IF_NONE_MATCH, etag);
        }
        return mvc.perform(pedido).andReturn();
    }
}
