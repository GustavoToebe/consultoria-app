package br.com.treinos.api.posts;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.agente.ProvedorDoAgente;
import br.com.treinos.api.agente.ProvedorDoAgenteDeTeste;
import br.com.treinos.api.equipe.CatalogoPermissoes;
import br.com.treinos.api.security.UsuarioAutenticado;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** "Ajustar com o Over" no texto colado, com o provedor simulado. Nomes e textos fictícios. */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class AjusteDoTextoIntegrationTest extends AbstractIntegrationTest {

    private static final String COLADO = "Anote o treino\n\nassim voce sabe o que fez em 3 dias";
    private static final String AJUSTADO = "Anote o treino\n---\nAssim você sabe o que fez em 3 dias";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private AjusteDoTextoService ajuste;

    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        ProvedorDoAgenteDeTeste.limpar();
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    private static Map<String, Object> pedido(UUID chave, String texto) {
        return Map.of("chave", chave, "texto", texto, "paginas", List.of());
    }

    private void responder(String texto) {
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.texto(texto));
    }

    private long disponivel(JsonNode login) throws Exception {
        return api.get("/posts/geracao/consumo", login, 200).get("disponivel").asLong();
    }

    /** A franquia da suíte é de 5 créditos; a linha do saldo nasce no primeiro pedido. */
    private void saldo(JsonNode login) throws Exception {
        responder(AJUSTADO);
        api.post("/posts/ajuste", login, pedido(UUID.randomUUID(), COLADO), 200);
        jdbc.update("update agente_saldo set saldo_avulso = 500 where consultoria_id = "
                + "(select consultoria_id from usuario where id = ?::uuid)", login.path("usuario").path("id").asString());
        ProvedorDoAgenteDeTeste.limpar();
    }

    @Test
    void ajustaCobraUmaVezEAMesmaChaveNaoCobraDeNovo(CapturedOutput saida) throws Exception {
        saldo(admin);
        long antes = disponivel(admin);
        UUID chave = UUID.randomUUID();
        responder("  " + AJUSTADO + "  ");

        JsonNode r = api.post("/posts/ajuste", admin, pedido(chave, COLADO), 200);

        assertThat(r.get("texto").asString()).isEqualTo(AJUSTADO);
        assertThat(r.get("creditos").asLong()).isPositive();
        assertThat(disponivel(admin)).isEqualTo(antes - r.get("creditos").asLong());
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).hasSize(1);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getFirst()).contains("<texto>", "assim voce sabe");

        // A rede caiu e a pessoa repetiu.
        assertThat(api.post("/posts/ajuste", admin, pedido(chave, COLADO), 200).get("texto").asString()).isEqualTo(AJUSTADO);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).hasSize(1);
        assertThat(disponivel(admin)).isEqualTo(antes - r.get("creditos").asLong());
        api.post("/posts/ajuste", admin, pedido(chave, "Outro texto"), 409);
        assertThat(saida).doesNotContain("assim voce sabe");

        // A mesma chave em outra consultoria não devolve o texto desta.
        JsonNode outro = api.novoTreinador();
        responder("Texto do outro");
        assertThat(api.post("/posts/ajuste", outro, pedido(chave, "texto do outro"), 200).get("texto").asString())
                .isEqualTo("Texto do outro");
    }

    @Test
    void toqueDuploAoMesmoTempoChamaECobraUmaVez() throws Exception {
        saldo(admin);
        long antes = disponivel(admin);
        UUID chave = UUID.randomUUID();
        CountDownLatch entrou = new CountDownLatch(1);
        CountDownLatch solta = new CountDownLatch(1);
        ProvedorDoAgenteDeTeste.ROTEIRO.addLast(p -> {
            entrou.countDown();
            esperar(solta);
            return ProvedorDoAgenteDeTeste.texto(AJUSTADO);
        });

        CompletableFuture<JsonNode> um = emParalelo(chave);
        esperar(entrou);
        CompletableFuture<JsonNode> dois = emParalelo(chave);
        // Dá tempo de o segundo chegar com o primeiro ainda no provedor; se chegar depois, recebe o guardado.
        Thread.sleep(500);
        solta.countDown();

        assertThat(dois.get(20, TimeUnit.SECONDS)).isEqualTo(um.get(20, TimeUnit.SECONDS));
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).hasSize(1);
        assertThat(disponivel(admin)).isEqualTo(antes - um.get().get("creditos").asLong());
    }

    private CompletableFuture<JsonNode> emParalelo(UUID chave) {
        return CompletableFuture.supplyAsync(() -> {
            try {
                return api.post("/posts/ajuste", admin, pedido(chave, COLADO), 200);
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        });
    }

    private static void esperar(CountDownLatch trava) {
        try {
            assertThat(trava.await(20, TimeUnit.SECONDS)).isTrue();
        } catch (InterruptedException e) {
            throw new IllegalStateException(e);
        }
    }

    @Test
    void falhaCorteRecusaENumeroNovoNaoCobramERepetirFunciona() throws Exception {
        saldo(admin);
        long antes = disponivel(admin);
        UUID chave = UUID.randomUUID();

        ProvedorDoAgenteDeTeste.enfileirarFalha();
        api.post("/posts/ajuste", admin, pedido(chave, COLADO), 503);
        ProvedorDoAgenteDeTeste.enfileirar(new ProvedorDoAgente.Resposta(
                ProvedorDoAgenteDeTeste.texto(AJUSTADO).conteudo(), "max_tokens", ProvedorDoAgenteDeTeste.USO));
        recusado(chave, 502, "POST_IA_FALHOU");
        for (String recusa : new String[] {"RECUSAR", "**RECUSAR**", "RECUSAR: traz dose."}) {
            responder(recusa);
            recusado(chave, 422, "POST_IA_RECUSOU");
        }
        // Número, contato e remédio que não estavam no texto, ou o dobro do tamanho: a IA acrescentou.
        for (String inventado : new String[] {"Anote o treino e beba 2 litros", "Anote o treino. Chame no 11 98888-7777",
                "Anote o treino e use ozempic", "Anote o treino em www.exemplo-ficticio.com", "Anote o treino @perfil_ficticio",
                "Anote o treino #constancia", COLADO + " " + "e mais um conselho ".repeat(20), ""}) {
            responder(inventado);
            recusado(chave, 502, "POST_IA_FALHOU");
        }
        assertThat(disponivel(admin)).isEqualTo(antes);

        responder(AJUSTADO);
        api.post("/posts/ajuste", admin, pedido(chave, COLADO), 200);
        assertThat(disponivel(admin)).isLessThan(antes);
    }

    private void recusado(UUID chave, int status, String codigo) throws Exception {
        assertThat(api.post("/posts/ajuste", admin, pedido(chave, COLADO), status).get("codigo").asString()).isEqualTo(codigo);
    }

    @Test
    void milharEscritoELinhasJuntasNaoViramInformacaoNova() throws Exception {
        responder("Ande 1.000 passos em 3 dias");

        assertThat(api.post("/posts/ajuste", admin, pedido(UUID.randomUUID(), "ande 1000 passos em 3\ndias"), 200)
                .get("texto").asString()).isEqualTo("Ande 1.000 passos em 3 dias");
    }

    @Test
    void nomeDeAlunoContatoTextoDeAlunoEPedidoInvalidoNaoVaoAIa() throws Exception {
        api.post("/alunos", admin, Map.of("nome", "Zuleica Fictícia Prado"), 200);
        List<Map<String, Object>> pedidos = List.of(
                pedido(UUID.randomUUID(), "A Zuleica Prado treinou"),
                pedido(UUID.randomUUID(), "Chame no 11 98888-7777"),
                pedido(UUID.randomUUID(), "   "),
                pedido(UUID.randomUUID(), "a".repeat(AjusteDoTextoService.TEXTO + 1)),
                Map.of("texto", COLADO),
                Map.of("chave", UUID.randomUUID(), "texto", COLADO),
                Map.of("chave", UUID.randomUUID(), "texto", COLADO, "paginas", List.of(Map.of("tipo", "FEEDBACKS"))),
                Map.of("chave", UUID.randomUUID(), "texto", COLADO, "paginas",
                        List.of(Map.of("tipo", "TEXTO", "origens", List.of(UUID.randomUUID())))));

        for (Map<String, Object> pedido : pedidos) {
            assertThat(api.post("/posts/ajuste", admin, pedido, 422).get("codigo").asString()).as(pedido.toString())
                    .isEqualTo("POST_PEDIDO_INVALIDO");
        }
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).isEmpty();
    }

    @Test
    void semPermissaoSemCreditoOuComoSuporteNaoChama() throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Posts sem assistente",
                "permissoes", CatalogoPermissoes.comDependencias(Set.of("POST_ALTERAR"))), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        JsonNode sem = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        api.post("/posts/ajuste", sem, pedido(UUID.randomUUID(), COLADO), 403);

        api.put("/agente/configuracao", admin, Map.of("forca", "FORTE"), 200);
        // Dez páginas no Forte passam da franquia de 5 créditos.
        assertThat(api.post("/posts/ajuste", admin, pedido(UUID.randomUUID(), "bastidores ".repeat(400)), 409)
                .get("codigo").asString()).isEqualTo("CREDITOS_IA_INSUFICIENTES_PARA_A_FORCA");
        jdbc.update("update agente_saldo set usados_no_ciclo = 1000000 where consultoria_id = "
                + "(select consultoria_id from usuario where id = ?::uuid)", admin.path("usuario").path("id").asString());
        api.put("/agente/configuracao", admin, Map.of("forca", "EQUILIBRADO"), 200);
        assertThat(api.post("/posts/ajuste", admin, pedido(UUID.randomUUID(), COLADO), 409).get("codigo").asString())
                .isEqualTo("CREDITOS_IA_ESGOTADOS");

        UsuarioAutenticado suporte = new UsuarioAutenticado(UUID.randomUUID(), UUID.randomUUID(), "TREINADOR", null, UUID.randomUUID());
        assertThatThrownBy(() -> ajuste.ajustar(suporte, null)).isInstanceOf(AccessDeniedException.class);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).isEmpty();
    }
}
