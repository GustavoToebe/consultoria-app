package br.com.treinos.api.atualizacoes;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.equipe.CatalogoPermissoes;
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
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Atualizações recorrentes (plano docs/planos/atualizacoes-recorrentes-11-12.md, passo 2). O primeiro teste é a aceitação da
 * seção 4: o cenário é montado só com os contratos que valem antes e depois (corpo antigo com {@code pastaId}) e as
 * asserções foram escritas e conferidas no código antigo com a V152, antes da V153 e do código novo; não mudam depois.
 * Só dados fictícios.
 */
@AutoConfigureMockMvc
class AtualizacoesRecorrentesIntegrationTest extends AbstractIntegrationTest {
    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;
    private ApiDeTeste api;
    private JsonNode admin;
    private LocalDate hoje;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        hoje = LocalDate.now(Fuso.BRASILIA);
    }

    /** Aluno cadastrado há cinco meses (os prazos passados cabem na vida dele nos Números), com treino publicado numa pasta. */
    private UUID alunoComPasta(String nome, LocalDate fim) throws Exception {
        UUID aluno = api.criarAluno(admin, nome);
        banco.update("update consultoria set criado_em = now() - interval '5 months' where id = (select consultoria_id from aluno where id = ?)", aluno);
        banco.update("update aluno set criado_em = now() - interval '5 months' where id = ?", aluno);
        String pasta = api.post("/alunos/" + aluno + "/pastas", admin,
                Map.of("titulo", "Período fictício", "inicio", fim.minusDays(27), "fim", fim), 200).path("id").asString();
        JsonNode plano = api.post("/alunos/" + aluno + "/planos-treino", admin, Map.of("titulo", "Treino fictício", "pastaId", pasta), 200);
        String id = plano.path("plano").path("id").asString();
        JsonNode salvo = api.put("/planos-treino/" + id + "/rascunho", admin,
                ApiDeTeste.rascunho("Treino fictício", ApiDeTeste.treino().conteudo(), plano.path("plano").path("versao").asLong()), 200);
        api.post("/planos-treino/" + id + "/publicar", admin,
                Map.of("versao", salvo.path("plano").path("versao").asLong(), "confirmarAvisos", true), 200);
        return aluno;
    }

    /** Corpo do app antigo (sem {@code atualizacaoId}): exatamente o que os aparelhos sem OTA mandam. */
    private void enviarComoAppAntigo(JsonNode aluno) throws Exception {
        JsonNode atual = api.get("/aluno/atualizacao", aluno, 200);
        api.post("/aluno/atualizacao/enviar", aluno, Map.of("pastaId", atual.path("pastaId").asString(),
                "questionarioVersaoId", atual.path("questionarioVersaoId").asString(),
                "respostas", new LinkedHashMap<>(Map.of("peso", 80.5, "sono", 7, "alim_desempenho", 8, "treino_desempenho", 6))), 200);
    }

    private void avisarAtrasoComoAppAntigo(JsonNode aluno, LocalDate novaData) throws Exception {
        JsonNode atual = api.get("/aluno/atualizacao", aluno, 200);
        api.post("/aluno/atualizacao/atraso", aluno,
                Map.of("pastaId", atual.path("pastaId").asString(), "novaData", novaData, "motivo", "Viagem fictícia"), 200);
    }

    /**
     * Aceitação da seção 4: Atrasadas, Avisaram atraso, Próximas, Para revisar, os cartões do Início e os Números dão o mesmo
     * número no código antigo (V152) e no novo (V153). Números conferidos no código antigo em 11/12.
     */
    @Test
    void numerosDasAbasDoInicioEDosNumerosIguaisAosDoCodigoAntigo() throws Exception {
        UUID atrasada = alunoComPasta("Aluna atrasada fictícia", hoje.minusDays(40));
        JsonNode loginAtrasada = api.convidarEEntrar(admin, atrasada);
        UUID avisou = alunoComPasta("Aluno que avisou fictício", hoje.minusDays(3));
        avisarAtrasoComoAppAntigo(api.convidarEEntrar(admin, avisou), hoje.plusDays(5));
        UUID enviouAtrasado = alunoComPasta("Aluna que enviou depois fictícia", hoje.minusDays(2));
        enviarComoAppAntigo(api.convidarEEntrar(admin, enviouAtrasado));
        UUID enviouNoPrazo = alunoComPasta("Aluno no prazo fictício", hoje);
        enviarComoAppAntigo(api.convidarEEntrar(admin, enviouNoPrazo));
        UUID proxima = alunoComPasta("Aluna da próxima fictícia", hoje.plusDays(3));
        api.convidarEEntrar(admin, proxima);
        UUID longe = alunoComPasta("Aluno de pasta longa fictício", hoje.plusDays(20));
        api.convidarEEntrar(admin, longe);
        alunoComPasta("Aluna sem acesso fictícia", hoje.minusDays(10));

        // O aluno atrasado ainda vê a atualização dele como atrasada (o app antigo lê pastaId e a fase).
        JsonNode atualDaAtrasada = api.get("/aluno/atualizacao", loginAtrasada, 200);
        assertThat(atualDaAtrasada.path("fase").asString()).isEqualTo("ATRASADA");
        assertThat(atualDaAtrasada.path("dataAtualizacao").asString()).isEqualTo(hoje.minusDays(40).toString());

        JsonNode contagens = api.get("/atualizacoes/contagens", admin, 200);
        assertThat(contagens.path("PARA_REVISAR").asLong()).isEqualTo(2);
        assertThat(contagens.path("ATRASADAS").asLong()).isEqualTo(1);
        assertThat(contagens.path("AVISARAM_ATRASO").asLong()).isEqualTo(1);
        assertThat(contagens.path("PROXIMAS").asLong()).isEqualTo(2);
        assertThat(api.get("/atualizacoes/pagina?situacao=PROXIMAS", admin, 200).path("total").asLong()).isEqualTo(2);
        assertThat(api.get("/atualizacoes?situacao=ATRASADAS", admin, 200)).hasSize(1);

        JsonNode painel = api.get("/painel", admin, 200);
        assertThat(painel.path("atualizacoesParaRevisar").asLong()).isEqualTo(2);
        assertThat(painel.path("atualizacoesAtrasadas").asLong()).isEqualTo(1);
        assertThat(painel.path("atualizacoesAvisaramAtraso").asLong()).isEqualTo(1);
        assertThat(painel.path("atualizacoesProximas").asLong()).isEqualTo(2);
        assertThat(painel.path("alunosSemPastaComPeriodo").asLong()).isZero();

        // Números: a pasta vencida sem envio (com e sem acesso) e o envio depois do prazo são atrasadas; o envio no dia, no prazo.
        JsonNode numeros = api.get("/numeros", admin, 200);
        long atrasadas = 0, noPrazo = 0;
        for (JsonNode mes : numeros.path("meses")) {
            atrasadas += mes.path("atualizacoesAtrasadas").asLong();
            noPrazo += mes.path("atualizacoesNoPrazo").asLong();
        }
        assertThat(atrasadas).isEqualTo(3);
        assertThat(noPrazo).isEqualTo(1);
        long atrasadasDaEquipe = numeros.path("semResponsavel").path("atualizacoesAtrasadas").asLong();
        long paraRevisarDaEquipe = numeros.path("semResponsavel").path("atualizacoesParaRevisar").asLong();
        for (JsonNode linha : numeros.path("equipe")) {
            atrasadasDaEquipe += linha.path("atualizacoesAtrasadas").asLong();
            paraRevisarDaEquipe += linha.path("atualizacoesParaRevisar").asLong();
        }
        assertThat(atrasadasDaEquipe).isEqualTo(2);
        assertThat(paraRevisarDaEquipe).isEqualTo(2);

        // Lista de alunos: o filtro da situação da atualização acha a mesma aluna atrasada.
        assertThat(api.get("/alunos?atualizacao=ATRASADA", admin, 200).toString()).contains(atrasada.toString());
    }

    // ------------------------------------------------------------------------------------------------ código novo

    private UUID pastaDe(UUID aluno) {
        return banco.queryForObject("select id from pasta_plano where aluno_id = ?", UUID.class, aluno);
    }

    private List<JsonNode> ocorrencias(UUID pasta) throws Exception {
        List<JsonNode> lista = new ArrayList<>();
        api.get("/pastas/" + pasta + "/atualizacoes", admin, 200).forEach(lista::add);
        return lista;
    }

    private static JsonNode doFim(List<JsonNode> ocorrencias) {
        return ocorrencias.stream().filter(o -> o.path("sequencia").asInt() == 0).findFirst().orElseThrow();
    }

    private void periodo(UUID pasta, LocalDate inicio, LocalDate fim) throws Exception {
        api.put("/pastas/" + pasta, admin, Map.of("titulo", "Período fictício", "inicio", inicio, "fim", fim), 200);
    }

    private Map<String, Object> respostas(JsonNode atual, String id) {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("atualizacaoId", id);
        corpo.put("questionarioVersaoId", atual.path("questionarioVersaoId").asString());
        corpo.put("respostas", Map.of("peso", 80.5, "sono", 7, "alim_desempenho", 8, "treino_desempenho", 6));
        return corpo;
    }

    private int eventos(String acao, UUID entidade) {
        return banco.queryForObject("select count(*) from auditoria where acao = ? and entidade_id = ?::uuid", Integer.class, acao, entidade.toString());
    }

    private JsonNode membro(Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", admin,
                Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", CatalogoPermissoes.comDependencias(permissoes)), 200)
                .get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    /**
     * D11: a semanal não respondida fica em Atrasadas e acumula; o aluno vê a mais antiga e envia pelo id da ocorrência; mudar o
     * período mantém o id da ocorrência do fim (só a data muda); remover o item leva as ABERTA dele e deixa a enviada.
     */
    @Test
    void semanalAtrasadaAcumulaEOAlunoEnviaPeloIdDaOcorrencia() throws Exception {
        UUID aluno = alunoComPasta("Aluna semanal fictícia", hoje.plusDays(10));
        JsonNode login = api.convidarEEntrar(admin, aluno);
        UUID pasta = pastaDe(aluno);
        String fim = doFim(ocorrencias(pasta)).path("id").asString();

        periodo(pasta, hoje.minusDays(20), hoje.plusDays(20));
        assertThat(ocorrencias(pasta)).hasSize(1);
        assertThat(doFim(ocorrencias(pasta)).path("id").asString()).isEqualTo(fim);
        assertThat(doFim(ocorrencias(pasta)).path("data").asString()).isEqualTo(hoje.plusDays(20).toString());

        JsonNode resumo = api.post("/pastas/" + pasta + "/atualizacoes/itens", admin, Map.of("tipo", "SEMANAS", "semanas", 1), 200);
        assertThat(resumo.path("atualizacoes")).hasSize(2);
        String semanal = banco.queryForObject("select id::text from atualizacao_item where pasta_id = ? and tipo = 'SEMANAS'", String.class, pasta);
        // Nasce hoje: as semanas que já passaram não viram cobrança; só as de hoje em diante.
        assertThat(ocorrencias(pasta)).hasSize(4);
        // O item que já existia antes do início (como se tivesse vindo da lista padrão na criação) gera as semanas que passaram.
        banco.update("update atualizacao_item set criado_em = now() - interval '60 days' where id = ?::uuid", semanal);
        periodo(pasta, hoje.minusDays(20), hoje.plusDays(20));
        List<JsonNode> todas = ocorrencias(pasta);
        assertThat(todas).extracting(o -> o.path("data").asString()).containsExactly(hoje.minusDays(13).toString(),
                hoje.minusDays(6).toString(), hoje.plusDays(1).toString(), hoje.plusDays(8).toString(), hoje.plusDays(15).toString(),
                hoje.plusDays(20).toString());
        assertThat(todas).filteredOn(o -> o.path("fase").asString().equals("ATRASADA")).hasSize(2);
        assertThat(doFim(todas).path("id").asString()).isEqualTo(fim);

        // Atrasadas acumula as duas semanas do mesmo aluno.
        JsonNode atrasadas = api.get("/atualizacoes?situacao=ATRASADAS", admin, 200);
        List<JsonNode> doAluno = new ArrayList<>();
        atrasadas.forEach(l -> { if (l.path("alunoId").asString().equals(aluno.toString())) doAluno.add(l); });
        assertThat(doAluno).hasSize(2).allSatisfy(l -> assertThat(l.path("tipo").asString()).isEqualTo("SEMANAS"));

        // O aluno vê a mais antiga e as outras; envia pelo id; o reenvio devolve 200 sem mudar nada.
        JsonNode atual = api.get("/aluno/atualizacao", login, 200);
        assertThat(atual.path("dataAtualizacao").asString()).isEqualTo(hoje.minusDays(13).toString());
        assertThat(atual.path("fase").asString()).isEqualTo("ATRASADA");
        assertThat(atual.path("outras")).isNotEmpty();
        String primeira = atual.path("id").asString();
        JsonNode enviada = api.post("/aluno/atualizacao/enviar", login, respostas(atual, primeira), 200);
        assertThat(enviada.path("id").asString()).isEqualTo(primeira);
        assertThat(api.post("/aluno/atualizacao/enviar", login, respostas(atual, primeira), 200).path("enviadaEm").asString())
                .isEqualTo(enviada.path("enviadaEm").asString());
        assertThat(api.get("/aluno/atualizacao", login, 200).path("dataAtualizacao").asString()).isEqualTo(hoje.minusDays(6).toString());
        // Id que não é dele (ou não existe): 409, nada gravado.
        assertThat(api.post("/aluno/atualizacao/enviar", login, respostas(atual, UUID.randomUUID().toString()), 409)
                .path("codigo").asString()).isEqualTo("ATUALIZACAO_NAO_ATUAL");

        // Nos Números: a semana enviada depois do prazo e a que venceu sem envio são atrasadas.
        long atrasadasNosNumeros = 0;
        for (JsonNode mes : api.get("/numeros", admin, 200).path("meses")) atrasadasNosNumeros += mes.path("atualizacoesAtrasadas").asLong();
        assertThat(atrasadasNosNumeros).isEqualTo(2);

        // Remover a semanal leva as ABERTA dela; a enviada fica (com o item removido) e o fim continua.
        api.delete("/pastas/" + pasta + "/atualizacoes/itens/" + semanal, admin, 200);
        assertThat(ocorrencias(pasta)).extracting(o -> o.path("id").asString()).containsExactly(primeira, fim);
        assertThat(eventos("PASTA_ATUALIZACAO_ADICIONADA", pasta)).isEqualTo(1);
        assertThat(eventos("PASTA_ATUALIZACAO_REMOVIDA", pasta)).isEqualTo(1);
    }

    /** Dois envios iguais ao mesmo tempo: o segundo espera a trava da pasta, relê a linha e devolve o reenvio (200), sem 500. */
    @Test
    void doisEnviosSimultaneosDaMesmaOcorrenciaDao200() throws Exception {
        UUID aluno = alunoComPasta("Aluna do envio duplo fictícia", hoje);
        JsonNode login = api.convidarEEntrar(admin, aluno);
        JsonNode atual = api.get("/aluno/atualizacao", login, 200);
        Map<String, Object> corpo = respostas(atual, atual.path("id").asString());
        var pronto = new java.util.concurrent.CountDownLatch(1);
        try (var executor = java.util.concurrent.Executors.newFixedThreadPool(2)) {
            List<java.util.concurrent.Future<JsonNode>> envios = new ArrayList<>();
            for (int i = 0; i < 2; i++) envios.add(executor.submit(() -> { pronto.await(); return api.post("/aluno/atualizacao/enviar", login, corpo, 200); }));
            pronto.countDown();
            assertThat(envios.get(0).get().path("enviadaEm").asString()).isEqualTo(envios.get(1).get().path("enviadaEm").asString());
        }
        assertThat(banco.queryForObject("select count(*) from atualizacao where aluno_id = ? and estado = 'ENVIADA'", Integer.class, aluno))
                .isEqualTo(1);
    }

    /**
     * D15: o corpo antigo com {@code pastaId} vai para a ocorrência principal da pasta (aqui só existe a do fim); pasta sem
     * nenhuma ocorrência, 409. Regras do item e isolamento.
     */
    @Test
    void corpoAntigoVaiParaAPrincipalRegrasDoItemEIsolamento() throws Exception {
        UUID avisa = alunoComPasta("Aluno que avisa fictício", hoje.plusDays(3));
        UUID pastaQueAvisa = pastaDe(avisa);
        api.post("/pastas/" + pastaQueAvisa + "/atualizacoes/itens", admin, Map.of("tipo", "MENSAL"), 200);
        avisarAtrasoComoAppAntigo(api.convidarEEntrar(admin, avisa), hoje.plusDays(5));
        assertThat(doFim(ocorrencias(pastaQueAvisa)).path("atrasoAte").asString()).isEqualTo(hoje.plusDays(5).toString());
        // O aviso é dado do aluno: remover o item não apaga a ocorrência avisada.
        api.delete("/pastas/" + pastaQueAvisa + "/atualizacoes/itens/" + doFim(ocorrencias(pastaQueAvisa)).path("itemId").asString(), admin, 200);
        assertThat(doFim(ocorrencias(pastaQueAvisa)).path("atrasoAte").asString()).isEqualTo(hoje.plusDays(5).toString());

        // Pasta sem o "No fim do período" e sem nenhuma ocorrência (a quinzenal nasce hoje e não cabe): 409.
        UUID semFim = alunoComPasta("Aluna sem fim fictícia", hoje);
        JsonNode login = api.convidarEEntrar(admin, semFim);
        UUID pasta = pastaDe(semFim);
        String itemFim = doFim(ocorrencias(pasta)).path("itemId").asString();
        api.post("/pastas/" + pasta + "/atualizacoes/itens", admin, Map.of("tipo", "SEMANAS", "semanas", 2), 200);
        api.delete("/pastas/" + pasta + "/atualizacoes/itens/" + itemFim, admin, 200);
        assertThat(api.post("/aluno/atualizacao/atraso", login, Map.of("pastaId", pasta.toString(), "novaData", hoje.plusDays(2)), 409)
                .path("codigo").asString()).isEqualTo("ATUALIZACAO_NAO_ATUAL");

        // Regras do item: semanas de 1 a 12, um fim só, data avulsa dentro do período.
        assertThat(api.post("/pastas/" + pasta + "/atualizacoes/itens", admin, Map.of("tipo", "SEMANAS", "semanas", 13), 422)
                .path("codigo").asString()).isEqualTo("ATUALIZACAO_ITEM_INVALIDO");
        api.post("/pastas/" + pasta + "/atualizacoes/itens", admin, Map.of("tipo", "FIM"), 200);
        assertThat(api.post("/pastas/" + pasta + "/atualizacoes/itens", admin, Map.of("tipo", "FIM"), 422)
                .path("codigo").asString()).isEqualTo("ATUALIZACAO_ITEM_INVALIDO");
        assertThat(api.post("/pastas/" + pasta + "/atualizacoes/itens", admin, Map.of("tipo", "DATA", "data", hoje.plusDays(90)), 422)
                .path("codigo").asString()).isEqualTo("ATUALIZACAO_ITEM_INVALIDO");

        // Outra consultoria: 404; sem a permissão de alterar a pasta: 403.
        JsonNode outro = api.novoTreinador();
        api.post("/pastas/" + pasta + "/atualizacoes/itens", outro, Map.of("tipo", "MENSAL"), 404);
        api.get("/pastas/" + pasta + "/atualizacoes", outro, 404);
        api.delete("/pastas/" + pasta + "/atualizacoes/itens/" + itemFim, outro, 404);
        api.post("/pastas/" + pasta + "/atualizacoes/itens", membro(Set.of("ALUNO_LER")), Map.of("tipo", "MENSAL"), 403);
    }

    private String estado(UUID pasta, LocalDate data) {
        return banco.queryForObject("select estado from atualizacao where pasta_id = ? and data_atualizacao = ?", String.class, pasta, data);
    }

    /**
     * D15 com recorrentes (2A): o corpo antigo, só com {@code pastaId}, grava na ocorrência principal (a que o aluno vê, a semanal
     * atrasada mais antiga), nunca na do fim; repetir o mesmo corpo é reenvio (200, mesma linha, a seguinte continua aberta);
     * respostas novas vão para a seguinte; o "vou atrasar" antigo também mira a principal; pasta de outro aluno, 404.
     */
    @Test
    void corpoAntigoVaiParaAPrincipalComReenvioIdempotenteEOutroAluno404() throws Exception {
        UUID aluno = alunoComPasta("Aluna do app antigo fictícia", hoje.plusDays(10));
        JsonNode login = api.convidarEEntrar(admin, aluno);
        UUID pasta = pastaDe(aluno);
        periodo(pasta, hoje.minusDays(20), hoje.plusDays(20));
        api.post("/pastas/" + pasta + "/atualizacoes/itens", admin, Map.of("tipo", "SEMANAS", "semanas", 1), 200);
        banco.update("update atualizacao_item set criado_em = now() - interval '60 days' where pasta_id = ? and tipo = 'SEMANAS'", pasta);
        periodo(pasta, hoje.minusDays(20), hoje.plusDays(20));

        JsonNode atual = api.get("/aluno/atualizacao", login, 200);
        assertThat(atual.path("dataAtualizacao").asString()).isEqualTo(hoje.minusDays(13).toString());
        Map<String, Object> corpoAntigo = new LinkedHashMap<>();
        corpoAntigo.put("pastaId", pasta.toString());
        corpoAntigo.put("questionarioVersaoId", atual.path("questionarioVersaoId").asString());
        corpoAntigo.put("respostas", Map.of("peso", 80.5, "sono", 7, "alim_desempenho", 8, "treino_desempenho", 6));

        JsonNode enviada = api.post("/aluno/atualizacao/enviar", login, corpoAntigo, 200);
        assertThat(enviada.path("id").asString()).isEqualTo(atual.path("id").asString());
        assertThat(estado(pasta, hoje.minusDays(13))).isEqualTo("ENVIADA");
        assertThat(estado(pasta, hoje.plusDays(20))).isEqualTo("ABERTA");

        // A resposta se perdeu e o aluno toca de novo: o mesmo corpo é o reenvio, e a semana seguinte não recebe as respostas.
        JsonNode reenvio = api.post("/aluno/atualizacao/enviar", login, corpoAntigo, 200);
        assertThat(reenvio.path("id").asString()).isEqualTo(enviada.path("id").asString());
        assertThat(reenvio.path("enviadaEm").asString()).isEqualTo(enviada.path("enviadaEm").asString());
        assertThat(estado(pasta, hoje.minusDays(6))).isEqualTo("ABERTA");

        // Respostas da semana seguinte (outras): vão para a nova principal.
        corpoAntigo.put("respostas", Map.of("peso", 80.0, "sono", 6, "alim_desempenho", 7, "treino_desempenho", 7));
        JsonNode segunda = api.post("/aluno/atualizacao/enviar", login, corpoAntigo, 200);
        assertThat(segunda.path("dataAtualizacao").asString()).isEqualTo(hoje.minusDays(6).toString());
        assertThat(estado(pasta, hoje.minusDays(6))).isEqualTo("ENVIADA");

        // O "vou atrasar" do app antigo vai para a principal de agora (a de amanhã), não para a do fim.
        api.post("/aluno/atualizacao/atraso", login, Map.of("pastaId", pasta.toString(), "novaData", hoje.plusDays(4)), 200);
        assertThat(banco.queryForObject("select atraso_ate from atualizacao where pasta_id = ? and data_atualizacao = ?",
                LocalDate.class, pasta, hoje.plusDays(1))).isEqualTo(hoje.plusDays(4));
        assertThat(banco.queryForObject("select atraso_ate from atualizacao where pasta_id = ? and data_atualizacao = ?",
                LocalDate.class, pasta, hoje.plusDays(20))).isNull();

        // Outro aluno (com pasta vigente própria) mandando a pasta desta aluna: 404 no envio e no atraso, nada gravado.
        JsonNode outro = api.convidarEEntrar(admin, alunoComPasta("Aluno intruso fictício", hoje));
        corpoAntigo.put("questionarioVersaoId", api.get("/aluno/atualizacao", outro, 200).path("questionarioVersaoId").asString());
        api.post("/aluno/atualizacao/enviar", outro, corpoAntigo, 404);
        api.post("/aluno/atualizacao/atraso", outro, Map.of("pastaId", pasta.toString(), "novaData", hoje.plusDays(2)), 404);
        assertThat(banco.queryForObject("select count(*) from atualizacao where pasta_id = ? and estado = 'ENVIADA'", Integer.class, pasta))
                .isEqualTo(2);
        assertThat(estado(pasta, hoje.plusDays(8))).isEqualTo("ABERTA");
    }

    /** A lista padrão: o PUT da marca sem o campo mantém; com o campo troca (auditado uma vez); a pasta nova recebe a lista. */
    @Test
    void listaPadraoDaConsultoriaChegaNaPastaNova() throws Exception {
        JsonNode consultoria = api.get("/consultoria", admin, 200);
        assertThat(consultoria.path("atualizacoesPadrao")).hasSize(1);
        assertThat(consultoria.path("atualizacoesPadrao").get(0).path("tipo").asString()).isEqualTo("FIM");
        Map<String, Object> marca = new LinkedHashMap<>(Map.of("nome", "Consultoria fictícia", "corPrimaria", "#C62828",
                "fonteTitulo", "PADRAO", "temaPadrao", "CLARO", "versao", consultoria.path("versao").asLong()));
        marca.put("atualizacoesPadrao", List.of(Map.of("tipo", "FIM"), Map.of("tipo", "SEMANAS", "semanas", 1)));
        JsonNode salva = api.put("/consultoria/marca", admin, marca, 200);
        assertThat(salva.path("atualizacoesPadrao")).hasSize(2);
        marca.remove("atualizacoesPadrao");
        marca.put("versao", salva.path("versao").asLong());
        assertThat(api.put("/consultoria/marca", admin, marca, 200).path("atualizacoesPadrao")).hasSize(2);
        marca.put("versao", api.get("/consultoria", admin, 200).path("versao").asLong());
        marca.put("atualizacoesPadrao", List.of(Map.of("tipo", "DATA")));
        assertThat(api.put("/consultoria/marca", admin, marca, 422).path("codigo").asString()).isEqualTo("ATUALIZACAO_ITEM_INVALIDO");

        UUID aluno = alunoComPasta("Aluno da lista padrão fictício", hoje.plusDays(20));
        UUID consultoriaId = banco.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, aluno);
        assertThat(banco.queryForObject("select count(*) from atualizacao_item where pasta_id = ? and removido_em is null", Integer.class,
                pastaDe(aluno))).isEqualTo(2);
        assertThat(ocorrencias(pastaDe(aluno))).hasSize(4);
        assertThat(eventos("ATUALIZACOES_PADRAO_ALTERADAS", consultoriaId)).isEqualTo(1);
    }

    // ------------------------------------------------------------------- hotfix 28/12: a resposta antiga não ocupa o ciclo novo

    /** "DATA ESTADO" das ocorrências do item (ou de todos, sem tipo), em ordem de data. */
    private List<String> datas(UUID pasta, String tipo) {
        return banco.query("select a.data_atualizacao, a.estado from atualizacao a join atualizacao_item i on i.id = a.item_id "
                + "where a.pasta_id = ? and i.tipo = ? order by a.data_atualizacao",
                (r, n) -> r.getString(1) + " " + r.getString(2), pasta, tipo);
    }

    private List<UUID> ids(UUID pasta) {
        return banco.queryForList("select id from atualizacao where pasta_id = ? order by data_atualizacao", UUID.class, pasta);
    }

    private String enviarAPrincipal(JsonNode login) throws Exception {
        JsonNode atual = api.get("/aluno/atualizacao", login, 200);
        String id = atual.path("id").asString();
        api.post("/aluno/atualizacao/enviar", login, respostas(atual, id), 200);
        return id;
    }

    /** O item passa a existir desde antes, para as recorrentes do passado nascerem. */
    private void antigo(UUID pasta, String tipo) {
        banco.update("update atualizacao_item set criado_em = now() - interval '90 days' where pasta_id = ? and tipo = ?", pasta, tipo);
    }

    @Test
    void fimRespondidoEPeriodoNovoCriaOutraSemTocarNaRespondida() throws Exception {
        UUID aluno = alunoComPasta("Aluna do novo ciclo fictícia", hoje);
        JsonNode login = api.convidarEEntrar(admin, aluno);
        UUID pasta = pastaDe(aluno);
        String enviada = enviarAPrincipal(login);

        // Só o título (mesmas datas) não cria nada.
        api.put("/pastas/" + pasta, admin, Map.of("titulo", "Outro título", "inicio", hoje.minusDays(27), "fim", hoje), 200);
        assertThat(datas(pasta, "FIM")).containsExactly(hoje + " ENVIADA");

        periodo(pasta, hoje, hoje.plusDays(10));
        assertThat(datas(pasta, "FIM")).containsExactly(hoje + " ENVIADA", hoje.plusDays(10) + " ABERTA");
        List<UUID> depois = ids(pasta);
        assertThat(depois.getFirst()).hasToString(enviada);
        periodo(pasta, hoje, hoje.plusDays(10));
        assertThat(ids(pasta)).isEqualTo(depois);
        // Mudar de novo move a aberta nova (o id fica), sem criar uma terceira.
        periodo(pasta, hoje, hoje.plusDays(12));
        assertThat(ids(pasta)).isEqualTo(depois);
        assertThat(datas(pasta, "FIM")).containsExactly(hoje + " ENVIADA", hoje.plusDays(12) + " ABERTA");

        // Revisada também não ocupa a vaga, e o aluno recebe a próxima em "outras".
        String versao = api.get("/atualizacoes/" + enviada, admin, 200).path("versao").asString();
        api.put("/atualizacoes/" + enviada + "/feedback", admin, Map.of("texto", "Retorno fictício", "versao", Long.parseLong(versao)), 200);
        periodo(pasta, hoje, hoje.plusDays(14));
        assertThat(datas(pasta, "FIM")).containsExactly(hoje + " REVISADA", hoje.plusDays(14) + " ABERTA");
        JsonNode atual = api.get("/aluno/atualizacao", login, 200);
        assertThat(atual.path("fase").asString()).isEqualTo("REVISADA");
        assertThat(atual.path("outras")).hasSize(1);
        assertThat(atual.path("outras").get(0).path("data").asString()).isEqualTo(hoje.plusDays(14).toString());

        // Encurtar para antes de hoje não inventa atrasada.
        periodo(pasta, hoje.minusDays(27), hoje.minusDays(1));
        assertThat(datas(pasta, "FIM")).containsExactly(hoje + " REVISADA");
        periodo(pasta, hoje.minusDays(27), hoje.minusDays(2));
        assertThat(datas(pasta, "FIM")).containsExactly(hoje + " REVISADA");

        // Outra consultoria: 404 na pasta, nada muda.
        JsonNode outro = api.novoTreinador();
        api.put("/pastas/" + pasta, outro, Map.of("titulo", "Intruso", "inicio", hoje, "fim", hoje.plusDays(30)), 404);
        api.post("/pastas/" + pasta + "/replicar", outro, Map.of("titulo", "Intruso", "inicio", hoje, "fim", hoje.plusDays(30)), 404);
        assertThat(ids(pasta)).hasSize(1);

        // Copiar (e o "Renovar", que é a mesma rota) nasce com a data do período novo; a origem fica.
        String copia = api.post("/pastas/" + pasta + "/replicar", admin,
                Map.of("titulo", "Cópia fictícia", "inicio", hoje, "fim", hoje.plusDays(27)), 200).path("id").asString();
        assertThat(datas(UUID.fromString(copia), "FIM")).containsExactly(hoje.plusDays(27) + " ABERTA");
        assertThat(datas(pasta, "FIM")).containsExactly(hoje + " REVISADA");
    }

    @Test
    void semanalEMensalRespondidasNaoOcupamAVagaDoPeriodoNovo() throws Exception {
        UUID aluno = alunoComPasta("Aluna semanal do novo ciclo fictícia", hoje.plusDays(20));
        JsonNode login = api.convidarEEntrar(admin, aluno);
        UUID pasta = pastaDe(aluno);
        api.post("/pastas/" + pasta + "/atualizacoes/itens", admin, Map.of("tipo", "SEMANAS", "semanas", 1), 200);
        antigo(pasta, "SEMANAS");
        periodo(pasta, hoje.minusDays(7), hoje.plusDays(20));
        enviarAPrincipal(login);

        periodo(pasta, hoje, hoje.plusDays(28));
        List<String> esperadas = List.of(hoje + " ENVIADA", hoje.plusDays(7) + " ABERTA", hoje.plusDays(14) + " ABERTA",
                hoje.plusDays(21) + " ABERTA");
        assertThat(datas(pasta, "SEMANAS")).isEqualTo(esperadas);
        List<UUID> depois = ids(pasta);
        periodo(pasta, hoje, hoje.plusDays(28));
        assertThat(ids(pasta)).isEqualTo(depois);
        // Período mais longo depois: a ocorrência do ciclo novo continua onde está e só entram as que faltam.
        periodo(pasta, hoje, hoje.plusDays(49));
        assertThat(datas(pasta, "SEMANAS")).containsExactly(hoje + " ENVIADA", hoje.plusDays(7) + " ABERTA", hoje.plusDays(14) + " ABERTA",
                hoje.plusDays(21) + " ABERTA", hoje.plusDays(28) + " ABERTA", hoje.plusDays(35) + " ABERTA", hoje.plusDays(42) + " ABERTA");
        assertThat(ids(pasta)).containsAll(depois);

        UUID outra = alunoComPasta("Aluno mensal do novo ciclo fictício", hoje.plusDays(70));
        JsonNode entrou = api.convidarEEntrar(admin, outra);
        UUID mensal = pastaDe(outra);
        api.post("/pastas/" + mensal + "/atualizacoes/itens", admin, Map.of("tipo", "MENSAL"), 200);
        antigo(mensal, "MENSAL");
        periodo(mensal, hoje.minusMonths(1), hoje.plusDays(100));
        LocalDate primeira = hoje.minusMonths(1).plusMonths(1);
        enviarAPrincipal(entrou);
        periodo(mensal, hoje, hoje.plusDays(100));
        assertThat(datas(mensal, "MENSAL")).containsExactly(primeira + " ENVIADA", hoje.plusMonths(1) + " ABERTA",
                hoje.plusMonths(2) + " ABERTA", hoje.plusMonths(3) + " ABERTA");
    }

    @Test
    void puxarOInicioDeSemanalRespondidaNaoCriaAtrasada() throws Exception {
        UUID aluno = alunoComPasta("Aluna do início puxado fictícia", hoje.plusDays(30));
        JsonNode login = api.convidarEEntrar(admin, aluno);
        UUID pasta = pastaDe(aluno);
        api.post("/pastas/" + pasta + "/atualizacoes/itens", admin, Map.of("tipo", "SEMANAS", "semanas", 1), 200);
        antigo(pasta, "SEMANAS");
        periodo(pasta, hoje.minusDays(12), hoje.plusDays(30));
        enviarAPrincipal(login);

        periodo(pasta, hoje.minusDays(15), hoje.plusDays(30));
        assertThat(datas(pasta, "SEMANAS")).containsExactly(hoje.minusDays(5) + " ENVIADA", hoje.plusDays(6) + " ABERTA",
                hoje.plusDays(13) + " ABERTA", hoje.plusDays(20) + " ABERTA");
    }

    @Test
    void dataAvulsaRespondidaNaoDuplicaEAvisoDeAtrasoAcompanha() throws Exception {
        UUID aluno = alunoComPasta("Aluna da data avulsa fictícia", hoje.plusDays(20));
        JsonNode login = api.convidarEEntrar(admin, aluno);
        UUID pasta = pastaDe(aluno);
        api.post("/pastas/" + pasta + "/atualizacoes/itens", admin, Map.of("tipo", "DATA", "data", hoje), 200);
        enviarAPrincipal(login);
        periodo(pasta, hoje.minusDays(3), hoje.plusDays(40));
        assertThat(datas(pasta, "DATA")).containsExactly(hoje + " ENVIADA");

        // Avisou atraso e não enviou: a mesma linha acompanha o período, com o aviso.
        UUID avisa = alunoComPasta("Aluno do aviso fictício", hoje);
        JsonNode entrou = api.convidarEEntrar(admin, avisa);
        UUID dele = pastaDe(avisa);
        avisarAtrasoComoAppAntigo(entrou, hoje.plusDays(5));
        List<UUID> antes = ids(dele);
        periodo(dele, hoje, hoje.plusDays(10));
        assertThat(ids(dele)).isEqualTo(antes);
        assertThat(datas(dele, "FIM")).containsExactly(hoje.plusDays(10) + " ABERTA");
        // Avisou e enviou: o período novo ganha a sua.
        periodo(dele, hoje, hoje);
        enviarAPrincipal(entrou);
        periodo(dele, hoje, hoje.plusDays(10));
        assertThat(datas(dele, "FIM")).containsExactly(hoje + " ENVIADA", hoje.plusDays(10) + " ABERTA");
        assertThat(banco.queryForObject("select count(*) from atualizacao where pasta_id = ? and atraso_ate is not null", Integer.class, dele))
                .isEqualTo(1);
    }
}
