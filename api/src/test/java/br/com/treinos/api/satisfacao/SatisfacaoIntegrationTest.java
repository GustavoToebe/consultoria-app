package br.com.treinos.api.satisfacao;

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

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Pesquisa de satisfação (V190): chave por consultoria desligada por padrão, convite com anti-spam de 30 dias, adiar por 3 dias,
 * expiração em 14 dias, validação da resposta, "Avaliação baixa", NPS e médias, telefone só com autorização, permissões
 * {@code SATISFACAO_*}, isolamento entre consultorias e LGPD (exportação e anonimização). Dados fictícios.
 */
@AutoConfigureMockMvc
class SatisfacaoIntegrationTest extends AbstractIntegrationTest {

    private static final String CONFIG = "/satisfacao/configuracao";
    private static final List<String> AREAS = List.of("MONTAGEM_TREINOS", "DIETA", "ATENDIMENTO", "PRAZO_ATUALIZACOES", "APLICATIVO");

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

    private static List<Map<String, Object>> areas(Set<String> desligadas) {
        List<Map<String, Object>> lista = new ArrayList<>();
        for (String a : AREAS) {
            lista.add(Map.of("codigo", a, "ativa", !desligadas.contains(a)));
        }
        return lista;
    }

    private JsonNode ligar(JsonNode treinador, Set<String> desligadas) throws Exception {
        JsonNode atual = api.get(CONFIG, treinador, 200);
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("ligada", true);
        corpo.put("areas", areas(desligadas));
        corpo.put("versao", atual.path("versao").isNull() ? null : atual.path("versao").asLong());
        return api.put(CONFIG, treinador, corpo, 200);
    }

    private JsonNode alunoComAcesso(JsonNode treinador, String nome) throws Exception {
        UUID id = api.criarAluno(treinador, nome);
        JsonNode login = api.convidarEEntrar(treinador, id);
        return json.createObjectNode().put("alunoId", id.toString()).set("login", login);
    }

    private static Map<String, Object> resposta(int nota, boolean problema, boolean autoriza, Integer notaDasAreas) {
        List<Map<String, Object>> areas = new ArrayList<>();
        for (String a : AREAS) {
            Map<String, Object> n = new HashMap<>();
            n.put("codigo", a);
            n.put("nota", notaDasAreas);
            areas.add(n);
        }
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("notaGeral", nota);
        corpo.put("motivo", "  Gostei do atendimento  ");
        corpo.put("autorizaContato", autoriza);
        corpo.put("teveProblema", problema);
        corpo.put("relatoProblema", "Demorou para responder");
        corpo.put("areas", areas);
        return corpo;
    }

    private JsonNode pedir() throws Exception {
        return api.post("/satisfacao/pedir", admin, null, 200);
    }

    private int contar(String tabela) {
        return jdbc.queryForObject("select count(*) from " + tabela + " where consultoria_id = ?", Integer.class, consultoria);
    }

    // ---- chave, configuração e permissões ----

    @Test
    void padraoDesligadoSemCriarLinhaLigarCriaARegraDeAtencaoEConflitoDeVersao() throws Exception {
        JsonNode padrao = api.get(CONFIG, admin, 200);
        assertThat(padrao.path("ligada").asBoolean()).isFalse();
        assertThat(padrao.path("areas")).hasSize(5);
        assertThat(padrao.path("areas").findValuesAsString("codigo")).containsExactlyElementsOf(AREAS);
        assertThat(padrao.path("versao").isNull()).isTrue();
        assertThat(contar("satisfacao_configuracao")).isZero();

        Map<String, Object> comVersaoSemLinha = new HashMap<>(Map.of("ligada", true, "areas", areas(Set.of())));
        comVersaoSemLinha.put("versao", 4L);
        api.put(CONFIG, admin, comVersaoSemLinha, 409);

        JsonNode ligada = ligar(admin, Set.of("DIETA"));
        assertThat(ligada.path("ligada").asBoolean()).isTrue();
        assertThat(ligada.path("areas").get(1).path("ativa").asBoolean()).isFalse();
        // A regra "Avaliação baixa" nasce ligada ao ligar a pesquisa, uma só vez.
        assertThat(jdbc.queryForObject("select count(*) from regra_de_atencao where consultoria_id = ? and tipo = 'NOTA_BAIXA' and ativa",
                Integer.class, consultoria)).isEqualTo(1);
        Map<String, Object> desligar = new HashMap<>(Map.of("ligada", false, "areas", areas(Set.of())));
        desligar.put("versao", ligada.path("versao").asLong());
        api.put(CONFIG, admin, desligar, 200);
        ligar(admin, Set.of());
        assertThat(jdbc.queryForObject("select count(*) from regra_de_atencao where consultoria_id = ? and tipo = 'NOTA_BAIXA'",
                Integer.class, consultoria)).isEqualTo(1);
        // Versão velha: 409.
        api.put(CONFIG, admin, desligar, 409);
        // Área desconhecida, repetida ou faltando: 422.
        JsonNode atual = api.get(CONFIG, admin, 200);
        Map<String, Object> invalida = new HashMap<>(Map.of("ligada", true, "areas", List.of(Map.of("codigo", "INVENTADA", "ativa", true))));
        invalida.put("versao", atual.path("versao").asLong());
        assertThat(api.put(CONFIG, admin, invalida, 422).path("codigo").asString()).isEqualTo("SATISFACAO_CONFIGURACAO_INVALIDA");
        assertThat(jdbc.queryForObject("select count(*) from auditoria where consultoria_id = ? and acao = 'SATISFACAO_CONFIGURADA'",
                Integer.class, consultoria)).isEqualTo(3);
    }

    @Test
    void equipeSemAsPermissoesSatisfacaoRecebe403EComLerNaoAltera() throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Sem satisfação " + UUID.randomUUID(), "permissoes", Set.of("ALUNO_LER")), 200)
                .path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        JsonNode sem = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        api.get(CONFIG, sem, 403);
        api.get("/satisfacao/painel", sem, 403);
        api.get("/satisfacao/respostas", sem, 403);
        api.post("/satisfacao/pedir", sem, null, 403);
        api.get("/satisfacao/pedir/previa", sem, 403);

        String perfilLer = api.post("/perfis", admin, Map.of("nome", "Lê satisfação " + UUID.randomUUID(),
                "permissoes", Set.of("ALUNO_LER", "SATISFACAO_LER")), 200).path("id").asString();
        JsonNode convite2 = api.post("/usuarios/convites", admin, Map.of("nome", "Outro membro",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfilLer), 200);
        JsonNode le = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite2.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        api.get("/satisfacao/painel", le, 200);
        api.post("/satisfacao/pedir", le, null, 403);
        api.get("/satisfacao/pedir/previa", le, 403);
        api.put(CONFIG, le, Map.of("ligada", true, "areas", areas(Set.of())), 403);
        // SATISFACAO_ALTERAR sozinha não vale: depende de SATISFACAO_LER.
        api.post("/perfis", admin, Map.of("nome", "Só altera " + UUID.randomUUID(), "permissoes", Set.of("ALUNO_LER", "SATISFACAO_ALTERAR")), 400);
    }

    // ---- convite ----

    @Test
    void pedirComAPesquisaDesligadaDa409ELigadaConvidaSoQuemPodeResponder() throws Exception {
        JsonNode ana = alunoComAcesso(admin, "Ana Fictícia");
        assertThat(api.post("/satisfacao/pedir", admin, null, 409).path("codigo").asString()).isEqualTo("SATISFACAO_DESLIGADA");
        assertThat(contar("satisfacao_convite")).isZero();
        // Aluno sem conta no app e aluno com o acesso desativado não são convidados.
        api.criarAluno(admin, "Bia Sem Acesso");
        JsonNode caio = alunoComAcesso(admin, "Caio Desativado");
        api.post("/alunos/" + caio.path("alunoId").asString() + "/acesso/desativar", admin, Map.of("motivo", "MANUAL"), 200);
        ligar(admin, Set.of());

        JsonNode primeiro = pedir();
        assertThat(primeiro.path("convidados").asInt()).isEqualTo(1);
        assertThat(primeiro.path("ignorados").asInt()).isZero();
        // Anti-spam de 30 dias: pedir de novo não convida quem tem convite recente (aberto, aqui).
        JsonNode segundo = pedir();
        assertThat(segundo.path("convidados").asInt()).isZero();
        assertThat(segundo.path("ignorados").asInt()).isEqualTo(1);
        assertThat(contar("satisfacao_convite")).isEqualTo(1);
        assertThat(api.get("/aluno/satisfacao/pendente", ana.path("login"), 200).path("disponivel").asBoolean()).isTrue();
        // Um convite, um item no sino do aluno convidado (mesmo sem push); o segundo pedido não duplica.
        JsonNode sino = api.get("/notificacoes", ana.path("login"), 200).path("itens");
        assertThat(sino).hasSize(1);
        assertThat(sino.get(0).path("tipo").asString()).isEqualTo("SATISFACAO");
        assertThat(sino.get(0).path("destino").asString()).isEqualTo("/aluno/satisfacao");

        // Depois de 30 dias do convite, convida de novo (o convite antigo já expirou, em 14).
        jdbc.update("update satisfacao_convite set criado_em = now() - interval '31 days', expira_em = now() - interval '17 days' "
                + "where consultoria_id = ?", consultoria);
        assertThat(pedir().path("convidados").asInt()).isEqualTo(1);
        assertThat(contar("satisfacao_convite")).isEqualTo(2);
    }

    @Test
    void previaDoPedidoContaComARegraDoEnvioSemGravarESoDaPropriaConsultoria() throws Exception {
        assertThat(api.get("/satisfacao/pedir/previa", admin, 409).path("codigo").asString()).isEqualTo("SATISFACAO_DESLIGADA");
        alunoComAcesso(admin, "Ana Fictícia");
        JsonNode bia = alunoComAcesso(admin, "Bia Convidada");
        jdbc.update("insert into satisfacao_convite (id, consultoria_id, aluno_id, criado_em, expira_em) "
                + "values (?, ?, ?::uuid, now() - interval '5 days', now() + interval '9 days')",
                UUID.randomUUID(), consultoria, bia.path("alunoId").asString());
        api.criarAluno(admin, "Caio Sem App");
        JsonNode dani = alunoComAcesso(admin, "Dani Desativada");
        api.post("/alunos/" + dani.path("alunoId").asString() + "/acesso/desativar", admin, Map.of("motivo", "MANUAL"), 200);
        // Só se anonimiza aluno inativo (409 ALUNO_ATIVO), então a Eva sai pela base de ativos; o ramo isAnonimizado() do
        // serviço é defensivo e o domínio não o alcança.
        UUID eva = api.criarAluno(admin, "Eva Anonimizada");
        api.patch("/alunos/" + eva + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + eva + "/anonimizar", admin, Map.of("nomeConfirmado", "Eva Anonimizada"), 200);
        // Outra consultoria, com a pesquisa ligada e dois alunos com app: não entra na conta desta.
        JsonNode outro = api.novoTreinador();
        alunoComAcesso(outro, "Zeca Fictício");
        alunoComAcesso(outro, "Yara Fictícia");
        ligar(outro, Set.of());
        ligar(admin, Set.of());

        JsonNode previa = api.get("/satisfacao/pedir/previa", admin, 200);
        assertThat(previa.propertyNames()).containsExactlyInAnyOrder("receberao", "foraPorConviteRecente", "foraSemApp");
        assertThat(previa.path("receberao").asInt()).isEqualTo(1);
        assertThat(previa.path("foraPorConviteRecente").asInt()).isEqualTo(1);
        assertThat(previa.path("foraSemApp").asInt()).isEqualTo(2);
        assertThat(contar("satisfacao_convite")).isEqualTo(1);

        // A prévia é o que o envio faz.
        JsonNode envio = pedir();
        assertThat(envio.path("convidados").asInt()).isEqualTo(previa.path("receberao").asInt());
        assertThat(envio.path("ignorados").asInt()).isEqualTo(previa.path("foraPorConviteRecente").asInt());
        JsonNode depois = api.get("/satisfacao/pedir/previa", admin, 200);
        assertThat(depois.path("receberao").asInt()).isZero();
        assertThat(depois.path("foraPorConviteRecente").asInt()).isEqualTo(2);
        assertThat(depois.path("foraSemApp").asInt()).isEqualTo(2);

        JsonNode doOutro = api.get("/satisfacao/pedir/previa", outro, 200);
        assertThat(doOutro.path("receberao").asInt()).isEqualTo(2);
        assertThat(doOutro.path("foraPorConviteRecente").asInt()).isZero();
        assertThat(doOutro.path("foraSemApp").asInt()).isZero();
    }

    @Test
    void previaContaConvidadoDepoisDesativadoComoSemAppAntesDoConviteRecente() throws Exception {
        JsonNode gil = alunoComAcesso(admin, "Gil Desativado");
        alunoComAcesso(admin, "Hugo Convidado");
        ligar(admin, Set.of());
        assertThat(pedir().path("convidados").asInt()).isEqualTo(2);
        api.post("/alunos/" + gil.path("alunoId").asString() + "/acesso/desativar", admin, Map.of("motivo", "MANUAL"), 200);

        // Os dois têm convite recente; o Gil, com o acesso desativado, conta só em foraSemApp.
        JsonNode previa = api.get("/satisfacao/pedir/previa", admin, 200);
        assertThat(previa.path("receberao").asInt()).isZero();
        assertThat(previa.path("foraPorConviteRecente").asInt()).isEqualTo(1);
        assertThat(previa.path("foraSemApp").asInt()).isEqualTo(1);
        JsonNode envio = pedir();
        assertThat(envio.path("convidados").asInt()).isZero();
        assertThat(envio.path("ignorados").asInt()).isEqualTo(1);
        assertThat(contar("satisfacao_convite")).isEqualTo(2);
    }

    @Test
    void agoraNaoEscondePor3DiasVoltaDepoisEExpiraEm14() throws Exception {
        JsonNode ana = alunoComAcesso(admin, "Ana Fictícia");
        ligar(admin, Set.of("ATENDIMENTO"));
        pedir();
        JsonNode pendente = api.get("/aluno/satisfacao/pendente", ana.path("login"), 200);
        assertThat(pendente.path("disponivel").asBoolean()).isTrue();
        assertThat(pendente.path("areas").findValuesAsString("codigo")).containsExactly("MONTAGEM_TREINOS", "DIETA", "PRAZO_ATUALIZACOES", "APLICATIVO");

        api.post("/aluno/satisfacao/adiar", ana.path("login"), null, 204);
        assertThat(api.get("/aluno/satisfacao/pendente", ana.path("login"), 200).path("disponivel").asBoolean()).isFalse();
        // O adiamento é de 3 dias: passado, o cartão volta (e o convite segue aberto).
        jdbc.update("update satisfacao_convite set adiado_ate = now() - interval '1 minute' where consultoria_id = ?", consultoria);
        assertThat(api.get("/aluno/satisfacao/pendente", ana.path("login"), 200).path("disponivel").asBoolean()).isTrue();
        Instant adiado = jdbc.queryForObject("select adiado_ate from satisfacao_convite where consultoria_id = ?", java.sql.Timestamp.class, consultoria).toInstant();
        assertThat(adiado).isBefore(Instant.now());

        // Expirado: some, não dá para responder e conta como não respondido na taxa.
        jdbc.update("update satisfacao_convite set expira_em = now() - interval '1 minute' where consultoria_id = ?", consultoria);
        assertThat(api.get("/aluno/satisfacao/pendente", ana.path("login"), 200).path("disponivel").asBoolean()).isFalse();
        assertThat(api.post("/aluno/satisfacao/responder", ana.path("login"), resposta(10, false, false, 10), 404).path("codigo").asString())
                .isEqualTo("SEM_CONVITE");
        JsonNode painel = api.get("/satisfacao/painel", admin, 200);
        assertThat(painel.path("convidados").asInt()).isEqualTo(1);
        assertThat(painel.path("respondidos").asInt()).isZero();
        assertThat(painel.path("taxaDeResposta").asDouble()).isZero();
        assertThat(painel.path("nps").isNull()).isTrue();
    }

    @Test
    void desligarAPesquisaEsconde() throws Exception {
        JsonNode ana = alunoComAcesso(admin, "Ana Fictícia");
        JsonNode ligada = ligar(admin, Set.of());
        pedir();
        Map<String, Object> desligar = new HashMap<>(Map.of("ligada", false, "areas", areas(Set.of())));
        desligar.put("versao", ligada.path("versao").asLong());
        api.put(CONFIG, admin, desligar, 200);
        assertThat(api.get("/aluno/satisfacao/pendente", ana.path("login"), 200).path("disponivel").asBoolean()).isFalse();
        api.post("/aluno/satisfacao/responder", ana.path("login"), resposta(8, false, false, 8), 404);
        api.post("/satisfacao/pedir", admin, null, 409);
    }

    // ---- resposta ----

    @Test
    void responderGravaCongelaOsNomesEReenvioNaoDuplica() throws Exception {
        JsonNode ana = alunoComAcesso(admin, "Ana Fictícia");
        ligar(admin, Set.of());
        pedir();
        api.post("/aluno/satisfacao/responder", ana.path("login"), resposta(9, false, true, 8), 201);
        api.post("/aluno/satisfacao/responder", ana.path("login"), resposta(2, true, false, 1), 200);
        assertThat(contar("satisfacao_resposta")).isEqualTo(1);
        assertThat(contar("satisfacao_resposta_area")).isEqualTo(5);
        assertThat(jdbc.queryForObject("select nota_geral from satisfacao_resposta where consultoria_id = ?", Integer.class, consultoria)).isEqualTo(9);
        assertThat(jdbc.queryForObject("select motivo from satisfacao_resposta where consultoria_id = ?", String.class, consultoria))
                .isEqualTo("Gostei do atendimento");
        // Sem problema, o relato é descartado (o CHECK também o exige).
        assertThat(jdbc.queryForObject("select relato_problema from satisfacao_resposta where consultoria_id = ?", String.class, consultoria)).isNull();
        assertThat(jdbc.queryForList("select area_nome from satisfacao_resposta_area where consultoria_id = ? order by ordem", String.class, consultoria))
                .containsExactly("Montagem dos treinos", "Dieta e alimentação", "Atendimento e suporte", "Prazo das atualizações", "Uso do aplicativo");
        assertThat(api.get("/aluno/satisfacao/pendente", ana.path("login"), 200).path("disponivel").asBoolean()).isFalse();
    }

    @Test
    void respostaInvalidaDa422SemRepetirTextoDoAluno() throws Exception {
        JsonNode ana = alunoComAcesso(admin, "Ana Fictícia");
        ligar(admin, Set.of("APLICATIVO"));
        pedir();
        Map<String, Object> foraDaFaixa = resposta(11, false, false, 5);
        JsonNode erro = api.post("/aluno/satisfacao/responder", ana.path("login"), foraDaFaixa, 422);
        assertThat(erro.path("codigo").asString()).isEqualTo("SATISFACAO_INVALIDA");
        assertThat(erro.toString()).doesNotContain("Gostei do atendimento").doesNotContain("Demorou");
        // Resposta com a área desligada (APLICATIVO) é inválida; faltando uma ativa também.
        api.post("/aluno/satisfacao/responder", ana.path("login"), resposta(8, false, false, 5), 422);
        Map<String, Object> faltando = resposta(8, false, false, 5);
        @SuppressWarnings("unchecked") List<Object> areas = (List<Object>) faltando.get("areas");
        areas.removeFirst();
        areas.removeLast();
        api.post("/aluno/satisfacao/responder", ana.path("login"), faltando, 422);
        Map<String, Object> notaDaAreaAlta = resposta(8, false, false, 5);
        @SuppressWarnings("unchecked") List<Map<String, Object>> a2 = (List<Map<String, Object>>) notaDaAreaAlta.get("areas");
        a2.removeLast();
        a2.getFirst().put("nota", 12);
        api.post("/aluno/satisfacao/responder", ana.path("login"), notaDaAreaAlta, 422);
        assertThat(contar("satisfacao_resposta")).isZero();
        // Todas as ativas, com N/A numa delas, vale.
        Map<String, Object> certa = resposta(7, false, false, 6);
        @SuppressWarnings("unchecked") List<Map<String, Object>> a3 = (List<Map<String, Object>>) certa.get("areas");
        a3.removeLast();
        a3.getFirst().put("nota", null);
        api.post("/aluno/satisfacao/responder", ana.path("login"), certa, 201);
        assertThat(jdbc.queryForObject("select count(*) from satisfacao_resposta_area where consultoria_id = ? and nao_se_aplica and nota is null",
                Integer.class, consultoria)).isEqualTo(1);
    }

    @Test
    void avaliacaoBaixaMarcaAtencaoSoComARegraLigadaESemExcecaoDoAluno() throws Exception {
        JsonNode ana = alunoComAcesso(admin, "Ana Fictícia");
        JsonNode bia = alunoComAcesso(admin, "Bia Fictícia");
        JsonNode caio = alunoComAcesso(admin, "Caio Fictício");
        JsonNode dani = alunoComAcesso(admin, "Dani Fictícia");
        ligar(admin, Set.of());
        pedir();
        api.post("/aluno/satisfacao/responder", ana.path("login"), resposta(6, false, false, 9), 201);   // nota baixa
        api.post("/aluno/satisfacao/responder", bia.path("login"), resposta(10, true, false, 9), 201);   // problema
        api.post("/aluno/satisfacao/responder", caio.path("login"), resposta(7, false, false, 9), 201);  // neutra, sem problema
        // A exceção do aluno (V114) que desliga a regra "Avaliação baixa" para a Dani vale.
        String regraId = jdbc.queryForObject("select id::text from regra_de_atencao where consultoria_id = ? and tipo = 'NOTA_BAIXA'", String.class, consultoria);
        jdbc.update("insert into regra_de_atencao_aluno (id, consultoria_id, regra_id, aluno_id, ativa, versao) values (?, ?, ?::uuid, ?::uuid, false, 0)",
                UUID.randomUUID(), consultoria, regraId, dani.path("alunoId").asString());
        api.post("/aluno/satisfacao/responder", dani.path("login"), resposta(1, true, false, 1), 201);
        assertThat(jdbc.queryForList("select atencao from satisfacao_resposta where consultoria_id = ? order by criado_em", Boolean.class, consultoria))
                .containsExactly(true, true, false, false);
        JsonNode lista = api.get("/satisfacao/respostas?filtro=ATENCAO", admin, 200);
        assertThat(lista.path("total").asInt()).isEqualTo(2);
        assertThat(lista.path("itens").findValuesAsString("alunoNome")).containsExactlyInAnyOrder("Ana Fictícia", "Bia Fictícia");
        assertThat(api.get("/satisfacao/respostas?filtro=PROBLEMA", admin, 200).path("total").asInt()).isEqualTo(2);
        assertThat(api.get("/satisfacao/painel", admin, 200).path("comAtencao").asInt()).isEqualTo(2);
        api.get("/satisfacao/respostas?filtro=QUALQUER", admin, 400);
    }

    @Test
    void telefoneSoSaiNaRespostaDeQuemAutorizouContato() throws Exception {
        JsonNode ana = alunoComAcesso(admin, "Ana Fictícia");
        JsonNode bia = alunoComAcesso(admin, "Bia Fictícia");
        jdbc.update("update usuario set telefone = '(11) 91234-5678' where id = (select usuario_id from aluno where id = ?::uuid)", ana.path("alunoId").asString());
        jdbc.update("update usuario set telefone = '(11) 98765-4321' where id = (select usuario_id from aluno where id = ?::uuid)", bia.path("alunoId").asString());
        ligar(admin, Set.of());
        pedir();
        api.post("/aluno/satisfacao/responder", ana.path("login"), resposta(8, false, true, 8), 201);
        api.post("/aluno/satisfacao/responder", bia.path("login"), resposta(8, false, false, 8), 201);
        JsonNode itens = api.get("/satisfacao/respostas", admin, 200).path("itens");
        assertThat(itens).hasSize(2);
        for (JsonNode i : itens) {
            if (i.path("alunoNome").asString().startsWith("Ana")) {
                assertThat(i.path("autorizaContato").asBoolean()).isTrue();
                assertThat(i.path("telefoneContato").asString()).isEqualTo("(11) 91234-5678");
            } else {
                assertThat(i.path("autorizaContato").asBoolean()).isFalse();
                assertThat(i.path("telefoneContato").isNull()).isTrue();
            }
        }
        JsonNode soContato = api.get("/satisfacao/respostas?filtro=CONTATO", admin, 200);
        assertThat(soContato.path("total").asInt()).isEqualTo(1);
        // Aluno inativado depois: o telefone deixa de sair mesmo com a autorização antiga.
        jdbc.update("update aluno set ativo = false where id = ?::uuid", ana.path("alunoId").asString());
        for (JsonNode i : api.get("/satisfacao/respostas?filtro=CONTATO", admin, 200).path("itens")) {
            assertThat(i.path("telefoneContato").isNull()).isTrue();
        }
    }

    // ---- painel ----

    private void inserirResposta(UUID alunoId, int nota, Integer notaDaArea, boolean naoSeAplicaEmDieta) {
        UUID convite = UUID.randomUUID();
        UUID resposta = UUID.randomUUID();
        jdbc.update("insert into satisfacao_convite (id, consultoria_id, aluno_id, criado_em, expira_em, respondido_em) "
                + "values (?, ?, ?, now(), now() + interval '14 days', now())", convite, consultoria, alunoId);
        jdbc.update("insert into satisfacao_resposta (id, consultoria_id, aluno_id, convite_id, nota_geral, autoriza_contato, teve_problema) "
                + "values (?, ?, ?, ?, ?, false, false)", resposta, consultoria, alunoId, convite, nota);
        jdbc.update("insert into satisfacao_resposta_area (id, consultoria_id, resposta_id, area_codigo, area_nome, ordem, nao_se_aplica, nota) "
                + "values (?, ?, ?, 'APLICATIVO', 'Uso do aplicativo', 4, false, ?)", UUID.randomUUID(), consultoria, resposta, notaDaArea);
        jdbc.update("insert into satisfacao_resposta_area (id, consultoria_id, resposta_id, area_codigo, area_nome, ordem, nao_se_aplica, nota) "
                + "values (?, ?, ?, 'DIETA', 'Dieta e alimentação', 1, ?, ?)", UUID.randomUUID(), consultoria, resposta, naoSeAplicaEmDieta,
                naoSeAplicaEmDieta ? null : 10);
    }

    @Test
    void npsFaixasMediaPorAreaSemNaETaxaDeResposta() throws Exception {
        UUID ana = api.criarAluno(admin, "Ana Fictícia");
        // Menos de 5 respostas: os números saem, com o aviso.
        inserirResposta(ana, 10, 8, true);
        inserirResposta(ana, 9, 6, false);
        inserirResposta(ana, 3, 7, true);
        JsonNode poucas = api.get("/satisfacao/painel", admin, 200);
        assertThat(poucas.path("totalRespostas").asInt()).isEqualTo(3);
        assertThat(poucas.path("poucasRespostas").asBoolean()).isTrue();
        assertThat(poucas.path("nps").asInt()).isEqualTo(33);   // (2 promotores - 1 detrator) / 3
        // Com 5, sai o aviso. Neutros 7 e 8; detratores 0 a 6.
        inserirResposta(ana, 8, 5, true);
        inserirResposta(ana, 6, 9, true);
        JsonNode painel = api.get("/satisfacao/painel", admin, 200);
        assertThat(painel.path("poucasRespostas").asBoolean()).isFalse();
        assertThat(painel.path("promotores").asInt()).isEqualTo(2);
        assertThat(painel.path("neutros").asInt()).isEqualTo(1);
        assertThat(painel.path("detratores").asInt()).isEqualTo(2);
        assertThat(painel.path("nps").asInt()).isZero();
        assertThat(painel.path("taxaDeResposta").asDouble()).isEqualTo(1.0);
        // Médias: N/A fora do denominador; a menor média primeiro.
        JsonNode areas = painel.path("areas");
        assertThat(areas.get(0).path("codigo").asString()).isEqualTo("APLICATIVO");
        assertThat(areas.get(0).path("media").asDouble()).isEqualTo(7.0);   // (8+6+7+5+9)/5
        assertThat(areas.get(0).path("avaliacoes").asInt()).isEqualTo(5);
        assertThat(areas.get(1).path("codigo").asString()).isEqualTo("DIETA");
        assertThat(areas.get(1).path("media").asDouble()).isEqualTo(10.0);
        assertThat(areas.get(1).path("avaliacoes").asInt()).isEqualTo(1);
        assertThat(areas.get(1).path("naoSeAplica").asInt()).isEqualTo(4);
        // Período: sem respostas no passado, os números são nulos, nunca 0.
        JsonNode vazio = api.get("/satisfacao/painel?de=2020-01-01&ate=2020-01-31", admin, 200);
        assertThat(vazio.path("totalRespostas").asInt()).isZero();
        assertThat(vazio.path("nps").isNull()).isTrue();
        assertThat(vazio.path("taxaDeResposta").isNull()).isTrue();
        assertThat(vazio.path("areas")).isEmpty();
        api.get("/satisfacao/painel?de=2021-01-31&ate=2021-01-01", admin, 400);
        api.get("/satisfacao/painel?de=2020-01-01", admin, 400);
    }

    // ---- trava "só os próprios alunos" ----

    private JsonNode membroTravado() throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Satisfação travada " + UUID.randomUUID(), "soAlunosProprios", true,
                "permissoes", Set.of("ALUNO_LER", "SATISFACAO_LER", "SATISFACAO_ALTERAR")), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro travado fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private UUID alunoDe(JsonNode responsavel, String nome) throws Exception {
        return UUID.fromString(api.post("/alunos", admin, Map.of("nome", nome, "responsavelId",
                responsavel.path("usuario").path("id").asString()), 200).path("id").asString());
    }

    /** O membro travado, um aluno dele e um de outro responsável (o Administrador), com respostas de cada. */
    private JsonNode travado;
    private UUID meu;
    private UUID alheio;

    private void doisResponsaveisComRespostas() throws Exception {
        travado = membroTravado();
        meu = alunoDe(travado, "Aluno Próprio Fictício");
        alheio = alunoDe(admin, "Aluno Alheio Fictício");
        inserirResposta(meu, 10, 8, false);
        inserirResposta(alheio, 2, 3, false);
        inserirResposta(alheio, 4, 1, false);
        // O alheio com atenção, contato e problema, e mais um convite sem resposta: nada disso pode vazar pela contagem.
        jdbc.update("update satisfacao_resposta set atencao = true, autoriza_contato = true, teve_problema = true where aluno_id = ?", alheio);
        jdbc.update("insert into satisfacao_convite (id, consultoria_id, aluno_id, criado_em, expira_em) "
                + "values (?, ?, ?, now(), now() + interval '14 days')", UUID.randomUUID(), consultoria, alheio);
    }

    @Test
    void perfilTravadoSoListaAsRespostasDosPropriosAlunosEmTodoFiltro() throws Exception {
        doisResponsaveisComRespostas();
        for (String filtro : List.of("TODAS", "ATENCAO", "CONTATO", "PROBLEMA")) {
            JsonNode lista = api.get("/satisfacao/respostas?filtro=" + filtro, travado, 200);
            assertThat(lista.path("itens").findValuesAsString("alunoId")).as(filtro).doesNotContain(alheio.toString());
            assertThat(lista.path("itens").findValuesAsString("alunoNome")).as(filtro).doesNotContain("Aluno Alheio Fictício");
            assertThat(lista.path("total").asInt()).as(filtro).isEqualTo(filtro.equals("TODAS") ? 1 : 0);
        }
    }

    @Test
    void perfilTravadoTemPainelNpsMediasEContagensSoDosPropriosAlunos() throws Exception {
        doisResponsaveisComRespostas();
        JsonNode painel = api.get("/satisfacao/painel", travado, 200);
        assertThat(painel.path("totalRespostas").asInt()).isEqualTo(1);
        assertThat(painel.path("nps").asInt()).isEqualTo(100);
        assertThat(painel.path("detratores").asInt()).isZero();
        assertThat(painel.path("convidados").asLong()).isEqualTo(1);
        assertThat(painel.path("respondidos").asLong()).isEqualTo(1);
        assertThat(painel.path("comAtencao").asLong()).isZero();
        // Só a resposta do próprio: APLICATIVO 8 e DIETA 10, uma avaliação cada (com o alheio, APLICATIVO seria 4,0 em 3).
        assertThat(painel.path("areas").findValuesAsString("codigo")).containsExactly("APLICATIVO", "DIETA");
        assertThat(painel.path("areas").get(0).path("media").asDouble()).isEqualTo(8.0);
        assertThat(painel.path("areas").get(0).path("avaliacoes").asInt()).isEqualTo(1);
        assertThat(painel.path("areas").get(1).path("avaliacoes").asInt()).isEqualTo(1);
        // A configuração não tem dado de aluno: continua aberta.
        api.get(CONFIG, travado, 200);
    }

    @Test
    void perfilTravadoNaoPedeNemVeAPreviaDaConsultoriaInteira() throws Exception {
        doisResponsaveisComRespostas();
        ligar(admin, Set.of());
        assertThat(api.get("/satisfacao/pedir/previa", travado, 403).path("codigo").asString()).isEqualTo("PERMISSAO_NEGADA");
        assertThat(api.post("/satisfacao/pedir", travado, null, 403).path("codigo").asString()).isEqualTo("PERMISSAO_NEGADA");
        assertThat(contar("satisfacao_convite")).isEqualTo(4);
    }

    @Test
    void perfilTravadoLeMasNaoMudaAConfiguracaoDaConsultoriaInteira() throws Exception {
        doisResponsaveisComRespostas();
        Map<String, Object> corpo = new HashMap<>(Map.of("ligada", true, "areas", areas(Set.of())));
        corpo.put("versao", null);
        api.get(CONFIG, travado, 200);
        assertThat(api.put(CONFIG, travado, corpo, 403).path("codigo").asString()).isEqualTo("PERMISSAO_NEGADA");
        assertThat(contar("satisfacao_configuracao")).isZero();
        // Sem a trava, a mesma permissão grava.
        assertThat(ligar(admin, Set.of()).path("ligada").asBoolean()).isTrue();
    }

    @Test
    void perfilTravadoRecebe403ComPesquisaDesligadaANaoDe409() throws Exception {
        doisResponsaveisComRespostas();
        assertThat(api.get("/satisfacao/pedir/previa", travado, 403).path("codigo").asString()).isEqualTo("PERMISSAO_NEGADA");
        assertThat(api.post("/satisfacao/pedir", travado, null, 403).path("codigo").asString()).isEqualTo("PERMISSAO_NEGADA");
        assertThat(contar("satisfacao_convite")).isEqualTo(4);
    }

    @Test
    void semATravaOAdministradorContinuaVendoTodos() throws Exception {
        doisResponsaveisComRespostas();
        assertThat(api.get("/satisfacao/respostas", admin, 200).path("total").asInt()).isEqualTo(3);
        JsonNode painel = api.get("/satisfacao/painel", admin, 200);
        assertThat(painel.path("totalRespostas").asInt()).isEqualTo(3);
        assertThat(painel.path("convidados").asLong()).isEqualTo(4);
        assertThat(painel.path("respondidos").asLong()).isEqualTo(3);
        assertThat(painel.path("comAtencao").asLong()).isEqualTo(2);
        ligar(admin, Set.of());
        assertThat(api.get("/satisfacao/pedir/previa", admin, 200).path("foraSemApp").asInt()).isEqualTo(2);
    }

    @Test
    void outraConsultoriaNaoVeNemMexeNaPesquisa() throws Exception {
        JsonNode ana = alunoComAcesso(admin, "Ana Fictícia");
        ligar(admin, Set.of());
        pedir();
        api.post("/aluno/satisfacao/responder", ana.path("login"), resposta(4, true, true, 3), 201);

        JsonNode outro = api.novoTreinador();
        JsonNode config = api.get(CONFIG, outro, 200);
        assertThat(config.path("ligada").asBoolean()).isFalse();
        assertThat(api.get("/satisfacao/respostas", outro, 200).path("total").asInt()).isZero();
        assertThat(api.get("/satisfacao/painel", outro, 200).path("totalRespostas").asInt()).isZero();
        api.post("/satisfacao/pedir", outro, null, 409);
        // O aluno de outra consultoria sem convite não responde.
        JsonNode estranho = alunoComAcesso(outro, "Zeca Fictício");
        api.post("/aluno/satisfacao/responder", estranho.path("login"), resposta(10, false, false, 10), 404);
        assertThat(api.get("/aluno/satisfacao/pendente", estranho.path("login"), 200).path("disponivel").asBoolean()).isFalse();
    }

    // ---- LGPD ----

    @Test
    void exportacaoLevaAsRespostasEAAnonimizacaoLimpaOTextoComAPesquisaDesligada() throws Exception {
        JsonNode ana = alunoComAcesso(admin, "Ana Fictícia");
        String alunoId = ana.path("alunoId").asString();
        JsonNode ligada = ligar(admin, Set.of());
        pedir();
        api.post("/aluno/satisfacao/responder", ana.path("login"), resposta(5, true, true, 4), 201);

        JsonNode exportacao = api.get("/alunos/" + alunoId + "/exportacao", admin, 200);
        JsonNode itens = exportacao.path("satisfacao").path("itens");
        assertThat(itens).hasSize(1);
        assertThat(itens.get(0).path("motivo").asString()).isEqualTo("Gostei do atendimento");
        assertThat(itens.get(0).path("relatoProblema").asString()).isEqualTo("Demorou para responder");
        assertThat(itens.get(0).path("areas")).hasSize(5);

        // Anonimizar com a pesquisa desligada: o texto e o aceite de contato somem; a nota e as áreas ficam.
        Map<String, Object> desligar = new HashMap<>(Map.of("ligada", false, "areas", areas(Set.of())));
        desligar.put("versao", ligada.path("versao").asLong());
        api.put(CONFIG, admin, desligar, 200);
        api.patch("/alunos/" + alunoId + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + alunoId + "/anonimizar", admin, Map.of("nomeConfirmado", "Ana Fictícia"), 200);
        Map<String, Object> linha = jdbc.queryForMap("select nota_geral, motivo, relato_problema, autoriza_contato, teve_problema "
                + "from satisfacao_resposta where consultoria_id = ?", consultoria);
        assertThat(linha.get("motivo")).isNull();
        assertThat(linha.get("relato_problema")).isNull();
        assertThat(linha.get("autoriza_contato")).isEqualTo(false);
        assertThat(((Number) linha.get("nota_geral")).intValue()).isEqualTo(5);
        assertThat(contar("satisfacao_resposta_area")).isEqualTo(5);
        // A lista da equipe não devolve texto nem telefone do aluno anonimizado.
        JsonNode i = api.get("/satisfacao/respostas", admin, 200).path("itens").get(0);
        assertThat(i.path("motivo").isNull()).isTrue();
        assertThat(i.path("telefoneContato").isNull()).isTrue();
        assertThat(i.path("alunoAnonimizado").asBoolean()).isTrue();
    }
}
