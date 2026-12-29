package br.com.treinos.api.gamificacao;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.gamificacao.regras.Calculo;
import br.com.treinos.api.gamificacao.regras.Emblema;
import br.com.treinos.api.gamificacao.regras.Familia;
import br.com.treinos.api.gamificacao.regras.Patente;
import br.com.treinos.api.gamificacao.regras.Raridade;
import br.com.treinos.api.gamificacao.regras.Temporada;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doReturn;

/** A explicação das regras: os números são os do cálculo, o aluno não vê secreto nem nomes e a contagem é da consultoria. */
@AutoConfigureMockMvc
class GamificacaoRegrasIntegrationTest extends AbstractIntegrationTest {

    private static final String EQUIPE = "/consultoria/gamificacao/regras";
    private static final String ALUNO = "/aluno/gamificacao/regras";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    /** Estes testes são da regra permanente, com datas reais: a temporada fica fixa para valerem depois de 04/01/2027. */
    @MockitoSpyBean private RelogioDaGamificacao relogio;

    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        doReturn(Temporada.PRE).when(relogio).atual(any());
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    private static List<JsonNode> itens(JsonNode lista) {
        return lista.valueStream().toList();
    }

    private static JsonNode por(JsonNode lista, String codigo) {
        return itens(lista).stream().filter(n -> n.get("codigo").asString().equals(codigo)).findFirst().orElseThrow();
    }

    private void chaves(boolean gamificacao) throws Exception {
        api.put("/consultoria/gamificacao", admin, Map.of("gamificacaoAtiva", gamificacao, "rankingAtivo", true), 200);
    }

    private static void conferirNumeros(JsonNode regras) {
        assertThat(itens(regras.get("patentes")).stream().map(p -> p.get("codigo").asString()))
                .containsExactlyElementsOf(Arrays.stream(Patente.values()).map(Enum::name).toList());
        for (Patente patente : Patente.values()) {
            JsonNode no = por(regras.get("patentes"), patente.name());
            assertThat(no.get("nome").asString()).isEqualTo(patente.nome());
            List<JsonNode> divisoes = itens(no.get("divisoes"));
            assertThat(divisoes).hasSize(patente == Patente.LENDA ? 1 : 3);
            // Cada XP anunciado é mesmo o começo daquela divisão no cálculo.
            for (JsonNode d : divisoes) {
                long xp = d.get("xp").asLong();
                Patente.Posto posto = Patente.de(xp, Patente.Escala.PERMANENTE);
                assertThat(posto.patente()).isEqualTo(patente);
                assertThat(posto.inicio()).isEqualTo(xp);
                assertThat(d.get("divisao").isNull() ? null : d.get("divisao").asInt()).isEqualTo(posto.divisao());
            }
            double semanas = divisoes.getFirst().get("xp").asLong() / (double) (4 * Calculo.XP_TREINO_COMPLETO
                    + Calculo.XP_SEMANA_CUMPRIDA + Calculo.XP_RECORDE);
            assertThat(no.get("semanasEstimadas").asInt()).isEqualTo((int) Math.ceil(semanas));
        }
        JsonNode xp = regras.get("xp");
        assertThat(xp.get("treinoCompleto").asInt()).isEqualTo(Calculo.XP_TREINO_COMPLETO);
        assertThat(xp.get("treinoParcial").asInt()).isEqualTo(Calculo.XP_TREINO_PARCIAL);
        assertThat(xp.get("semanaCumprida").asInt()).isEqualTo(Calculo.XP_SEMANA_CUMPRIDA);
        assertThat(xp.get("recorde").asInt()).isEqualTo(Calculo.XP_RECORDE);
        assertThat(xp.get("recordesPorDia").asInt()).isEqualTo(Calculo.RECORDES_COM_XP_POR_DIA);
        for (Raridade r : Raridade.values()) {
            assertThat(xp.get("emblema").get(r.name()).asInt()).isEqualTo(r.xp());
        }
        assertThat(regras.get("sequencia").get("tetoDiasSemDiaFixo").asInt()).isEqualTo(Calculo.TETO_DE_DIAS_SEM_DIA_FIXO);
        assertThat(regras.get("sequencia").get("semanasPorFolga").asInt()).isEqualTo(Calculo.SEMANAS_POR_FOLGA);
        assertThat(regras.get("sequencia").get("maximoDeFolgas").asInt()).isEqualTo(Calculo.MAXIMO_DE_FOLGAS);
        for (JsonNode no : itens(regras.get("emblemas"))) {
            Emblema e = Emblema.valueOf(no.get("codigo").asString());
            assertThat(no.get("nome").asString()).isEqualTo(e.titulo());
            assertThat(no.get("comoGanha").asString()).isEqualTo(e.descricao());
            assertThat(no.get("familia").asString()).isEqualTo(e.familia().name());
            assertThat(no.get("familiaNome").asString()).isEqualTo(e.familia().nome());
            assertThat(no.get("nivel").asInt()).isEqualTo(e.grau());
            assertThat(no.get("raridade").asString()).isEqualTo(e.raridade().name());
            assertThat(no.get("raridadeNome").asString()).isEqualTo(e.raridade().nome());
            assertThat(no.get("xp").asInt()).isEqualTo(Calculo.lancamentoDo(e, LocalDate.EPOCH).pontos());
            assertThat(no.get("secreto").asBoolean()).isEqualTo(e.familia() == Familia.SECRETO);
            assertThat(no.get("privado").asBoolean()).isEqualTo(e.familia() == Familia.DIARIO);
        }
        assertThat(regras.get("ranking").get("tamanho").asInt()).isEqualTo(10);
        assertThat(regras.get("ranking").get("xpDeEmblemaConta").asBoolean()).isTrue();
    }

    @Test
    void equipeSemAlunoNenhumEDesligadaRecebeOsNumerosDoCalculo() throws Exception {
        chaves(false);
        JsonNode regras = api.get(EQUIPE, admin, 200);

        conferirNumeros(regras);
        assertThat(itens(regras.get("emblemas")).stream().map(n -> n.get("codigo").asString()))
                .containsExactlyElementsOf(Arrays.stream(Emblema.values()).map(Enum::name).toList());
        assertThat(itens(regras.get("patentes"))).allSatisfy(p -> {
            assertThat(p.get("total").asInt()).isZero();
            assertThat(p.get("alunos")).isEmpty();
        });
        assertThat(itens(regras.get("emblemas"))).allSatisfy(e -> {
            if (e.get("privado").asBoolean()) {
                assertThat(e.get("ganharam").isNull()).isTrue();
            } else {
                assertThat(e.get("ganharam").asInt()).isZero();
            }
        });
        assertThat(regras.get("ranking").get("participantes").asInt()).isZero();
    }

    @Test
    void alunoNaoRecebeSecretoNemNomesEDesligadaVemVazia() throws Exception {
        UUID ana = api.criarAluno(admin, "Ana Fictícia Regras");
        JsonNode login = api.convidarEEntrar(admin, ana);

        JsonNode regras = api.get(ALUNO, login, 200);
        conferirNumeros(regras);
        assertThat(itens(regras.get("emblemas")).stream().map(n -> n.get("codigo").asString())).containsExactlyElementsOf(
                Arrays.stream(Emblema.values()).filter(e -> e.familia() != Familia.SECRETO).map(Enum::name).toList());
        // Do aluno: só quantos há em cada patente.
        assertThat(por(regras.get("patentes"), "FERRO").get("total").asInt()).isEqualTo(1);
        assertThat(por(regras.get("patentes"), "BRONZE").get("total").asInt()).isZero();
        assertThat(itens(regras.get("patentes"))).allSatisfy(p -> assertThat(p.get("alunos").isNull()).isTrue());
        assertThat(regras.get("semDataDeNascimento").isNull()).isTrue();
        assertThat(itens(regras.get("emblemas"))).allSatisfy(e -> assertThat(e.get("ganharam").isNull()).isTrue());
        assertThat(regras.get("ranking").get("participantes").isNull()).isTrue();
        api.get(EQUIPE, login, 403);
        api.get(ALUNO, admin, 403);

        chaves(false);
        JsonNode desligada = api.get(ALUNO, login, 200);
        assertThat(desligada.get("patentes")).isEmpty();
        assertThat(desligada.get("emblemas")).isEmpty();
    }

    @Test
    void contagensSoDosAtivosDaConsultoriaRespeitandoPermissaoEATrava() throws Exception {
        UUID ana = api.criarAluno(admin, "Ana Fictícia Regras");
        UUID beto = api.criarAluno(admin, "Beto Fictício Regras");
        UUID caio = api.criarAluno(admin, "Caio Fictício Regras");
        JsonNode outro = api.novoTreinador();
        UUID alheio = api.criarAluno(outro, "Dora Fictícia Regras");
        // A ficha cria a linha do aluno na gamificação; Beto continua sem ela (conta como Ferro).
        for (UUID id : List.of(ana, caio)) {
            api.get("/alunos/" + id + "/gamificacao", admin, 200);
        }
        api.get("/alunos/" + alheio + "/gamificacao", outro, 200);
        // Só aparece no ranking quem tem acesso ao app e viu o aviso.
        JsonNode loginAna = api.convidarEEntrar(admin, ana);
        jdbc.update("update gamificacao_aluno set xp_total = 250 where aluno_id in (?, ?, ?)",
                ana, caio, alheio);
        jdbc.update("update aluno set data_nascimento = ? where id in (?, ?)",
                LocalDate.now(Fuso.BRASILIA).minusYears(30), ana, alheio);
        jdbc.update("update aluno set data_nascimento = ? where id = ?", LocalDate.now(Fuso.BRASILIA).minusYears(15), caio);
        api.post("/aluno/gamificacao/ranking/aviso/visto", loginAna, null, 204);
        for (UUID id : List.of(ana, beto, alheio)) {
            jdbc.update("insert into conquista_aluno (id, consultoria_id, aluno_id, tipo, conquistada_em) "
                    + "select ?, consultoria_id, id, 'PRIMEIRO_TREINO', now() from aluno where id = ?", UUID.randomUUID(), id);
        }

        JsonNode regras = api.get(EQUIPE, admin, 200);
        assertThat(por(regras.get("patentes"), "FERRO").get("total").asInt()).isEqualTo(1);
        assertThat(por(regras.get("patentes"), "BRONZE").get("total").asInt()).isEqualTo(2);
        assertThat(por(regras.get("patentes"), "BRONZE").get("alunos").valueStream().map(a -> a.get("id").asString()))
                .containsExactly(ana.toString(), caio.toString());
        assertThat(por(regras.get("patentes"), "BRONZE").get("alunos").valueStream().map(a -> a.get("xp").asLong()))
                .containsExactly(250L, 250L);
        assertThat(por(regras.get("emblemas"), "PRIMEIRO_TREINO").get("ganharam").asInt()).isEqualTo(2);
        // O menor não entra no ranking, nem quem não tem data.
        assertThat(regras.get("ranking").get("participantes").asInt()).isEqualTo(1);
        assertThat(regras.get("semDataDeNascimento").asInt()).isEqualTo(1);
        // O aluno conta todos os ativos da consultoria, inclusive quem está fora do ranking; só o número.
        JsonNode doAluno = api.get(ALUNO, loginAna, 200);
        assertThat(por(doAluno.get("patentes"), "BRONZE").get("total").asInt()).isEqualTo(2);
        assertThat(por(doAluno.get("patentes"), "FERRO").get("total").asInt()).isEqualTo(1);
        assertThat(doAluno.toString()).doesNotContain("Beto").doesNotContain("Caio");

        JsonNode semVerAluno = api.get(EQUIPE, membro(Set.of("COMUNIDADE_MODERAR", "TREINO_LER"), false, null), 200);
        assertThat(por(semVerAluno.get("patentes"), "BRONZE").get("alunos").isNull()).isTrue();
        assertThat(por(semVerAluno.get("patentes"), "BRONZE").get("total").asInt()).isEqualTo(2);

        JsonNode travado = api.get(EQUIPE, membro(Set.of("COMUNIDADE_MODERAR", "TREINO_LER", "ALUNO_LER"), true, beto), 200);
        assertThat(por(travado.get("patentes"), "FERRO").get("alunos").valueStream().map(a -> a.get("id").asString()))
                .containsExactly(beto.toString());
        assertThat(por(travado.get("patentes"), "BRONZE").get("total").asInt()).isZero();
        assertThat(por(travado.get("emblemas"), "PRIMEIRO_TREINO").get("ganharam").asInt()).isEqualTo(1);
        assertThat(travado.get("ranking").get("participantes").asInt()).isZero();
        assertThat(travado.get("semDataDeNascimento").asInt()).isEqualTo(1);

        jdbc.update("update aluno set ativo = false where id = ?", ana);
        JsonNode semAna = api.get(EQUIPE, admin, 200);
        assertThat(por(semAna.get("patentes"), "BRONZE").get("total").asInt()).isEqualTo(1);
        assertThat(por(semAna.get("emblemas"), "PRIMEIRO_TREINO").get("ganharam").asInt()).isEqualTo(1);
    }

    @Test
    void listaDeAlunosFiltraPorPatenteComPermissaoETravaSoDaConsultoria() throws Exception {
        UUID ana = api.criarAluno(admin, "Ana Fictícia Regras");
        UUID beto = api.criarAluno(admin, "Beto Fictício Regras");
        UUID caio = api.criarAluno(admin, "Caio Fictício Regras");
        JsonNode outro = api.novoTreinador();
        UUID alheio = api.criarAluno(outro, "Dora Fictícia Regras");
        for (UUID id : List.of(ana, caio)) {
            api.get("/alunos/" + id + "/gamificacao", admin, 200);
        }
        api.get("/alunos/" + alheio + "/gamificacao", outro, 200);
        jdbc.update("update gamificacao_aluno set xp_total = 250 where aluno_id in (?, ?)", ana, alheio);
        jdbc.update("update gamificacao_aluno set xp_total = 749 where aluno_id = ?", caio);

        // As duas pontas da faixa; quem não tem linha na gamificação (Beto) é Ferro.
        assertThat(naPatente("BRONZE", admin)).containsExactly(ana, caio);
        assertThat(naPatente("ferro", admin)).containsExactly(beto);
        assertThat(naPatente("PRATA", admin)).isEmpty();
        assertThat(naPatente("BRONZE", outro)).containsExactly(alheio);
        jdbc.update("update gamificacao_aluno set xp_total = 12000 where aluno_id = ?", caio);
        assertThat(naPatente("LENDA", admin)).containsExactly(caio);
        api.get("/alunos?patente=MADEIRA", admin, 400);

        api.get("/alunos?patente=BRONZE", membro(Set.of("ALUNO_LER", "TREINO_LER"), false, null), 403);
        JsonNode travado = membro(Set.of("COMUNIDADE_MODERAR", "ALUNO_LER", "TREINO_LER"), true, beto);
        assertThat(naPatente("FERRO", travado)).containsExactly(beto);
        assertThat(naPatente("BRONZE", travado)).isEmpty();
    }

    private List<UUID> naPatente(String patente, JsonNode quem) throws Exception {
        JsonNode pagina = api.get("/alunos?patente=" + patente, quem, 200);
        List<UUID> ids = itens(pagina.get("itens")).stream().map(a -> UUID.fromString(a.get("id").asString())).toList();
        assertThat(pagina.get("total").asInt()).isEqualTo(ids.size());
        return ids;
    }

    /** Um membro novo da equipe; {@code dele} passa a ter o membro como responsável. */
    private JsonNode membro(Set<String> permissoes, boolean soProprios, UUID dele) throws Exception {
        String nome = "Membro " + UUID.randomUUID();
        String email = ApiDeTeste.emailUnico("membro");
        String perfil = api.post("/perfis", admin, Map.of("nome", nome, "permissoes", permissoes,
                "soAlunosProprios", soProprios), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro Fictício", "email", email,
                "perfilId", perfil), 200);
        JsonNode login = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        if (dele != null) {
            jdbc.update("update aluno set responsavel_id = (select id from usuario where email = ?) where id = ?", email, dele);
        }
        return login;
    }
}
