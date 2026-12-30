package br.com.treinos.api.equipe;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

/**
 * Trava "vê e edita só os próprios alunos" (V126, R1128-C38) e o perfil típico de Treinador da equipe (R1128). Dados fictícios.
 * Um representante de cada porta: aluno no caminho, recurso no caminho, ids no corpo, listas e contagens, rota negada; mais o perfil
 * sem a trava vendo todos, o teto ao ligar e desligar a trava e a sessão derrubada ao ligá-la.
 */
@AutoConfigureMockMvc
class SoAlunosPropriosIntegrationTest extends AbstractIntegrationTest {

    /** O Treinador típico (atualizações, feedback, anamnese, modelos, biblioteca; dados sensíveis só ver). */
    private static final Set<String> TREINADOR = Set.of("PAINEL_VER", "ALUNO_LER", "ALUNO_ALTERAR", "ALUNO_CONVITE",
            "ALUNO_SENSIVEL_LER", "REGISTRO_LER", "PASTA_ALTERAR", "TREINO_LER", "TREINO_ALTERAR", "TREINO_PUBLICAR", "DIETA_LER",
            "DIETA_ALTERAR", "DIETA_PUBLICAR", "ATUALIZACAO_LER", "ATUALIZACAO_RESPONDER", "ANAMNESE_LER", "ANAMNESE_ALTERAR",
            "BIBLIOTECA_LER", "MODELO_LER", "MODELO_ALTERAR", "MODELO_APLICAR", "QUESTIONARIO_LER", "AGENDA_LER", "AGENDA_ALTERAR");

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private org.springframework.jdbc.core.JdbcTemplate banco;
    @Autowired @Qualifier("requestMappingHandlerMapping") private RequestMappingHandlerMapping mapeamento;
    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    private JsonNode perfil(String nome, Set<String> permissoes, boolean trava) throws Exception {
        return api.post("/perfis", admin, Map.of("nome", nome, "permissoes", permissoes, "soAlunosProprios", trava), 200);
    }

    private JsonNode membro(JsonNode perfil) throws Exception {
        var convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"),
                "perfilId", perfil.path("id").asString()), 200);
        return api.post("/publico/convites-equipe/aceitar", null, Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private static String id(JsonNode login) {
        return login.path("usuario").path("id").asString();
    }

    private UUID alunoDe(JsonNode responsavel, String nome) throws Exception {
        return UUID.fromString(api.post("/alunos", admin, Map.of("nome", nome, "responsavelId", id(responsavel)), 200).path("id").asString());
    }

    @Test
    void comATravaSoAlcancaOsProprios() throws Exception {
        var travado = membro(perfil("Treinador travado", TREINADOR, true));
        assertThat(api.get("/eu", travado, 200).at("/perfil/soAlunosProprios").asBoolean()).isTrue();
        UUID meu = alunoDe(travado, "Aluno Próprio Fictício");
        UUID outro = alunoDe(admin, "Aluno Alheio Fictício");
        var planoDoOutro = api.publicarTreino(admin, outro, ApiDeTeste.treino().conteudo());
        String planoId = planoDoOutro.at("/plano/id").asString();

        // Lista, busca, filtros e o total: só o próprio, nada vaza.
        var lista = api.get("/alunos?situacao=TODOS", travado, 200);
        assertThat(lista.path("total").asLong()).isEqualTo(1);
        assertThat(lista.path("itens").get(0).path("id").asString()).isEqualTo(meu.toString());
        assertThat(api.get("/alunos?busca=Alheio", travado, 200).path("total").asLong()).isZero();
        assertThat(api.get("/alunos?responsavel=" + id(admin), travado, 200).path("total").asLong()).isZero();
        assertThat(api.get("/alunos?responsavel=nenhum", travado, 200).path("total").asLong()).isZero();
        assertThat(api.get("/alunos?responsavel=" + id(travado), travado, 200).path("total").asLong()).isEqualTo(1);
        // Contagem do painel sem "meus": o escopo é forçado.
        assertThat(api.get("/painel", travado, 200).path("alunosAtivos").asLong()).isEqualTo(1);

        // Aluno no caminho: ficha, editar, convite, pastas e planos do outro = 404 (como de outra consultoria).
        api.get("/alunos/" + meu, travado, 200);
        api.get("/alunos/" + outro, travado, 404);
        api.put("/alunos/" + outro, travado, Map.of("nome", "Troca", "versao", 0), 404);
        api.post("/alunos/" + outro + "/convite", travado, null, 404);
        api.get("/alunos/" + outro + "/pastas", travado, 404);
        api.get("/alunos/" + outro + "/planos-treino", travado, 404);
        api.get("/alunos/" + outro + "/atualizacoes", travado, 404);
        // Recurso no caminho: o plano do outro.
        api.get("/planos-treino/" + planoId, travado, 404);
        api.put("/planos-treino/" + planoId + "/rascunho", travado, ApiDeTeste.rascunho("X", ApiDeTeste.treino().conteudo(), 0), 404);

        // Ids no corpo: lote que derruba tudo (404) e lote item a item (NAO_ENCONTRADO, igual a id inexistente).
        api.post("/alunos/lote/desativar", travado, Map.of("alunoIds", List.of(outro)), 404);
        var convites = api.post("/alunos/lote/convites", travado, Map.of("alunoIds", List.of(meu, outro)), 200).path("resultados");
        assertThat(convites.get(1).path("situacao").asString()).isEqualTo("NAO_ENCONTRADO");
        assertThat(convites.get(1).path("nome").isNull()).isTrue();
        // Copiar o treino do próprio aluno para o do outro: destino de outro responsável = 404.
        var meuPlano = api.publicarTreino(travado, meu, ApiDeTeste.treino().conteudo());
        api.post("/planos-treino/" + meuPlano.at("/plano/id").asString() + "/copiar-para-aluno", travado,
                Map.of("alunoId", outro, "titulo", "Cópia"), 404);

        // Rotas da consultoria inteira sem recorte: 403.
        api.get("/numeros", travado, 403);
        api.get("/importacoes", travado, 403);

        // O administrador continua vendo os dois.
        assertThat(api.get("/alunos?situacao=TODOS", admin, 200).path("total").asLong()).isEqualTo(2);
        api.get("/planos-treino/" + planoId, admin, 200);
    }

    /** A importação assistida casa, sugere e sobrescreve aluno de qualquer carteira: com a trava, nenhuma rota dela abre (D7). */
    @Test
    void comATravaNenhumaRotaDaImportacaoAssistidaAbre() throws Exception {
        var travado = membro(perfil("Treinador travado", TREINADOR, true));
        alunoDe(travado, "Aluno Próprio Fictício");
        UUID outro = alunoDe(admin, "Aluno Alheio Fictício");
        String sessao = api.post("/importacoes/assistidas/sessoes", admin, Map.of(), 200).path("id").asString();
        var antes = retratoDaImportacao(outro);

        var rotas = mapeamento.getHandlerMethods().keySet().stream()
                .filter(i -> i.getPatternValues().stream().anyMatch(p -> p.startsWith("/importacoes/assistidas")))
                .toList();
        assertThat(rotas).hasSizeGreaterThanOrEqualTo(16);
        for (var rota : rotas) {
            String caminho = rota.getPatternValues().iterator().next().replace("{id}", sessao)
                    .replaceAll("\\{[^}]+}", UUID.randomUUID().toString());
            var metodo = rota.getMethodsCondition().getMethods().iterator().next().asHttpMethod();
            var pedido = rota.getConsumesCondition().getConsumableMediaTypes().contains(MediaType.MULTIPART_FORM_DATA)
                    ? multipart(caminho).file(new MockMultipartFile("arquivo", "a.txt", "text/plain", "x".getBytes(java.nio.charset.StandardCharsets.UTF_8)))
                    : request(metodo, caminho).contentType(MediaType.APPLICATION_JSON)
                            .content(json.writeValueAsString(Map.of("revisaoEsperada", 0, "grupos",
                                    List.of(Map.of("alunoExistenteId", outro)))));
            var resposta = mvc.perform(pedido.header("X-Treinos-Cliente", "nativo")
                    .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(travado))).andReturn().getResponse();
            assertThat(resposta.getStatus()).as("%s %s", metodo, caminho).isEqualTo(403);
            assertThat(resposta.getContentAsString()).contains("PERMISSAO_NEGADA")
                    .doesNotContain(outro.toString(), "Alheio");
        }
        assertThat(retratoDaImportacao(outro)).isEqualTo(antes);
    }

    /** Tudo o que a importação grava, só da consultoria deste aluno (o Postgres é de todos os testes). */
    private List<String> retratoDaImportacao(UUID aluno) {
        return List.of("aluno", "importacao_sessao", "importacao_arquivo", "importacao_apelido_consultoria").stream()
                .flatMap(tabela -> banco.queryForList("select to_jsonb(t)::text from " + tabela + " t where consultoria_id ="
                        + " (select consultoria_id from aluno where id = ?) order by id", String.class, aluno).stream())
                .toList();
    }

    @Test
    void semATravaOMembroVeTodos() throws Exception {
        var livre = membro(perfil("Treinador livre", TREINADOR, false));
        assertThat(api.get("/eu", livre, 200).at("/perfil/soAlunosProprios").asBoolean()).isFalse();
        alunoDe(livre, "Aluno do Livre Fictício");
        UUID outro = alunoDe(admin, "Aluno do Admin Fictício");
        assertThat(api.get("/alunos?situacao=TODOS", livre, 200).path("total").asLong()).isEqualTo(2);
        api.get("/alunos/" + outro, livre, 200);
        api.get("/alunos/" + outro + "/planos-treino", livre, 200);
    }

    @Test
    void treinadorTipicoAlcancaCadaAreaEOsDadosSensiveisSoParaVer() throws Exception {
        var treinador = membro(perfil("Treinador típico", TREINADOR, false));
        UUID aluno = alunoDe(treinador, "Aluno Típico Fictício");
        api.get("/alunos/" + aluno, treinador, 200);
        api.get("/alunos/" + aluno + "/planos-treino", treinador, 200);
        api.get("/alunos/" + aluno + "/planos-dieta", treinador, 200);
        api.get("/alunos/" + aluno + "/planos-mobilidade", treinador, 200);
        api.get("/alunos/" + aluno + "/atualizacoes", treinador, 200);
        api.get("/alunos/" + aluno + "/anamneses", treinador, 200);
        api.get("/receitas", treinador, 200);
        api.get("/exercicios", treinador, 200);
        api.get("/questionarios", treinador, 200);
        api.get("/agenda/compromissos", treinador, 200);
        // Dados sensíveis: ler sim, gravar não (peso e cuidado de saúde pedem ALUNO_SENSIVEL_ALTERAR).
        api.get("/alunos/" + aluno + "/pesos", treinador, 200);
        api.post("/alunos/" + aluno + "/pesos", treinador, Map.of("pesoKg", 70, "data", "2026-11-30"), 403);
        // Fora do perfil: financeiro, equipe, medicação e ergogênicos.
        api.get("/financeiro/painel", treinador, 403);
        api.get("/usuarios", treinador, 403);
        api.get("/ergogenicos", treinador, 403);
    }

    @Test
    void lerModeloDeMobilidadeErgogenicosEMobilidadeDoAlunoPedemSoOLer() throws Exception {
        var leitor = membro(perfil("Só leitura de conteúdo", Set.of("MODELO_LER", "BIBLIOTECA_LER", "ERGOGENICO_LER", "ALUNO_LER", "TREINO_LER"), false));
        var semLer = membro(perfil("Sem leitura de conteúdo", Set.of("ALUNO_LER"), false));
        String mobilidade = api.get("/receitas?tipo=MOBILIDADE", leitor, 200).get(0).path("id").asString();
        api.get("/receitas/" + mobilidade, leitor, 200);
        api.get("/receitas/" + mobilidade, semLer, 403);
        api.get("/ergogenicos", leitor, 200);
        api.get("/ergogenicos", semLer, 403);
        UUID aluno = alunoDe(admin, "Aluno Mobilidade Fictício");
        api.publicarMobilidade(admin, aluno, ApiDeTeste.mobilidade().conteudo());
        api.get("/alunos/" + aluno + "/planos-mobilidade", leitor, 200);
        api.get("/alunos/" + aluno + "/planos-mobilidade", semLer, 403);
    }

    @Test
    void travaReduzPoderQuemEstaTravadoNaoDestravaNemCriaPerfilSemTrava() throws Exception {
        Set<String> gestao = Set.of("EQUIPE_LER", "PERFIL_ALTERAR", "ALUNO_LER");
        var gestorTravado = membro(perfil("Gestor travado", gestao, true));
        var gestorLivre = membro(perfil("Gestor livre", gestao, false));
        // Travado: cria perfil travado, não cria sem trava.
        api.post("/perfis", gestorTravado, Map.of("nome", "Sem trava pelo travado", "permissoes", Set.of("ALUNO_LER"), "soAlunosProprios", false), 403);
        var travadoPeloTravado = api.post("/perfis", gestorTravado, Map.of("nome", "Com trava pelo travado", "permissoes", Set.of("ALUNO_LER"),
                "soAlunosProprios", true), 200);
        // E não desliga a trava de ninguém.
        api.put("/perfis/" + travadoPeloTravado.path("id").asString(), gestorTravado, Map.of("nome", "Com trava pelo travado",
                "permissoes", Set.of("ALUNO_LER"), "soAlunosProprios", false, "versao", travadoPeloTravado.path("versao").asLong()), 403);
        // Sem trava: liga e desliga dentro do teto.
        var p = api.post("/perfis", gestorLivre, Map.of("nome", "Alvo do livre", "permissoes", Set.of("ALUNO_LER")), 200);
        assertThat(p.path("soAlunosProprios").asBoolean()).isFalse();
        var ligado = api.put("/perfis/" + p.path("id").asString(), gestorLivre, Map.of("nome", "Alvo do livre", "permissoes", Set.of("ALUNO_LER"),
                "soAlunosProprios", true, "versao", p.path("versao").asLong()), 200);
        assertThat(ligado.path("soAlunosProprios").asBoolean()).isTrue();
        // Campo ausente mantém o gravado (o app que não o conhece não destrava).
        var semCampo = api.put("/perfis/" + p.path("id").asString(), gestorLivre, Map.of("nome", "Alvo do livre", "permissoes", Set.of("ALUNO_LER"),
                "versao", ligado.path("versao").asLong()), 200);
        assertThat(semCampo.path("soAlunosProprios").asBoolean()).isTrue();
        // Duplicar leva a trava.
        assertThat(api.post("/perfis/" + p.path("id").asString() + "/duplicar", gestorLivre, null, 200).path("soAlunosProprios").asBoolean()).isTrue();
        var desligado = api.put("/perfis/" + p.path("id").asString(), gestorLivre, Map.of("nome", "Alvo do livre", "permissoes", Set.of("ALUNO_LER"),
                "soAlunosProprios", false, "versao", semCampo.path("versao").asLong()), 200);
        assertThat(desligado.path("soAlunosProprios").asBoolean()).isFalse();
    }

    @Test
    void ligarATravaDerrubaASessaoEGanharPermissaoValeNaProximaRequisicao() throws Exception {
        var p = perfil("Perfil de sessão da trava", Set.of("ALUNO_LER"), false);
        var membro = membro(p);
        // Ganhar permissão: vale na próxima requisição, com o mesmo token (permissões do banco, nunca do JWT).
        Map<String, Object> corpo = new HashMap<>(Map.of("nome", "Perfil de sessão da trava", "permissoes", Set.of("ALUNO_LER", "ALUNO_ALTERAR"),
                "versao", p.path("versao").asLong()));
        var ampliado = api.put("/perfis/" + p.path("id").asString(), admin, corpo, 200);
        assertThat(api.get("/eu", membro, 200).path("permissoes").toString()).contains("ALUNO_ALTERAR");
        // Ligar a trava reduz o acesso: sobe o cv e derruba bearer e refresh.
        api.put("/perfis/" + p.path("id").asString(), admin, Map.of("nome", "Perfil de sessão da trava", "permissoes", Set.of("ALUNO_LER", "ALUNO_ALTERAR"),
                "soAlunosProprios", true, "versao", ampliado.path("versao").asLong()), 200);
        api.get("/eu", membro, 401);
        api.post("/auth/refresh", null, Map.of("refreshToken", membro.path("refreshToken").asString()), 401);
    }

    @Test
    void o404DaTravaEIgualAoDoIdInexistente() throws Exception {
        var travado = membro(perfil("Treinador do 404", TREINADOR, true));
        UUID meu = alunoDe(travado, "Aluno 404 Próprio");
        UUID outro = alunoDe(admin, "Aluno 404 Alheio");
        String plano = api.publicarTreino(admin, outro, ApiDeTeste.treino().conteudo()).at("/plano/id").asString();
        String pasta = api.post("/alunos/" + outro + "/pastas", admin, Map.of("titulo", "Pasta fictícia"), 200).path("id").asString();
        assertThat(semRequestId(api.get("/planos-treino/" + plano, travado, 404)))
                .isEqualTo(semRequestId(api.get("/planos-treino/" + UUID.randomUUID(), travado, 404)));
        assertThat(semRequestId(api.put("/pastas/" + pasta, travado, Map.of("titulo", "Troca"), 404)))
                .isEqualTo(semRequestId(api.put("/pastas/" + UUID.randomUUID(), travado, Map.of("titulo", "Troca"), 404)));
        assertThat(semRequestId(api.get("/alunos/" + outro, travado, 404)))
                .isEqualTo(semRequestId(api.get("/alunos/" + UUID.randomUUID(), travado, 404)));
        // Filho de outro aluno sob o caminho do próprio: o peso do outro não sai pelo aluno próprio.
        var pesos = api.post("/alunos/" + outro + "/pesos", admin, Map.of("pesoKg", 70, "data", "2026-11-30"), 200);
        String pesoDoOutro = pesos.get(0).path("id").asString();
        var travadoQueEdita = membro(perfil("Treinador que edita sensíveis", Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "ALUNO_SENSIVEL_ALTERAR"), true));
        UUID meuDoQueEdita = alunoDe(travadoQueEdita, "Aluno do que edita");
        api.delete("/alunos/" + meuDoQueEdita + "/pesos/" + pesoDoOutro, travadoQueEdita, 404);
        assertThat(api.get("/alunos/" + outro + "/pesos", admin, 200)).hasSize(1);
        assertThat(meu).isNotNull();
    }

    @Test
    void agendaComATravaSoMostraEAlteraOQueEDoMembro() throws Exception {
        var travado = membro(perfil("Treinador da agenda", TREINADOR, true));
        UUID meu = alunoDe(travado, "Aluno Agenda Próprio");
        UUID outro = alunoDe(admin, "Aluno Agenda Alheio");
        String data = "2026-12-20";
        String doAdmin = api.post("/agenda/compromissos", admin, compromisso(outro, id(admin), data, "10:00"), 200).path("id").asString();
        api.post("/agenda/compromissos", travado, compromisso(meu, id(travado), data, "11:00"), 200);
        var lista = api.get("/agenda/compromissos?de=" + data + "&ate=" + data, travado, 200);
        assertThat(lista).hasSize(1);
        assertThat(api.get("/agenda/compromissos?de=" + data + "&ate=" + data + "&responsavel=" + id(admin), travado, 200)).isEmpty();
        assertThat(semRequestId(api.get("/agenda/compromissos/" + doAdmin, travado, 404)))
                .isEqualTo(semRequestId(api.get("/agenda/compromissos/" + UUID.randomUUID(), travado, 404)));
        api.post("/agenda/compromissos", travado, compromisso(outro, id(travado), data, "12:00"), 404);
        assertThat(api.get("/agenda/compromissos?de=" + data + "&ate=" + data, admin, 200)).hasSize(2);
    }

    @Test
    void financeiroComATravaNaoAlcancaCobrancaDeOutroResponsavel() throws Exception {
        Set<String> comFinanceiro = new java.util.HashSet<>(TREINADOR);
        comFinanceiro.addAll(Set.of("FINANCEIRO_LER", "FINANCEIRO_ALTERAR"));
        var travado = membro(perfil("Treinador do financeiro", comFinanceiro, true));
        UUID meu = alunoDe(travado, "Aluno Financeiro Próprio");
        UUID outro = alunoDe(admin, "Aluno Financeiro Alheio");
        Map<String, Object> avulsa = new HashMap<>(Map.of("pedidoId", UUID.randomUUID(), "alunoIds", List.of(meu, outro),
                "descricao", "Avaliação fictícia", "valorCentavos", 5_000, "parcelas", 1, "primeiroVencimento", "2026-12-20"));
        api.post("/financeiro/cobrancas-avulsas", admin, avulsa, 201);
        var doOutro = api.get("/alunos/" + outro + "/cobrancas", admin, 200).get(0);
        var doMeu = api.get("/alunos/" + meu + "/cobrancas", travado, 200).get(0);
        // Lista: só a do próprio, mesmo sem "meus".
        assertThat(api.get("/financeiro/cobrancas", travado, 200).path("total").asLong()).isEqualTo(1);
        // Pelo id no caminho e no lote: "não encontrada", como o id inexistente.
        api.post("/cobrancas/" + doOutro.path("id").asString() + "/cancelar", travado, Map.of("versao", doOutro.path("versao").asLong()), 404);
        var lote = api.post("/cobrancas/cancelar-em-lote", travado, Map.of("itens", List.of(
                Map.of("cobrancaId", doOutro.path("id").asString(), "versao", doOutro.path("versao").asLong()),
                Map.of("cobrancaId", doMeu.path("id").asString(), "versao", doMeu.path("versao").asLong())), "motivo", "Teste"), 200).path("resultados");
        assertThat(lote.get(0).path("codigo").asString()).isEqualTo("COBRANCA_NAO_ENCONTRADA");
        assertThat(lote.get(1).path("ok").asBoolean()).isTrue();
        // Cobrança avulsa para aluno de outro responsável: o mesmo 404 do aluno inexistente.
        api.post("/financeiro/cobrancas-avulsas", travado, Map.of("pedidoId", UUID.randomUUID(), "alunoIds", List.of(outro),
                "descricao", "Outra fictícia", "valorCentavos", 5_000, "parcelas", 1, "primeiroVencimento", "2026-12-20"), 404);
        api.get("/financeiro/exportacao?de=2026-12-01&ate=2026-12-31", travado, 403);
    }

    @Test
    void inscricaoAceitaDeOutroResponsavelSomeEAceitarFicaComQuemAceita() throws Exception {
        Set<String> comInteressados = new java.util.HashSet<>(TREINADOR);
        comInteressados.addAll(Set.of("INSCRICAO_LER", "INSCRICAO_ALTERAR"));
        var travado = membro(perfil("Treinador dos interessados", comInteressados, true));
        String codigo = abrirLink();
        String aceitaPeloAdmin = inscrever(codigo);
        String aberta = inscrever(codigo);
        api.post("/inscricoes/" + aceitaPeloAdmin + "/aceitar", admin, Map.of("convidar", false,
                "versao", api.get("/inscricoes/" + aceitaPeloAdmin, admin, 200).path("versao").asLong(), "semCobranca", true), 200);

        // Fila, contagens e retornos: a aceita do aluno do admin some; a aberta segue.
        List<String> fila = new java.util.ArrayList<>();
        api.get("/inscricoes?situacao=TODAS", travado, 200).path("itens").forEach(i -> fila.add(i.path("id").asString()));
        assertThat(fila).contains(aberta).doesNotContain(aceitaPeloAdmin);
        assertThat(api.get("/inscricoes/contagens", travado, 200).at("/porSituacao/ACEITA").asLong()).isZero();
        assertThat(api.get("/inscricoes/contagens", admin, 200).at("/porSituacao/ACEITA").asLong()).isEqualTo(1);
        api.get("/inscricoes/retornos", travado, 200);
        // Detalhe e ações: o mesmo 404 da inexistente (antes do corpo).
        assertThat(semRequestId(api.get("/inscricoes/" + aceitaPeloAdmin, travado, 404)))
                .isEqualTo(semRequestId(api.get("/inscricoes/" + UUID.randomUUID(), travado, 404)));
        assertThat(semRequestId(api.post("/inscricoes/" + aceitaPeloAdmin + "/aceitar", travado, Map.of(), 404)))
                .isEqualTo(semRequestId(api.post("/inscricoes/" + UUID.randomUUID() + "/aceitar", travado, Map.of(), 404)));
        api.post("/inscricoes/" + aceitaPeloAdmin + "/retornos", travado, Map.of(), 404);
        // Pela ficha do aluno: a de outro responsável responde como a do aluno inexistente.
        String alheio = api.get("/inscricoes/" + aceitaPeloAdmin, admin, 200).path("alunoId").asString();
        assertThat(semRequestId(api.get("/alunos/" + alheio + "/inscricao", travado, 404)))
                .isEqualTo(semRequestId(api.get("/alunos/" + UUID.randomUUID() + "/inscricao", travado, 404)));
        // Aceitar a aberta: o aluno novo fica com quem aceitou (senão sumiria da vista dele).
        var aceite = api.post("/inscricoes/" + aberta + "/aceitar", travado, Map.of("convidar", false,
                "versao", api.get("/inscricoes/" + aberta, travado, 200).path("versao").asLong(), "semCobranca", true), 200);
        api.get("/alunos/" + aceite.path("alunoId").asString(), travado, 200);
        api.get("/alunos/" + aceite.path("alunoId").asString() + "/inscricao", travado, 200);
    }

    @Test
    void comATravaOAlunoNovoEDeQuemCadastra() throws Exception {
        var travado = membro(perfil("Treinador que cadastra", TREINADOR, true));
        api.post("/alunos", travado, Map.of("nome", "Aluno para outro", "responsavelId", id(admin)), 403);
        String novo = api.post("/alunos", travado, Map.of("nome", "Aluno do próprio"), 200).path("id").asString();
        api.get("/alunos/" + novo, travado, 200);
        // Sem a trava nada muda: o livre cadastra para outro.
        var livre = membro(perfil("Treinador livre que cadastra", TREINADOR, false));
        api.post("/alunos", livre, Map.of("nome", "Aluno para o admin", "responsavelId", id(admin)), 200);
    }

    @Test
    void inexistenteEAlheioDaoAMesmaRespostaMesmoComCorpoInvalido() throws Exception {
        Set<String> comFinanceiro = new java.util.HashSet<>(TREINADOR);
        comFinanceiro.addAll(Set.of("FINANCEIRO_LER", "FINANCEIRO_ALTERAR"));
        var travado = membro(perfil("Treinador do inexistente", comFinanceiro, true));
        UUID meu = alunoDe(travado, "Aluno Inexistente Próprio");
        UUID outro = alunoDe(admin, "Aluno Inexistente Alheio");
        api.post("/financeiro/cobrancas-avulsas", admin, new HashMap<>(Map.of("pedidoId", UUID.randomUUID(), "alunoIds", List.of(meu, outro),
                "descricao", "Avaliação fictícia", "valorCentavos", 5_000, "parcelas", 1, "primeiroVencimento", "2026-12-20")), 201);
        var alheia = api.get("/alunos/" + outro + "/cobrancas", admin, 200).get(0);
        var propria = api.get("/alunos/" + meu + "/cobrancas", travado, 200).get(0);
        // Corpo inválido: o inexistente não chega à validação (antes daria 400) e responde como o alheio.
        assertThat(semRequestId(api.post("/cobrancas/" + alheia.path("id").asString() + "/cancelar", travado, Map.of(), 404)))
                .isEqualTo(semRequestId(api.post("/cobrancas/" + UUID.randomUUID() + "/cancelar", travado, Map.of(), 404)));
        // Prévia da renegociação: própria + alheia = própria + inexistente (sem o 409 de alunos diferentes).
        assertThat(semRequestId(api.post("/cobrancas/renegociar/previa", travado, previa(propria, alheia.path("id").asString(),
                alheia.path("versao").asLong()), 404)))
                .isEqualTo(semRequestId(api.post("/cobrancas/renegociar/previa", travado, previa(propria, UUID.randomUUID().toString(), 0), 404)));
        // Compromisso sem responsável (o membro saiu): não é de ninguém, como o inexistente.
        String compromisso = api.post("/agenda/compromissos", admin, compromisso(outro, id(admin), "2026-12-21", "09:00"), 200)
                .path("id").asString();
        banco.update("update compromisso set responsavel_id = null where id = ?::uuid", compromisso);
        assertThat(semRequestId(api.get("/agenda/compromissos/" + compromisso, travado, 404)))
                .isEqualTo(semRequestId(api.get("/agenda/compromissos/" + UUID.randomUUID(), travado, 404)));
    }

    private static Map<String, Object> previa(JsonNode propria, String outraId, long outraVersao) {
        return new HashMap<>(Map.of("itens", List.of(
                Map.of("cobrancaId", propria.path("id").asString(), "versao", propria.path("versao").asLong()),
                Map.of("cobrancaId", outraId, "versao", outraVersao)),
                "acrescimoCentavos", 0, "descontoCentavos", 0, "parcelas", 1, "primeiroVencimento", "2026-12-25"));
    }

    private String abrirLink() throws Exception {
        JsonNode atual = api.get("/inscricoes/configuracao", admin, 200);
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("aberta", true);
        corpo.put("responsavelId", null);
        corpo.put("texto", null);
        corpo.put("versao", atual.path("versao").isNull() ? null : atual.path("versao").asLong());
        return api.put("/inscricoes/configuracao", admin, corpo, 200).path("codigo").asString();
    }

    private String inscrever(String codigo) throws Exception {
        String email = ApiDeTeste.emailUnico("interessado");
        api.post("/publico/inscricoes/" + codigo, null, Map.of("nome", "Interessado Fictício", "whatsapp",
                "119" + (10_000_000 + (int) (Math.random() * 89_999_999)), "email", email), 202);
        return api.get("/inscricoes?situacao=TODAS&busca=" + email, admin, 200).path("itens").get(0).path("id").asString();
    }

    private static Map<String, Object> compromisso(UUID aluno, String responsavel, String data, String hora) {
        return new HashMap<>(Map.of("alunoIds", List.of(aluno), "responsavelId", responsavel, "data", data, "hora", hora,
                "duracaoMinutos", 60));
    }

    /** O corpo do erro sem o id da requisição (o resto, código e mensagem, tem de ser igual). */
    private static String semRequestId(JsonNode erro) {
        return erro.path("codigo").asString() + "|" + erro.path("message").asString() + "|" + erro.path("status").asString();
    }
}
