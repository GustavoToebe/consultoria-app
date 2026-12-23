package br.com.treinos.api.conta;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;

/**
 * Teste grátis (situação {@code TRIAL} em {@code direitos_locais}, hotfix de 15/12/2026): enviar a logo, a importação assistida
 * (regras e IA) e o "Trazer dieta de PDF" dão 403 {@code RECURSO_FORA_DO_TESTE} antes de qualquer efeito, com o plano aplicado e o
 * bloqueio da integração desligados (o padrão da suíte). Remover a logo, ler e cancelar seguem livres; ATIVA e sem linha liberam.
 */
@AutoConfigureMockMvc
class RecursosForaDoTesteIntegrationTest extends AbstractIntegrationTest {

    private static final String SESSOES = "/importacoes/assistidas/sessoes";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private ContaLocalRepositorio contas;

    private ApiDeTeste api;
    private JsonNode admin;
    private UUID consultoria;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        consultoria = jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                admin.path("usuario").path("id").asString());
    }

    /** Teste em curso (o último dia ainda não passou): não é o teste encerrado, que derruba a sessão. */
    private void direitos(String situacao) {
        contas.gravarDireitos(new DireitosLocais(consultoria, null, 1, situacao, true, null, LocalDate.now(Fuso.BRASILIA).plusDays(3),
                "TESTE", "Teste", Map.of(), List.of("MOBILIDADE", "PDF", "EQUIPE"), Instant.now()));
    }

    /** Assinatura PNG + IHDR 64×64 + IEND: o servidor confere o cabeçalho e os chunks, sem decodificar. */
    private static byte[] png() {
        java.nio.ByteBuffer b = java.nio.ByteBuffer.allocate(45);
        b.put(new byte[] {(byte) 0x89, 'P', 'N', 'G', 13, 10, 0x1A, 10, 0, 0, 0, 13, 'I', 'H', 'D', 'R'});
        b.putInt(64).putInt(64).put(new byte[] {8, 6, 0, 0, 0}).putInt(0);
        b.put(new byte[] {0, 0, 0, 0, 'I', 'E', 'N', 'D', (byte) 0xAE, 0x42, 0x60, (byte) 0x82});
        return b.array();
    }

    private JsonNode enviarArquivo(HttpMethod metodo, String caminho, String nome, String tipo, byte[] bytes, int esperado)
            throws Exception {
        var r = mvc.perform(multipart(metodo, caminho).file(new MockMultipartFile("arquivo", nome, tipo, bytes))
                .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin))).andReturn();
        assertThat(r.getResponse().getStatus()).as(r.getResponse().getContentAsString()).isEqualTo(esperado);
        return api.ler(r);
    }

    private JsonNode enviarLogo(int esperado) throws Exception {
        return enviarArquivo(HttpMethod.PUT, "/consultoria/marca/logo", "logo.png", "image/png", png(), esperado);
    }

    private static void assertForaDoTeste(JsonNode erro) {
        assertThat(erro.path("codigo").asString()).isEqualTo(PlanoDaConsultoria.RECURSO_FORA_DO_TESTE);
        assertThat(erro.path("message").asString()).isEqualTo("Disponível depois de assinar um plano.");
    }

    private long sessoes() {
        return jdbc.queryForObject("select count(*) from importacao_sessao where consultoria_id = ?", Long.class, consultoria);
    }

    private long arquivos(String sessao) {
        return jdbc.queryForObject("select count(*) from importacao_arquivo where sessao_id = ?::uuid", Long.class, sessao);
    }

    @Test
    void trialBarraLogoImportacaoEIaSemEfeitoEDeixaRemoverLerECancelar() throws Exception {
        // Antes do teste: uma logo e uma sessão aberta, para conferir o que segue livre.
        enviarLogo(200);
        String sessao = api.post(SESSOES, admin, null, 200).path("id").asString();

        direitos("TRIAL");
        assertThat(api.get("/eu", admin, 200).path("emTeste").asBoolean()).isTrue();

        // Logo: trocar é barrado e a gravada fica; remover passa.
        String logoAntes = api.get("/consultoria", admin, 200).path("marca").path("logoUrl").asString();
        assertForaDoTeste(enviarLogo(403));
        assertThat(api.get("/consultoria", admin, 200).path("marca").path("logoUrl").asString()).isEqualTo(logoAntes);
        assertThat(api.delete("/consultoria/marca/logo", admin, 200).path("logoUrl").isNull()).isTrue();
        assertForaDoTeste(enviarLogo(403));
        assertThat(api.get("/consultoria", admin, 200).path("marca").path("logoUrl").isNull()).isTrue();

        // Importação assistida: criar, enviar, ler (a rota que chama a IA) e gravar são barrados, sem gravar nada.
        long sessoesAntes = sessoes();
        assertForaDoTeste(api.post(SESSOES, admin, null, 403));
        assertThat(sessoes()).isEqualTo(sessoesAntes);
        assertForaDoTeste(api.post(SESSOES + "/" + sessao + "/textos", admin,
                Map.of("titulo", "Texto", "conteudo", "Treino A\n1. Supino reto - 4x10"), 403));
        assertForaDoTeste(enviarArquivo(HttpMethod.POST, SESSOES + "/" + sessao + "/arquivos", "plano.csv", "text/csv",
                "nome;peso\nFulano;80\n".getBytes(java.nio.charset.StandardCharsets.UTF_8), 403));
        assertThat(arquivos(sessao)).isZero();
        assertForaDoTeste(api.post(SESSOES + "/" + sessao + "/processar", admin, null, 403));
        assertThat(api.get(SESSOES + "/" + sessao, admin, 200).path("estado").asString()).isNotEqualTo("PROCESSANDO");
        assertForaDoTeste(api.post(SESSOES + "/" + sessao + "/confirmar", admin, Map.of("gruposIds", List.of(),
                "revisaoEsperada", 0, "hashPrevia", "", "chaveIdempotencia", UUID.randomUUID().toString()), 403));
        assertForaDoTeste(enviarArquivo(HttpMethod.POST, "/leituras?alvo=DIETA", "dieta.pdf", "application/pdf",
                "%PDF-1.4\n".getBytes(java.nio.charset.StandardCharsets.US_ASCII), 403));

        // Ler e descartar seguem livres.
        api.get(SESSOES, admin, 200);
        api.get("/importacoes/assistidas/apelidos", admin, 200);
        api.post(SESSOES + "/" + sessao + "/cancelar", admin, null, 200);
    }

    @Test
    void trialBarraODominioDeEmailProprioAntesDoProvedorEDeixaLer() throws Exception {
        direitos("TRIAL");
        String rota = "/consultoria/dominio-de-email";

        assertForaDoTeste(api.put(rota, admin, Map.of("dominio", "marca-ficticia.com.br", "endereco", "contato"), 403));
        assertForaDoTeste(api.post(rota + "/verificar", admin, Map.of(), 403));
        assertThat(api.get(rota, admin, 200).path("configurado").asBoolean()).isFalse();
        api.delete(rota, admin, 204);
    }

    /** A leitura de exame por IA manda o laudo ao provedor: fechada no teste grátis, pela equipe e pelo aluno, antes de qualquer efeito. */
    @Test
    void trialBarraALeituraDeExamePorIaPelaEquipeEPeloAluno() throws Exception {
        UUID alunoId = api.criarAluno(admin, "Aluno fictício");
        JsonNode aluno = api.convidarEEntrar(admin, alunoId);
        String exame = api.post("/alunos/" + alunoId + "/exames", admin, Map.of("dataColeta", LocalDate.now(Fuso.BRASILIA).toString()),
                201).path("id").asString();

        direitos("TRIAL");

        assertForaDoTeste(api.post("/alunos/" + alunoId + "/exames/" + exame + "/ler", admin, null, 403));
        assertForaDoTeste(api.post("/aluno/exames/" + exame + "/ler", aluno, null, 403));
        // Nada foi lido nem auditado.
        assertThat(jdbc.queryForObject("select count(*) from auditoria where acao = 'EXAME_LIDO_POR_IA' and entidade_id = ?::uuid",
                Long.class, exame)).isZero();
    }

    @Test
    void prazoDoTesteUsaMeiaNoiteDeBrasiliaEOEscopoDeConta() throws Exception {
        direitos("TRIAL");
        Instant antes = Instant.now();
        var prazo = api.get("/eu", admin, 200).path("prazoTeste");
        var fim = LocalDate.now(Fuso.BRASILIA).plusDays(4).atStartOfDay(Fuso.BRASILIA).toInstant();
        assertThat(Instant.parse(prazo.path("terminaEm").asString())).isEqualTo(fim);
        assertThat(Instant.parse(prazo.path("servidorEm").asString())).isBetween(antes, Instant.now());

        var aluno = api.convidarEEntrar(admin, api.criarAluno(admin, "Aluno fictício"));
        assertThat(api.get("/eu", aluno, 200).has("prazoTeste")).isFalse();
        assertThat(api.get("/eu", membroComPermissao("ALUNO_LER"), 200).has("prazoTeste")).isFalse();
        assertThat(api.get("/eu", membroComPermissao("CONTA_LER"), 200).has("prazoTeste")).isTrue();

        var fora = LocalDate.now(Fuso.BRASILIA).minusDays(1);
        contas.gravarDireitos(new DireitosLocais(consultoria, null, 2, "BLOQUEADA", false, "TESTE_ENCERRADO",
                fora, "TESTE", "Teste", Map.of(), List.of(), Instant.now()));
        var encerrado = api.get("/eu", admin, 200).path("prazoTeste");
        assertThat(Instant.parse(encerrado.path("terminaEm").asString()))
                .isEqualTo(fora.plusDays(1).atStartOfDay(Fuso.BRASILIA).toInstant());
    }

    private JsonNode membroComPermissao(String permissao) throws Exception {
        var perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + permissao, "permissoes", List.of(permissao)), 200);
        var convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil.path("id").asString()), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    @Test
    void ativaLiberaTudo() throws Exception {
        direitos("ATIVA");
        var eu = api.get("/eu", admin, 200);
        assertThat(eu.path("emTeste").asBoolean()).isFalse();
        assertThat(eu.has("prazoTeste")).isFalse();
        enviarLogo(200);
        String sessao = api.post(SESSOES, admin, null, 200).path("id").asString();
        api.post(SESSOES + "/" + sessao + "/textos", admin, Map.of("titulo", "Texto", "conteudo", "Treino A\n1. Supino reto - 4x10"), 200);
        assertThat(arquivos(sessao)).isEqualTo(1);
    }

    @Test
    void semLinhaDeDireitosLibera() throws Exception {
        assertThat(contas.direitos(consultoria)).isEmpty();
        assertThat(api.get("/eu", admin, 200).path("emTeste").asBoolean()).isFalse();
        enviarLogo(200);
        api.post(SESSOES, admin, null, 200);
    }
}
