package br.com.treinos.api.alunos;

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

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Manutenção coletiva em {@code /alunos/lote}: liberar, desativar e reativar o acesso, pausa automática e tags. Dados fictícios;
 * cada teste tem a sua consultoria e e-mails únicos (o Postgres é compartilhado).
 */
@AutoConfigureMockMvc
class ManutencaoColetivaIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;
    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    // ---- apoio ----

    /** Aluno sem acesso com o e-mail gravado direto no cadastro (pela API, o admin com ALUNO_CONVITE já liberaria o acesso). */
    private UUID alunoComEmail(String nome, String email) throws Exception {
        UUID id = api.criarAluno(admin, nome);
        banco.update("update aluno set email = ? where id = ?", email, id);
        return id;
    }

    private UUID usuarioDo(UUID aluno) {
        return banco.queryForObject("select usuario_id from aluno where id = ?", UUID.class, aluno);
    }

    private String motivo(UUID aluno) {
        return banco.queryForObject("select acesso_desativado_motivo from aluno where id = ?", String.class, aluno);
    }

    private int auditorias(String acao, UUID aluno) {
        return banco.queryForObject("select count(*) from auditoria where acao = ? and entidade_id = ?",
                Integer.class, acao, aluno);
    }

    private JsonNode membro(String nome, Set<String> permissoes, boolean soProprios) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", nome, "permissoes", permissoes,
                "soAlunosProprios", soProprios), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", nome,
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private void anonimizar(UUID aluno, String nome) throws Exception {
        api.patch("/alunos/" + aluno + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + aluno + "/anonimizar", admin, Map.of("nomeConfirmado", nome), 200);
    }

    private void pausarPorAtraso(UUID aluno) {
        banco.update("update aluno set acesso_desativado_em = now(), acesso_desativado_motivo = 'ATRASO' where id = ?", aluno);
    }

    private static Map<String, Object> lote(UUID... ids) {
        return Map.of("alunoIds", List.of(ids));
    }

    // ---- liberar ----

    @Test
    void liberarContaCadaCasoUmaVezELevaOTelefone() throws Exception {
        String livre = ApiDeTeste.emailUnico("livre");
        // Sem e-mail no cadastro o telefone fica guardado no aluno (telefone_sem_acesso).
        UUID liberado = UUID.fromString(api.post("/alunos", admin, Map.of("nome", "Aluno Fictício Livre",
                "telefone", "(45) 99999-1234"), 200).path("id").asString());
        assertThat(banco.queryForObject("select telefone_sem_acesso from aluno where id = ?", String.class, liberado)).isNotBlank();
        banco.update("update aluno set email = ? where id = ?", livre, liberado);

        UUID jaTem = api.criarAluno(admin, "Aluno Fictício Com Conta");
        api.convidarEEntrar(admin, jaTem);
        UUID semEmail = api.criarAluno(admin, "Aluno Fictício Sem E-mail");
        UUID invalido = alunoComEmail("Aluno Fictício Inválido", "nao-e-um-email");
        String repetido = ApiDeTeste.emailUnico("repetido");
        UUID rep1 = alunoComEmail("Aluno Fictício Repetido Um", repetido);
        UUID rep2 = alunoComEmail("Aluno Fictício Repetido Dois", repetido.toUpperCase(java.util.Locale.ROOT));
        // V146: o e-mail é único por consultoria. O do próprio treinador está em uso aqui; o de um treinador de outra consultoria
        // está livre aqui e ganha a conta de aluno (antes da V146 também contava como em uso).
        UUID emUso = alunoComEmail("Aluno Fictício Em Uso", admin.path("usuario").path("email").asString());
        String deOutraConta = ApiDeTeste.emailUnico("outra-conta");
        api.cadastrarTreinador(deOutraConta);
        UUID deOutraConsultoria = alunoComEmail("Aluno Fictício De Outra Consultoria", deOutraConta);
        UUID inativo = alunoComEmail("Aluno Fictício Inativo", ApiDeTeste.emailUnico("inativo"));
        api.patch("/alunos/" + inativo + "/situacao", admin, Map.of("ativo", false), 200);
        UUID desativado = api.criarAluno(admin, "Aluno Fictício Desativado");
        api.convidarEEntrar(admin, desativado);
        api.post("/alunos/" + desativado + "/acesso/desativar", admin, Map.of("motivo", "MANUAL"), 200);
        UUID atrasoSemConta = alunoComEmail("Aluno Fictício Em Atraso", ApiDeTeste.emailUnico("atraso"));
        pausarPorAtraso(atrasoSemConta);
        UUID anonimizado = alunoComEmail("Aluno Fictício Anônimo", ApiDeTeste.emailUnico("anonimo"));
        anonimizar(anonimizado, "Aluno Fictício Anônimo");

        JsonNode r = api.post("/alunos/lote/acesso/liberar", admin, lote(liberado, jaTem, semEmail, invalido, rep1, rep2,
                emUso, deOutraConsultoria, inativo, desativado, atrasoSemConta, anonimizado), 200);

        assertThat(r.path("selecionados").asInt()).isEqualTo(12);
        assertThat(r.path("liberados").asInt()).isEqualTo(2);
        assertThat(r.path("jaTinhamAcesso").asInt()).isEqualTo(1);
        assertThat(r.path("semEmail").asInt()).isEqualTo(2);
        assertThat(r.path("emailRepetidoNaSelecao").asInt()).isEqualTo(2);
        assertThat(r.path("emailEmUso").asInt()).isEqualTo(1);
        assertThat(r.path("inativosOuDesativados").asInt()).isEqualTo(3);
        assertThat(r.path("anonimizados").asInt()).isEqualTo(1);
        assertThat(r.toString()).doesNotContain("@").doesNotContain("Fictício");

        // O liberado ganhou a conta com o e-mail do cadastro e o telefone guardado passou para ela.
        UUID usuario = usuarioDo(liberado);
        assertThat(usuario).isNotNull();
        assertThat(banco.queryForObject("select email from usuario where id = ?", String.class, usuario)).isEqualTo(livre);
        assertThat(banco.queryForObject("select telefone from usuario where id = ?", String.class, usuario)).isNotBlank();
        assertThat(banco.queryForObject("select telefone_sem_acesso from aluno where id = ?", String.class, liberado)).isNull();
        assertThat(usuarioDo(deOutraConsultoria)).isNotNull();
        // Nenhum dos impedidos ganhou conta.
        for (UUID impedido : List.of(semEmail, invalido, rep1, rep2, emUso, inativo, atrasoSemConta, anonimizado)) {
            assertThat(usuarioDo(impedido)).as("aluno impedido sem conta").isNull();
        }
        // Auditoria por aluno liberado, sem e-mail nem nome na linha.
        assertThat(auditorias("ALUNO_ACESSO_LIBERADO", liberado)).isEqualTo(1);
        assertThat(auditorias("ALUNO_ACESSO_LIBERADO", rep1)).isZero();
        String linha = banco.queryForObject("select row_to_json(a)::text from auditoria a where acao = 'ALUNO_ACESSO_LIBERADO' "
                + "and entidade_id = ?", String.class, liberado);
        assertThat(linha).doesNotContain(livre).doesNotContain("@teste.local").doesNotContain("Fictício");

        // Repetir não cria nada de novo: o liberado agora conta como "já tinha".
        JsonNode de_novo = api.post("/alunos/lote/acesso/liberar", admin, lote(liberado), 200);
        assertThat(de_novo.path("liberados").asInt()).isZero();
        assertThat(de_novo.path("jaTinhamAcesso").asInt()).isEqualTo(1);
        assertThat(auditorias("ALUNO_ACESSO_LIBERADO", liberado)).isEqualTo(1);

        // A pausa por atraso sem conta sai pelo reativar acesso em lote (como no individual) e o aluno passa a poder ser liberado.
        assertThat(api.post("/alunos/lote/acesso/reativar", admin, lote(atrasoSemConta), 200).path("alterados").asInt()).isEqualTo(1);
        assertThat(motivo(atrasoSemConta)).isNull();
        assertThat(api.post("/alunos/lote/acesso/liberar", admin, lote(atrasoSemConta), 200).path("liberados").asInt()).isEqualTo(1);
    }

    @Test
    void emailRepetidoNaConsultoriaValeEntreFatiasEOInativoTambemBloqueia() throws Exception {
        String familia = ApiDeTeste.emailUnico("familia");
        UUID primeiro = alunoComEmail("Aluno Fictício Família Um", familia);
        UUID segundo = alunoComEmail("Aluno Fictício Família Dois", " " + familia.toUpperCase(java.util.Locale.ROOT));

        // Cada um numa chamada (como fatias diferentes de 100): nenhum ganha conta.
        assertThat(api.post("/alunos/lote/acesso/liberar", admin, lote(primeiro), 200)
                .path("emailRepetidoNaSelecao").asInt()).isEqualTo(1);
        assertThat(api.post("/alunos/lote/acesso/liberar", admin, lote(segundo), 200)
                .path("emailRepetidoNaSelecao").asInt()).isEqualTo(1);
        assertThat(usuarioDo(primeiro)).isNull();
        assertThat(usuarioDo(segundo)).isNull();

        // Revisão de 05/12 (M3 conservador): o outro inativo com o mesmo e-mail também bloqueia o ativo; ninguém ganha conta sem o treinador resolver.
        api.patch("/alunos/" + segundo + "/situacao", admin, Map.of("ativo", false), 200);
        JsonNode r = api.post("/alunos/lote/acesso/liberar", admin, lote(primeiro), 200);
        assertThat(r.path("liberados").asInt()).isZero();
        assertThat(r.path("emailRepetidoNaSelecao").asInt()).isEqualTo(1);
        assertThat(usuarioDo(primeiro)).isNull();
        assertThat(usuarioDo(segundo)).isNull();
    }

    @Test
    void liberarComAlunoDeOutraConsultoriaOuForaDoEscopoDa404ENadaMuda() throws Exception {
        UUID meu = alunoComEmail("Aluno Fictício Meu", ApiDeTeste.emailUnico("meu"));
        JsonNode outro = api.novoTreinador();
        UUID estranho = api.criarAluno(outro, "Aluno Fictício Estranho");
        api.post("/alunos/lote/acesso/liberar", admin, lote(meu, estranho), 404);
        assertThat(usuarioDo(meu)).isNull();

        // "Só os próprios alunos": aluno de outro responsável conta como não encontrado.
        JsonNode travado = membro("Convite travado", Set.of("ALUNO_LER", "ALUNO_CONVITE"), true);
        api.post("/alunos/lote/acesso/liberar", travado, lote(meu), 404);
        api.post("/alunos/lote/acesso/desativar", travado, lote(meu), 404);
        assertThat(usuarioDo(meu)).isNull();
    }

    // ---- desativar e reativar o acesso ----

    @Test
    void desativarEReativarAcessoPulaQuemNaoTemContaERecusaInativo() throws Exception {
        UUID comConta = api.criarAluno(admin, "Aluno Fictício Com Conta");
        JsonNode login = api.convidarEEntrar(admin, comConta);
        api.get("/aluno/painel", login, 200);
        UUID semConta = api.criarAluno(admin, "Aluno Fictício Sem Conta");
        UUID inativo = api.criarAluno(admin, "Aluno Fictício Inativo");
        api.convidarEEntrar(admin, inativo);

        JsonNode r = api.post("/alunos/lote/acesso/desativar", admin, lote(comConta, semConta, inativo), 200);
        assertThat(r.path("selecionados").asInt()).isEqualTo(3);
        assertThat(r.path("alterados").asInt()).isEqualTo(2);
        assertThat(r.path("recusados")).isEmpty();
        assertThat(motivo(comConta)).isEqualTo("MANUAL");
        assertThat(motivo(semConta)).isNull();
        assertThat(auditorias("ALUNO_ACESSO_DESATIVADO", comConta)).isEqualTo(1);
        api.get("/aluno/painel", login, 401); // as sessões caíram
        // Já MANUAL: pula sem auditar de novo.
        assertThat(api.post("/alunos/lote/acesso/desativar", admin, lote(comConta), 200).path("alterados").asInt()).isZero();
        assertThat(auditorias("ALUNO_ACESSO_DESATIVADO", comConta)).isEqualTo(1);

        api.patch("/alunos/" + inativo + "/situacao", admin, Map.of("ativo", false), 200);
        JsonNode reativado = api.post("/alunos/lote/acesso/reativar", admin, lote(comConta, semConta, inativo), 200);
        assertThat(reativado.path("alterados").asInt()).isEqualTo(1);
        assertThat(reativado.path("recusados")).hasSize(1);
        assertThat(reativado.path("recusados").get(0).path("alunoId").asString()).isEqualTo(inativo.toString());
        assertThat(reativado.path("recusados").get(0).path("codigo").asString()).isEqualTo("ALUNO_INATIVO");
        assertThat(motivo(comConta)).isNull();
        assertThat(motivo(inativo)).isEqualTo("MANUAL");
        assertThat(banco.queryForObject("select ativo from usuario where id = ?", Boolean.class, usuarioDo(comConta))).isTrue();
        assertThat(auditorias("ALUNO_ACESSO_REATIVADO", comConta)).isEqualTo(1);
        assertThat(auditorias("ALUNO_ACESSO_REATIVADO", inativo)).isZero();
    }

    @Test
    void acessoEmAtrasoSemFinanceiroAlterarDa403AntesDeQualquerEfeito() throws Exception {
        UUID manual = api.criarAluno(admin, "Aluno Fictício Manual");
        api.convidarEEntrar(admin, manual);
        api.post("/alunos/" + manual + "/acesso/desativar", admin, Map.of("motivo", "MANUAL"), 200);
        UUID atraso = api.criarAluno(admin, "Aluno Fictício Atraso");
        api.convidarEEntrar(admin, atraso);
        pausarPorAtraso(atraso);
        UUID normal = api.criarAluno(admin, "Aluno Fictício Normal");
        api.convidarEEntrar(admin, normal);

        JsonNode semFinanceiro = membro("Convite sem financeiro", Set.of("ALUNO_LER", "ALUNO_ALTERAR", "ALUNO_CONVITE"), false);
        JsonNode recusa = api.post("/alunos/lote/acesso/reativar", semFinanceiro, lote(manual, atraso), 403);
        assertThat(recusa.path("codigo").asString()).isEqualTo("PERMISSAO_NEGADA");
        assertThat(recusa.path("message").asString()).isEqualTo(AcessoDoAlunoService.MENSAGEM_SEM_PERMISSAO);
        api.post("/alunos/lote/acesso/desativar", semFinanceiro, lote(normal, atraso), 403);
        assertThat(motivo(manual)).isEqualTo("MANUAL");
        assertThat(motivo(atraso)).isEqualTo("ATRASO");
        assertThat(motivo(normal)).isNull();
        assertThat(auditorias("ALUNO_ACESSO_REATIVADO", manual)).isZero();
        assertThat(auditorias("ALUNO_ACESSO_DESATIVADO", normal)).isZero();

        // Sem aluno em atraso na seleção, o mesmo membro reativa; o Administrador (com o Financeiro) tira a pausa.
        assertThat(api.post("/alunos/lote/acesso/reativar", semFinanceiro, lote(manual), 200).path("alterados").asInt()).isEqualTo(1);
        assertThat(api.post("/alunos/lote/acesso/reativar", admin, lote(atraso), 200).path("alterados").asInt()).isEqualTo(1);
        assertThat(motivo(atraso)).isNull();
    }

    // ---- pausa automática ----

    @Test
    void pausaAutomaticaGravaSoQuemMudaEAudita() throws Exception {
        UUID a1 = api.criarAluno(admin, "Aluno Fictício Pausa Um");
        UUID a2 = api.criarAluno(admin, "Aluno Fictício Pausa Dois");
        api.put("/alunos/" + a1 + "/pausa-automatica", admin, Map.of("nunca", true), 200);

        JsonNode r = api.post("/alunos/lote/pausa-automatica", admin, Map.of("alunoIds", List.of(a1, a2), "nunca", true), 200);
        assertThat(r.path("selecionados").asInt()).isEqualTo(2);
        assertThat(r.path("alterados").asInt()).isEqualTo(1);
        assertThat(banco.queryForObject("select pausa_automatica_nunca from aluno where id = ?", Boolean.class, a2)).isTrue();
        assertThat(auditorias("ALUNO_PAUSA_AUTOMATICA_ALTERADA", a1)).isEqualTo(1);
        assertThat(auditorias("ALUNO_PAUSA_AUTOMATICA_ALTERADA", a2)).isEqualTo(1);

        assertThat(api.post("/alunos/lote/pausa-automatica", admin, Map.of("alunoIds", List.of(a1, a2), "nunca", false), 200)
                .path("alterados").asInt()).isEqualTo(2);
        assertThat(banco.queryForObject("select pausa_automatica_nunca from aluno where id = ?", Boolean.class, a1)).isFalse();

        UUID anonimo = api.criarAluno(admin, "Aluno Fictício Pausa Anônimo");
        anonimizar(anonimo, "Aluno Fictício Pausa Anônimo");
        // O anonimizado volta em recusados e não trava os outros.
        JsonNode comAnonimo = api.post("/alunos/lote/pausa-automatica", admin,
                Map.of("alunoIds", List.of(a1, anonimo), "nunca", true), 200);
        assertThat(comAnonimo.path("alterados").asInt()).isEqualTo(1);
        assertThat(comAnonimo.path("recusados")).hasSize(1);
        assertThat(comAnonimo.path("recusados").get(0).path("alunoId").asString()).isEqualTo(anonimo.toString());
        assertThat(comAnonimo.path("recusados").get(0).path("codigo").asString()).isEqualTo("ALUNO_ANONIMIZADO");
        assertThat(banco.queryForObject("select pausa_automatica_nunca from aluno where id = ?", Boolean.class, a1)).isTrue();
        assertThat(auditorias("ALUNO_PAUSA_AUTOMATICA_ALTERADA", anonimo)).isZero();
    }

    // ---- tags ----

    private UUID tag(String nome) throws Exception {
        return UUID.fromString(api.post("/tags-de-alunos", admin, Map.of("nome", nome, "cor", "#6B7280"), 200)
                .path("id").asString());
    }

    private Set<UUID> tagsDo(UUID aluno) {
        return Set.copyOf(banco.queryForList("select tag_id from aluno_tag where aluno_id = ?", UUID.class, aluno));
    }

    @Test
    void tagsAdicionarRemoverESubstituir() throws Exception {
        UUID a1 = api.criarAluno(admin, "Aluno Fictício Tag Um");
        UUID a2 = api.criarAluno(admin, "Aluno Fictício Tag Dois");
        UUID t1 = tag("Turma manhã");
        UUID t2 = tag("Turma tarde");
        UUID t3 = tag("Online");

        JsonNode r = api.post("/alunos/lote/tags", admin, Map.of("alunoIds", List.of(a1, a2), "modo", "ADICIONAR",
                "tagIds", List.of(t1, t2)), 200);
        assertThat(r.path("alterados").asInt()).isEqualTo(2);
        assertThat(tagsDo(a1)).containsExactlyInAnyOrder(t1, t2);
        assertThat(auditorias("ALUNO_TAGS_ALTERADAS", a1)).isEqualTo(1);
        // Adicionar o que já está: nada muda nem audita.
        assertThat(api.post("/alunos/lote/tags", admin, Map.of("alunoIds", List.of(a1), "modo", "ADICIONAR",
                "tagIds", List.of(t1)), 200).path("alterados").asInt()).isZero();
        assertThat(auditorias("ALUNO_TAGS_ALTERADAS", a1)).isEqualTo(1);

        api.post("/alunos/lote/tags", admin, Map.of("alunoIds", List.of(a1, a2), "modo", "REMOVER", "tagIds", List.of(t1)), 200);
        assertThat(tagsDo(a2)).containsExactly(t2);
        api.post("/alunos/lote/tags", admin, Map.of("alunoIds", List.of(a1, a2), "modo", "SUBSTITUIR", "tagIds", List.of(t3)), 200);
        assertThat(tagsDo(a1)).containsExactly(t3);
        assertThat(api.post("/alunos/lote/tags", admin, Map.of("alunoIds", List.of(a1, a2), "modo", "SUBSTITUIR",
                "tagIds", List.of()), 200).path("alterados").asInt()).isEqualTo(2);
        assertThat(tagsDo(a1)).isEmpty();
        assertThat(tagsDo(a2)).isEmpty();

        // Lista vazia fora do SUBSTITUIR e tag de outra consultoria recusam o lote inteiro.
        api.post("/alunos/lote/tags", admin, Map.of("alunoIds", List.of(a1), "modo", "ADICIONAR", "tagIds", List.of()), 400);
        JsonNode outro = api.novoTreinador();
        UUID alheia = UUID.fromString(api.post("/tags-de-alunos", outro, Map.of("nome", "Alheia", "cor", "#6B7280"), 200)
                .path("id").asString());
        api.post("/alunos/lote/tags", admin, Map.of("alunoIds", List.of(a1), "modo", "ADICIONAR", "tagIds", List.of(t1, alheia)), 404);
        UUID anonimo = api.criarAluno(admin, "Aluno Fictício Tag Anônimo");
        anonimizar(anonimo, "Aluno Fictício Tag Anônimo");
        assertThat(tagsDo(a1)).isEmpty();
        // O anonimizado volta em recusados e os outros seguem.
        JsonNode comAnonimo = api.post("/alunos/lote/tags", admin, Map.of("alunoIds", List.of(a1, anonimo), "modo", "ADICIONAR",
                "tagIds", List.of(t1)), 200);
        assertThat(comAnonimo.path("alterados").asInt()).isEqualTo(1);
        assertThat(comAnonimo.path("recusados")).hasSize(1);
        assertThat(comAnonimo.path("recusados").get(0).path("alunoId").asString()).isEqualTo(anonimo.toString());
        assertThat(comAnonimo.path("recusados").get(0).path("codigo").asString()).isEqualTo("ALUNO_ANONIMIZADO");
        assertThat(tagsDo(a1)).containsExactly(t1);
        assertThat(tagsDo(anonimo)).isEmpty();
    }

    @Test
    void tagsQuemPassariaDoTetoVoltaEmRecusadosEOsOutrosSeguem() throws Exception {
        UUID cheio = api.criarAluno(admin, "Aluno Fictício Cheio");
        UUID vazio = api.criarAluno(admin, "Aluno Fictício Vazio");
        List<UUID> dez = new ArrayList<>();
        for (int i = 1; i <= 10; i++) dez.add(tag("Tag " + i));
        UUID onze = tag("Tag 11");
        api.put("/alunos/" + cheio + "/tags", admin, Map.of("tagIds", dez), 200);

        JsonNode r = api.post("/alunos/lote/tags", admin, Map.of("alunoIds", List.of(cheio, vazio), "modo", "ADICIONAR",
                "tagIds", List.of(onze)), 200);
        assertThat(r.path("alterados").asInt()).isEqualTo(1);
        assertThat(r.path("recusados")).hasSize(1);
        assertThat(r.path("recusados").get(0).path("alunoId").asString()).isEqualTo(cheio.toString());
        assertThat(r.path("recusados").get(0).path("codigo").asString()).isEqualTo("TAGS_LIMITE");
        assertThat(tagsDo(cheio)).hasSize(10).doesNotContain(onze);
        assertThat(tagsDo(vazio)).containsExactly(onze);

        List<UUID> onzeTags = new ArrayList<>(dez);
        onzeTags.add(onze);
        api.post("/alunos/lote/tags", admin, Map.of("alunoIds", List.of(vazio), "modo", "SUBSTITUIR", "tagIds", onzeTags), 422);
    }

    // ---- permissões ----

    @Test
    void semAPermissaoDeCadaRotaDa403() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Protegido");
        JsonNode leitor = membro("Só leitura", Set.of("ALUNO_LER"), false);
        Map<String, Object> corpo = lote(aluno);
        for (String rota : List.of("acesso/liberar", "acesso/desativar", "acesso/reativar", "reativar")) {
            api.post("/alunos/lote/" + rota, leitor, corpo, 403);
        }
        api.post("/alunos/lote/pausa-automatica", leitor, Map.of("alunoIds", List.of(aluno), "nunca", true), 403);
        api.post("/alunos/lote/tags", leitor, Map.of("alunoIds", List.of(aluno), "modo", "SUBSTITUIR", "tagIds", List.of()), 403);

        // Quem altera o aluno mas não tem o Financeiro nem o convite: pausa e acesso continuam fechados.
        JsonNode alterador = membro("Altera sem convite", Set.of("ALUNO_LER", "ALUNO_ALTERAR"), false);
        api.post("/alunos/lote/pausa-automatica", alterador, Map.of("alunoIds", List.of(aluno), "nunca", true), 403);
        api.post("/alunos/lote/acesso/liberar", alterador, corpo, 403);
        assertThat(banco.queryForObject("select pausa_automatica_nunca from aluno where id = ?", Boolean.class, aluno)).isFalse();
    }
}
