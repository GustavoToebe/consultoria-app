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
        // Perfil fora do ar não tem página: qualquer texto serve para chegar ao 404.
        MvcResult pagina = mvc.perform(get(BUSCA + "/" + codigo)).andReturn();
        c.put("textoConsentimento", pagina.getResponse().getStatus() == 200 ? consentimento(codigo) : "Texto fictício");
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
        api.put("/perfis-profissionais/" + perfil + "/verificacao", suporte(b), verificacao("CREF 000000-G/PR", perfil), 404);
        // A consultoria não se dá o selo.
        api.put("/perfis-profissionais/" + perfil + "/verificacao", a.admin(), verificacao("CREF 000000-G/PR", perfil), 403);

        JsonNode membro = membro(a, Set.of("VITRINE_LER"));
        // Os dos outros vêm sem o número.
        assertThat(api.get("/perfis-profissionais", membro, 200).toString()).contains(perfil).doesNotContain("98888");
        api.put(MEU, membro, corpo("Outro " + id), 403);
        api.put(PUBLICACAO, membro, Map.of("publicado", true), 403);
        api.put(PUBLICACAO, membro, Map.of("publicado", false), 422); // sem perfil salvo
        api.delete("/perfis-profissionais/" + perfil + "/publicacao", membro, 403);

        assertThat(api.delete("/perfis-profissionais/" + perfil + "/publicacao", a.admin(), 200).get("publicado").asBoolean()).isFalse();
        assertThat(buscar("").get("total").asInt()).isZero();
    }

    private Map<String, Object> verificacao(String registro, String perfilId) {
        return Map.of("registroProfissional", registro, "fonte", "Consulta fictícia ao conselho",
                "validaAte", LocalDate.now(Fuso.BRASILIA).plusMonths(6).toString(), "versao", versao(perfilId));
    }

    private long versao(String perfilId) {
        return jdbc.queryForObject("select versao from perfil_profissional where id = ?::uuid", Long.class, perfilId);
    }

    private String consentimento(String codigo) throws Exception {
        return api.get(BUSCA + "/" + codigo, null, 200).get("textoConsentimento").asString();
    }

    private JsonNode membro(Conta c, Set<String> permissoes) throws Exception {
        String perfilDeAcesso = api.post("/perfis", c.admin(), Map.of("nome", "Perfil " + UUID.randomUUID(),
                "permissoes", CatalogoPermissoes.comDependencias(permissoes)), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", c.admin(), Map.of("nome", "Membro Fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfilDeAcesso), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    @Test
    void seloSoComConferenciaDoSuporteEVigente() throws Exception {
        Conta c = conta();
        JsonNode perfil = publicado(c, "Selo " + id);
        String perfilId = perfil.get("id").asString();
        String codigo = perfil.get("codigo").asString();
        JsonNode suporte = suporte(c);
        api.put(MEU, suporte, corpo("Selo " + id), 403); // publicar e editar é escolha da pessoa

        api.put("/perfis-profissionais/" + perfilId + "/verificacao", suporte, verificacao("OUTRO NÚMERO", perfilId), 409);
        JsonNode conferido = api.put("/perfis-profissionais/" + perfilId + "/verificacao", suporte, verificacao("CREF 000000-G/PR", perfilId), 200);
        assertThat(conferido.path("verificacao").path("vigente").asBoolean()).isTrue();
        assertThat(api.get(BUSCA + "/" + codigo, null, 200).get("registroConferidoEm").isNull()).isFalse();
        assertThat(buscar("").path("profissionais").get(0).get("registroConferidoEm").isNull()).isFalse();
        assertThat(jdbc.queryForObject("select registro_verificado_por is not null from perfil_profissional where id = ?::uuid",
                Boolean.class, perfilId)).isTrue();

        // Vencida, o selo some sem ninguém mexer.
        jdbc.update("update perfil_profissional set registro_verificado_ate = current_date - 2 where id = ?::uuid", perfilId);
        assertThat(api.get(BUSCA + "/" + codigo, null, 200).get("registroConferidoEm").isNull()).isTrue();
        assertThat(buscar("").path("profissionais").get(0).get("registroConferidoEm").isNull()).isTrue();

        api.put("/perfis-profissionais/" + perfilId + "/verificacao", suporte, verificacao("CREF 000000-G/PR", perfilId), 200);
        Map<String, Object> outro = corpo("Selo " + id);
        outro.put("registroProfissional", "CREF 111111-G/PR");
        outro.put("versao", api.get(MEU, c.admin(), 200).get("versao").asLong());
        assertThat(api.put(MEU, c.admin(), outro, 200).get("verificacao").isNull()).isTrue();
    }

    @Test
    void perfilPublicoOfereceSoOsLinksDeReservaAtivos() throws Exception {
        Conta c = conta();
        String perfil = publicado(c, "Fictício Reserva " + id).get("codigo").asString();
        Map<String, Object> link = Map.of("nome", "Avaliação", "duracaoMinutos", 60, "intervaloMinutos", 0,
                "antecedenciaHoras", 1, "diasAFrente", 7);
        String ativo = api.post("/agenda/reservas/links", c.admin(), link, 201).get("codigo").asString();
        String revogado = api.post("/agenda/reservas/links", c.admin(), link, 201).get("id").asString();
        api.post("/agenda/reservas/links/" + revogado + "/revogar", c.admin(), null, 200);

        JsonNode atendimentos = api.get(BUSCA + "/" + perfil, null, 200).get("atendimentos");

        assertThat(atendimentos).hasSize(1);
        assertThat(atendimentos.get(0).get("codigo").asString()).isEqualTo(ativo);

        // Quem perde a permissão de agenda deixa de oferecer horário, mesmo com o perfil ainda publicado.
        JsonNode membro = membro(c, Set.of("VITRINE_ALTERAR", "AGENDA_ALTERAR"));
        Map<String, Object> corpo = corpo("Membro Agenda " + id);
        corpo.put("mostrarPlanos", false);
        api.put(MEU, membro, corpo, 200);
        String dele = api.put(PUBLICACAO, membro, Map.of("publicado", true), 200).get("codigo").asString();
        api.post("/agenda/reservas/links", membro, link, 201);
        assertThat(api.get(BUSCA + "/" + dele, null, 200).get("atendimentos")).hasSize(1);

        String semAgenda = api.post("/perfis", c.admin(), Map.of("nome", "Sem agenda " + id,
                "permissoes", CatalogoPermissoes.comDependencias(Set.of("VITRINE_ALTERAR"))), 200).get("id").asString();
        api.put("/usuarios/" + membro.path("usuario").path("id").asString(), c.admin(),
                Map.of("nome", "Membro Fictício", "perfilId", semAgenda, "ativo", true), 200);
        assertThat(api.get(BUSCA + "/" + dele, null, 200).get("atendimentos")).isEmpty();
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
        // Três envios, um aviso no sino.
        assertThat(jdbc.queryForObject("select count(*) from notificacao where consultoria_id = ? and tipo = 'INSCRICAO_NOVA'",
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

    private byte[] jpeg(int largura, int altura) throws Exception {
        ByteArrayOutputStream saida = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(largura, altura, BufferedImage.TYPE_INT_RGB), "jpg", saida);
        return saida.toByteArray();
    }

    private void enviar(JsonNode sessao, String rota, byte[] imagem) throws Exception {
        MvcResult enviado = mvc.perform(MockMvcRequestBuilders.multipart(HttpMethod.PUT, rota)
                .file(new MockMultipartFile("arquivo", "f.jpg", "image/jpeg", imagem))
                .header("X-Treinos-Cliente", "nativo")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + sessao.get("accessToken").asString())).andReturn();
        assertThat(enviado.getResponse().getStatus()).isEqualTo(200);
    }

    private int larguraDe(String rota) throws Exception {
        byte[] corpo = mvc.perform(get(rota)).andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, org.hamcrest.Matchers.containsString("no-store")))
                .andReturn().getResponse().getContentAsByteArray();
        return ImageIO.read(new java.io.ByteArrayInputStream(corpo)).getWidth();
    }

    private UUID planoNaInscricao(Conta c, String nome) {
        UUID plano = UUID.randomUUID();
        jdbc.update("insert into plano_comercial (id, consultoria_id, nome, periodicidade, valor_centavos, mostrar_na_inscricao) "
                + "values (?, ?, ?, 'TRIMESTRAL', 45000, true)", plano, c.consultoria(), nome);
        return plano;
    }

    private static Map<String, Object> linha(String icone, String texto) {
        return Map.of("icone", icone, "texto", texto);
    }

    @Test
    void ofertaTemAteCincoLinhasComIconeDaListaEVazioNaoAparece() throws Exception {
        Conta c = conta();
        Map<String, Object> corpo = corpo("Oferta " + id);
        corpo.put("oferta", java.util.Collections.nCopies(6, linha("TREINO", "Treino")));
        assertThat(api.put(MEU, c.admin(), corpo, 422).toString()).contains("oferta");
        corpo.put("oferta", List.of(linha("FOGUETE", "Treino")));
        api.put(MEU, c.admin(), corpo, 422);
        corpo.put("oferta", List.of(linha("TREINO", "a".repeat(81))));
        api.put(MEU, c.admin(), corpo, 422);
        corpo.put("oferta", List.of(linha("TREINO", "  Treino no aplicativo  "), linha("DIETA", " ")));
        JsonNode salvo = api.put(MEU, c.admin(), corpo, 200);
        assertThat(salvo.path("oferta")).hasSize(1);
        assertThat(salvo.path("oferta").get(0).get("texto").asString()).isEqualTo("Treino no aplicativo");

        String codigo = api.put(PUBLICACAO, c.admin(), Map.of("publicado", true), 200).get("codigo").asString();
        assertThat(api.get(BUSCA + "/" + codigo, null, 200).path("oferta").get(0).get("icone").asString()).isEqualTo("TREINO");
        // O estado inteiro do formulário: sem a lista, ela sai.
        corpo.remove("oferta");
        corpo.put("versao", api.get(MEU, c.admin(), 200).get("versao").asLong());
        assertThat(api.put(MEU, c.admin(), corpo, 200).path("oferta")).isEmpty();
    }

    @Test
    void planoDestacadoEhDaConsultoriaNaoExpoeIdEArquivadoNaoTravaOFormulario() throws Exception {
        Conta c = conta();
        Conta outra = conta();
        UUID plano = planoNaInscricao(c, "Plano Fictício " + id);
        Map<String, Object> corpo = corpo("Destaque " + id);
        corpo.put("planoDestacadoId", planoNaInscricao(outra, "Plano de outra " + id));
        assertThat(api.put(MEU, c.admin(), corpo, 422).toString()).contains("planoDestacadoId");
        corpo.put("planoDestacadoId", plano);
        String codigo = api.put(MEU, c.admin(), corpo, 200).get("codigo").asString();
        api.put(PUBLICACAO, c.admin(), Map.of("publicado", true), 200);

        JsonNode pagina = api.get(BUSCA + "/" + codigo, null, 200);
        assertThat(pagina.path("planos").get(0).get("destaque").asBoolean()).isTrue();
        assertThat(pagina.toString()).doesNotContain(plano.toString()).doesNotContain(c.consultoria().toString());
        assertThat(api.get(MEU + "/planos", c.admin(), 200).get(0).get("id").asString()).isEqualTo(plano.toString());
        api.get(MEU + "/planos", membro(c, Set.of("VITRINE_ALTERAR")), 403);
        api.get(MEU + "/planos", suporte(c), 403);

        jdbc.update("update plano_comercial set mostrar_na_inscricao = false where id = ?", plano);
        assertThat(api.get(BUSCA + "/" + codigo, null, 200).path("planos")).isEmpty();
        corpo.put("versao", api.get(MEU, c.admin(), 200).get("versao").asLong());
        api.put(MEU, c.admin(), corpo, 200);
    }

    @Test
    void fotoECapaReduzidasSoDoVisivelELojaSomeComAConsultoriaSuspensa() throws Exception {
        Conta c = conta();
        JsonNode perfil = publicado(c, "Capa " + id);
        String rota = BUSCA + "/" + perfil.get("codigo").asString();
        assertThat(api.get(rota, null, 200).get("temCapa").asBoolean()).isFalse();
        mvc.perform(get(rota + "/capa")).andExpect(status().isNotFound());
        enviar(c.admin(), MEU + "/foto", jpeg(1000, 1000));
        enviar(c.admin(), MEU + "/capa", jpeg(1600, 600));
        assertThat(api.get(rota, null, 200).get("temCapa").asBoolean()).isTrue();
        assertThat(larguraDe(rota + "/foto?largura=480")).isEqualTo(480);
        assertThat(larguraDe(rota + "/capa?largura=800")).isEqualTo(800);
        assertThat(larguraDe(rota + "/capa")).isEqualTo(1600);
        mvc.perform(get(rota + "/foto?largura=99")).andExpect(status().isBadRequest());

        JsonNode item = api.post("/vitrine/itens", c.admin(),
                Map.of("nome", "Item Fictício " + id, "tipo", "DIGITAL", "ativo", true, "naPaginaPublica", true), 200);
        enviar(c.admin(), "/vitrine/itens/" + item.get("id").asString() + "/foto", jpeg(1000, 1000));
        String loja = "/publico/loja/" + api.put("/vitrine/configuracao", c.admin(), Map.of("paginaLigada", true), 200)
                .get("codigo").asString();
        String fotoDoItem = loja + "/itens/" + item.get("id").asString() + "/foto";
        assertThat(larguraDe(fotoDoItem + "?largura=480")).isEqualTo(480);

        // Retirado do ar: nada do perfil responde.
        api.put(PUBLICACAO, c.admin(), Map.of("publicado", false), 200);
        for (String caminho : List.of(rota, rota + "/foto", rota + "/foto?largura=480", rota + "/capa", rota + "/capa?largura=800")) {
            mvc.perform(get(caminho)).andExpect(status().isNotFound());
        }
        // Publicado, mas suspensa: nem o perfil nem a loja.
        api.put(PUBLICACAO, c.admin(), Map.of("publicado", true), 200);
        jdbc.update("""
                insert into direitos_locais (consultoria_id, contratacao_id, versao, situacao, acesso_liberado, plano_codigo,
                    plano_nome, confirmado_em) values (?, ?, 1, 'BLOQUEADA', false, 'PLANO_FICTICIO', 'Plano Fictício', now())""",
                c.consultoria(), UUID.randomUUID());
        for (String caminho : List.of(rota, rota + "/foto?largura=480", rota + "/capa", loja, fotoDoItem)) {
            mvc.perform(get(caminho)).andExpect(status().isNotFound());
        }
    }

    @Test
    void campoUnicoAchaPorCidadeObjetivoOuNomeSemAcento() throws Exception {
        publicado(conta(), "Conceição " + id);
        for (String termo : List.of("conceicao " + id, "CORRIDA, " + id, "ficticio " + id + "/pr", "musculação são " + id)) {
            assertThat(naBusca(termo)).as(termo).isEqualTo(1);
        }
        assertThat(naBusca("natacao " + id)).isZero();
        // Curinga digitado é texto, não padrão.
        assertThat(naBusca("%%% " + id)).isZero();
    }

    private int naBusca(String termo) throws Exception {
        String texto = mvc.perform(get(BUSCA).param("busca", termo)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        return json.readTree(texto).get("total").asInt();
    }

    @Test
    void verificacaoVelhaERegistroDeOutroRecusam() throws Exception {
        Conta c = conta();
        String perfilId = publicado(c, "Versão " + id).get("id").asString();
        Map<String, Object> lida = verificacao("CREF 000000-G/PR", perfilId);
        Map<String, Object> mudado = corpo("Versão " + id);
        mudado.put("formacao", "Outra formação fictícia");
        mudado.put("versao", versao(perfilId));
        api.put(MEU, c.admin(), mudado, 200);
        JsonNode suporte = suporte(c);
        api.put("/perfis-profissionais/" + perfilId + "/verificacao", suporte, lida, 409);
        JsonNode conferido = api.put("/perfis-profissionais/" + perfilId + "/verificacao", suporte,
                verificacao("CREF 000000-G/PR", perfilId), 200);
        assertThat(conferido.get("whatsapp").isNull()).isTrue();
    }

    @Test
    void planosPedemPermissaoEOPrecoSegueOFormularioPadrao() throws Exception {
        Conta c = conta();
        JsonNode semFinanceiro = membro(c, Set.of("VITRINE_ALTERAR"));
        api.put(MEU, semFinanceiro, corpo("Sem financeiro " + id), 403); // corpo() liga os planos
        Map<String, Object> desligado = corpo("Sem financeiro " + id);
        desligado.put("mostrarPlanos", false);
        api.put(MEU, semFinanceiro, desligado, 200);

        String codigo = publicado(c, "Planos " + id).get("codigo").asString();
        jdbc.update("insert into plano_comercial (id, consultoria_id, nome, periodicidade, valor_centavos, mostrar_na_inscricao) "
                + "values (gen_random_uuid(), ?, 'Plano Fictício', 'MENSAL', 30000, true)", c.consultoria());
        jdbc.update("update questionario set mostrar_preco_dos_planos = false where consultoria_id = ?", c.consultoria());
        JsonNode plano = api.get(BUSCA + "/" + codigo, null, 200).get("planos").get(0);
        assertThat(plano.get("nome").asString()).isEqualTo("Plano Fictício");
        assertThat(plano.get("valorCentavos").isNull()).isTrue();
        jdbc.update("update questionario set mostrar_preco_dos_planos = true where consultoria_id = ?", c.consultoria());
        assertThat(api.get(BUSCA + "/" + codigo, null, 200).get("planos").get(0).get("valorCentavos").asLong()).isEqualTo(30000);
    }

    @Test
    void consentimentoVelhoRecusaEReenvioPreencheACiencia() throws Exception {
        Conta c = conta();
        String codigo = publicado(c, "Ciência " + id).get("codigo").asString();
        Map<String, Object> envio = Map.of("nome", "Pessoa Fictícia", "whatsapp", "(45) 97777-6666", "ciencia", true,
                "textoConsentimento", consentimento(codigo));
        jdbc.update("update consultoria set nome = ? where id = ?", "Consultoria Renomeada " + id, c.consultoria());
        assertThat(api.post(BUSCA + "/" + codigo + "/interesse", null, envio, 409).get("codigo").asString())
                .isEqualTo("CONSENTIMENTO_MUDOU");
        assertThat(inscricoes(c.consultoria())).isZero();

        interesse(codigo, "Pessoa Fictícia", "(45) 97777-6666", true, 202);
        jdbc.update("update inscricao set ciencia_em = null, ciencia_texto = null where consultoria_id = ?", c.consultoria());
        interesse(codigo, "Pessoa Fictícia", "(45) 97777-6666", true, 202);
        assertThat(jdbc.queryForObject("select count(*) from inscricao where consultoria_id = ? and ciencia_em is not null "
                + "and ciencia_texto like '%Renomeada%'", Integer.class, c.consultoria())).isEqualTo(1);
    }

    @Test
    void membroDesativadoOuSemPermissaoSaiDoArERetiraEExcluiOProprio() throws Exception {
        Conta c = conta();
        JsonNode membro = membro(c, Set.of("VITRINE_ALTERAR"));
        String usuarioId = membro.path("usuario").path("id").asString();
        Map<String, Object> corpo = corpo("Membro " + id);
        corpo.put("mostrarPlanos", false);
        api.put(MEU, membro, corpo, 200);
        api.put(PUBLICACAO, membro, Map.of("publicado", true), 200);
        assertThat(buscar("").get("total").asInt()).isEqualTo(1);

        String soLeitura = api.post("/perfis", c.admin(), Map.of("nome", "Só leitura " + id,
                "permissoes", CatalogoPermissoes.comDependencias(Set.of("VITRINE_LER"))), 200).get("id").asString();
        api.put("/usuarios/" + usuarioId, c.admin(), Map.of("nome", "Membro Fictício", "perfilId", soLeitura, "ativo", true), 200);
        assertThat(buscar("").get("total").asInt()).isZero();
        assertThat(jdbc.queryForObject("select publicado from perfil_profissional where usuario_id = ?::uuid", Boolean.class, usuarioId))
                .isFalse();

        // Sem a permissão (e com sessão nova), ainda retira e exclui o próprio.
        JsonNode semPermissao = api.post("/auth/login", null, Map.of("email", membro.path("usuario").path("email").asString(),
                "senha", ApiDeTeste.SENHA), 200);
        api.put(PUBLICACAO, semPermissao, Map.of("publicado", false), 200);
        api.delete(MEU, semPermissao, 204);
        assertThat(jdbc.queryForObject("select count(*) from perfil_profissional where usuario_id = ?::uuid", Integer.class, usuarioId))
                .isZero();

        String proprio = publicado(c, "Admin " + id).get("codigo").asString();
        api.delete(MEU, c.admin(), 204);
        api.get(BUSCA + "/" + proprio, null, 404);
    }

    // ---- Link com nome (/t/nome) ----

    private static final String ENDERECO = "/perfil-profissional/endereco";
    private static final String NOMES = "/publico/enderecos/";

    private JsonNode escolher(JsonNode sessao, String nome, int esperado) throws Exception {
        return api.put(ENDERECO, sessao, Map.of("endereco", nome), esperado);
    }

    private static void assertRecusado(JsonNode resposta) {
        assertThat(resposta.get("codigo").asString()).isEqualTo("PERFIL_PROFISSIONAL_INVALIDO");
        assertThat(resposta.path("fieldErrors").toString()).contains("endereco");
    }

    @Test
    void enderecoReservadoOuDeOutroEhRecusadoEOAntigoLevaAoNovo() throws Exception {
        Conta a = conta();
        Conta b = conta();
        String antigo = "ana-" + id;
        String novo = "nova-" + id;
        assertRecusado(escolher(a.admin(), antigo, 422)); // sem perfil salvo
        String codigo = publicado(a, "Endereço A " + id).get("codigo").asString();
        publicado(b, "Endereço B " + id);
        assertRecusado(escolher(a.admin(), "admin", 422));
        assertRecusado(escolher(a.admin(), "<script>", 422));

        assertThat(escolher(a.admin(), "Ana-" + id, 200).get("endereco").asString()).isEqualTo(antigo);
        escolher(a.admin(), antigo, 200); // repetir não grava nem audita
        assertRecusado(escolher(b.admin(), antigo, 422));
        assertRecusado(escolher(b.admin(), "ana" + id, 422)); // o hífen não faz outro endereço
        assertThat(api.get(NOMES + antigo, null, 200).get("codigo").asString()).isEqualTo(codigo);
        assertThat(api.get(BUSCA + "/" + codigo, null, 200).get("endereco").asString()).isEqualTo(antigo);

        escolher(a.admin(), novo, 200);
        JsonNode velho = api.get(NOMES + antigo, null, 200);
        assertThat(velho.get("codigo").asString()).isEqualTo(codigo);
        assertThat(velho.get("endereco").asString()).isEqualTo(novo);
        assertRecusado(escolher(b.admin(), antigo, 422)); // o antigo continua da dona
        assertThat(api.get("/perfis-profissionais", a.admin(), 200).toString()).contains(novo);
        // Volta ao próprio nome antigo.
        assertThat(escolher(a.admin(), antigo, 200).get("endereco").asString()).isEqualTo(antigo);
        assertThat(api.get(NOMES + novo, null, 200).get("endereco").asString()).isEqualTo(antigo);
        assertThat(jdbc.queryForObject("select count(*) from auditoria where consultoria_id = ? "
                + "and acao = 'PERFIL_PROFISSIONAL_ENDERECO_ALTERADO'", Integer.class, a.consultoria())).isEqualTo(3);

        for (int i = 3; i <= 5; i++) {
            escolher(a.admin(), "extra" + i + "-" + id, 200);
        }
        assertRecusado(escolher(a.admin(), "sexto-" + id, 422));
        escolher(a.admin(), novo, 200);

        // Excluir o perfil não libera o nome para outra pessoa; recriar o perfil o traz de volta.
        api.delete(MEU, a.admin(), 204);
        api.get(NOMES + novo, null, 404);
        assertRecusado(escolher(b.admin(), novo, 422));
        assertThat(api.put(MEU, a.admin(), corpo("Endereço A " + id), 200).get("endereco").asString()).isEqualTo(novo);
    }

    @Test
    void enderecoEhSoDoDonoComPermissaoENuncaDoSuporte() throws Exception {
        Conta c = conta();
        publicado(c, "Dono " + id);
        escolher(c.admin(), "dono-" + id, 200);
        escolher(suporte(c), "outro-" + id, 403);
        escolher(membro(c, Set.of("VITRINE_LER")), "outro-" + id, 403);

        JsonNode colega = membro(c, Set.of("VITRINE_ALTERAR"));
        Map<String, Object> corpo = corpo("Colega " + id);
        corpo.put("mostrarPlanos", false);
        assertThat(api.put(MEU, colega, corpo, 200).get("endereco").isNull()).isTrue();
        assertRecusado(escolher(colega, "dono-" + id, 422)); // nem dentro da mesma consultoria
    }

    private MvcResult previa(String nome, int esperado) throws Exception {
        MvcResult resposta = mvc.perform(get(NOMES + nome + "/previa").header(HttpHeaders.ACCEPT, "text/html")).andReturn();
        assertThat(resposta.getResponse().getStatus()).isEqualTo(esperado);
        assertThat(resposta.getResponse().getContentType()).startsWith("text/html");
        return resposta;
    }

    private String htmlDaPrevia(String nome) throws Exception {
        return previa(nome, 200).getResponse().getContentAsString(StandardCharsets.UTF_8);
    }

    @Test
    void previaSemLoginMostraNomeELogoEscapadosESomeComOPerfil() throws Exception {
        Conta c = conta();
        String maldoso = "\"><script>x()</script> " + id;
        String codigo = publicado(c, maldoso).get("codigo").asString();
        String nome = "previa-" + id;
        escolher(c.admin(), nome, 200);

        String semImagem = htmlDaPrevia(nome);
        assertThat(semImagem).doesNotContain("<script").contains("&quot;&gt;&lt;script&gt;x()&lt;/script&gt; " + id)
                .contains("Musculação, Corrida · Consultoria Fictícia " + id)
                .containsPattern("og:url\" content=\"http[^\"]*/t/" + nome + "\"")
                .containsPattern("og:image\" content=\"http[^\"]*/icon-512.png\"")
                // Nada que a página só mostra depois, nem identificador interno.
                .doesNotContain("98888").doesNotContain(c.consultoria().toString());

        enviar(c.admin(), MEU + "/foto", jpeg(1000, 1000));
        assertThat(htmlDaPrevia(nome)).contains("/api/publico/profissionais/" + codigo + "/foto?largura=800");
        jdbc.update("update consultoria set logo_tipo = 'image/png', logo_versao = 1 where id = ?", c.consultoria());
        assertThat(htmlDaPrevia(nome)).contains("/api/publico/marcas/" + c.consultoria() + "/logo?v=1");
        // O link antigo aponta a prévia para o nome atual.
        escolher(c.admin(), "previa2-" + id, 200);
        assertThat(htmlDaPrevia(nome)).contains("/t/previa2-" + id);

        previa("nao-existe-" + id, 404);
        api.put(PUBLICACAO, c.admin(), Map.of("publicado", false), 200);
        previa(nome, 404);
        api.get(NOMES + nome, null, 404);
        api.put(PUBLICACAO, c.admin(), Map.of("publicado", true), 200);
        jdbc.update("""
                insert into direitos_locais (consultoria_id, contratacao_id, versao, situacao, acesso_liberado, plano_codigo,
                    plano_nome, confirmado_em) values (?, ?, 1, 'BLOQUEADA', false, 'PLANO_FICTICIO', 'Plano Fictício', now())""",
                c.consultoria(), UUID.randomUUID());
        previa(nome, 404);
        api.get(NOMES + nome, null, 404);
    }
}
