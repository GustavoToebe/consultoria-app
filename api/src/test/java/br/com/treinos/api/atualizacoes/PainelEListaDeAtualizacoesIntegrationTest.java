package br.com.treinos.api.atualizacoes;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Os quatro contadores do painel e as listas que eles abrem têm de bater, com e sem "Meus alunos".
 * Dados fictícios: dois responsáveis, alunos com e sem linha de atualização gravada (a linha nasce no primeiro
 * envio ou aviso de atraso; antes disso a data vem do fim da pasta).
 */
@AutoConfigureMockMvc
class PainelEListaDeAtualizacoesIntegrationTest extends AbstractIntegrationTest {
    private static final String[] SITUACOES = {"PARA_REVISAR", "ATRASADAS", "AVISARAM_ATRASO", "PROXIMAS"};
    private static final Map<String, String> CAMPO_DO_PAINEL = Map.of(
            "PARA_REVISAR", "atualizacoesParaRevisar", "ATRASADAS", "atualizacoesAtrasadas",
            "AVISARAM_ATRASO", "atualizacoesAvisaramAtraso", "PROXIMAS", "atualizacoesProximas");

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private org.springframework.jdbc.core.JdbcTemplate banco;
    private ApiDeTeste api;
    private JsonNode admin;
    private JsonNode membro;
    private LocalDate hoje;
    private final Map<UUID, JsonNode> logins = new java.util.HashMap<>();

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        hoje = LocalDate.now(Fuso.BRASILIA);
        String perfil = api.post("/perfis", admin, Map.of("nome", "Revisor de check-in",
                "permissoes", Set.of("PAINEL_VER", "ALUNO_LER", "ALUNO_SENSIVEL_LER", "ATUALIZACAO_LER")), 200)
                .path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        membro = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    /** Aluno com acesso ao app (só ele entra nas contagens e na lista de atualizações) e o treino publicado numa pasta que termina em {@code fimDaPasta}. */
    private UUID alunoDe(JsonNode responsavel, String nome, LocalDate fimDaPasta) throws Exception {
        UUID aluno = alunoSemAcessoDe(responsavel, nome, fimDaPasta);
        logins.put(aluno, api.convidarEEntrar(admin, aluno));
        return aluno;
    }

    /** Mesmo cenário, mas sem acesso ao app: nunca poderá enviar atualização. */
    private UUID alunoSemAcessoDe(JsonNode responsavel, String nome, LocalDate fimDaPasta) throws Exception {
        JsonNode criado = api.post("/alunos", admin, Map.of("nome", nome,
                "responsavelId", responsavel.path("usuario").path("id").asString()), 200);
        UUID aluno = UUID.fromString(criado.path("id").asString());
        publicarPasta(aluno, fimDaPasta);
        return aluno;
    }

    /** Pasta nova com treino publicado: passa a ser a vigente do aluno (a anterior deixa de ser). */
    private void publicarPasta(UUID aluno, LocalDate fimDaPasta) throws Exception {
        String pasta = api.post("/alunos/" + aluno + "/pastas", admin,
                Map.of("titulo", "Período fictício", "inicio", fimDaPasta.minusDays(27), "fim", fimDaPasta), 200)
                .path("id").asString();
        JsonNode plano = api.post("/alunos/" + aluno + "/planos-treino", admin,
                Map.of("titulo", "Treino fictício", "pastaId", pasta), 200);
        String id = plano.path("plano").path("id").asString();
        JsonNode salvo = api.put("/planos-treino/" + id + "/rascunho", admin,
                ApiDeTeste.rascunho("Treino fictício", ApiDeTeste.treino().conteudo(),
                        plano.path("plano").path("versao").asLong()), 200);
        api.post("/planos-treino/" + id + "/publicar", admin,
                Map.of("versao", salvo.path("plano").path("versao").asLong(), "confirmarAvisos", true), 200);
    }

    /** Aluno (com acesso) cuja pasta vigente vem só da dieta publicada (sem treino ativo). */
    private UUID alunoSoComDieta(JsonNode responsavel, String nome, LocalDate fimDaPasta) throws Exception {
        UUID aluno = UUID.fromString(api.post("/alunos", admin, Map.of("nome", nome,
                "responsavelId", responsavel.path("usuario").path("id").asString()), 200).path("id").asString());
        String pasta = api.post("/alunos/" + aluno + "/pastas", admin,
                Map.of("titulo", "Período fictício", "inicio", fimDaPasta.minusDays(27), "fim", fimDaPasta), 200)
                .path("id").asString();
        JsonNode plano = api.post("/alunos/" + aluno + "/planos-dieta", admin,
                Map.of("titulo", "Dieta fictícia", "pastaId", pasta), 200);
        String id = plano.path("plano").path("id").asString();
        ConteudoDieta.Item item = new ConteudoDieta.Item(UUID.randomUUID(), UUID.randomUUID(), "Arroz branco cozido",
                new BigDecimal("150"), "g", new BigDecimal("191.7"), BigDecimal.ONE, BigDecimal.TEN, BigDecimal.ZERO, false);
        ConteudoDieta conteudo = new ConteudoDieta("Objetivo fictício", null, "Treinador Teste", List.of(
                new ConteudoDieta.Refeicao(UUID.randomUUID(), "Almoço", "12:00", null, List.of(
                        new ConteudoDieta.Opcao(UUID.randomUUID(), "A", List.of(item))))),
                List.of(), null, List.of());
        JsonNode salvo = api.put("/planos-dieta/" + id + "/rascunho", admin,
                ApiDeTeste.rascunho("Dieta fictícia", conteudo, plano.path("plano").path("versao").asLong()), 200);
        api.post("/planos-dieta/" + id + "/publicar", admin,
                Map.of("versao", salvo.path("plano").path("versao").asLong(), "confirmarAvisos", true), 200);
        logins.put(aluno, api.convidarEEntrar(admin, aluno));
        return aluno;
    }

    private JsonNode loginDoAluno(UUID aluno) {
        return logins.get(aluno);
    }

    private String pastaAtual(JsonNode loginAluno) throws Exception {
        return api.get("/aluno/atualizacao", loginAluno, 200).path("pastaId").asString();
    }

    private void enviar(JsonNode loginAluno) throws Exception {
        Map<String, Object> respostas = new LinkedHashMap<>(
                Map.of("peso", 80.5, "sono", 7, "alim_desempenho", 8, "treino_desempenho", 6));
        JsonNode atual = api.get("/aluno/atualizacao", loginAluno, 200);
        api.post("/aluno/atualizacao/enviar", loginAluno,
                Map.of("pastaId", atual.path("pastaId").asString(), "questionarioVersaoId", atual.path("questionarioVersaoId").asString(),
                        "respostas", respostas), 200);
    }

    private void avisarAtraso(JsonNode loginAluno, LocalDate novaData) throws Exception {
        api.post("/aluno/atualizacao/atraso", loginAluno,
                Map.of("pastaId", pastaAtual(loginAluno), "novaData", novaData), 200);
    }

    private long noPainel(JsonNode quem, String situacao, boolean meus) throws Exception {
        return api.get("/painel?meus=" + meus, quem, 200).path(CAMPO_DO_PAINEL.get(situacao)).asLong();
    }

    private int naLista(JsonNode quem, String situacao, boolean meus) throws Exception {
        return api.get("/atualizacoes?situacao=" + situacao + "&meus=" + meus, quem, 200).size();
    }

    @Test
    void contadoresDoPainelBatemComAsListasComESemMeusAlunos() throws Exception {
        // Do administrador: atrasada e próxima sem linha gravada; avisou atraso (próxima também).
        alunoDe(admin, "Aluno atrasado do administrador", hoje.minusDays(2));
        alunoDe(admin, "Aluno próximo do administrador", hoje.plusDays(3));
        UUID avisou = alunoDe(admin, "Aluno que avisou atraso", hoje);
        avisarAtraso(loginDoAluno(avisou), hoje.plusDays(2));
        // Do membro: próxima e atrasada sem linha gravada; uma enviada para revisar.
        alunoDe(membro, "Aluno próximo do membro", hoje.plusDays(2));
        alunoDe(membro, "Aluno atrasado do membro", hoje.minusDays(1));
        enviar(loginDoAluno(alunoDe(membro, "Aluno que enviou", hoje)));

        for (JsonNode quem : new JsonNode[]{admin, membro}) {
            for (boolean meus : new boolean[]{false, true}) {
                for (String situacao : SITUACOES) {
                    assertThat((long) naLista(quem, situacao, meus))
                            .as("lista × painel de %s (meus=%s)", situacao, meus)
                            .isEqualTo(noPainel(quem, situacao, meus));
                }
            }
        }
        // Pasta vindo só da dieta entra na mesma conta (atrasada, do membro).
        alunoSoComDieta(membro, "Aluno só com dieta", hoje.minusDays(3));
        assertThat(naLista(membro, "ATRASADAS", true)).isEqualTo(2);
        assertThat(noPainel(membro, "ATRASADAS", true)).isEqualTo(2);
        assertThat(naLista(admin, "ATRASADAS", false)).isEqualTo(3);
        // A lista é leve: o modelo, as respostas e o resumo ficam no detalhe.
        JsonNode item = api.get("/atualizacoes?situacao=PARA_REVISAR", admin, 200).get(0);
        assertThat(item.has("modelo") || item.has("respostas") || item.has("resumo")).isFalse();
        assertThat(item.path("nomeAluno").asString()).isEqualTo("Aluno que enviou");
        JsonNode detalhe = api.get("/atualizacoes/" + item.path("id").asString(), admin, 200);
        assertThat(detalhe.has("modelo")).isTrue();
        // Números esperados, para a igualdade acima não valer com tudo zerado.
        assertThat(naLista(admin, "ATRASADAS", true)).isEqualTo(1);
        assertThat(naLista(admin, "PROXIMAS", false)).isEqualTo(3);
        assertThat(naLista(admin, "PROXIMAS", true)).isEqualTo(2);
        assertThat(naLista(admin, "AVISARAM_ATRASO", true)).isEqualTo(1);
        assertThat(naLista(admin, "PARA_REVISAR", true)).isZero();
        assertThat(naLista(admin, "PARA_REVISAR", false)).isEqualTo(1);
        assertThat(naLista(membro, "PARA_REVISAR", true)).isEqualTo(1);
        assertThat(naLista(membro, "PROXIMAS", true)).isEqualTo(1);
        assertThat(naLista(membro, "AVISARAM_ATRASO", true)).isZero();
        // "Meus" não restringe quem não pede: a mesma lista de antes.
        assertThat(api.get("/atualizacoes?situacao=ATRASADAS", membro, 200)).hasSize(3);
    }

    @Test
    void alunoSemAcessoNaoEntraNasContagensNemNaListaDeAtualizacoes() throws Exception {
        // Sem acesso ao app (usuarioId nulo): a pasta vigente venceu ou vence, mas nunca haverá envio; só o aluno com acesso conta.
        alunoDe(admin, "Aluno atrasado com acesso", hoje.minusDays(2));
        alunoDe(admin, "Aluno próximo com acesso", hoje.plusDays(3));
        alunoSemAcessoDe(admin, "Aluno atrasado sem acesso", hoje.minusDays(2));
        alunoSemAcessoDe(membro, "Aluno próximo sem acesso", hoje.plusDays(3));

        for (boolean meus : new boolean[]{false, true}) {
            for (String situacao : SITUACOES) {
                assertThat((long) naLista(admin, situacao, meus)).as("lista × painel de %s (meus=%s)", situacao, meus)
                        .isEqualTo(noPainel(admin, situacao, meus));
            }
        }
        assertThat(noPainel(admin, "ATRASADAS", false)).isEqualTo(1);
        assertThat(noPainel(admin, "PROXIMAS", false)).isEqualTo(1);
        assertThat(noPainel(admin, "PROXIMAS", true)).isEqualTo(1);
        assertThat(api.get("/atualizacoes?situacao=ATRASADAS", admin, 200)).extracting(i -> i.path("nomeAluno").asString())
                .containsExactly("Aluno atrasado com acesso");
        assertThat(api.get("/atualizacoes/contagens", admin, 200).path("ATRASADAS").asLong()).isEqualTo(1);
        // O aluno sem acesso segue ativo e contado em alunosSemAcesso.
        assertThat(api.get("/painel", admin, 200).path("alunosSemAcesso").asLong()).isEqualTo(2);
    }

    @Test
    void paginaDaListaSegueAOrdemDaTelaEOTotalDaSituacao() throws Exception {
        // Três atrasadas, em datas e nomes fora de ordem; a página começa pela mais antiga (a que espera há mais tempo).
        alunoDe(admin, "Carla fictícia", hoje.minusDays(2));
        alunoDe(admin, "Bruno fictício", hoje.minusDays(5));
        alunoDe(admin, "Ana fictícia", hoje.minusDays(2));
        alunoDe(membro, "Dora fictícia", hoje.plusDays(2));

        JsonNode p0 = api.get("/atualizacoes/pagina?situacao=ATRASADAS&tamanho=2&pagina=0", admin, 200);
        JsonNode p1 = api.get("/atualizacoes/pagina?situacao=ATRASADAS&tamanho=2&pagina=1", admin, 200);
        JsonNode alem = api.get("/atualizacoes/pagina?situacao=ATRASADAS&tamanho=2&pagina=5", admin, 200);
        assertThat(p0.path("total").asLong()).isEqualTo(3);
        assertThat(p0.path("itens")).extracting(i -> i.path("nomeAluno").asString()).containsExactly("Bruno fictício", "Ana fictícia");
        assertThat(p1.path("itens")).extracting(i -> i.path("nomeAluno").asString()).containsExactly("Carla fictícia");
        assertThat(p1.path("total").asLong()).isEqualTo(3);
        assertThat(alem.path("itens")).isEmpty();
        assertThat(alem.path("total").asLong()).isEqualTo(3);
        // Mesmos filtros da lista: busca sem acento e "Meus" (aqui o admin é responsável das três; o membro, de uma próxima).
        assertThat(api.get("/atualizacoes/pagina?situacao=ATRASADAS&busca=carla", admin, 200).path("total").asLong()).isEqualTo(1);
        assertThat(api.get("/atualizacoes/pagina?situacao=PROXIMAS&meus=true", membro, 200).path("total").asLong()).isEqualTo(1);
        assertThat(api.get("/atualizacoes/pagina?situacao=PROXIMAS&meus=true", admin, 200).path("total").asLong()).isZero();
        // Outra consultoria não vê nada; situação inválida é 400.
        assertThat(api.get("/atualizacoes/pagina?situacao=ATRASADAS", api.novoTreinador(), 200).path("total").asLong()).isZero();
        api.get("/atualizacoes/pagina?situacao=QUALQUER", admin, 400);
    }

    private List<String> nomesDaPagina(String resto) throws Exception {
        List<String> nomes = new java.util.ArrayList<>();
        api.get("/atualizacoes/pagina?situacao=PARA_REVISAR" + resto, admin, 200).path("itens").forEach(i -> nomes.add(i.path("nomeAluno").asString()));
        return nomes;
    }

    /** Aluno com a atualização enviada há {@code dias} dias (o envio é de agora; só a hora gravada volta no tempo). */
    private void enviouHa(JsonNode responsavel, String nome, LocalDate fimDaPasta, int dias) throws Exception {
        UUID aluno = alunoDe(responsavel, nome, fimDaPasta);
        enviar(loginDoAluno(aluno));
        banco.update("update atualizacao set enviada_em = enviada_em - make_interval(days => ?) where aluno_id = ? and estado = 'ENVIADA'", dias, aluno);
    }

    @Test
    void paraRevisarOrdenaPeloEnvioPeloFimDaPastaOuPeloNome() throws Exception {
        // O fim da pasta e o envio em ordens contrárias: quem envia por último pode ter a pasta mais antiga.
        enviouHa(admin, "Ana fictícia", hoje, 2);
        enviouHa(admin, "Bruno fictício", hoje.minusDays(3), 0);
        enviouHa(membro, "Carla fictícia", hoje.minusDays(1), 1);

        assertThat(nomesDaPagina("&ordem=ENVIO")).containsExactly("Ana fictícia", "Carla fictícia", "Bruno fictício");
        assertThat(nomesDaPagina("&ordem=ENVIO&tamanho=2&pagina=1")).containsExactly("Bruno fictício");
        assertThat(nomesDaPagina("&ordem=FIM_DA_PASTA")).containsExactly("Bruno fictício", "Carla fictícia", "Ana fictícia");
        assertThat(nomesDaPagina("&ordem=NOME")).containsExactly("Ana fictícia", "Bruno fictício", "Carla fictícia");
        // Sem ordem, a data da atualização, como antes.
        assertThat(nomesDaPagina("")).containsExactly("Bruno fictício", "Carla fictícia", "Ana fictícia");
        api.get("/atualizacoes/pagina?situacao=PARA_REVISAR&ordem=QUALQUER", admin, 400);
        // Mais de um responsável na lista inteira, mesmo que a página só mostre um.
        assertThat(api.get("/atualizacoes/pagina?situacao=PARA_REVISAR&tamanho=1", admin, 200).path("variosResponsaveis").asBoolean()).isTrue();
        assertThat(api.get("/atualizacoes/pagina?situacao=PARA_REVISAR&meus=true", admin, 200).path("variosResponsaveis").asBoolean()).isFalse();
    }

    @Test
    void outraConsultoriaNaoVeNemContaNada() throws Exception {
        alunoDe(admin, "Aluno atrasado", hoje.minusDays(2));
        alunoDe(membro, "Aluno próximo", hoje.plusDays(1));
        JsonNode outro = api.novoTreinador();
        for (boolean meus : new boolean[]{false, true}) {
            for (String situacao : SITUACOES) {
                assertThat(noPainel(outro, situacao, meus)).isZero();
                assertThat(naLista(outro, situacao, meus)).isZero();
            }
        }
    }

    private JsonNode itemDaLista(JsonNode quem, UUID aluno) throws Exception {
        for (JsonNode item : api.get("/alunos?tamanho=100", quem, 200).path("itens")) {
            if (item.path("id").asString().equals(aluno.toString())) return item;
        }
        throw new AssertionError("Aluno fora da lista: " + aluno);
    }

    @Test
    void listaDeAlunosTrazASituacaoDaAtualizacaoDaPastaAtual() throws Exception {
        UUID atrasado = alunoDe(admin, "Aluno atrasado da lista", hoje.minusDays(2));
        UUID enviou = alunoDe(admin, "Aluno que enviou na lista", hoje);
        enviar(loginDoAluno(enviou));
        UUID avisou = alunoDe(admin, "Aluno que avisou na lista", hoje);
        avisarAtraso(loginDoAluno(avisou), hoje.plusDays(2));
        UUID soComDieta = alunoSoComDieta(admin, "Aluno só com dieta na lista", hoje.plusDays(10));
        UUID semPasta = UUID.fromString(api.post("/alunos", admin, Map.of("nome", "Aluno sem pasta na lista"), 200)
                .path("id").asString());

        JsonNode a = itemDaLista(admin, atrasado).path("atualizacao");
        assertThat(a.path("fase").asString()).isEqualTo("ATRASADA");
        assertThat(a.path("diasDeAtraso").asLong()).isEqualTo(2);
        assertThat(a.path("data").asString()).isEqualTo(hoje.minusDays(2).toString());
        // Desde a V153 a ocorrência do fim é linha gravada (ABERTA): o id é o dela, mesmo sem envio nem aviso.
        assertThat(a.path("id").asString()).isEqualTo(banco.queryForObject(
                "select id::text from atualizacao where aluno_id = ? and estado = 'ABERTA'", String.class, atrasado));

        JsonNode e = itemDaLista(admin, enviou).path("atualizacao");
        assertThat(e.path("fase").asString()).isEqualTo("ENVIADA");
        assertThat(e.path("id").asString()).isNotEmpty();

        JsonNode v = itemDaLista(admin, avisou).path("atualizacao");
        assertThat(v.path("atrasoAte").asString()).isEqualTo(hoje.plusDays(2).toString());

        assertThat(itemDaLista(admin, soComDieta).path("atualizacao").path("fase").asString()).isEqualTo("NENHUMA");
        assertThat(itemDaLista(admin, semPasta).path("atualizacao").isNull()).isTrue();
    }

    @Test
    void listaDeAlunosNaoTrazAtualizacaoSemPermissaoDeLerAtualizacoes() throws Exception {
        UUID aluno = alunoDe(admin, "Aluno atrasado sem permissão", hoje.minusDays(2));
        String perfil = api.post("/perfis", admin, Map.of("nome", "Só lista de alunos",
                "permissoes", Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER")), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Sem atualização",
                "email", ApiDeTeste.emailUnico("sematu"), "perfilId", perfil), 200);
        JsonNode sem = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        JsonNode item = itemDaLista(sem, aluno);
        assertThat(item.path("atualizacao").isNull()).isTrue();
        assertThat(itemDaLista(admin, aluno).path("atualizacao").path("fase").asString()).isEqualTo("ATRASADA");
    }

    /** "Para revisar" somando a equipe e os sem responsável, como o cartão dos Números. */
    private long nosNumeros(JsonNode quem) throws Exception {
        JsonNode n = api.get("/numeros", quem, 200);
        long soma = n.path("semResponsavel").path("atualizacoesParaRevisar").asLong();
        for (JsonNode l : n.path("equipe")) soma += l.path("atualizacoesParaRevisar").asLong();
        return soma;
    }

    private List<String> alunosParaRevisar(JsonNode quem) throws Exception {
        List<String> nomes = new java.util.ArrayList<>();
        api.get("/alunos?atualizacao=ENVIADA&tamanho=100", quem, 200).path("itens").forEach(i -> nomes.add(i.path("nome").asString()));
        return nomes;
    }

    /**
     * Uma regra só para "Para revisar" (10/12): a ENVIADA de pasta anterior entra na fila (com {@code pastaAnterior}), nas
     * contagens, no painel (o número do menu), no filtro da lista de alunos e bate com os Números; marcada como revisada, sai
     * de todos. Outra consultoria e o membro travado em outros alunos não a veem.
     */
    @Test
    void enviadaDePastaAnteriorEntraEmParaRevisarEmTudoAteSerRevisada() throws Exception {
        UUID anterior = alunoDe(membro, "Aluno com envio anterior", hoje);
        enviar(loginDoAluno(anterior));
        publicarPasta(anterior, hoje.plusDays(28));
        enviar(loginDoAluno(alunoDe(admin, "Aluno com envio vigente", hoje)));
        alunoDe(admin, "Aluno atrasado sem envio", hoje.minusDays(2));

        JsonNode pagina = api.get("/atualizacoes/pagina?situacao=PARA_REVISAR", admin, 200);
        assertThat(pagina.path("total").asLong()).isEqualTo(2);
        Map<String, JsonNode> porNome = new java.util.HashMap<>();
        pagina.path("itens").forEach(i -> porNome.put(i.path("nomeAluno").asString(), i));
        JsonNode itemAnterior = porNome.get("Aluno com envio anterior");
        assertThat(itemAnterior.path("pastaAnterior").asBoolean()).isTrue();
        assertThat(itemAnterior.path("fase").asString()).isEqualTo("ENVIADA");
        assertThat(porNome.get("Aluno com envio vigente").path("pastaAnterior").asBoolean()).isFalse();
        assertThat(api.get("/atualizacoes/contagens", admin, 200).path("PARA_REVISAR").asLong()).isEqualTo(2);
        assertThat(noPainel(admin, "PARA_REVISAR", false)).isEqualTo(2);
        assertThat(nosNumeros(admin)).isEqualTo(2);
        assertThat(alunosParaRevisar(admin)).containsExactlyInAnyOrder("Aluno com envio anterior", "Aluno com envio vigente");
        // Na lista de alunos a situação mostrada é a da pendente (para o grupo e o selo baterem com o filtro).
        assertThat(itemDaLista(admin, anterior).path("atualizacao").path("id").asString()).isEqualTo(itemAnterior.path("id").asString());
        // A anterior não muda as outras abas: a pasta nova ainda está longe; só o atrasado sem envio é atrasada.
        assertThat(naLista(admin, "ATRASADAS", false)).isEqualTo(1);
        assertThat(naLista(admin, "PROXIMAS", false)).isZero();
        // "Meus alunos" do membro: só a dele, igual na lista, nas contagens e no painel.
        assertThat(naLista(membro, "PARA_REVISAR", true)).isEqualTo(1);
        assertThat(noPainel(membro, "PARA_REVISAR", true)).isEqualTo(1);
        assertThat(api.get("/atualizacoes/contagens?meus=true", membro, 200).path("PARA_REVISAR").asLong()).isEqualTo(1);

        // Isolamento: outra consultoria não vê nem conta; o membro travado nos próprios alunos não vê a do outro responsável.
        JsonNode outra = api.novoTreinador();
        assertThat(naLista(outra, "PARA_REVISAR", false)).isZero();
        assertThat(nosNumeros(outra)).isZero();
        String perfil = api.post("/perfis", admin, Map.of("nome", "Travado fictício", "soAlunosProprios", true,
                "permissoes", Set.of("PAINEL_VER", "ALUNO_LER", "ALUNO_SENSIVEL_LER", "ATUALIZACAO_LER")), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Travado fictício",
                "email", ApiDeTeste.emailUnico("travado"), "perfilId", perfil), 200);
        JsonNode travado = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        assertThat(naLista(travado, "PARA_REVISAR", false)).isZero();
        assertThat(noPainel(travado, "PARA_REVISAR", false)).isZero();
        assertThat(alunosParaRevisar(travado)).isEmpty();
        api.get("/atualizacoes/" + itemAnterior.path("id").asString(), travado, 404);

        // Marcada como revisada, sai de todos os lugares de uma vez.
        api.post("/atualizacoes/" + itemAnterior.path("id").asString() + "/revisar", admin,
                Map.of("versao", api.get("/atualizacoes/" + itemAnterior.path("id").asString(), admin, 200).path("versao").asLong()), 200);
        assertThat(naLista(admin, "PARA_REVISAR", false)).isEqualTo(1);
        assertThat(api.get("/atualizacoes/contagens", admin, 200).path("PARA_REVISAR").asLong()).isEqualTo(1);
        assertThat(noPainel(admin, "PARA_REVISAR", false)).isEqualTo(1);
        assertThat(nosNumeros(admin)).isEqualTo(1);
        assertThat(alunosParaRevisar(admin)).containsExactly("Aluno com envio vigente");
        assertThat(itemDaLista(admin, anterior).path("atualizacao").path("fase").asString()).isEqualTo("NENHUMA");
    }
}
