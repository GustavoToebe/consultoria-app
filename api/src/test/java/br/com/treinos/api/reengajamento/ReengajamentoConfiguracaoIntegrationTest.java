package br.com.treinos.api.reengajamento;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * {@code GET/PUT /reengajamento/configuracao}: padrão desligado sem criar linha, versão (409), validação do texto e dos dias (400),
 * permissões dos lembretes de cobrança (403), auditoria só quando muda e isolamento entre consultorias. Dados fictícios.
 */
@AutoConfigureMockMvc
class ReengajamentoConfiguracaoIntegrationTest extends AbstractIntegrationTest {

    private static final String ROTA = "/reengajamento/configuracao";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    private ApiDeTeste api;
    private JsonNode admin;
    private UUID consultoria;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        consultoria = consultoriaDe(admin);
    }

    private UUID consultoriaDe(JsonNode login) {
        return jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                login.path("usuario").path("id").asString());
    }

    private static Map<String, Object> config(boolean ligado, int dias, String texto, Long versao) {
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("ligado", ligado);
        corpo.put("dias", dias);
        corpo.put("texto", texto);
        corpo.put("versao", versao);
        return corpo;
    }

    private int linhas(UUID c) {
        return jdbc.queryForObject("select count(*) from reengajamento_configuracao where consultoria_id = ?", Integer.class, c);
    }

    private int auditorias() {
        return jdbc.queryForObject("select count(*) from auditoria where consultoria_id = ? and acao = 'REENGAJAMENTO_CONFIGURADO'",
                Integer.class, consultoria);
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
    void padraoDesligadoSemCriarLinhaEVersaoConferida() throws Exception {
        JsonNode padrao = api.get(ROTA, admin, 200);
        assertThat(padrao.propertyNames()).containsExactlyInAnyOrder("ligado", "dias", "texto", "versao");
        assertThat(padrao.path("ligado").asBoolean()).isFalse();
        assertThat(padrao.path("dias").asInt()).isEqualTo(7);
        assertThat(padrao.path("texto").asString()).isEqualTo(TextoDoReengajamento.PADRAO);
        assertThat(padrao.path("versao").isNull()).isTrue();
        assertThat(linhas(consultoria)).isZero();

        // Criar com versão = alguém apagou: 409.
        api.put(ROTA, admin, config(true, 7, TextoDoReengajamento.PADRAO, 3L), 409);
        JsonNode criada = api.put(ROTA, admin, config(true, 14, "  Volte, {primeiro_nome}!  ", null), 200);
        assertThat(criada.path("ligado").asBoolean()).isTrue();
        assertThat(criada.path("dias").asInt()).isEqualTo(14);
        assertThat(criada.path("texto").asString()).isEqualTo("Volte, {primeiro_nome}!");
        long versao = criada.path("versao").asLong();
        assertThat(api.get(ROTA, admin, 200)).isEqualTo(criada);
        assertThat(auditorias()).isEqualTo(1);
        String resumo = jdbc.queryForObject("select resumo from auditoria where consultoria_id = ? "
                + "and acao = 'REENGAJAMENTO_CONFIGURADO'", String.class, consultoria);
        assertThat(resumo).isEqualTo("Configurou o reengajamento automático.").doesNotContain("Volte");

        // Sem versão ou versão velha: 409. Igual ao gravado: 200 sem auditoria nova. Mudou: auditoria nova.
        api.put(ROTA, admin, config(false, 14, "Volte, {primeiro_nome}!", null), 409);
        api.put(ROTA, admin, config(false, 14, "Volte, {primeiro_nome}!", versao + 1), 409);
        api.put(ROTA, admin, config(true, 14, "Volte, {primeiro_nome}!", versao), 200);
        assertThat(auditorias()).isEqualTo(1);
        JsonNode desligada = api.put(ROTA, admin, config(false, 14, "Volte, {primeiro_nome}!", versao), 200);
        assertThat(desligada.path("ligado").asBoolean()).isFalse();
        assertThat(auditorias()).isEqualTo(2);
        api.put(ROTA, admin, config(true, 14, "Volte, {primeiro_nome}!", versao), 409);
    }

    @Test
    void recusaTextoEDiasForaDaRegraCom400() throws Exception {
        for (Map<String, Object> ruim : java.util.List.of(
                config(true, 7, "Oi {outro}!", null),
                config(true, 7, "Oi <b>{primeiro_nome}</b>", null),
                config(true, 7, "a".repeat(301), null),
                config(true, 7, "   ", null),
                config(true, 0, TextoDoReengajamento.PADRAO, null),
                config(true, 10, TextoDoReengajamento.PADRAO, null),
                config(true, 30, TextoDoReengajamento.PADRAO, null),
                config(true, 91, TextoDoReengajamento.PADRAO, null))) {
            JsonNode erro = api.put(ROTA, admin, ruim, 400);
            assertThat(erro.path("codigo").asString()).isEqualTo("REENGAJAMENTO_INVALIDO");
            assertThat(erro.toString()).doesNotContain("outro").doesNotContain("<b>");
        }
        api.put(ROTA, admin, Map.of("ligado", true, "dias", 7), 400);
        assertThat(linhas(consultoria)).isZero();
        assertThat(api.put(ROTA, admin, config(true, 3, "a".repeat(300), null), 200).path("dias").asInt()).isEqualTo(3);
    }

    @Test
    void soOAdministradorLeEAltera() throws Exception {
        // Regra da Marca (decisão de 05/12): MARCA_ALTERAR e perfil Administrador, para ler e para mudar. O Financeiro não basta.
        JsonNode financeiro = membroCom(Set.of("ALUNO_LER", "FINANCEIRO_LER", "FINANCEIRO_ALTERAR"));
        api.get(ROTA, financeiro, 403);
        api.put(ROTA, financeiro, config(true, 7, TextoDoReengajamento.PADRAO, null), 403);

        // Tem a permissão, mas o perfil não é o Administrador (acesso total): também 403, como o PUT da Marca.
        JsonNode comMarca = membroCom(Set.of("ALUNO_LER", "MARCA_ALTERAR"));
        api.get(ROTA, comMarca, 403);
        api.put(ROTA, comMarca, config(true, 7, TextoDoReengajamento.PADRAO, null), 403);
        assertThat(linhas(consultoria)).isZero();

        api.get(ROTA, admin, 200);
        api.put(ROTA, admin, config(true, 7, TextoDoReengajamento.PADRAO, null), 200);
        assertThat(linhas(consultoria)).isEqualTo(1);
    }

    @Test
    void configuracaoDeOutraConsultoriaNaoVaza() throws Exception {
        api.put(ROTA, admin, config(true, 14, "Só da primeira, {primeiro_nome}.", null), 200);
        JsonNode outro = api.novoTreinador();
        JsonNode daOutra = api.get(ROTA, outro, 200);
        assertThat(daOutra.path("ligado").asBoolean()).isFalse();
        assertThat(daOutra.path("dias").asInt()).isEqualTo(7);
        assertThat(daOutra.path("versao").isNull()).isTrue();
        // Criar na outra não mexe na primeira.
        api.put(ROTA, outro, config(false, 3, TextoDoReengajamento.PADRAO, null), 200);
        assertThat(api.get(ROTA, admin, 200).path("dias").asInt()).isEqualTo(14);
        assertThat(linhas(consultoriaDe(outro))).isEqualTo(1);
        assertThat(linhas(consultoria)).isEqualTo(1);
    }
}
