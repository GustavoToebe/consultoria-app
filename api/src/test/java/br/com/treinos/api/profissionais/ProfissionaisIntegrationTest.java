package br.com.treinos.api.profissionais;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.equipe.CatalogoPermissoes;
import br.com.treinos.api.integracao.SuporteRepositorio;
import br.com.treinos.api.security.OpaqueTokenGenerator;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Perfil profissional (E6A): publicação voluntária, busca pública entre consultorias, retirada imediata, selo só com conferência
 * do suporte e o "Quero conversar" no CRM. A busca é global e o banco é da suíte: cada afirmação filtra por uma cidade única.
 * Só dados fictícios.
 */
@AutoConfigureMockMvc
class ProfissionaisIntegrationTest extends AbstractIntegrationTest {

    private static final String MEU = "/perfil-profissional";
    private static final String PUBLICACAO = "/perfil-profissional/publicacao";
    private static final String BUSCA = "/publico/profissionais";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private SuporteRepositorio suportes;

    private ApiDeTeste api;
    private final String id = UUID.randomUUID().toString().substring(0, 8);
    private final String cidade = "São Fictício " + id;

    @BeforeEach
    void preparar() {
        api = new ApiDeTeste(mvc, json);
    }

    private record Conta(JsonNode admin, UUID consultoria) { }

    private Conta conta() throws Exception {
        JsonNode admin = api.novoTreinador();
        UUID aluno = api.criarAluno(admin, "Aluno Fictício " + id);
        UUID consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, aluno);
        // O cadastro de teste põe o e-mail no nome da consultoria, que é público; com ele a conferência de vazamento não valeria.
        jdbc.update("update consultoria set nome = ? where id = ?", "Consultoria Fictícia " + id, consultoria);
        return new Conta(admin, consultoria);
    }

    private Map<String, Object> corpo(String nome) {
        Map<String, Object> c = new LinkedHashMap<>();
        c.put("nomePublico", nome);
        c.put("apresentacao", "Acompanho corrida e musculação.");
        c.put("formacao", "Educação Física, instituição fictícia");
        c.put("especialidades", "Musculação, Corrida");
        c.put("atendeOnline", false);
        c.put("atendePresencial", true);
        c.put("cidade", cidade);
        c.put("uf", "PR");
        c.put("precoMensalCentavos", 20_000L);
        c.put("mostrarPlanos", true);
        c.put("avaliacaoInicial", "Conversa de 30 minutos");
        c.put("whatsapp", "(45) 98888-7777");
        c.put("registroProfissional", "CREF 000000-G/PR");
        return c;
    }

    /** Salva e publica; devolve o perfil da equipe. */
    private JsonNode publicado(Conta c, String nome) throws Exception {
        api.put(MEU, c.admin(), corpo(nome), 200);
        return api.put(PUBLICACAO, c.admin(), Map.of("publicado", true), 200);
    }

    private JsonNode buscar(String filtros) throws Exception {
        String texto = mvc.perform(get(BUSCA + "?cidade=sao ficticio " + id + filtros)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        return json.readTree(texto);
    }

    private JsonNode suporte(Conta c) throws Exception {
        String codigo = "codigo-ficticio-" + UUID.randomUUID();
        suportes.criar(UUID.randomUUID(), c.consultoria(), OpaqueTokenGenerator.hash(codigo), "op-ficticio", "Operadora Fictícia",
                "operadora@exemplo.test", "Conferir registro", Instant.now().plusSeconds(60));
        return api.post("/auth/suporte/trocar", null, Map.of("codigo", codigo), 200);
    }

    private JsonNode interesse(String codigo, String nome, String whatsapp, Boolean ciencia, int esperado) throws Exception {
        Map<String, Object> c = new LinkedHashMap<>();
        c.put("nome", nome);
        c.put("whatsapp", whatsapp);
        c.put("ciencia", ciencia);
        return api.post(BUSCA + "/" + codigo + "/interesse", null, c, esperado);
    }

    private int inscricoes(UUID consultoria) {
        return jdbc.queryForObject("select count(*) from inscricao where consultoria_id = ?", Integer.class, consultoria);
    }

    @Test
    void publicarEhEscolhaERetirarValeNaHora() throws Exception {
        Conta c = conta();
        JsonNode vazio = api.get(MEU, c.admin(), 200);
        assertThat(vazio.get("id").isNull()).isTrue();
        assertThat(vazio.get("publicado").asBoolean()).isFalse();
        api.put(PUBLICACAO, c.admin(), Map.of("publicado", true), 422);

        Map<String, Object> incompleto = corpo("Profissional " + id);
        incompleto.remove("cidade");
        api.put(MEU, c.admin(), incompleto, 200);
        JsonNode recusa = api.put(PUBLICACAO, c.admin(), Map.of("publicado", true), 422);
        assertThat(recusa.get("codigo").asString()).isEqualTo("PERFIL_PROFISSIONAL_INVALIDO");
        assertThat(recusa.toString()).contains("cidade");

        long versao = api.get(MEU, c.admin(), 200).get("versao").asLong();
        Map<String, Object> completo = corpo("Profissional " + id);
        api.put(MEU, c.admin(), completo, 409); // sem versão depois de existir
        completo.put("versao", versao);
        String codigo = api.put(MEU, c.admin(), completo, 200).get("codigo").asString();
        assertThat(buscar("").get("total").asInt()).isZero(); // salvo, mas não publicado
        api.get(BUSCA + "/" + codigo, null, 404);
        // A prévia mostra o mesmo que o público veria, antes de publicar.
        assertThat(api.get(MEU + "/previa", c.admin(), 200).get("nome").asString()).isEqualTo("Profissional " + id);

        api.put(PUBLICACAO, c.admin(), Map.of("publicado", true), 200);
        JsonNode lista = buscar("");
        assertThat(lista.get("total").asInt()).isEqualTo(1);
        JsonNode pagina = api.get(BUSCA + "/" + codigo, null, 200);
        // Nada de contato nem de identificador interno antes do consentimento.
        for (JsonNode publico : List.of(lista, pagina)) {
            assertThat(publico.toString()).doesNotContain("98888").doesNotContain(c.consultoria().toString())
                    .doesNotContain(c.admin().path("usuario").path("email").asString("sem-email"));
        }
        assertThat(pagina.get("temWhatsapp").asBoolean()).isTrue();
        assertThat(pagina.get("registroConferidoEm").isNull()).isTrue();

        api.put(PUBLICACAO, c.admin(), Map.of("publicado", false), 200);
        assertThat(buscar("").get("total").asInt()).isZero();
        api.get(BUSCA + "/" + codigo, null, 404);
        api.get(BUSCA + "/" + codigo + "/foto", null, 404);
        interesse(codigo, "Pessoa Fictícia", "(45) 97777-6666", true, 404);
    }

    @Test
    void filtrosPorAtendimentoEstadoEspecialidadeEPreco() throws Exception {
        publicado(conta(), "Filtro " + id);
        assertThat(buscar("&uf=PR&especialidade=musculacao&presencial=true").get("total").asInt()).isEqualTo(1);
        assertThat(buscar("&uf=SC").get("total").asInt()).isZero();
        assertThat(buscar("&online=true").get("total").asInt()).isZero();
        assertThat(buscar("&especialidade=natacao").get("total").asInt()).isZero();
        assertThat(buscar("&comPreco=true&precoAte=20000").get("total").asInt()).isEqualTo(1);
        assertThat(buscar("&precoAte=19999").get("total").asInt()).isZero();
        // Curinga digitado é texto, não padrão.
        assertThat(buscar("&especialidade=%25").get("total").asInt()).isZero();
    }

    @Test
    void outraConsultoriaNaoMexeEMembroSemPermissaoNaoPublica() throws Exception {
        Conta a = conta();
        Conta b = conta();
        String perfil = publicado(a, "Isolado " + id).get("id").asString();
        api.delete("/perfis-profissionais/" + perfil + "/publicacao", b.admin(), 404);
        assertThat(api.get("/perfis-profissionais", b.admin(), 200).toString()).doesNotContain(perfil);
        api.put("/perfis-profissionais/" + perfil + "/verificacao", suporte(b), verificacao("CREF 000000-G/PR"), 404);
        // A consultoria não se dá o selo.
        api.put("/perfis-profissionais/" + perfil + "/verificacao", a.admin(), verificacao("CREF 000000-G/PR"), 403);

        String perfilDeAcesso = api.post("/perfis", a.admin(), Map.of("nome", "Só leitura " + id,
                "permissoes", CatalogoPermissoes.comDependencias(Set.of("VITRINE_LER"))), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", a.admin(), Map.of("nome", "Membro Fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfilDeAcesso), 200);
        JsonNode membro = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        api.get("/perfis-profissionais", membro, 200);
        api.put(MEU, membro, corpo("Outro " + id), 403);
        api.delete("/perfis-profissionais/" + perfil + "/publicacao", membro, 403);

        assertThat(api.delete("/perfis-profissionais/" + perfil + "/publicacao", a.admin(), 200).get("publicado").asBoolean()).isFalse();
        assertThat(buscar("").get("total").asInt()).isZero();
    }

    private static Map<String, Object> verificacao(String registro) {
        return Map.of("registroProfissional", registro, "fonte", "Consulta fictícia ao conselho",
                "validaAte", LocalDate.now(Fuso.BRASILIA).plusMonths(6).toString());
    }

    @Test
    void seloSoComConferenciaDoSuporteEVigente() throws Exception {
        Conta c = conta();
        JsonNode perfil = publicado(c, "Selo " + id);
        String perfilId = perfil.get("id").asString();
        String codigo = perfil.get("codigo").asString();
        JsonNode suporte = suporte(c);
        api.put(MEU, suporte, corpo("Selo " + id), 403); // publicar e editar é escolha da pessoa

        api.put("/perfis-profissionais/" + perfilId + "/verificacao", suporte, verificacao("OUTRO NÚMERO"), 409);
        JsonNode conferido = api.put("/perfis-profissionais/" + perfilId + "/verificacao", suporte, verificacao("CREF 000000-G/PR"), 200);
        assertThat(conferido.path("verificacao").path("vigente").asBoolean()).isTrue();
        assertThat(api.get(BUSCA + "/" + codigo, null, 200).get("registroConferidoEm").isNull()).isFalse();
        assertThat(buscar("").path("profissionais").get(0).get("registroConferidoEm").isNull()).isFalse();
        assertThat(jdbc.queryForObject("select registro_verificado_por is not null from perfil_profissional where id = ?::uuid",
                Boolean.class, perfilId)).isTrue();

        // Vencida, o selo some sem ninguém mexer.
        jdbc.update("update perfil_profissional set registro_verificado_ate = current_date - 2 where id = ?::uuid", perfilId);
        assertThat(api.get(BUSCA + "/" + codigo, null, 200).get("registroConferidoEm").isNull()).isTrue();
        assertThat(buscar("").path("profissionais").get(0).get("registroConferidoEm").isNull()).isTrue();

        api.put("/perfis-profissionais/" + perfilId + "/verificacao", suporte, verificacao("CREF 000000-G/PR"), 200);
        Map<String, Object> outro = corpo("Selo " + id);
        outro.put("registroProfissional", "CREF 111111-G/PR");
        outro.put("versao", api.get(MEU, c.admin(), 200).get("versao").asLong());
        assertThat(api.put(MEU, c.admin(), outro, 200).get("verificacao").isNull()).isTrue();
    }

    @Test
    void queroConversarEntraNoCrmUmaVezComConsentimento() throws Exception {
        Conta a = conta();
        Conta b = conta();
        String codigoA = publicado(a, "Conversa A " + id).get("codigo").asString();
        String codigoB = publicado(b, "Conversa B " + id).get("codigo").asString();

        JsonNode sem = interesse(codigoA, "Pessoa Fictícia", "(45) 97777-6666", false, 400);
        assertThat(sem.get("codigo").asString()).isEqualTo("CIENCIA_OBRIGATORIA");
        assertThat(inscricoes(a.consultoria())).isZero();

        JsonNode recebido = interesse(codigoA, "Pessoa Fictícia", "(45) 97777-6666", true, 202);
        assertThat(recebido.get("whatsapp").asString()).isEqualTo("(45) 98888-7777");
        interesse(codigoA, "Pessoa Fictícia", "45977776666", true, 202);
        interesse(codigoA, "Pessoa Fictícia", "45977776666", true, 202);
        assertThat(inscricoes(a.consultoria())).isEqualTo(1);
        Map<String, Object> linha = jdbc.queryForMap("select situacao, origem_link, ciencia_texto, ciencia_em, responsavel_id "
                + "from inscricao where consultoria_id = ?", a.consultoria());
        assertThat(linha.get("situacao")).isEqualTo("NOVA"); // um clique não é matrícula
        assertThat(linha.get("origem_link")).isEqualTo("busca-profissionais");
        assertThat((String) linha.get("ciencia_texto")).contains("Autorizo enviar meu nome e WhatsApp");
        assertThat(linha.get("ciencia_em")).isNotNull();
        assertThat(linha.get("responsavel_id")).isNotNull();
        assertThat(jdbc.queryForObject("select count(*) from inscricao_evento where consultoria_id = ? and detalhe like '%Conversa A%'",
                Integer.class, a.consultoria())).isEqualTo(1);

        // O mesmo número em outra consultoria é outro interessado; nenhuma vê o da outra.
        assertThat(inscricoes(b.consultoria())).isZero();
        interesse(codigoB, "Pessoa Fictícia", "(45) 97777-6666", true, 202);
        assertThat(inscricoes(a.consultoria())).isEqualTo(1);
        assertThat(inscricoes(b.consultoria())).isEqualTo(1);
    }

    @Test
    void fotoSoDoPublicadoESemCacheEConsultoriaSuspensaSome() throws Exception {
        Conta c = conta();
        String codigo = publicado(c, "Foto " + id).get("codigo").asString();
        ByteArrayOutputStream jpeg = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(40, 40, BufferedImage.TYPE_INT_RGB), "jpg", jpeg);
        MvcResult enviado = mvc.perform(MockMvcRequestBuilders.multipart(HttpMethod.PUT, MEU + "/foto")
                .file(new MockMultipartFile("arquivo", "f.jpg", "image/jpeg", jpeg.toByteArray()))
                .header("X-Treinos-Cliente", "nativo")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + c.admin().get("accessToken").asString())).andReturn();
        assertThat(enviado.getResponse().getStatus()).isEqualTo(200);
        mvc.perform(get(BUSCA + "/" + codigo + "/foto")).andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, org.hamcrest.Matchers.containsString("no-store")));
        assertThat(buscar("").path("profissionais").get(0).get("temFoto").asBoolean()).isTrue();

        jdbc.update("""
                insert into direitos_locais (consultoria_id, contratacao_id, versao, situacao, acesso_liberado, plano_codigo,
                    plano_nome, confirmado_em) values (?, ?, 1, 'BLOQUEADA', false, 'PLANO_FICTICIO', 'Plano Fictício', now())""",
                c.consultoria(), UUID.randomUUID());
        assertThat(buscar("").get("total").asInt()).isZero();
        api.get(BUSCA + "/" + codigo, null, 404);
        mvc.perform(get(BUSCA + "/" + codigo + "/foto")).andExpect(status().isNotFound());
    }
}
