package br.com.treinos.api.comunidade;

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
import tools.jackson.databind.node.ObjectNode;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Redes do aluno no perfil da Comunidade (V129): o colega só as recebe com a opção do dono ligada em Meus dados, dono maior de
 * idade, perfil não reservado, ativo e não anonimizado, da mesma consultoria; senão o campo {@code redes} fica ausente. O próprio aluno sempre as vê e
 * a ficha do treinador não muda. Só dados fictícios.
 */
@AutoConfigureMockMvc
class RedesNaComunidadeIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    private ApiDeTeste api;
    private JsonNode admin;
    private UUID alunoA;
    private JsonNode loginA;
    private JsonNode loginB;
    private UUID usuarioA;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        alunoA = api.criarAluno(admin, "Ana Fictícia Redes");
        UUID alunoB = api.criarAluno(admin, "Beto Fictício Redes");
        loginA = api.convidarEEntrar(admin, alunoA);
        loginB = api.convidarEEntrar(admin, alunoB);
        usuarioA = jdbc.queryForObject("select usuario_id from aluno where id = ?", UUID.class, alunoA);
        // A é adulta (as redes só saem ao colega de maior de idade) e escolhe deixar o perfil visível.
        jdbc.update("update aluno set perfil_reservado = false, data_nascimento = ? where id = ?",
                LocalDate.now(Fuso.BRASILIA).minusYears(30), alunoA);
        Map<String, Object> redes = new LinkedHashMap<>();
        redes.put("instagram", "@ana_redes_ficticia");
        redes.put("telegram", "@ana_tg_ficticia");
        meusDados(loginA, redes, 200);
    }

    /** PUT de Meus dados relendo o que já está gravado (o PUT substitui as redes), mais {@code extra}. */
    private JsonNode meusDados(JsonNode login, Map<String, Object> extra, int esperado) throws Exception {
        JsonNode atual = api.get("/aluno/meus-dados", login, 200);
        Map<String, Object> corpo = new LinkedHashMap<>();
        for (String campo : new String[]{"telefone", "sexo", "instagram", "tiktok", "youtube", "facebook", "linkedin", "telegram"}) {
            JsonNode v = atual.path(campo);
            corpo.put(campo, v.isString() ? v.asString() : null);
        }
        corpo.put("versao", atual.get("versao").asLong());
        corpo.putAll(extra);
        return api.put("/aluno/meus-dados", login, corpo, esperado);
    }

    private void opcao(Object valor) throws Exception {
        Map<String, Object> extra = new LinkedHashMap<>();
        extra.put("mostrarRedesNaComunidade", valor);
        meusDados(loginA, extra, 200);
    }

    private JsonNode perfilDeA(JsonNode quemVe) throws Exception {
        return api.get("/aluno/comunidade/perfis/" + usuarioA, quemVe, 200);
    }

    private String erroNormalizado(String caminho, JsonNode login) throws Exception {
        ObjectNode erro = (ObjectNode) api.get(caminho, login, 404);
        erro.remove("timestamp");
        erro.remove("requestId");
        erro.remove("path");
        return erro.toString();
    }

    @Test
    void colegaSoRecebeAsRedesComAOpcaoLigadaEMudaNaHora() throws Exception {
        assertThat(api.get("/aluno/meus-dados", loginA, 200).get("mostrarRedesNaComunidade").asBoolean()).isFalse();
        JsonNode desligado = perfilDeA(loginB);
        assertThat(desligado.has("redes")).isFalse();
        assertThat(desligado.has("patente")).isTrue(); // o perfil é visível: só as redes ficam de fora
        assertThat(desligado.toString()).doesNotContain("ana_redes_ficticia").doesNotContain("ana_tg_ficticia");

        opcao(true);
        JsonNode redes = perfilDeA(loginB).get("redes");
        assertThat(redes.get("instagram").asString()).isEqualTo("ana_redes_ficticia");
        assertThat(redes.get("telegram").asString()).isEqualTo("https://t.me/ana_tg_ficticia");
        // Só as preenchidas.
        assertThat(redes.has("tiktok")).isFalse();
        assertThat(redes.has("youtube")).isFalse();

        opcao(false);
        assertThat(perfilDeA(loginB).has("redes")).isFalse();

        // Ligada, mas sem nenhuma rede: ausente, nunca {}.
        Map<String, Object> semRedes = new LinkedHashMap<>();
        semRedes.put("instagram", null);
        semRedes.put("telegram", null);
        semRedes.put("mostrarRedesNaComunidade", true);
        meusDados(loginA, semRedes, 200);
        assertThat(perfilDeA(loginB).has("redes")).isFalse();
    }

    @Test
    void proprioAlunoSempreVeEReservadoNaoMostraAoColega() throws Exception {
        assertThat(perfilDeA(loginA).get("redes").get("instagram").asString()).isEqualTo("ana_redes_ficticia");

        opcao(true);
        jdbc.update("update aluno set perfil_reservado = true where id = ?", alunoA);
        JsonNode reservado = perfilDeA(loginB);
        assertThat(reservado.get("reservado").asBoolean()).isTrue();
        assertThat(reservado.has("redes")).isFalse();
        assertThat(reservado.toString()).doesNotContain("ana_redes_ficticia");
    }

    @Test
    void menorOuSemDataDeNascimentoNaoMostraAsRedesMesmoComPerfilVisivel() throws Exception {
        opcao(true);
        jdbc.update("update aluno set data_nascimento = ? where id = ?", LocalDate.now(Fuso.BRASILIA).minusYears(15), alunoA);
        JsonNode menor = perfilDeA(loginB);
        assertThat(menor.has("patente")).isTrue(); // perfil_reservado = false: o perfil aparece, só as redes não
        assertThat(menor.has("redes")).isFalse();
        assertThat(menor.toString()).doesNotContain("ana_redes_ficticia").doesNotContain("ana_tg_ficticia");
        assertThat(perfilDeA(loginA).get("redes").get("instagram").asString()).isEqualTo("ana_redes_ficticia");

        jdbc.update("update aluno set data_nascimento = null where id = ?", alunoA);
        assertThat(perfilDeA(loginB).has("redes")).isFalse();
    }

    @Test
    void inativoSemAnonimizarDaOMesmo404() throws Exception {
        opcao(true);
        String inexistente = erroNormalizado("/aluno/comunidade/perfis/" + UUID.randomUUID(), loginB);
        api.patch("/alunos/" + alunoA + "/situacao", admin, Map.of("ativo", false), 200);
        assertThat(erroNormalizado("/aluno/comunidade/perfis/" + usuarioA, loginB)).isEqualTo(inexistente);
    }

    @Test
    void outraConsultoriaEAnonimizadoNuncaRecebem() throws Exception {
        opcao(true);
        JsonNode outroAdmin = api.novoTreinador();
        JsonNode deFora = api.convidarEEntrar(outroAdmin, api.criarAluno(outroAdmin, "Caio Fictício de Fora"));
        String inexistente = erroNormalizado("/aluno/comunidade/perfis/" + UUID.randomUUID(), loginB);
        assertThat(erroNormalizado("/aluno/comunidade/perfis/" + usuarioA, deFora)).isEqualTo(inexistente);

        JsonNode exportado = api.get("/alunos/" + alunoA + "/exportacao", admin, 200).get("comunidade").get("perfil");
        assertThat(exportado.get("mostrarRedesNaComunidade").asBoolean()).isTrue();

        api.patch("/alunos/" + alunoA + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + alunoA + "/anonimizar", admin, Map.of("nomeConfirmado", "Ana Fictícia Redes"), 200);
        assertThat(erroNormalizado("/aluno/comunidade/perfis/" + usuarioA, loginB)).isEqualTo(inexistente);
        assertThat(jdbc.queryForObject("select redes_na_comunidade from aluno where id = ?", Boolean.class, alunoA)).isFalse();
    }

    @Test
    void treinadorContinuaVendoNaFichaComOpcaoDesligada() throws Exception {
        JsonNode ficha = api.get("/alunos/" + alunoA, admin, 200);
        assertThat(ficha.get("instagram").asString()).isEqualTo("ana_redes_ficticia");
        assertThat(ficha.has("mostrarRedesNaComunidade")).isFalse(); // a ficha não muda
    }

    @Test
    void putParcialAusenteMantemNuloDesligaEOutroTipoDa422() throws Exception {
        long antes = api.get("/aluno/meus-dados", loginA, 200).get("versao").asLong();
        opcao(true);
        // Preferência: não sobe a versão do cadastro (a ficha aberta pelo treinador não leva 409 por isso).
        assertThat(api.get("/aluno/meus-dados", loginA, 200).get("versao").asLong()).isEqualTo(antes);

        // Ausente mantém (o PUT sem o campo, como o app antigo manda).
        JsonNode semCampo = meusDados(loginA, Map.of(), 200);
        assertThat(semCampo.get("mostrarRedesNaComunidade").asBoolean()).isTrue();

        for (Object ruim : new Object[]{"true", 1}) {
            Map<String, Object> extra = new LinkedHashMap<>();
            extra.put("mostrarRedesNaComunidade", ruim);
            JsonNode erro = meusDados(loginA, extra, 422);
            assertThat(erro.get("codigo").asString()).isEqualTo("ALUNO_INVALIDO");
            assertThat(erro.get("fieldErrors").get(0).get("field").asString()).isEqualTo("mostrarRedesNaComunidade");
        }
        assertThat(api.get("/aluno/meus-dados", loginA, 200).get("mostrarRedesNaComunidade").asBoolean()).isTrue();

        opcao(null);
        assertThat(api.get("/aluno/meus-dados", loginA, 200).get("mostrarRedesNaComunidade").asBoolean()).isFalse();

        // Só a opção mudou: auditoria com o resumo fixo de Meus dados, sem rede nenhuma.
        String resumos = jdbc.queryForList("select resumo from auditoria where acao = 'ALUNO_DADOS_ALTERADOS_PELO_ALUNO' and entidade_id = ?::uuid",
                String.class, alunoA.toString()).toString();
        assertThat(resumos).contains("O aluno atualizou os próprios dados cadastrais.")
                .doesNotContain("ana_redes_ficticia").doesNotContain("ana_tg_ficticia");
        assertThat(jdbc.queryForObject("select count(*) from auditoria where acao = 'ALUNO_DADOS_ALTERADOS_PELO_ALUNO' and entidade_id = ?::uuid",
                Integer.class, alunoA.toString())).isEqualTo(3); // redes no preparo, ligar e desligar
    }
}
