package br.com.treinos.api.pagamentos;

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

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Alunos de cada plano comercial: {@code GET /financeiro/planos/alunos-ativos} (o "N ativos" da tabela) e o filtro
 * {@code planoComercial} de {@code GET /alunos}, com a mesma regra (contratação ATIVA de aluno ativo e não anonimizado) e o mesmo
 * total; e {@code POST /financeiro/planos/{id}/desarquivar}. Cada teste cria a própria consultoria. Dados fictícios.
 */
@AutoConfigureMockMvc
class AlunosDoPlanoComercialIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;
    private ApiDeTeste api;
    private JsonNode admin;
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    private JsonNode plano(JsonNode quem, String nome) throws Exception {
        return api.post("/financeiro/planos", quem, Map.of("nome", nome, "valorCentavos", 12_300, "periodicidade", "MENSAL"), 200);
    }

    private UUID contratado(JsonNode quem, String nome, JsonNode plano, Map<String, Object> extra) throws Exception {
        Map<String, Object> aluno = new HashMap<>(Map.of("nome", nome));
        aluno.putAll(extra);
        UUID id = UUID.fromString(api.post("/alunos", quem, aluno, 200).path("id").asString());
        api.post("/alunos/" + id + "/contratacoes", quem, Map.of("planoComercialId", plano.path("id").asString(),
                "inicio", hoje.toString(), "diaVencimento", hoje.getDayOfMonth()), 200);
        return id;
    }

    private UUID contratado(String nome, JsonNode plano) throws Exception {
        return contratado(admin, nome, plano, Map.of());
    }

    private void situacaoDaContratacao(UUID aluno, String situacao) {
        // ck_contratacao_encerrada: encerrada_em só na ENCERRADA.
        banco.update("update contratacao_aluno set situacao = ?, encerrada_em = case when ? = 'ENCERRADA' then current_date end "
                + "where aluno_id = ?", situacao, situacao, aluno);
    }

    private static Map<String, Long> contagens(JsonNode lista) {
        Map<String, Long> mapa = new HashMap<>();
        lista.forEach(c -> mapa.put(c.path("planoId").asString(), c.path("alunosAtivos").asLong()));
        return mapa;
    }

    private static List<String> nomes(JsonNode pagina) {
        List<String> nomes = new ArrayList<>();
        pagina.path("itens").forEach(i -> nomes.add(i.path("nome").asString()));
        return nomes;
    }

    private JsonNode membro(Set<String> permissoes, boolean soAlunosProprios) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "soAlunosProprios", soAlunosProprios,
                "permissoes", permissoes), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    @Test
    void contaSoContratacaoAtivaDeAlunoAtivoEBateComOTotalDaLista() throws Exception {
        JsonNode mensal = plano(admin, "Mensal " + UUID.randomUUID());
        JsonNode anual = plano(admin, "Anual " + UUID.randomUUID());
        contratado("Ana ativa", mensal);
        contratado("Bruno ativo", mensal);
        situacaoDaContratacao(contratado("Carla pausada", mensal), "PAUSADA");
        situacaoDaContratacao(contratado("Davi encerrado", mensal), "ENCERRADA");
        UUID inativo = contratado("Edu inativo", mensal);
        banco.update("update aluno set ativo = false, inativado_em = now() where id = ?", inativo);
        UUID anonimizado = contratado("Fabi anonimizada", mensal);
        banco.update("update aluno set ativo = false, inativado_em = now(), anonimizado_em = now() where id = ?", anonimizado);
        contratado("Gil do anual", anual);
        JsonNode semAluno = plano(admin, "Vazio " + UUID.randomUUID());
        api.criarAluno(admin, "Hugo sem plano");

        Map<String, Long> contagens = contagens(api.get("/financeiro/planos/alunos-ativos", admin, 200));
        assertThat(contagens).containsEntry(mensal.path("id").asString(), 2L).containsEntry(anual.path("id").asString(), 1L)
                .doesNotContainKey(semAluno.path("id").asString());

        JsonNode filtrada = api.get("/alunos?planoComercial=" + mensal.path("id").asString(), admin, 200);
        assertThat(nomes(filtrada)).containsExactly("Ana ativa", "Bruno ativo");
        assertThat(filtrada.path("total").asLong()).isEqualTo(contagens.get(mensal.path("id").asString()));

        // OU entre os planos, E com a busca.
        String dois = "planoComercial=" + mensal.path("id").asString() + "&planoComercial=" + anual.path("id").asString();
        assertThat(nomes(api.get("/alunos?" + dois, admin, 200))).containsExactly("Ana ativa", "Bruno ativo", "Gil do anual");
        assertThat(nomes(api.get("/alunos?" + dois + "&busca=gil", admin, 200))).containsExactly("Gil do anual");
        // Plano sem aluno ativo: lista vazia.
        assertThat(api.get("/alunos?planoComercial=" + semAluno.path("id").asString(), admin, 200).path("total").asLong()).isZero();
    }

    @Test
    void permissoesIsolamentoEValores() throws Exception {
        JsonNode mensal = plano(admin, "Mensal " + UUID.randomUUID());
        contratado("Ana ativa", mensal);
        String id = mensal.path("id").asString();

        // Contagem pede FINANCEIRO_LER e ALUNO_LER; o filtro, FINANCEIRO_LER (a lista já pede ALUNO_LER).
        JsonNode soAlunos = membro(Set.of("ALUNO_LER"), false);
        api.get("/financeiro/planos/alunos-ativos", soAlunos, 403);
        assertThat(api.get("/alunos?planoComercial=" + id, soAlunos, 403).path("codigo").asString()).isEqualTo("PERMISSAO_NEGADA");

        // Malformado = 400; outra consultoria ou inexistente = 404.
        assertThat(api.get("/alunos?planoComercial=nao-e-uuid", admin, 400).path("codigo").asString()).isEqualTo("FILTRO_INVALIDO");
        JsonNode outra = api.novoTreinador();
        api.get("/alunos?planoComercial=" + id, outra, 404);
        api.get("/alunos?planoComercial=" + UUID.randomUUID(), admin, 404);
        assertThat(contagens(api.get("/financeiro/planos/alunos-ativos", outra, 200))).doesNotContainKey(id);

        // Plano arquivado ainda existe para o filtro.
        api.post("/financeiro/planos/" + id + "/arquivar", admin, Map.of("versao", mensal.path("versao").asLong()), 200);
        assertThat(api.get("/alunos?planoComercial=" + id, admin, 200).path("total").asLong()).isEqualTo(1);
    }

    @Test
    void travaDosPropriosAlunosContaSoOsDeQuemPede() throws Exception {
        JsonNode mensal = plano(admin, "Mensal " + UUID.randomUUID());
        JsonNode travado = membro(Set.of("ALUNO_LER", "FINANCEIRO_LER"), true);
        String travadoId = travado.path("usuario").path("id").asString();
        contratado("Ana de outro responsável", mensal);
        UUID doTravado = api.criarAluno(admin, "Bia do travado");
        api.post("/alunos/" + doTravado + "/contratacoes", admin, Map.of("planoComercialId", mensal.path("id").asString(),
                "inicio", hoje.toString(), "diaVencimento", hoje.getDayOfMonth()), 200);
        banco.update("update aluno set responsavel_id = ?::uuid where id = ?", travadoId, doTravado);

        String id = mensal.path("id").asString();
        assertThat(contagens(api.get("/financeiro/planos/alunos-ativos", admin, 200))).containsEntry(id, 2L);
        assertThat(contagens(api.get("/financeiro/planos/alunos-ativos", travado, 200))).containsEntry(id, 1L);
        JsonNode lista = api.get("/alunos?planoComercial=" + id, travado, 200);
        assertThat(nomes(lista)).containsExactly("Bia do travado");
    }

    @Test
    void desarquivarVoltaComoInternoEhIdempotenteEAuditado() throws Exception {
        String nome = "Na inscrição " + UUID.randomUUID();
        JsonNode plano = plano(admin, nome);
        assertThat(plano.path("mostrarNaInscricao").asBoolean()).isTrue();
        String id = plano.path("id").asString();
        JsonNode arquivado = api.post("/financeiro/planos/" + id + "/arquivar", admin, Map.of("versao", plano.path("versao").asLong()), 200);

        // Versão velha = 409.
        assertThat(api.post("/financeiro/planos/" + id + "/desarquivar", admin, Map.of("versao", plano.path("versao").asLong()), 409)
                .path("codigo").asString()).isEqualTo("CONFLITO_EDICAO");

        JsonNode voltou = api.post("/financeiro/planos/" + id + "/desarquivar", admin,
                Map.of("versao", arquivado.path("versao").asLong()), 200);
        assertThat(voltou.path("arquivado").asBoolean()).isFalse();
        assertThat(voltou.path("mostrarNaInscricao").asBoolean()).isFalse();

        // De novo, com qualquer versão: devolve como está, sem segunda auditoria.
        api.post("/financeiro/planos/" + id + "/desarquivar", admin, Map.of("versao", 0), 200);
        assertThat(banco.queryForObject("select count(*) from auditoria where acao = 'PLANO_COMERCIAL_DESARQUIVADO' and entidade_id = ?::uuid",
                Integer.class, id)).isEqualTo(1);
        assertThat(banco.queryForObject("select resumo from auditoria where acao = 'PLANO_COMERCIAL_DESARQUIVADO' and entidade_id = ?::uuid",
                String.class, id)).isEqualTo("Desarquivou um plano comercial.");

        // Volta a aceitar contratação.
        UUID aluno = api.criarAluno(admin, "Aluno do desarquivado");
        api.post("/alunos/" + aluno + "/contratacoes", admin, Map.of("planoComercialId", id,
                "inicio", hoje.toString(), "diaVencimento", hoje.getDayOfMonth()), 200);
    }

    @Test
    void desarquivarRecusaNomeOcupadoPermissaoEOutraConsultoria() throws Exception {
        String nome = "Repetido " + UUID.randomUUID();
        JsonNode antigo = plano(admin, nome);
        String id = antigo.path("id").asString();
        JsonNode arquivado = api.post("/financeiro/planos/" + id + "/arquivar", admin, Map.of("versao", antigo.path("versao").asLong()), 200);
        plano(admin, nome); // o nome ficou livre ao arquivar e foi usado de novo
        Map<String, Object> corpo = Map.of("versao", arquivado.path("versao").asLong());

        assertThat(api.post("/financeiro/planos/" + id + "/desarquivar", admin, corpo, 409).path("codigo").asString())
                .isEqualTo("PLANO_COMERCIAL_NOME_EM_USO");
        api.post("/financeiro/planos/" + id + "/desarquivar", membro(Set.of("ALUNO_LER", "FINANCEIRO_LER"), false), corpo, 403);
        api.post("/financeiro/planos/" + id + "/desarquivar", api.novoTreinador(), corpo, 404);
        assertThat(banco.queryForObject("select arquivado_em is not null from plano_comercial where id = ?::uuid", Boolean.class, id))
                .isTrue();
    }
}
