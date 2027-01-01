package br.com.treinos.api.vitrine;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.EmailDeTeste;
import br.com.treinos.api.fotos.FotosDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.awt.Color;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Página da consultoria, lista de consultorias, avaliação do aluno e antes e depois (V617 a V621): nada se publica sozinho, o contato
 * só sai depois do consentimento, a equipe escolhe sem escrever, a retirada vale na hora e uma consultoria não alcança a outra. A
 * lista é global e o banco é da suíte: cada afirmação filtra por uma cidade única. Só dados fictícios.
 */
@AutoConfigureMockMvc
@Import(EmailDeTeste.class)
class PaginaDaConsultoriaIntegrationTest extends AbstractIntegrationTest {

    private static final String PAGINA = "/vitrine/consultoria";
    private static final String PUBLICACAO = PAGINA + "/publicacao";
    private static final String LISTA = "/publico/consultorias";
    private static final String MINHA = "/aluno/avaliacao";
    private static final String FOTOS = MINHA + "/fotos";
    private static final String RETIRADA = "/publico/retirada-de-avaliacao";
    private static final Pattern CODIGO_DO_LINK = Pattern.compile("/retirar-avaliacao#codigo=([A-Za-z0-9_-]+)");
    private static final String WHATSAPP = "(45) 97777-6666";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    private ApiDeTeste api;
    // Com letra no meio: um id só de números parece telefone e a página recusa a cidade.
    private final String id = new StringBuilder(UUID.randomUUID().toString().substring(0, 8)).insert(4, 'x').toString();
    private final String cidade = "Vila Fictícia " + id;

    @BeforeEach
    void preparar() {
        api = new ApiDeTeste(mvc, json);
    }

    private record Conta(JsonNode admin, UUID consultoria, UUID aluno, JsonNode login) { }

    private Conta conta() throws Exception {
        JsonNode admin = api.novoTreinador();
        UUID aluno = api.criarAluno(admin, "Ana de Souza Modelo");
        UUID consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, aluno);
        jdbc.update("update consultoria set nome = ?, whatsapp = ? where id = ?", "Consultoria Fictícia " + id, WHATSAPP, consultoria);
        nascimento(aluno, LocalDate.of(1990, 1, 1));
        // O mínimo para avaliar: um plano publicado e acompanhamento há mais de 14 dias.
        api.publicarTreino(admin, aluno, ApiDeTeste.treino().conteudo());
        cadastradoHa(aluno, 20);
        return new Conta(admin, consultoria, aluno, api.convidarEEntrar(admin, aluno));
    }

    private void cadastradoHa(UUID aluno, int dias) {
        jdbc.update("update aluno set criado_em = now() - make_interval(days => ?) where id = ?", dias, aluno);
    }

    private String emailDeAcesso(Conta c) {
        return jdbc.queryForObject("select email from usuario where aluno_id = ?", String.class, c.aluno());
    }

    private List<String> linksRecebidos(String email) {
        return EmailDeTeste.para(email).stream().map(m -> CODIGO_DO_LINK.matcher(m.texto())).filter(Matcher::find)
                .map(m -> m.group(1)).toList();
    }

    /** O envio é em outra thread: espera chegar a quantidade pedida e devolve o código do último. */
    private String aguardarLink(String email, int quantos) {
        await().atMost(Duration.ofSeconds(15)).until(() -> linksRecebidos(email).size() >= quantos);
        return linksRecebidos(email).get(quantos - 1);
    }

    private void retirarPeloLink(String codigoDoLink, int esperado) throws Exception {
        retirarPeloLink(codigoDoLink, true, true, esperado);
    }

    private void retirarPeloLink(String codigoDoLink, boolean avaliacao, boolean fotos, int esperado) throws Exception {
        api.post(RETIRADA, null, Map.of("codigo", codigoDoLink, "avaliacao", avaliacao, "fotos", fotos), esperado);
    }

    private JsonNode consultar(String codigoDoLink, int esperado) throws Exception {
        return api.post(RETIRADA + "/consulta", null, Map.of("codigo", codigoDoLink), esperado);
    }

    private int links(Conta c) {
        return contar("link_de_retirada", c);
    }

    private JsonNode pedirLink(String email) throws Exception {
        return api.post(RETIRADA + "/link", null, Map.of("email", email), 202);
    }

    private void desativar(Conta c) throws Exception {
        api.post("/alunos/" + c.aluno() + "/acesso/desativar", c.admin(), Map.of(), 200);
    }

    private void inativar(Conta c) throws Exception {
        api.patch("/alunos/" + c.aluno() + "/situacao", c.admin(), Map.of("ativo", false), 200);
    }

    private String hashDoLink(Conta c) {
        return jdbc.queryForObject("select hash from link_de_retirada where aluno_id = ?", String.class, c.aluno());
    }

    private void nascimento(UUID aluno, LocalDate data) {
        jdbc.update("update aluno set data_nascimento = ? where id = ?", data, aluno);
    }

    /** A escolha como a tela a manda: cada id com a data que a equipe leu. */
    private Map<String, Object> escolha(Conta c) throws Exception {
        List<Map<String, String>> lidas = new ArrayList<>();
        api.get(PAGINA + "/avaliacoes", c.admin(), 200).get("avaliacoes").forEach(a -> lidas.add(
                Map.of("id", a.get("id").asString(), "atualizadaEm", a.get("atualizadaEm").asString())));
        return Map.of("avaliacoes", lidas);
    }

    private Map<String, Object> corpo(JsonNode atual) {
        Map<String, Object> c = new LinkedHashMap<>();
        c.put("apresentacao", "Treino e acompanhamento.");
        c.put("especialidades", "Hipertrofia, Corrida");
        c.put("atendeOnline", true);
        c.put("atendePresencial", true);
        c.put("cidade", cidade);
        c.put("uf", "PR");
        c.put("atendeDesde", 2019);
        c.put("mostrarAlunos", true);
        c.put("mostrarPreco", false);
        if (atual != null && !atual.get("versao").isNull()) {
            c.put("versao", atual.get("versao").asLong());
        }
        return c;
    }

    /** Salva e publica; devolve o código. */
    private String publicada(Conta c) throws Exception {
        api.put(PAGINA, c.admin(), corpo(api.get(PAGINA, c.admin(), 200)), 200);
        return api.put(PUBLICACAO, c.admin(), Map.of("publicada", true), 200).get("codigo").asString();
    }

    private String texto(String caminho, int esperado) throws Exception {
        return mvc.perform(get(caminho)).andExpect(status().is(esperado)).andReturn().getResponse()
                .getContentAsString(StandardCharsets.UTF_8);
    }

    private JsonNode pagina(String codigo) throws Exception {
        return json.readTree(texto(LISTA + "/" + codigo, 200));
    }

    private JsonNode lista() throws Exception {
        return json.readTree(texto(LISTA + "?cidade=vila ficticia " + id, 200));
    }

    private int imagem(String caminho, JsonNode login) throws Exception {
        var req = get(caminho).header("X-Treinos-Cliente", "nativo");
        if (login != null) {
            req.header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login));
        }
        return mvc.perform(req).andReturn().getResponse().getStatus();
    }

    private UUID foto(Conta c, LocalDate data, Color cor) throws Exception {
        var r = mvc.perform(multipart("/alunos/" + c.aluno() + "/fotos/historicas")
                        .file(new MockMultipartFile("arquivo", "foto-ficticia.jpg", "image/jpeg", FotosDeTeste.jpeg(cor)))
                        .param("data", data.toString()).param("posicao", "FRENTE")
                        .header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(c.admin())))
                .andExpect(status().isOk()).andReturn();
        return UUID.fromString(api.ler(r).path("id").asString());
    }

    private List<UUID> duasFotos(Conta c) throws Exception {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        return List.of(foto(c, hoje.minusDays(10), Color.BLUE), foto(c, hoje.minusDays(122), Color.RED));
    }

    private String resultados(Conta c) {
        return "/alunos/" + c.aluno() + "/vitrine-resultados";
    }

    private JsonNode autorizar(Conta c, boolean autorizadas, boolean comRosto) throws Exception {
        return api.put(FOTOS, c.login(), Map.of("autorizadas", autorizadas, "comRosto", comRosto), 200);
    }

    private JsonNode avaliar(Conta c, int nota, String escrito, String exibicao, boolean publicar) throws Exception {
        return api.put(MINHA, c.login(), Map.of("nota", nota, "texto", escrito, "exibicao", exibicao, "publicar", publicar), 200);
    }

    private JsonNode membro(Conta c, Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", c.admin(),
                Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", c.admin(),
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private int contar(String tabela, Conta c) {
        return jdbc.queryForObject("select count(*) from " + tabela + " where consultoria_id = ?", Integer.class, c.consultoria());
    }

    @Test
    void nadaSePublicaSozinhoERetirarOuSuspenderValeNaHora() throws Exception {
        Conta c = conta();
        // A loja ligada não publica a consultoria, e salvar também não.
        String codigo = api.put("/vitrine/configuracao", c.admin(), Map.of("paginaLigada", true, "noMarketplace", true), 200)
                .get("codigo").asString();
        texto(LISTA + "/" + codigo, 404);
        api.put(PAGINA, c.admin(), corpo(api.get(PAGINA, c.admin(), 200)), 200);
        texto(LISTA + "/" + codigo, 404);
        assertThat(lista().get("total").asLong()).isZero();

        Map<String, Object> semCidade = corpo(api.get(PAGINA, c.admin(), 200));
        semCidade.remove("cidade");
        api.put(PAGINA, c.admin(), semCidade, 200);
        api.put(PUBLICACAO, c.admin(), Map.of("publicada", true), 422);

        assertThat(publicada(c)).isEqualTo(codigo);
        JsonNode cartao = lista().get("consultorias").get(0);
        assertThat(cartao.get("codigo").asString()).isEqualTo(codigo);
        assertThat(cartao.get("nota").isNull()).isTrue();
        assertThat(cartao.get("alunos").asLong()).isEqualTo(1);
        assertThat(pagina(codigo).get("atendeDesde").asInt()).isEqualTo(2019);
        // Versão velha não sobrescreve.
        api.put(PAGINA, c.admin(), corpo(null), 409);

        jdbc.update("""
                insert into direitos_locais (consultoria_id, contratacao_id, versao, situacao, acesso_liberado, plano_codigo,
                    plano_nome, confirmado_em) values (?, ?, 1, 'BLOQUEADA', false, 'PLANO_FICTICIO', 'Plano Fictício', now())""",
                c.consultoria(), UUID.randomUUID());
        texto(LISTA + "/" + codigo, 404);
        assertThat(lista().get("total").asLong()).isZero();
        jdbc.update("delete from direitos_locais where consultoria_id = ?", c.consultoria());

        api.put(PUBLICACAO, c.admin(), Map.of("publicada", false), 200);
        texto(LISTA + "/" + codigo, 404);
        texto(LISTA + "/" + codigo + "/avaliacoes", 404);
    }

    @Test
    void contatoSoSaiDepoisDoConsentimento() throws Exception {
        Conta c = conta();
        String codigo = publicada(c);
        String email = jdbc.queryForObject("select email from usuario where consultoria_id = ? and papel = 'TREINADOR'", String.class,
                c.consultoria());
        for (String corpo : List.of(texto(LISTA + "?cidade=vila ficticia " + id, 200), texto(LISTA + "/" + codigo, 200),
                texto(LISTA + "/" + codigo + "/avaliacoes", 200))) {
            assertThat(corpo).doesNotContain("97777").doesNotContain(email);
        }
        JsonNode pagina = pagina(codigo);
        assertThat(pagina.get("temWhatsapp").asBoolean()).isTrue();

        Map<String, Object> interesse = new LinkedHashMap<>();
        interesse.put("nome", "Visitante Fictício");
        interesse.put("whatsapp", "(45) 96666-5555");
        interesse.put("ciencia", false);
        interesse.put("textoConsentimento", pagina.get("textoConsentimento").asString());
        api.post(LISTA + "/" + codigo + "/interesse", null, interesse, 400);
        interesse.put("ciencia", true);
        interesse.put("textoConsentimento", "Outro texto");
        api.post(LISTA + "/" + codigo + "/interesse", null, interesse, 409);
        assertThat(contar("inscricao", c)).isZero();

        interesse.put("textoConsentimento", pagina.get("textoConsentimento").asString());
        JsonNode recebido = api.post(LISTA + "/" + codigo + "/interesse", null, interesse, 202);
        assertThat(recebido.get("whatsapp").asString()).isEqualTo(WHATSAPP);
        assertThat(contar("inscricao", c)).isEqualTo(1);
    }

    @Test
    void avaliacaoEhDoAlunoEAEquipeSoEscolheOQueAparece() throws Exception {
        Conta c = conta();
        Conta outra = conta();
        String codigo = publicada(c);
        api.put(MINHA, c.login(), Map.of("nota", 6, "publicar", true, "exibicao", "NOME"), 422);
        api.put(MINHA, c.login(), Map.of("nota", 5, "texto", "Chama no 11 98888-7777", "publicar", true, "exibicao", "NOME"), 422);
        JsonNode minha = avaliar(c, 4, "Texto fictício da avaliação.", "NOME", true);
        assertThat(minha.get("nomeCurto").asString()).isEqualTo("Ana M.");
        assertThat(minha.get("iniciais").asString()).isEqualTo("A. M.");
        avaliar(outra, 1, "Texto de outra consultoria.", "NOME", true);

        // A nota conta já; o texto só depois que a equipe escolhe.
        JsonNode pagina = pagina(codigo);
        assertThat(pagina.get("notas").get("media").asDouble()).isEqualTo(4.0);
        assertThat(pagina.get("notas").get("total").asLong()).isEqualTo(1);
        assertThat(pagina.get("avaliacoes")).isEmpty();
        assertThat(lista().get("consultorias").get(0).get("nota").get("total").asLong()).isEqualTo(1);

        JsonNode daEquipe = api.get(PAGINA + "/avaliacoes", c.admin(), 200);
        assertThat(daEquipe.get("avaliacoes")).hasSize(1);
        Map<String, Object> lida = escolha(c);
        // Outra consultoria não escolhe nem enxerga a desta.
        api.put(PAGINA + "/avaliacoes", outra.admin(), lida, 404);
        api.put(PAGINA + "/avaliacoes", c.admin(), lida, 204);
        JsonNode aMostra = pagina(codigo).get("avaliacoes").get(0);
        assertThat(aMostra.get("nome").asString()).isEqualTo("Ana M.");
        assertThat(aMostra.get("iniciais").asString()).isEqualTo("AM");
        assertThat(aMostra.get("mesesDeAluno").asInt()).isZero();
        assertThat(json.readTree(texto(LISTA + "/" + codigo + "/avaliacoes", 200)).get("total").asLong()).isEqualTo(1);
        assertThat(texto(LISTA + "/" + codigo, 200)).doesNotContain("Souza").doesNotContain("outra consultoria");

        // Texto editado sai até a equipe escolher de novo.
        avaliar(c, 5, "Texto novo.", "ANONIMO", true);
        assertThat(pagina(codigo).get("avaliacoes")).isEmpty();
        // Com a data de antes da edição, o texto que ninguém leu não vai ao ar.
        api.put(PAGINA + "/avaliacoes", c.admin(), lida, 409);
        assertThat(pagina(codigo).get("avaliacoes")).isEmpty();
        api.put(PAGINA + "/avaliacoes", c.admin(), escolha(c), 204);
        JsonNode anonima = pagina(codigo).get("avaliacoes").get(0);
        assertThat(anonima.get("nome").asString()).isEqualTo("Aluno");
        assertThat(anonima.get("iniciais").asString()).isEmpty();
        assertThat(anonima.get("mesesDeAluno").isNull()).isTrue();

        // Com o acesso desativado a avaliação fica (quem não entra mais retira pelo link do e-mail).
        jdbc.update("update aluno set acesso_desativado_em = now(), acesso_desativado_motivo = 'MANUAL' where id = ?", c.aluno());
        assertThat(pagina(codigo).get("avaliacoes")).hasSize(1);
        assertThat(pagina(codigo).get("notas").get("total").asLong()).isEqualTo(1);
        jdbc.update("update aluno set acesso_desativado_em = null, acesso_desativado_motivo = null where id = ?", c.aluno());

        // Sem o "sim" do aluno para aparecer: nem na página, nem na média, nem para a equipe.
        avaliar(c, 5, "Só para mim.", "NOME", false);
        assertThat(pagina(codigo).get("notas").isNull()).isTrue();
        assertThat(api.get(PAGINA + "/avaliacoes", c.admin(), 200).get("avaliacoes")).isEmpty();

        // Publicada e escolhida, o aluno apaga: sai da página na hora.
        avaliar(c, 5, "Volta à página.", "NOME", true);
        api.put(PAGINA + "/avaliacoes", c.admin(), escolha(c), 204);
        assertThat(pagina(codigo).get("avaliacoes")).hasSize(1);
        api.delete(MINHA, c.login(), 204);
        assertThat(pagina(codigo).get("notas").isNull()).isTrue();
        assertThat(pagina(codigo).get("avaliacoes")).isEmpty();
        assertThat(api.get(MINHA, c.login(), 200).get("avaliacao").isNull()).isTrue();
        assertThat(contar("avaliacao_da_consultoria", c)).isZero();
        assertThat(contar("avaliacao_da_consultoria", outra)).isEqualTo(1);
    }

    @Test
    void fotoSoComOSimERetirarSomeNaHora() throws Exception {
        Conta c = conta();
        Conta outra = conta();
        String codigo = publicada(c);
        List<UUID> fotos = duasFotos(c);
        api.post(resultados(c), c.admin(), Map.of("fotoIds", fotos, "semRosto", true), 409);

        autorizar(c, true, false);
        api.post(resultados(c), c.admin(), Map.of("fotoIds", fotos), 422);
        api.post(resultados(c), outra.admin(), Map.of("fotoIds", fotos, "semRosto", true), 404);
        // Trinta escondidos (com rosto, que o aluno não liberou) não ocupam o teto: a equipe não teria como removê-los.
        jdbc.update("""
                insert into vitrine_resultado (id, consultoria_id, aluno_id, antes_foto_id, depois_foto_id, antes_em, intervalo_dias,
                        com_rosto, ordem, jpeg, tamanho)
                select gen_random_uuid(), ?, ?, gen_random_uuid(), gen_random_uuid(), current_date, 1, true, 0, decode('00', 'hex'), 1
                from generate_series(1, 30)""", c.consultoria(), c.aluno());
        JsonNode criado = api.post(resultados(c), c.admin(), Map.of("fotoIds", fotos, "semRosto", true), 201);
        assertThat(criado.get("intervaloDias").asInt()).isEqualTo(112);
        api.post(resultados(c), c.admin(), Map.of("fotoIds", fotos, "semRosto", true), 409);

        String resultado = criado.get("id").asString();
        String publico = LISTA + "/" + codigo + "/resultados/" + resultado;
        assertThat(pagina(codigo).get("resultados").get(0).get("intervaloDias").asInt()).isEqualTo(112);
        assertThat(imagem(publico, null)).isEqualTo(200);
        assertThat(imagem(resultados(c) + "/" + resultado + "/imagem", c.admin())).isEqualTo(200);
        assertThat(imagem(MINHA + "/resultados/" + resultado, c.login())).isEqualTo(200);
        // Outra consultoria: nem a imagem, nem apagar, nem reordenar, nem pelo código dela.
        assertThat(imagem(resultados(c) + "/" + resultado + "/imagem", outra.admin())).isEqualTo(404);
        api.delete(resultados(c) + "/" + resultado, outra.admin(), 404);
        api.put(PAGINA + "/resultados/ordem", outra.admin(), Map.of("ids", List.of(resultado)), 404);
        assertThat(api.get(PAGINA + "/resultados", outra.admin(), 200)).isEmpty();
        assertThat(imagem(LISTA + "/" + publicada(outra) + "/resultados/" + resultado, null)).isEqualTo(404);
        api.put(PAGINA + "/resultados/ordem", c.admin(), Map.of("ids", List.of(resultado)), 204);

        // Seção desligada e página fora do ar escondem a mesma URL.
        Map<String, Object> semResultados = corpo(api.get(PAGINA, c.admin(), 200));
        semResultados.put("secoes", List.of("AVALIACOES"));
        api.put(PAGINA, c.admin(), semResultados, 200);
        assertThat(imagem(publico, null)).isEqualTo(404);
        api.put(PAGINA, c.admin(), corpo(api.get(PAGINA, c.admin(), 200)), 200);
        assertThat(imagem(publico, null)).isEqualTo(200);
        api.put(PUBLICACAO, c.admin(), Map.of("publicada", false), 200);
        assertThat(imagem(publico, null)).isEqualTo(404);
        api.put(PUBLICACAO, c.admin(), Map.of("publicada", true), 200);

        jdbc.update("update aluno set ativo = false where id = ?", c.aluno());
        assertThat(imagem(publico, null)).isEqualTo(404);
        jdbc.update("update aluno set ativo = true where id = ?", c.aluno());

        // Retirar o "sim" apaga o resultado; autorizar de novo não o traz de volta.
        autorizar(c, false, false);
        assertThat(imagem(publico, null)).isEqualTo(404);
        assertThat(contar("vitrine_resultado", c)).isZero();
        autorizar(c, true, true);
        assertThat(pagina(codigo).get("resultados")).isEmpty();

        // Tirar o rosto apaga o que foi feito contando com ele.
        String comRosto = api.post(resultados(c), c.admin(), Map.of("fotoIds", fotos), 201).get("id").asString();
        autorizar(c, true, false);
        assertThat(imagem(LISTA + "/" + codigo + "/resultados/" + comRosto, null)).isEqualTo(404);
        assertThat(contar("vitrine_resultado", c)).isZero();

        // Foto de origem excluída leva o resultado junto.
        api.post(resultados(c), c.admin(), Map.of("fotoIds", fotos, "semRosto", true), 201);
        api.delete("/alunos/" + c.aluno() + "/fotos/historicas/" + fotos.get(0), c.admin(), 204);
        assertThat(contar("vitrine_resultado", c)).isZero();
    }

    @Test
    void menorOuSemDataNaoPoeFotoNaPagina() throws Exception {
        Conta c = conta();
        String codigo = publicada(c);
        List<UUID> fotos = duasFotos(c);
        LocalDate fazDezoitoHoje = LocalDate.now(Fuso.BRASILIA).minusYears(18);
        for (LocalDate data : new LocalDate[] {null, fazDezoitoHoje.plusDays(1)}) {
            nascimento(c.aluno(), data);
            assertThat(api.get(MINHA, c.login(), 200).get("podeAutorizarFotos").asBoolean()).isFalse();
            api.put(FOTOS, c.login(), Map.of("autorizadas", true, "comRosto", false), 409);
        }
        nascimento(c.aluno(), fazDezoitoHoje);
        assertThat(autorizar(c, true, true).get("podeAutorizarFotos").asBoolean()).isTrue();
        // Mudar só o rosto registra de novo, com resumo próprio.
        autorizar(c, true, false);
        // Maior hoje, mas menor no dia das fotos: não vai à página. A mais antiga é de 122 dias atrás.
        LocalDate dezoitoNoDiaDaFoto = LocalDate.now(Fuso.BRASILIA).minusDays(122).minusYears(18);
        for (LocalDate data : new LocalDate[] {fazDezoitoHoje, dezoitoNoDiaDaFoto.plusDays(1)}) {
            nascimento(c.aluno(), data);
            JsonNode recusa = api.post(resultados(c), c.admin(), Map.of("fotoIds", fotos, "semRosto", true), 422);
            assertThat(recusa.get("fieldErrors").get(0).get("field").asString()).isEqualTo("fotoIds");
        }
        nascimento(c.aluno(), dezoitoNoDiaDaFoto);
        String resultado = api.post(resultados(c), c.admin(), Map.of("fotoIds", fotos, "semRosto", true), 201).get("id").asString();
        String publico = LISTA + "/" + codigo + "/resultados/" + resultado;
        assertThat(imagem(publico, null)).isEqualTo(200);

        // Data corrigida: continua maior hoje, mas era menor na foto, e o que estava no ar não volta.
        nascimento(c.aluno(), dezoitoNoDiaDaFoto.plusDays(1));
        assertThat(imagem(publico, null)).isEqualTo(404);
        assertThat(pagina(codigo).get("resultados")).isEmpty();
        nascimento(c.aluno(), dezoitoNoDiaDaFoto);
        assertThat(imagem(publico, null)).isEqualTo(200);

        // Data corrigida no cadastro para menor hoje: some, e a equipe não monta outro.
        nascimento(c.aluno(), fazDezoitoHoje.plusDays(1));
        assertThat(imagem(publico, null)).isEqualTo(404);
        assertThat(pagina(codigo).get("resultados")).isEmpty();
        assertThat(api.get(PAGINA + "/autorizados", c.admin(), 200)).isEmpty();
        api.post(resultados(c), c.admin(), Map.of("fotoIds", fotos, "semRosto", true), 409);
        autorizar(c, false, false);
        assertThat(jdbc.queryForList("select resumo from auditoria where entidade_id = ? and acao like 'FOTOS_NA_PAGINA%' "
                + "order by criado_em", String.class, c.aluno())).containsExactly(
                "Autorizou fotos na página da consultoria, com o rosto.", "Autorizou fotos na página da consultoria, sem o rosto.",
                "Retirou as fotos da página da consultoria.");
    }

    @Test
    void permissoesEAlunoPausado() throws Exception {
        Conta c = conta();
        JsonNode soVe = membro(c, Set.of("VITRINE_LER"));
        api.get(PAGINA, soVe, 200);
        api.put(PAGINA, soVe, corpo(null), 403);
        api.put(PUBLICACAO, soVe, Map.of("publicada", true), 403);
        api.get(PAGINA + "/resultados", soVe, 403);
        JsonNode semSensivel = membro(c, Set.of("VITRINE_LER", "VITRINE_ALTERAR", "ALUNO_LER"));
        api.post(resultados(c), semSensivel, Map.of("fotoIds", List.of()), 403);
        api.get(resultados(c) + "/" + UUID.randomUUID() + "/imagem", semSensivel, 403);
        // Ligar o preço pede a permissão de quem o vê.
        api.put(PAGINA, c.admin(), corpo(null), 200);
        Map<String, Object> comPreco = corpo(api.get(PAGINA, semSensivel, 200));
        comPreco.put("mostrarPreco", true);
        api.put(PAGINA, semSensivel, comPreco, 403);
        api.get(MINHA, c.admin(), 403);
        api.get(PAGINA, c.login(), 403);

        avaliar(c, 5, "Texto fictício.", "INICIAIS", true);
        autorizar(c, true, false);
        jdbc.update("update aluno set acesso_desativado_em = now(), acesso_desativado_motivo = 'ATRASO' where id = ?", c.aluno());
        api.put(MINHA, c.login(), Map.of("nota", 1, "publicar", true, "exibicao", "NOME"), 403);
        api.put(FOTOS, c.login(), Map.of("autorizadas", true, "comRosto", true), 403);
        api.get(MINHA, c.login(), 200);
        autorizar(c, false, false);
        api.delete(MINHA, c.login(), 204);
    }

    @Test
    void avaliarPedePlanoPublicadoE14Dias() throws Exception {
        Conta c = conta();
        Map<String, Object> nota = Map.of("nota", 5, "publicar", true, "exibicao", "NOME");
        cadastradoHa(c.aluno(), 13);
        assertThat(api.get(MINHA, c.login(), 200).get("podeAvaliar").asBoolean()).isFalse();
        assertThat(api.put(MINHA, c.login(), nota, 409).get("codigo").asString()).isEqualTo("AVALIACAO_AINDA_NAO");
        cadastradoHa(c.aluno(), 14);
        jdbc.update("update plano_treino set versao_liberada = 0, versao_publicada = 0 where aluno_id = ?", c.aluno());
        assertThat(api.get(MINHA, c.login(), 200).get("podeAvaliar").asBoolean()).isFalse();
        api.put(MINHA, c.login(), nota, 409);
        assertThat(contar("avaliacao_da_consultoria", c)).isZero();
        jdbc.update("update plano_treino set versao_publicada = 1 where aluno_id = ?", c.aluno());
        assertThat(api.get(MINHA, c.login(), 200).get("podeAvaliar").asBoolean()).isTrue();
        api.put(MINHA, c.login(), nota, 200);
        // Quem já avaliou continua podendo mudar.
        cadastradoHa(c.aluno(), 0);
        assertThat(api.put(MINHA, c.login(), nota, 200).get("podeAvaliar").asBoolean()).isTrue();
    }

    @Test
    void menorDeIdadeSoApareceAnonimo() throws Exception {
        Conta c = conta();
        String codigo = publicada(c);
        LocalDate menor = LocalDate.now(Fuso.BRASILIA).minusYears(18).plusDays(1);
        for (LocalDate data : new LocalDate[] {null, menor}) {
            nascimento(c.aluno(), data);
            for (String exibicao : List.of("NOME", "INICIAIS")) {
                JsonNode recusa = api.put(MINHA, c.login(), Map.of("nota", 5, "publicar", true, "exibicao", exibicao), 422);
                assertThat(recusa.get("fieldErrors").get(0).get("field").asString()).isEqualTo("exibicao");
            }
        }
        avaliar(c, 5, "Texto fictício.", "ANONIMO", true);

        // A data corrigida depois também vale para o nome que já estava salvo.
        nascimento(c.aluno(), LocalDate.of(1990, 1, 1));
        avaliar(c, 5, "Texto fictício.", "NOME", true);
        api.put(PAGINA + "/avaliacoes", c.admin(), escolha(c), 204);
        assertThat(pagina(codigo).get("avaliacoes").get(0).get("nome").asString()).isEqualTo("Ana M.");
        nascimento(c.aluno(), menor);
        JsonNode anonima = pagina(codigo).get("avaliacoes").get(0);
        assertThat(anonima.get("nome").asString()).isEqualTo("Aluno");
        assertThat(anonima.get("iniciais").asString()).isEmpty();
        assertThat(anonima.get("mesesDeAluno").isNull()).isTrue();
        assertThat(api.get(PAGINA + "/avaliacoes", c.admin(), 200).get("avaliacoes").get(0).get("nome").asString()).isEqualTo("Aluno");
    }

    @Test
    void semAcessoAAvaliacaoFicaESoOBotaoDoLinkARetira() throws Exception {
        Conta c = conta();
        Conta outra = conta();
        String codigo = publicada(c);
        avaliar(c, 4, "Texto que fica.", "NOME", true);
        avaliar(outra, 5, "Texto da outra.", "NOME", true);
        api.put(PAGINA + "/avaliacoes", c.admin(), escolha(c), 204);
        autorizar(c, true, false);
        String resultado = api.post(resultados(c), c.admin(), Map.of("fotoIds", duasFotos(c), "semRosto", true), 201)
                .get("id").asString();
        String email = emailDeAcesso(c);

        desativar(c);
        // As fotos autorizadas continuam na página, como a avaliação.
        assertThat(imagem(LISTA + "/" + codigo + "/resultados/" + resultado, null)).isEqualTo(200);
        assertThat(pagina(codigo).get("resultados")).hasSize(1);
        String doAviso = aguardarLink(email, 1);
        var mensagem = EmailDeTeste.para(email).stream().filter(m -> m.texto().contains(doAviso)).findFirst().orElseThrow();
        assertThat(mensagem.responderPara()).isNull();
        assertThat(pagina(codigo).get("avaliacoes")).hasSize(1);
        assertThat(jdbc.queryForObject("select hash from link_de_retirada where aluno_id = ?", String.class, c.aluno()))
                .hasSize(64).isNotEqualTo(doAviso);

        // Abrir o endereço não apaga, e um token errado não diz nada.
        mvc.perform(get(RETIRADA).param("codigo", doAviso)).andExpect(status().is4xxClientError());
        retirarPeloLink("token-que-nao-existe", 404);
        assertThat(contar("avaliacao_da_consultoria", c)).isEqualTo(1);

        // Pedir de novo troca o link; a resposta é a mesma para quem não existe.
        assertThat(pedirLink(ApiDeTeste.emailUnico("ninguem"))).isEqualTo(pedirLink(email.toUpperCase(Locale.ROOT)));
        String pedido = aguardarLink(email, 2);
        retirarPeloLink(doAviso, 404);
        jdbc.update("update link_de_retirada set expira_em = now() - interval '1 minute' where aluno_id = ?", c.aluno());
        consultar(pedido, 404);
        retirarPeloLink(pedido, 404);
        pedirLink(email);
        String valido = aguardarLink(email, 3);

        // Consultar só lê: nada sai e o link continua valendo.
        for (int i = 0; i < 2; i++) {
            JsonNode tem = consultar(valido, 200);
            assertThat(tem.get("avaliacao").asBoolean()).isTrue();
            assertThat(tem.get("fotos").asBoolean()).isTrue();
        }
        assertThat(contar("avaliacao_da_consultoria", c)).isEqualTo(1);
        assertThat(contar("vitrine_resultado", c)).isEqualTo(1);
        retirarPeloLink(valido, 204);
        retirarPeloLink(valido, 404);
        consultar(valido, 404);
        assertThat(contar("avaliacao_da_consultoria", c)).isZero();
        assertThat(contar("vitrine_resultado", c)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from aluno where id = ? and fotos_na_pagina_em is not null", Integer.class,
                c.aluno())).isZero();
        assertThat(pagina(codigo).get("avaliacoes")).isEmpty();
        assertThat(imagem(LISTA + "/" + codigo + "/resultados/" + resultado, null)).isEqualTo(404);
        assertThat(contar("avaliacao_da_consultoria", outra)).isEqualTo(1);
        List<String> trilha = jdbc.queryForList("select resumo from auditoria where consultoria_id = ?", String.class, c.consultoria());
        assertThat(trilha).contains("Retirou as fotos da página da consultoria.")
                .noneMatch(r -> r.contains(email) || r.contains(valido));
    }

    @Test
    void linkSoValeSemAcessoEMorreComAAnonimizacao() throws Exception {
        Conta c = conta();
        avaliar(c, 5, "Texto.", "NOME", true);
        String email = emailDeAcesso(c);
        desativar(c);
        String antigo = aguardarLink(email, 1);
        api.post("/alunos/" + c.aluno() + "/acesso/reativar", c.admin(), Map.of(), 200);
        assertThat(links(c)).isZero();
        retirarPeloLink(antigo, 404);
        assertThat(contar("avaliacao_da_consultoria", c)).isEqualTo(1);

        desativar(c);
        aguardarLink(email, 2);
        // Reativar o cadastro (sem reativar o acesso) também revoga o link.
        jdbc.update("update aluno set ativo = false where id = ?", c.aluno());
        api.patch("/alunos/" + c.aluno() + "/situacao", c.admin(), Map.of("ativo", true), 200);
        assertThat(links(c)).isZero();
        pedirLink(email);
        String novo = aguardarLink(email, 3);
        jdbc.update("update aluno set ativo = false where id = ?", c.aluno());
        api.post("/alunos/" + c.aluno() + "/anonimizar", c.admin(), Map.of("nomeConfirmado", "Ana de Souza Modelo"), 200);
        retirarPeloLink(novo, 404);
        assertThat(contar("avaliacao_da_consultoria", c)).isZero();
    }

    @Test
    void inativarOCadastroMandaOLinkUmaVezSo() throws Exception {
        Conta c = conta();
        Conta semNada = conta();
        Conta desativada = conta();
        avaliar(c, 5, "Texto.", "NOME", true);
        avaliar(desativada, 4, "Texto.", "NOME", true);
        String email = emailDeAcesso(c);

        inativar(c);
        inativar(semNada);
        assertThat(links(c)).isEqualTo(1);
        assertThat(links(semNada)).isZero();

        // Link novo teria outro hash: repetir a inativação ou desativar o acesso depois não manda outro.
        String enviado = hashDoLink(c);
        inativar(c);
        assertThat(hashDoLink(c)).isEqualTo(enviado);
        desativar(c);
        assertThat(hashDoLink(c)).isEqualTo(enviado);
        retirarPeloLink(aguardarLink(email, 1), true, false, 204);
        assertThat(contar("avaliacao_da_consultoria", c)).isZero();

        // Na ordem inversa também não.
        desativar(desativada);
        String daDesativacao = hashDoLink(desativada);
        inativar(desativada);
        assertThat(hashDoLink(desativada)).isEqualTo(daDesativacao);
    }

    /** Autoriza as fotos e põe um antes e depois; devolve o id dele. */
    private String comFotoNaPagina(Conta c) throws Exception {
        autorizar(c, true, false);
        return api.post(resultados(c), c.admin(), Map.of("fotoIds", duasFotos(c), "semRosto", true), 201).get("id").asString();
    }

    @Test
    void definirOAcessoComOutroEmailAvisaOEnderecoAntigo() throws Exception {
        Conta c = conta();
        String antigo = emailDeAcesso(c);
        api.put("/alunos/" + c.aluno() + "/acesso", c.admin(), Map.of("email", ApiDeTeste.emailUnico("novo"), "senha", "provisoria-ficticia-1"), 200);
        await().atMost(Duration.ofSeconds(15)).until(() -> EmailDeTeste.para(antigo).stream().anyMatch(m -> m.texto().contains("foi trocado pela sua equipe")));
    }

    @Test
    void quemSoTemFotosRecebeOLinkEEscolheOQueSai() throws Exception {
        Conta c = conta();
        String codigo = publicada(c);
        String publico = LISTA + "/" + codigo + "/resultados/" + comFotoNaPagina(c);
        String email = emailDeAcesso(c);
        // O "sim" das fotos avisa o e-mail de acesso.
        await().atMost(Duration.ofSeconds(15)).until(() -> EmailDeTeste.para(email).stream().anyMatch(m -> m.texto().contains("Suas fotos foram liberadas")));
        desativar(c);
        String link = aguardarLink(email, 1);
        assertThat(EmailDeTeste.para(email).getLast().texto()).contains("as fotos que você autorizou").doesNotContain("sua avaliação");
        JsonNode tem = consultar(link, 200);
        assertThat(tem.get("avaliacao").asBoolean()).isFalse();
        assertThat(tem.get("fotos").asBoolean()).isTrue();
        // Nada marcado, ou marcado o que não existe: recusa sem gastar o link.
        retirarPeloLink(link, false, false, 422);
        retirarPeloLink(link, true, false, 422);
        api.post(RETIRADA, null, Map.of("codigo", link), 422);
        assertThat(imagem(publico, null)).isEqualTo(200);
        retirarPeloLink(link, false, true, 204);
        assertThat(imagem(publico, null)).isEqualTo(404);
        assertThat(links(c)).isZero();
        retirarPeloLink(link, false, true, 404);

        // Com as duas, sai só a escolhida; o link se gasta e o próximo oferece o que sobrou.
        Conta duas = conta();
        String outroCodigo = publicada(duas);
        avaliar(duas, 5, "Texto.", "NOME", true);
        String foto = LISTA + "/" + outroCodigo + "/resultados/" + comFotoNaPagina(duas);
        String outroEmail = emailDeAcesso(duas);
        desativar(duas);
        String primeiro = aguardarLink(outroEmail, 1);
        retirarPeloLink(primeiro, true, false, 204);
        assertThat(contar("avaliacao_da_consultoria", duas)).isZero();
        assertThat(imagem(foto, null)).isEqualTo(200);
        retirarPeloLink(primeiro, false, true, 404);
        pedirLink(outroEmail);
        String segundo = aguardarLink(outroEmail, 2);
        assertThat(consultar(segundo, 200).get("avaliacao").asBoolean()).isFalse();
        retirarPeloLink(segundo, false, true, 204);
        assertThat(imagem(foto, null)).isEqualTo(404);
    }

    @Test
    void anonimizarQuemSoTemFotosApagaAsImagensEOLink() throws Exception {
        Conta c = conta();
        publicada(c);
        comFotoNaPagina(c);
        String email = emailDeAcesso(c);
        desativar(c);
        String link = aguardarLink(email, 1);
        jdbc.update("update aluno set ativo = false where id = ?", c.aluno()); // anonimizar só vale para inativo
        api.post("/alunos/" + c.aluno() + "/anonimizar", c.admin(), Map.of("nomeConfirmado", "Ana de Souza Modelo"), 200);
        assertThat(contar("vitrine_resultado", c)).isZero();
        assertThat(links(c)).isZero();
        consultar(link, 404);
    }

    @Test
    void semAcessoNemOEmailTrocaNemEntraFotoNova() throws Exception {
        Conta c = conta();
        String codigo = publicada(c);
        String resultado = comFotoNaPagina(c);
        Conta semNada = conta();
        String novo = ApiDeTeste.emailUnico("novo");
        desativar(c);
        desativar(semNada);
        JsonNode recusa = api.put("/alunos/" + c.aluno() + "/acesso/email", c.admin(), Map.of("email", novo), 409);
        assertThat(recusa.get("codigo").asString()).isEqualTo("ACESSO_DESATIVADO");
        assertThat(emailDeAcesso(c)).isNotEqualTo(novo);
        // Vale para qualquer aluno com o acesso desativado.
        api.put("/alunos/" + semNada.aluno() + "/acesso/email", semNada.admin(), Map.of("email", ApiDeTeste.emailUnico("troca")), 409);

        // Nada novo, e o que já estava publicado continua para o público e para a equipe.
        assertThat(api.get(PAGINA + "/autorizados", c.admin(), 200)).isEmpty();
        List<UUID> fotos = duasFotos(c);
        assertThat(api.post(resultados(c), c.admin(), Map.of("fotoIds", fotos, "semRosto", true), 409).get("codigo").asString())
                .isEqualTo("ACESSO_DESATIVADO");
        assertThat(api.get(PAGINA + "/resultados", c.admin(), 200)).hasSize(1);
        assertThat(imagem(LISTA + "/" + codigo + "/resultados/" + resultado, null)).isEqualTo(200);

        jdbc.update("update aluno set acesso_desativado_em = null, acesso_desativado_motivo = null, ativo = false where id = ?",
                c.aluno());
        assertThat(api.get(PAGINA + "/autorizados", c.admin(), 200)).isEmpty();
        assertThat(api.post(resultados(c), c.admin(), Map.of("fotoIds", fotos, "semRosto", true), 409).get("codigo").asString())
                .isEqualTo("ALUNO_INATIVO");
    }

    @Test
    void pedidoTemTetoDiarioPorEmailEAFalhaNumaContaNaoCalaAsOutras() throws Exception {
        Conta c = conta();
        avaliar(c, 5, "Texto.", "NOME", true);
        String email = emailDeAcesso(c);
        Conta outra = conta();
        avaliar(outra, 5, "Texto.", "NOME", true);
        jdbc.update("update usuario set email = ? where aluno_id = ?", email, outra.aluno());
        desativar(c);
        desativar(outra);
        aguardarLink(email, 2);

        EmailDeTeste.FALHAR_UMA_VEZ.add(email);
        pedirLink(email);
        aguardarLink(email, 3); // a primeira conta falhou e a segunda recebeu
        for (int i = 0; i < 4; i++) {
            pedirLink(email);
        }
        aguardarLink(email, 11); // 2 da desativação, 1 do pedido com falha e 4 pedidos com as 2 contas
        JsonNode aMais = pedirLink(email);
        assertThat(aMais.get("mensagem").asString()).isEqualTo(RetiradaPorLinkController.PEDIDO);
        await().during(Duration.ofSeconds(2)).atMost(Duration.ofSeconds(5)).until(() -> linksRecebidos(email).size() == 11);
    }

    @Test
    void excluirAPropriaContaTiraAAvaliacaoEAsFotos() throws Exception {
        Conta c = conta();
        avaliar(c, 5, "Texto.", "NOME", true);
        autorizar(c, true, false);
        api.post(resultados(c), c.admin(), Map.of("fotoIds", duasFotos(c), "semRosto", true), 201);
        api.post("/aluno/conta/excluir", c.login(), Map.of("senha", ApiDeTeste.SENHA, "confirmacao", "EXCLUIR"), 204);
        assertThat(contar("avaliacao_da_consultoria", c)).isZero();
        assertThat(contar("vitrine_resultado", c)).isZero();
    }

    @Test
    void exportacaoLevaEAnonimizacaoApaga() throws Exception {
        Conta c = conta();
        publicada(c);
        avaliar(c, 5, "Texto para exportar.", "NOME", true);
        autorizar(c, true, false);
        api.post(resultados(c), c.admin(), Map.of("fotoIds", duasFotos(c), "semRosto", true), 201);

        JsonNode exportada = api.get("/alunos/" + c.aluno() + "/exportacao", c.admin(), 200).get("paginaDaConsultoria");
        assertThat(exportada.get("avaliacao").get("texto").asString()).isEqualTo("Texto para exportar.");
        assertThat(exportada.get("fotosNaPagina").get("resultados")).hasSize(1);

        jdbc.update("update aluno set ativo = false where id = ?", c.aluno()); // anonimizar só vale para inativo
        api.post("/alunos/" + c.aluno() + "/anonimizar", c.admin(), Map.of("nomeConfirmado", "Ana de Souza Modelo"), 200);
        assertThat(contar("avaliacao_da_consultoria", c)).isZero();
        assertThat(contar("vitrine_resultado", c)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from aluno where id = ? and fotos_na_pagina_em is not null", Integer.class,
                c.aluno())).isZero();
    }

    @Test
    void capaEOrdemDaListaPorNota() throws Exception {
        Conta pior = conta();
        Conta melhor = conta();
        String codigoPior = publicada(pior);
        String codigoMelhor = publicada(melhor);
        avaliar(pior, 3, "Texto.", "NOME", true);
        avaliar(melhor, 5, "Texto.", "NOME", true);
        List<String> codigos = new ArrayList<>();
        lista().get("consultorias").forEach(n -> codigos.add(n.get("codigo").asString()));
        assertThat(codigos).containsExactly(codigoMelhor, codigoPior);
        assertThat(json.readTree(texto(LISTA + "?cidade=vila ficticia " + id + "&especialidade=corrida&online=true&busca=ficticia", 200))
                .get("total").asLong()).isEqualTo(2);
        assertThat(json.readTree(texto(LISTA + "?cidade=vila ficticia " + id + "&comPreco=true", 200)).get("total").asLong()).isZero();

        assertThat(imagem(LISTA + "/" + codigoMelhor + "/capa", null)).isEqualTo(404);
        mvc.perform(multipart(org.springframework.http.HttpMethod.PUT, PAGINA + "/capa")
                        .file(new MockMultipartFile("arquivo", "capa.jpg", "image/jpeg", FotosDeTeste.jpeg(Color.GREEN)))
                        .header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(melhor.admin())))
                .andExpect(status().isOk());
        assertThat(imagem(LISTA + "/" + codigoMelhor + "/capa", null)).isEqualTo(200);
        assertThat(imagem(PAGINA + "/capa", pior.admin())).isEqualTo(404);
        api.delete(PAGINA + "/capa", melhor.admin(), 204);
        assertThat(imagem(LISTA + "/" + codigoMelhor + "/capa", null)).isEqualTo(404);
    }
}
