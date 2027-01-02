package br.com.treinos.api.ciclo;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** O que a equipe lê em cada nível, campo a campo no JSON, os momentos e o consentimento 2. Dados fictícios. */
@AutoConfigureMockMvc
class CicloPrivacidadeIntegrationTest extends AbstractIntegrationTest {

    private static final String NOTA = "sentinela-da-observacao";
    private static final String FECHADO = "{\"situacao\":\"NAO_COMPARTILHA\"}";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;

    private ApiDeTeste api;
    private JsonNode treinador;
    private UUID aluna;
    private JsonNode login;
    private LocalDate hoje;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        aluna = api.criarAluno(treinador, "Aluna Fictícia Privacidade");
        login = api.convidarEEntrar(treinador, aluna);
        sexo("FEMININO");
        hoje = LocalDate.now(Fuso.BRASILIA);
    }

    // ---- os três níveis ----

    @Test
    void cadaNivelDevolveSoOsCamposDele() throws Exception {
        comDados("TUDO");
        JsonNode tudo = daEquipe();
        assertThat(tudo.propertyNames()).containsExactlyInAnyOrder("situacao", "momento", "duracaoHabitual", "mostrarFases",
                "registros", "dias", "momentos");
        assertThat(tudo.path("dias").get(0).path("observacao").asString()).isEqualTo(NOTA);
        assertThat(tudo.path("momentos")).hasSize(1);
        assertThat(exportadoPelaEquipe()).isEqualTo(tudo);

        nivel("MOMENTO_E_FASE", 200);
        JsonNode fase = daEquipe();
        assertThat(fase.propertyNames()).containsExactlyInAnyOrder("situacao", "momento", "duracaoHabitual", "mostrarFases", "registros");
        assertThat(fase.path("momento").propertyNames()).containsExactlyInAnyOrder("tipo", "inicio");
        assertThat(fase.path("momento").path("tipo").asString()).isEqualTo("CICLO_NATURAL");
        assertThat(fase.path("registros")).hasSize(1);
        assertThat(fase.path("registros").get(0).propertyNames()).containsExactlyInAnyOrder("inicio", "fim");
        assertThat(fase.toString()).doesNotContain(NOTA, "CANSACO", "FORTE", "INTENSO");
        assertThat(exportadoPelaEquipe()).isEqualTo(fase);
        assertThat(api.get("/alunos/" + aluna + "/exportacao", treinador, 200).toString()).doesNotContain(NOTA, "CANSACO");

        nivel("NADA", 200);
        assertThat(daEquipe().toString()).isEqualTo(FECHADO);
        assertThat(exportadoPelaEquipe().toString()).isEqualTo(FECHADO);
        // Para ela nada muda.
        JsonNode dela = api.get("/aluno/ciclo", login, 200);
        assertThat(dela.path("dias")).hasSize(1);
        assertThat(dela.path("compartilhamento").asString()).isEqualTo("NADA");
    }

    @Test
    void nadaEIgualAQuemNuncaLigou() throws Exception {
        JsonNode exportadoAntes = api.get("/alunos/" + aluna + "/exportacao", treinador, 200);
        assertThat(daEquipe().toString()).isEqualTo(FECHADO);
        JsonNode fichaAntes = api.get("/alunos/" + aluna, treinador, 200);
        int auditoriaAntes = api.get("/auditoria", treinador, 200).path("total").asInt();

        comDados("NADA");
        momento("PUT", momentoAtual(), "MENOPAUSA", hoje, 200);
        api.put("/aluno/ciclo/configuracao", login, Map.of("mostrarFases", false), 200);
        assertThat(daEquipe().toString()).isEqualTo(FECHADO);
        // A ficha inteira, com a versão: se ela subisse, o treinador saberia que algo foi gravado.
        assertThat(api.get("/alunos/" + aluna, treinador, 200)).isEqualTo(fichaAntes);
        JsonNode exportadoDepois = api.get("/alunos/" + aluna + "/exportacao", treinador, 200);
        assertThat(exportadoDepois.path("cicloMenstrual")).isEqualTo(exportadoAntes.path("cicloMenstrual"));
        assertThat(exportadoDepois.path("cadastro")).isEqualTo(exportadoAntes.path("cadastro"));
        assertThat(exportadoDepois.propertyNames()).isEqualTo(exportadoAntes.propertyNames());

        api.post("/aluno/ciclo/desativar", login, Map.of(), 200);
        api.delete("/aluno/ciclo", login, 204);
        assertThat(api.get("/alunos/" + aluna, treinador, 200)).isEqualTo(fichaAntes);
        // Duas exportações da equipe entraram na auditoria; do ciclo, nada.
        JsonNode auditoria = api.get("/auditoria", treinador, 200);
        assertThat(auditoria.path("total").asInt()).isEqualTo(auditoriaAntes + 1);
        assertThat(auditoria.toString()).doesNotContain("CICLO_", "ciclo");
    }

    @Test
    void fichaSalvaPelaEquipeNoMeioNaoRegravaONivel() throws Exception {
        comDados("TUDO");
        JsonNode ficha = api.get("/alunos/" + aluna, treinador, 200);
        nivel("NADA", 200);
        api.put("/alunos/" + aluna, treinador, Map.of("nome", ficha.path("nome").asString(), "versao", ficha.path("versao").asLong(),
                "diasAtualizacao", 21), 200);
        assertThat(daEquipe().toString()).isEqualTo(FECHADO);
    }

    @Test
    void semPermissaoOuDeOutraConsultoriaNaoLe() throws Exception {
        comDados("TUDO");
        api.get("/alunos/" + aluna + "/ciclo", api.novoTreinador(), 404);
        api.get("/alunos/" + aluna + "/ciclo", login, 403);
        assertThat(api.get("/aluno/ciclo/exportacao", treinador, 403).toString()).doesNotContain(NOTA);
    }

    // ---- energia, sono e humor (E3) ----

    @Test
    void energiaSonoEHumorSeguemOCorteDosRegistros() throws Exception {
        comDados("TUDO");
        dia(Map.of("energia", "ALTA", "sono", "RUIM", "humor", "ANSIOSA", "sintomas", List.of("ONDAS_DE_CALOR", "SUOR_NOTURNO")), 200);
        JsonNode tudo = daEquipe().path("dias").get(0);
        assertThat(tudo.path("energia").asString()).isEqualTo("ALTA");
        assertThat(tudo.path("sono").asString()).isEqualTo("RUIM");
        assertThat(tudo.path("humor").asString()).isEqualTo("ANSIOSA");
        assertThat(exportadoPelaEquipe().path("dias").get(0)).isEqualTo(tudo);

        for (String nivel : List.of("MOMENTO_E_FASE", "NADA")) {
            nivel(nivel, 200);
            for (JsonNode lido : List.of(daEquipe(), exportadoPelaEquipe())) {
                assertThat(lido.toString()).as(nivel).doesNotContain("energia", "sono", "humor", "ANSIOSA", "ONDAS_DE_CALOR");
            }
        }
        // O arquivo dela sai completo (D2).
        assertThat(api.get("/aluno/ciclo/exportacao", login, 200).path("dias").get(0).path("humor").asString()).isEqualTo("ANSIOSA");
    }

    @Test
    void diaSoComEnergiaMudaEValida() throws Exception {
        api.post("/aluno/ciclo/ativar", login, ApiDeTeste.ligarOCiclo("TUDO"), 200);
        assertThat(dia(Map.of("energia", "BAIXA"), 200).path("energia").asString()).isEqualTo("BAIXA");
        // Mudar só a energia grava; o que não vem sai.
        assertThat(dia(Map.of("energia", "MEDIA"), 200).path("energia").asString()).isEqualTo("MEDIA");
        JsonNode so = dia(Map.of("sono", "BOM"), 200);
        assertThat(so.path("energia").isNull()).isTrue();
        assertThat(so.path("sono").asString()).isEqualTo("BOM");
        assertThat(banco.queryForObject("select energia is null and sono = 'BOM' from ciclo_dia where aluno_id = ?", Boolean.class, aluna)).isTrue();
        assertThat(dia(Map.of("humor", "PARA_BAIXO"), 200).path("humor").asString()).isEqualTo("PARA_BAIXO");

        for (String campo : List.of("energia", "sono", "humor")) {
            JsonNode recusa = dia(Map.of(campo, "SENTINELA"), 422);
            assertThat(codigo(recusa)).isEqualTo("CICLO_INVALIDO");
            assertThat(recusa.path("fieldErrors").get(0).path("field").asString()).isEqualTo(campo);
            assertThat(recusa.toString()).doesNotContain("SENTINELA");
        }
    }

    @Test
    void energiaSonoEHumorPedemOTextoAtual() throws Exception {
        comoNoTextoAntigo();
        for (Map<String, Object> novo : List.<Map<String, Object>>of(Map.of("energia", "ALTA"), Map.of("sono", "BOM"), Map.of("humor", "BEM"))) {
            assertThat(codigo(dia(novo, 409))).isEqualTo("CICLO_CONSENTIMENTO_DESATUALIZADO");
        }
        // Quem não revisou segue registrando o que já registrava, inclusive os sintomas novos e os antigos.
        dia(Map.of("fluxo", "LEVE", "sintomas", List.of("CANSACO", "SUOR_NOTURNO")), 200);
    }

    // ---- momentos ----

    @ParameterizedTest
    @EnumSource(TipoDeMomento.class)
    void soOCicloNaturalMostraDatasNoNivelDoMeio(TipoDeMomento tipo) throws Exception {
        comDados("MOMENTO_E_FASE");
        if (tipo != TipoDeMomento.CICLO_NATURAL) {
            momento("PUT", momentoAtual(), tipo.name(), hoje, 200);
        }
        JsonNode lido = daEquipe();
        assertThat(lido.path("momento").path("tipo").asString()).isEqualTo(tipo.name());
        assertThat(lido.path("registros")).hasSize(tipo == TipoDeMomento.CICLO_NATURAL ? 1 : 0);
        // O lembrete genérico vale em qualquer momento.
        assertThat(api.get("/aluno/preferencias-de-push", login, 200).path("lembreteDisponivel").asBoolean()).isTrue();

        nivel("TUDO", 200);
        assertThat(daEquipe().path("registros")).hasSize(1);
    }

    @Test
    void aEquipeSoVeAsDatasDoPeriodoNaturalEmCurso() throws Exception {
        comDados("MOMENTO_E_FASE"); // menstruação de 4 a 2 dias atrás, natural desde hoje: antes do primeiro momento conta como natural
        assertThat(daEquipe().path("registros")).hasSize(1);
        UUID gestante = UUID.randomUUID();
        momento("POST", gestante, "GESTANTE", hoje.minusDays(1), 200);
        assertThat(daEquipe().path("registros")).isEmpty();
        assertThat(daEquipe().path("momento").path("tipo").asString()).isEqualTo("CICLO_NATURAL");
        momento("DELETE", gestante, null, null, 200);
        assertThat(daEquipe().path("registros")).hasSize(1);
    }

    @Test
    void momentosReenvioConflitoDonoEUnico() throws Exception {
        comDados("NADA");
        UUID id = UUID.randomUUID();
        momento("POST", id, "ANTICONCEPCIONAL_HORMONAL", LocalDate.of(2005, 3, 1), 200);
        assertThat(momento("POST", id, "ANTICONCEPCIONAL_HORMONAL", LocalDate.of(2005, 3, 1), 200).path("momentos")).hasSize(2);
        assertThat(codigo(momento("POST", id, "GESTANTE", LocalDate.of(2005, 3, 1), 409))).isEqualTo("CONFLITO_EDICAO");
        assertThat(codigo(momento("POST", UUID.randomUUID(), "GESTANTE", hoje, 409))).isEqualTo("CICLO_MOMENTO_REPETIDO");
        assertThat(codigo(momento("PUT", id, "GESTANTE", hoje, 409))).isEqualTo("CICLO_MOMENTO_REPETIDO");
        momento("PUT", UUID.randomUUID(), "GESTANTE", hoje, 404);
        momento("POST", UUID.randomUUID(), "GESTANTE", hoje.plusDays(1), 422);
        momento("POST", UUID.randomUUID(), "OUTRO", hoje.minusDays(9), 422);

        UUID outra = api.criarAluno(treinador, "Aluna Fictícia Outra");
        JsonNode loginDaOutra = api.convidarEEntrar(treinador, outra);
        sexo(treinador, outra, "FEMININO");
        api.post("/aluno/ciclo/ativar", loginDaOutra, ApiDeTeste.ligarOCiclo("NADA"), 200);
        api.put("/aluno/ciclo/momentos/" + id, loginDaOutra, corpoDoMomento(id, "GESTANTE", hoje.minusDays(3)), 404);
        api.post("/aluno/ciclo/momentos", loginDaOutra, corpoDoMomento(id, "GESTANTE", hoje.minusDays(3)), 404);
        api.delete("/aluno/ciclo/momentos/" + id, loginDaOutra, 404);
        assertThat(banco.queryForObject("select tipo from ciclo_momento where id = ?", String.class, id)).isEqualTo("ANTICONCEPCIONAL_HORMONAL");

        JsonNode restou = momento("DELETE", id, null, null, 200);
        momento("DELETE", id, null, null, 200);
        assertThat(restou.path("momentos")).hasSize(1);
        UUID unico = UUID.fromString(restou.path("momentos").get(0).path("id").asString());
        assertThat(codigo(momento("DELETE", unico, null, null, 409))).isEqualTo("CICLO_MOMENTO_UNICO");
    }

    /** Desligada ela não tem como informar o fim antes: ligar em outro momento passa, e o fim entra logo depois. */
    @Test
    void ligarDeNovoComMenstruacaoAbertaEmOutroMomento() throws Exception {
        api.post("/aluno/ciclo/ativar", login, ApiDeTeste.ligarOCiclo("MOMENTO_E_FASE"), 200);
        UUID registro = UUID.randomUUID();
        api.post("/aluno/ciclo/registros", login, Map.of("id", registro, "inicio", hoje.minusDays(3).toString()), 200);
        api.post("/aluno/ciclo/desativar", login, Map.of(), 200);

        Map<String, Object> corpo = new HashMap<>(ApiDeTeste.ligarOCiclo("MOMENTO_E_FASE"));
        corpo.put("momento", Map.of("id", UUID.randomUUID(), "tipo", "GESTANTE", "inicio", hoje.toString()));
        api.post("/aluno/ciclo/ativar", login, corpo, 200);
        assertThat(daEquipe().path("registros")).isEmpty();
        api.put("/aluno/ciclo/registros/" + registro, login,
                Map.of("id", registro, "inicio", hoje.minusDays(3).toString(), "fim", hoje.toString()), 200);
    }

    @Test
    void menstruacaoAbertaEForaDoCicloNatural() throws Exception {
        api.post("/aluno/ciclo/ativar", login, ApiDeTeste.ligarOCiclo("NADA"), 200);
        UUID registro = UUID.randomUUID();
        api.post("/aluno/ciclo/registros", login, Map.of("id", registro, "inicio", hoje.minusDays(3).toString()), 200);
        assertThat(codigo(momento("POST", UUID.randomUUID(), "GESTANTE", hoje.minusDays(1), 200))).isEmpty(); // o atual segue natural
        UUID atual = momentoAtual();
        assertThat(codigo(momento("PUT", atual, "GESTANTE", hoje, 409))).isEqualTo("CICLO_EM_ANDAMENTO");
        assertThat(banco.queryForObject("select tipo from ciclo_momento where id = ?", String.class, atual)).isEqualTo("CICLO_NATURAL");

        api.put("/aluno/ciclo/registros/" + registro, login,
                Map.of("id", registro, "inicio", hoje.minusDays(3).toString(), "fim", hoje.minusDays(2).toString()), 200);
        momento("PUT", atual, "GESTANTE", hoje, 200);
        assertThat(codigo(api.post("/aluno/ciclo/registros", login,
                Map.of("id", UUID.randomUUID(), "inicio", hoje.toString(), "fim", hoje.toString()), 409))).isEqualTo("CICLO_FORA_DO_MOMENTO");
        // Um período antigo, do tempo natural, entra com o fim; em andamento, não.
        api.post("/aluno/ciclo/registros", login, Map.of("id", UUID.randomUUID(), "inicio", hoje.minusDays(40).toString()), 422);
        api.post("/aluno/ciclo/registros", login,
                Map.of("id", UUID.randomUUID(), "inicio", hoje.minusDays(40).toString(), "fim", hoje.minusDays(36).toString()), 200);
        // Corrigir o fim do que já estava gravado continua valendo. O fluxo do dia também.
        api.put("/aluno/ciclo/registros/" + registro, login,
                Map.of("id", registro, "inicio", hoje.minusDays(3).toString(), "fim", hoje.minusDays(3).toString()), 200);
        api.put("/aluno/ciclo/dias", login, noDia(hoje, Map.of("id", UUID.randomUUID(), "fluxo", "SANGRAMENTO_LEVE")), 200);
    }

    // ---- consentimento 2 ----

    @Test
    void ligarExigeOTextoAtualOMomentoEONivel() throws Exception {
        assertThat(codigo(api.post("/aluno/ciclo/ativar", login, Map.of("consentimentoVersao", 1), 409)))
                .isEqualTo("CICLO_CONSENTIMENTO_DESATUALIZADO");
        for (String falta : List.of("momento", "compartilhamento")) {
            Map<String, Object> corpo = new HashMap<>(ApiDeTeste.ligarOCiclo("TUDO"));
            corpo.remove(falta);
            JsonNode recusa = api.post("/aluno/ciclo/ativar", login, corpo, 422);
            assertThat(codigo(recusa)).isEqualTo("CICLO_INVALIDO");
            assertThat(recusa.path("fieldErrors").get(0).path("field").asString()).isEqualTo(falta);
        }
        assertThat(api.get("/aluno/ciclo", login, 200).path("ativo").asBoolean()).isFalse();
        Map<String, Object> pedido = ApiDeTeste.ligarOCiclo("MOMENTO_E_FASE");
        api.post("/aluno/ciclo/ativar", login, pedido, 200);
        assertThat(api.post("/aluno/ciclo/ativar", login, pedido, 200).path("momentos")).hasSize(1);
        assertThat(banco.queryForObject("select ciclo_consentimento_em is not null from aluno where id = ?", Boolean.class, aluna)).isTrue();
    }

    @Test
    void quemJaUsavaNaoMostraNadaAEquipeAteEscolherERevisaSemPerder() throws Exception {
        comoNoTextoAntigo();
        JsonNode antes = api.get("/aluno/ciclo", login, 200);
        assertThat(antes.path("revisaoPendente").asBoolean()).isTrue();
        assertThat(antes.path("compartilhamento").asString()).isEqualTo("NADA");
        assertThat(antes.has("compartilhamentoEm")).isFalse();
        assertThat(antes.path("mostrarConvite").asBoolean()).isFalse();
        assertThat(antes.path("avisoDeRevisaoNoInicio").asBoolean()).isTrue();
        // O aviso do Início aparece uma vez; a revisão continua pendente na tela do ciclo.
        api.post("/aluno/ciclo/convite/dispensar", login, Map.of(), 204);
        JsonNode visto = api.get("/aluno/ciclo", login, 200);
        assertThat(visto.path("avisoDeRevisaoNoInicio").asBoolean()).isFalse();
        assertThat(visto.path("revisaoPendente").asBoolean()).isTrue();
        assertThat(daEquipe().toString()).isEqualTo(FECHADO);
        assertThat(dataGravada()).isNull();

        assertThat(codigo(momento("POST", UUID.randomUUID(), "GESTANTE", hoje, 409))).isEqualTo("CICLO_CONSENTIMENTO_DESATUALIZADO");
        assertThat(codigo(nivel("TUDO", 409))).isEqualTo("CICLO_CONSENTIMENTO_DESATUALIZADO");
        nivel("NADA", 200);
        assertThat(codigo(nivel("MOMENTO_E_FASE", 409))).isEqualTo("CICLO_CONSENTIMENTO_DESATUALIZADO");
        assertThat(codigo(nivel("QUALQUER", 422))).isEqualTo("CICLO_INVALIDO");

        String ligadaEm = banco.queryForObject("select ciclo_ativado_em::text from aluno where id = ?", String.class, aluna);
        JsonNode revisado = api.post("/aluno/ciclo/ativar", login, ApiDeTeste.ligarOCiclo("MOMENTO_E_FASE"), 200);
        assertThat(revisado.path("revisaoPendente").asBoolean()).isFalse();
        assertThat(revisado.path("duracaoHabitual").asInt()).isEqualTo(29);
        assertThat(revisado.path("registros")).hasSize(1);
        assertThat(revisado.path("dias")).hasSize(1);
        assertThat(banco.queryForObject("select ciclo_ativado_em::text from aluno where id = ?", String.class, aluna)).isEqualTo(ligadaEm);
        assertThat(daEquipe().path("registros")).hasSize(1);
        nivel("TUDO", 200);
    }

    @Test
    void semADataDaEscolhaAEquipeNaoVeNada() throws Exception {
        comDados("TUDO");
        banco.update("update aluno set ciclo_compartilhamento_em = null where id = ?", aluna);
        assertThat(daEquipe().toString()).isEqualTo(FECHADO);
        assertThat(exportadoPelaEquipe().toString()).isEqualTo(FECHADO);
        JsonNode dela = api.get("/aluno/ciclo", login, 200);
        assertThat(dela.path("compartilhamento").asString()).isEqualTo("NADA");
        assertThat(dela.path("revisaoPendente").asBoolean()).isTrue();
        assertThat(dela.path("dias")).hasSize(1);
        api.post("/aluno/ciclo/ativar", login, ApiDeTeste.ligarOCiclo("TUDO"), 200);
        assertThat(daEquipe().path("dias")).hasSize(1);
        // Data sem nível (estado que nenhuma rota grava) também fecha, nunca abre.
        banco.update("update aluno set ciclo_compartilhamento = null where id = ?", aluna);
        assertThat(daEquipe().toString()).isEqualTo(FECHADO);
    }

    // ---- a autorização: o nível que ela escolheu, com a data (E4) ----

    @Test
    void aEscolhaTemDataQueSoElaLeEValeNaLeituraSeguinte() throws Exception {
        comDados("TUDO");
        assertThat(api.get("/aluno/ciclo", login, 200).path("compartilhamentoEm").isString()).isTrue();
        assertThat(api.get("/aluno/ciclo/exportacao", login, 200).path("compartilhamentoEm").isString()).isTrue();
        // A equipe não lê a data: nem na ficha, nem no ciclo, nem no arquivo, em nível nenhum.
        for (String nivel : List.of("TUDO", "MOMENTO_E_FASE", "NADA")) {
            nivel(nivel, 200);
            assertThat(daEquipe().toString() + api.get("/alunos/" + aluna, treinador, 200)
                    + api.get("/alunos/" + aluna + "/exportacao", treinador, 200)).as(nivel).doesNotContain("compartilhamento");
        }

        dataDaEscolha("2020-01-01 12:00:00+00");
        nivel("NADA", 200); // o mesmo nível não muda a data
        api.post("/aluno/ciclo/ativar", login, ApiDeTeste.ligarOCiclo("NADA"), 200);
        assertThat(dataGravada()).startsWith("2020-01-01");
        nivel("TUDO", 200); // autorizou de novo: data de agora
        assertThat(dataGravada()).doesNotStartWith("2020-01-01");
        assertThat(daEquipe().path("dias")).hasSize(1);
        nivel("MOMENTO_E_FASE", 200); // revogou: a leitura seguinte já não tem os dias
        assertThat(daEquipe().has("dias")).isFalse();

        api.post("/aluno/ciclo/desativar", login, Map.of(), 200);
        assertThat(dataGravada()).isNull();
    }

    @Test
    void comATravaDosProprioNaoLeOCicloDaAlunaDeOutro() throws Exception {
        comDados("TUDO");
        JsonNode perfil = api.post("/perfis", treinador, Map.of("nome", "Perfil ciclo " + UUID.randomUUID(), "soAlunosProprios", true,
                "permissoes", List.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "ALUNO_EXPORTAR")), 200);
        JsonNode convite = api.post("/usuarios/convites", treinador, Map.of("nome", "Membro fictício", "email",
                ApiDeTeste.emailUnico("membro"), "perfilId", perfil.path("id").asString()), 200);
        JsonNode travado = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        assertThat(api.get("/alunos/" + aluna + "/ciclo", travado, 404).toString()).doesNotContain(NOTA);
        assertThat(api.get("/alunos/" + aluna + "/exportacao", travado, 404).toString()).doesNotContain(NOTA);
    }

    // ---- desligar, trocar o sexo, apagar e baixar ----

    @Test
    void sexoTrocadoDesligaEVoltarPedeAceiteNovo() throws Exception {
        comDados("TUDO");
        banco.update("update usuario set push_lembrete_diario = true where aluno_id = ?", aluna);
        sexo("OUTRO");
        assertThat(daEquipe().toString()).isEqualTo("{\"situacao\":\"INDISPONIVEL\"}");
        assertThat(api.get("/aluno/ciclo", login, 200).toString()).isEqualTo("{\"disponivel\":false}");
        assertThat(banco.queryForObject("select push_lembrete_diario from usuario where aluno_id = ?", Boolean.class, aluna)).isFalse();
        // Ela ainda baixa o que é dela.
        assertThat(api.get("/aluno/ciclo/exportacao", login, 200).toString()).contains(NOTA);

        sexo("FEMININO");
        assertThat(daEquipe().toString()).isEqualTo(FECHADO);
        assertThat(codigo(nivel("TUDO", 409))).isEqualTo("CICLO_DESLIGADO");
        assertThat(banco.queryForObject("select ciclo_compartilhamento from aluno where id = ?", String.class, aluna)).isNull();
        JsonNode deVolta = api.post("/aluno/ciclo/ativar", login, ApiDeTeste.ligarOCiclo("NADA"), 200);
        assertThat(deVolta.path("dias")).hasSize(1);
        assertThat(deVolta.path("momentos")).hasSize(1); // o mesmo momento não vira outra linha
    }

    @Test
    void voltarAFemininoNuncaReabreOQueEstavaLigado() throws Exception {
        comDados("TUDO");
        banco.update("update aluno set sexo = 'OUTRO' where id = ?", aluna);
        sexo("FEMININO");
        assertThat(daEquipe().toString()).isEqualTo(FECHADO);
        assertThat(exportadoPelaEquipe().toString()).isEqualTo(FECHADO);
        assertThat(api.get("/aluno/ciclo", login, 200).path("ativo").asBoolean()).isFalse();
    }

    @Test
    void salvarAFichaSemTrocarOSexoNaoDesliga() throws Exception {
        comDados("TUDO");
        sexo("FEMININO");
        assertThat(daEquipe().path("dias")).hasSize(1);
    }

    @Test
    void comAcessoPausadoElaSoReduzDesligaBaixaEApaga() throws Exception {
        comDados("MOMENTO_E_FASE");
        banco.update("update aluno set acesso_desativado_em = now(), acesso_desativado_motivo = 'ATRASO' where id = ?", aluna);
        assertThat(codigo(nivel("TUDO", 403))).isEqualTo("ACESSO_PAUSADO_POR_ATRASO");
        assertThat(banco.queryForObject("select ciclo_compartilhamento from aluno where id = ?", String.class, aluna)).isEqualTo("MOMENTO_E_FASE");
        nivel("NADA", 200);
        assertThat(codigo(nivel("MOMENTO_E_FASE", 403))).isEqualTo("ACESSO_PAUSADO_POR_ATRASO");
        api.get("/aluno/ciclo", login, 403);
        assertThat(api.get("/aluno/ciclo/exportacao", login, 200).toString()).contains(NOTA);
        api.post("/aluno/ciclo/desativar", login, Map.of(), 200);
        api.delete("/aluno/ciclo", login, 204);
        semSobra();
    }

    @Test
    void baixarTrazTudoMesmoSemCompartilhar() throws Exception {
        comDados("NADA");
        JsonNode arquivo = api.get("/aluno/ciclo/exportacao", login, 200);
        assertThat(arquivo.propertyNames()).containsExactlyInAnyOrder("ativo", "compartilhamento", "compartilhamentoEm", "consentimentoVersao", "consentimentoEm",
                "ativadoEm", "duracaoHabitual", "mostrarFases", "momentos", "registros", "dias");
        assertThat(arquivo.path("compartilhamento").asString()).isEqualTo("NADA");
        assertThat(arquivo.path("consentimentoVersao").asInt()).isEqualTo(2);
        assertThat(arquivo.path("momentos")).hasSize(1);
        assertThat(arquivo.path("registros")).hasSize(1);
        assertThat(arquivo.path("dias").get(0).path("observacao").asString()).isEqualTo(NOTA);
    }

    @Test
    void apagarTudoEAnonimizarNaoDeixamSobra() throws Exception {
        comDados("TUDO");
        api.delete("/aluno/ciclo", login, 204);
        semSobra();
        assertThat(api.get("/aluno/ciclo", login, 200).path("mostrarConvite").asBoolean()).isFalse();

        comDados("TUDO");
        api.patch("/alunos/" + aluna + "/situacao", treinador, Map.of("ativo", false), 200);
        api.post("/alunos/" + aluna + "/anonimizar", treinador, Map.of("nomeConfirmado", "Aluna Fictícia Privacidade"), 200);
        semSobra();
        assertThat(banco.queryForObject("select ciclo_convite_dispensado_em from aluno where id = ?", String.class, aluna)).isNull();
    }

    @Test
    void conviteDispensadoNaoVolta() throws Exception {
        assertThat(api.get("/aluno/ciclo", login, 200).path("mostrarConvite").asBoolean()).isTrue();
        api.post("/aluno/ciclo/convite/dispensar", login, Map.of(), 204);
        String quando = banco.queryForObject("select ciclo_convite_dispensado_em::text from aluno where id = ?", String.class, aluna);
        api.post("/aluno/ciclo/convite/dispensar", login, Map.of(), 204);
        assertThat(banco.queryForObject("select ciclo_convite_dispensado_em::text from aluno where id = ?", String.class, aluna)).isEqualTo(quando);
        assertThat(api.get("/aluno/ciclo", login, 200).path("mostrarConvite").asBoolean()).isFalse();
        sexo("MASCULINO");
        api.post("/aluno/ciclo/convite/dispensar", login, Map.of(), 409);
    }

    // ---- apoio ----

    /** Ligada com o texto atual, natural desde hoje, uma menstruação fechada e um dia com tudo marcado. */
    private void comDados(String nivel) throws Exception {
        Map<String, Object> corpo = new HashMap<>(ApiDeTeste.ligarOCiclo(nivel));
        corpo.put("duracaoHabitual", 29);
        api.post("/aluno/ciclo/ativar", login, corpo, 200);
        api.post("/aluno/ciclo/registros", login, Map.of("id", UUID.randomUUID(), "inicio", hoje.minusDays(4).toString(),
                "fim", hoje.minusDays(2).toString()), 200);
        api.put("/aluno/ciclo/dias", login, noDia(hoje, Map.of("id", UUID.randomUUID(), "fluxo", "INTENSO", "colica", "FORTE",
                "sintomas", List.of("CANSACO"), "observacao", NOTA)), 200);
    }

    /** O estado de quem ligou antes da E2: consentimento 1, sem nível, sem data do aceite e sem momento. */
    private void comoNoTextoAntigo() throws Exception {
        comDados("TUDO");
        banco.update("delete from ciclo_momento where aluno_id = ?", aluna);
        banco.update("update aluno set ciclo_consentimento_versao = 1, ciclo_consentimento_em = null, ciclo_compartilhamento = null, "
                + "ciclo_compartilhamento_em = null, ciclo_convite_dispensado_em = null where id = ?", aluna);
    }

    private void dataDaEscolha(String quando) {
        banco.update("update aluno set ciclo_compartilhamento_em = ?::timestamptz where id = ?", quando, aluna);
    }

    private String dataGravada() {
        return banco.queryForObject("select ciclo_compartilhamento_em::text from aluno where id = ?", String.class, aluna);
    }

    private void semSobra() {
        for (String tabela : List.of("ciclo_registro", "ciclo_dia", "ciclo_momento")) {
            assertThat(banco.queryForObject("select count(*) from " + tabela + " where aluno_id = ?", Integer.class, aluna)).as(tabela).isZero();
        }
        assertThat(banco.queryForMap("select ciclo_ativado_em, ciclo_consentimento_versao, ciclo_consentimento_em, ciclo_compartilhamento, "
                + "ciclo_compartilhamento_em, ciclo_duracao_habitual from aluno where id = ?", aluna).values()).containsOnlyNulls();
    }

    private JsonNode dia(Map<String, Object> marcado, int status) throws Exception {
        Map<String, Object> corpo = new HashMap<>(marcado);
        corpo.put("id", UUID.randomUUID());
        return api.put("/aluno/ciclo/dias", login, noDia(hoje, corpo), status);
    }

    private UUID momentoAtual() throws Exception {
        return UUID.fromString(api.get("/aluno/ciclo", login, 200).path("momentos").get(0).path("id").asString());
    }

    private JsonNode daEquipe() throws Exception {
        return api.get("/alunos/" + aluna + "/ciclo", treinador, 200);
    }

    private JsonNode exportadoPelaEquipe() throws Exception {
        return api.get("/alunos/" + aluna + "/exportacao", treinador, 200).path("cicloMenstrual");
    }

    private JsonNode nivel(String nivel, int status) throws Exception {
        return api.put("/aluno/ciclo/compartilhamento", login, Map.of("compartilhamento", nivel), status);
    }

    private JsonNode momento(String metodo, UUID id, String tipo, LocalDate inicio, int status) throws Exception {
        String rota = "/aluno/ciclo/momentos";
        return switch (metodo) {
            case "POST" -> api.post(rota, login, corpoDoMomento(id, tipo, inicio), status);
            case "PUT" -> api.put(rota + "/" + id, login, corpoDoMomento(id, tipo, inicio), status);
            default -> api.delete(rota + "/" + id, login, status);
        };
    }

    private static Map<String, Object> corpoDoMomento(UUID id, String tipo, LocalDate inicio) {
        return Map.of("id", id, "tipo", tipo, "inicio", inicio.toString());
    }

    private static String codigo(JsonNode resposta) {
        return resposta.path("codigo").asString("");
    }

    private void sexo(String sexo) throws Exception {
        sexo(treinador, aluna, sexo);
    }

    private void sexo(JsonNode quemEdita, UUID alvo, String sexo) throws Exception {
        JsonNode ficha = api.get("/alunos/" + alvo, quemEdita, 200);
        api.put("/alunos/" + alvo, quemEdita, Map.of("nome", ficha.path("nome").asString(), "versao", ficha.path("versao").asLong(),
                "sexo", sexo), 200);
    }

    /** A data do registro vai no corpo, nunca no endereço (o endereço cai em log). */
    private static Map<String, Object> noDia(LocalDate data, Map<?, ?> corpo) {
        Map<String, Object> pedido = new java.util.HashMap<>();
        corpo.forEach((chave, valor) -> pedido.put((String) chave, valor));
        pedido.put("data", data.toString());
        return pedido;
    }
}
