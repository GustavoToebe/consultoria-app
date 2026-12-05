package br.com.treinos.api.inscricoes;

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
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * V111: sugestão de planos comerciais na página pública da inscrição (link completo e ficha rápida). Só ativos, só id,
 * nome, periodicidade e o preço apenas com a opção do link ligada; o plano escolhido é conferido (ativo e da consultoria
 * do link, senão 422 com mensagem fixa), vale mais que o texto de "Outro" e volta com o nome na fila e no detalhe. Só dados
 * fictícios.
 */
@AutoConfigureMockMvc
class PlanoNaInscricaoIntegrationTest extends AbstractIntegrationTest {

    private static final String MENSAGEM_FIXA = "Escolha um dos planos disponíveis.";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;

    private ApiDeTeste api;
    private JsonNode admin;
    private String codigo;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        JsonNode atual = api.get("/inscricoes/configuracao", admin, 200);
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("aberta", true);
        corpo.put("versao", atual.path("versao").isNull() ? null : atual.path("versao").asLong());
        codigo = api.put("/inscricoes/configuracao", admin, corpo, 200).path("codigo").asString();
    }

    private static String whatsappUnico() {
        return "119" + (10_000_000 + ThreadLocalRandom.current().nextInt(89_999_999));
    }

    private JsonNode criarPlano(JsonNode login, String nome, long valor, String periodicidade) throws Exception {
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("nome", nome + " " + UUID.randomUUID());
        corpo.put("valorCentavos", valor);
        corpo.put("periodicidade", periodicidade);
        corpo.put("incluiTreino", true);
        corpo.put("incluiDieta", false);
        corpo.put("linkDePagamento", "https://pagamento.exemplo.invalid/interno");
        if (periodicidade.equals("MENSAL")) { // mínimo e regra de saída só existem no plano mensal
            corpo.put("tempoMinimoMeses", 3);
            corpo.put("regraDeSaida", "Regra interna fictícia");
        }
        return api.post("/financeiro/planos", login, corpo, 200);
    }

    private void arquivar(JsonNode login, JsonNode plano) throws Exception {
        api.post("/financeiro/planos/" + plano.path("id").asString() + "/arquivar", login,
                Map.of("versao", plano.path("versao").asLong()), 200);
    }

    private JsonNode pagina(String codigoDoLink) throws Exception {
        return api.get("/publico/inscricoes/" + codigoDoLink, null, 200);
    }

    /** PUT da configuração do link padrão; {@code mostrar} nulo = campo ausente. */
    private JsonNode configurarPreco(JsonNode login, Boolean mostrar) throws Exception {
        JsonNode atual = api.get("/inscricoes/configuracao", login, 200);
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("aberta", true);
        corpo.put("versao", atual.path("versao").asLong());
        if (mostrar != null) corpo.put("mostrarPrecoDosPlanos", mostrar);
        return api.put("/inscricoes/configuracao", login, corpo, 200);
    }

    private Map<String, Object> corpoDaInscricao(String nome, String whatsapp) {
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("nome", nome);
        corpo.put("whatsapp", whatsapp);
        return corpo;
    }

    /** A ficha rápida e o formulário com "plano_combinado" pedem o e-mail (D2). */
    private static Map<String, Object> comEmail(Map<String, Object> corpo) {
        corpo.put("email", ApiDeTeste.emailUnico("inscrito"));
        return corpo;
    }

    private JsonNode inscreverEBuscar(String codigoDoLink, Map<String, Object> corpo, String whatsapp) throws Exception {
        api.post("/publico/inscricoes/" + codigoDoLink, null, corpo, 202);
        return api.get("/inscricoes?situacao=TODAS&busca=" + whatsapp, admin, 200).path("itens").get(0);
    }

    @Test
    void semPlanosAtivosAPaginaVemComListaVaziaEOpcaoDesligada() throws Exception {
        JsonNode arquivado = criarPlano(admin, "Arquivado", 11_00L, "ANUAL");
        arquivar(admin, arquivado);
        JsonNode pagina = pagina(codigo);
        assertThat(pagina.path("planos").isArray()).isTrue();
        assertThat(pagina.path("planos")).isEmpty();
        assertThat(pagina.path("mostrarPrecoDosPlanos").asBoolean()).isFalse();
    }

    @Test
    void paginaListaSoOsAtivosComSoOQueDeveEPrecoSoComAOpcaoLigada() throws Exception {
        JsonNode mensal = criarPlano(admin, "Mensal", 29_90_00L, "MENSAL");
        JsonNode trimestral = criarPlano(admin, "Trimestral", 79_90_00L, "TRIMESTRAL");
        JsonNode arquivado = criarPlano(admin, "Arquivado", 11_11_00L, "ANUAL");
        arquivar(admin, arquivado);
        JsonNode outra = api.novoTreinador();
        JsonNode deOutraConsultoria = criarPlano(outra, "Alheio", 55_55_00L, "SEMESTRAL");

        // Padrão: desligada. Só os ativos, só id, nome, periodicidade e valorCentavos nulo.
        assertThat(api.get("/inscricoes/configuracao", admin, 200).path("mostrarPrecoDosPlanos").asBoolean()).isFalse();
        JsonNode desligada = pagina(codigo);
        assertThat(desligada.path("mostrarPrecoDosPlanos").asBoolean()).isFalse();
        List<String> ids = desligada.path("planos").valueStream().map(p -> p.path("id").asString()).toList();
        assertThat(ids).containsExactlyInAnyOrder(mensal.path("id").asString(), trimestral.path("id").asString())
                .doesNotContain(arquivado.path("id").asString(), deOutraConsultoria.path("id").asString());
        desligada.path("planos").forEach(p -> {
            assertThat(p.propertyNames()).containsExactlyInAnyOrder("id", "nome", "periodicidade", "valorCentavos");
            assertThat(p.path("valorCentavos").isNull()).isTrue();
        });
        // Nada interno do plano (nem o valor) no JSON público.
        assertThat(desligada.toString()).doesNotContain("pagamento.exemplo.invalid", "Regra interna", "kiwify", "incluiTreino",
                "tempoMinimoMeses", "299000", "799000");

        // Ligar mostra o preço; PUT sem o campo mantém o valor gravado.
        assertThat(configurarPreco(admin, true).path("mostrarPrecoDosPlanos").asBoolean()).isTrue();
        JsonNode comPreco = pagina(codigo);
        assertThat(comPreco.path("mostrarPrecoDosPlanos").asBoolean()).isTrue();
        Map<String, Long> valores = new HashMap<>();
        comPreco.path("planos").forEach(p -> valores.put(p.path("id").asString(), p.path("valorCentavos").asLong()));
        assertThat(valores).containsEntry(mensal.path("id").asString(), 29_90_00L)
                .containsEntry(trimestral.path("id").asString(), 79_90_00L).hasSize(2);
        assertThat(configurarPreco(admin, null).path("mostrarPrecoDosPlanos").asBoolean()).isTrue();
        assertThat(api.get("/inscricoes/links", admin, 200).get(0).path("mostrarPrecoDosPlanos").asBoolean()).isTrue();

        // A opção é do link: a ficha rápida nasce desligada; desligar o padrão volta a esconder o preço.
        JsonNode ficha = api.post("/inscricoes/links/ficha-rapida", admin, null, 201);
        assertThat(ficha.path("mostrarPrecoDosPlanos").asBoolean()).isFalse();
        assertThat(pagina(ficha.path("codigo").asString()).path("planos").get(0).path("valorCentavos").isNull()).isTrue();
        assertThat(configurarPreco(admin, false).path("mostrarPrecoDosPlanos").asBoolean()).isFalse();
        assertThat(pagina(codigo).path("planos").get(0).path("valorCentavos").isNull()).isTrue();
        // Outra consultoria não herda a opção desta.
        assertThat(api.get("/inscricoes/configuracao", outra, 200).path("mostrarPrecoDosPlanos").asBoolean()).isFalse();
    }

    @Test
    void inscricaoComPlanoValidoGravaEOPlanoVoltaComNomeNaFilaENoDetalhe() throws Exception {
        JsonNode plano = criarPlano(admin, "Combinado", 99_00L, "MENSAL");
        String whatsapp = whatsappUnico();
        Map<String, Object> corpo = corpoDaInscricao("Pessoa Fictícia Plano", whatsapp);
        corpo.put("planoComercialId", plano.path("id").asString());
        JsonNode resumo = inscreverEBuscar(codigo, corpo, whatsapp);

        assertThat(resumo.path("planoComercialId").asString()).isEqualTo(plano.path("id").asString());
        assertThat(resumo.path("planoComercialNome").asString()).isEqualTo(plano.path("nome").asString());
        String id = resumo.path("id").asString();
        JsonNode detalhe = api.get("/inscricoes/" + id, admin, 200);
        assertThat(detalhe.path("planoComercialId").asString()).isEqualTo(plano.path("id").asString());
        assertThat(detalhe.path("planoComercialNome").asString()).isEqualTo(plano.path("nome").asString());

        // Aceite (cortesia): o detalhe segue com o plano, e arquivar o plano não apaga o nome.
        JsonNode aceite = api.post("/inscricoes/" + id + "/aceitar", admin,
                Map.of("convidar", false, "versao", detalhe.path("versao").asLong(), "semCobranca", true), 200);
        assertThat(aceite.path("planoComercialId").asString()).isEqualTo(plano.path("id").asString());
        assertThat(aceite.path("planoComercialNome").asString()).isEqualTo(plano.path("nome").asString());
        arquivar(admin, plano);
        JsonNode aceita = api.get("/inscricoes/" + id, admin, 200);
        assertThat(aceita.path("situacao").asString()).isEqualTo("ACEITA");
        assertThat(aceita.path("planoComercialNome").asString()).isEqualTo(plano.path("nome").asString());

        // Plano apagado de verdade: a FK limpa só a coluna (a inscrição fica) e o nome some.
        banco.update("delete from plano_comercial where id = ?::uuid", plano.path("id").asString());
        JsonNode semPlano = api.get("/inscricoes/" + id, admin, 200);
        assertThat(semPlano.path("planoComercialId").isNull()).isTrue();
        assertThat(semPlano.path("planoComercialNome").isNull()).isTrue();
        assertThat(api.get("/inscricoes?situacao=TODAS&busca=" + whatsapp, admin, 200).path("itens").get(0)
                .path("planoComercialNome").isNull()).isTrue();

        // Sem plano escolhido: nulos.
        String outroWhats = whatsappUnico();
        JsonNode sem = inscreverEBuscar(codigo, corpoDaInscricao("Pessoa Fictícia Sem Plano", outroWhats), outroWhats);
        assertThat(sem.path("planoComercialId").isNull()).isTrue();
        assertThat(sem.path("planoComercialNome").isNull()).isTrue();
    }

    @Test
    void planoInvalidoNaInscricaoDa422ComMensagemFixaESemGravar() throws Exception {
        JsonNode arquivado = criarPlano(admin, "Velho", 50_00L, "MENSAL");
        arquivar(admin, arquivado);
        JsonNode outra = api.novoTreinador();
        JsonNode deOutra = criarPlano(outra, "Alheio", 50_00L, "MENSAL");
        String whatsapp = whatsappUnico();

        for (String id : List.of(arquivado.path("id").asString(), deOutra.path("id").asString(), UUID.randomUUID().toString())) {
            Map<String, Object> corpo = corpoDaInscricao("Pessoa Fictícia Recusada", whatsapp);
            corpo.put("planoComercialId", id);
            JsonNode erro = api.post("/publico/inscricoes/" + codigo, null, corpo, 422);
            assertThat(erro.path("codigo").asString()).isEqualTo("INSCRICAO_INVALIDA");
            assertThat(erro.path("fieldErrors").get(0).path("field").asString()).isEqualTo("planoComercialId");
            assertThat(erro.path("fieldErrors").get(0).path("message").asString()).isEqualTo(MENSAGEM_FIXA);
            assertThat(erro.toString()).doesNotContain(id);
        }
        assertThat(api.get("/inscricoes?situacao=TODAS&busca=" + whatsapp, admin, 200).path("itens")).isEmpty();
    }

    /** Formulário de inscrição publicado com "plano_combinado" e "cidade" obrigatórias e o link dele aberto; devolve o código. */
    private String linkComPlanoCombinadoObrigatorio() throws Exception {
        JsonNode q = api.post("/questionarios", admin, Map.of("nome", "Inscrição " + UUID.randomUUID(), "origem", "VAZIO",
                "finalidade", "INSCRICAO"), 200);
        String id = q.path("id").asString();
        List<Map<String, Object>> perguntas = List.of(
                Map.of("id", "plano_combinado", "tipo", "TEXTO", "rotulo", "Qual plano combinou?", "obrigatoria", true),
                Map.of("id", "cidade", "tipo", "TEXTO", "rotulo", "Cidade fictícia", "obrigatoria", true));
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("nome", q.path("nome").asString());
        corpo.put("conteudo", Map.of("instrucoes", List.of(), "secoes", List.of(Map.of(
                "uid", q.path("rascunho").path("secoes").get(0).path("uid").asString(), "titulo", "Sobre você",
                "perguntas", perguntas))));
        corpo.put("versao", q.path("versao").asLong());
        JsonNode salvo = api.put("/questionarios/" + id, admin, corpo, 200);
        api.post("/questionarios/" + id + "/publicar", admin, Map.of("versao", salvo.path("versao").asLong(), "confirmarAvisos", true), 200);
        JsonNode link = api.get("/questionarios/" + id + "/link", admin, 200);
        return api.put("/questionarios/" + id + "/link", admin, Map.of("aberta", true, "versao", link.path("versao").asLong()), 200)
                .path("codigo").asString();
    }

    @Test
    void planoEscolhidoDispensaSoOPlanoCombinadoObrigatorio() throws Exception {
        JsonNode plano = criarPlano(admin, "Obrigatório", 70_00L, "MENSAL");
        String codigoDoLink = linkComPlanoCombinadoObrigatorio();
        String versaoId = pagina(codigoDoLink).path("perguntas").path("versaoId").asString();

        // Plano da lista e sem texto de "Outro": aceita.
        String comPlano = whatsappUnico();
        Map<String, Object> corpo = comEmail(corpoDaInscricao("Pessoa Fictícia Obrigatória", comPlano));
        corpo.put("questionarioVersaoId", versaoId);
        corpo.put("respostas", Map.of("cidade", "Cidade fictícia"));
        corpo.put("planoComercialId", plano.path("id").asString());
        assertThat(inscreverEBuscar(codigoDoLink, corpo, comPlano).path("planoComercialId").asString())
                .isEqualTo(plano.path("id").asString());

        // Com plano, as outras obrigatórias continuam valendo.
        Map<String, Object> semCidade = comEmail(corpoDaInscricao("Pessoa Fictícia Sem Cidade", whatsappUnico()));
        semCidade.put("questionarioVersaoId", versaoId);
        semCidade.put("planoComercialId", plano.path("id").asString());
        JsonNode erroCidade = api.post("/publico/inscricoes/" + codigoDoLink, null, semCidade, 422);
        assertThat(erroCidade.path("codigo").asString()).isEqualTo("INSCRICAO_INVALIDA");
        assertThat(erroCidade.path("fieldErrors").valueStream().map(e -> e.path("field").asString())).containsExactly("cidade");

        // Sem plano e sem texto: a pergunta segue obrigatória.
        String semPlano = whatsappUnico();
        Map<String, Object> semNada = comEmail(corpoDaInscricao("Pessoa Fictícia Sem Plano", semPlano));
        semNada.put("questionarioVersaoId", versaoId);
        semNada.put("respostas", Map.of("cidade", "Cidade fictícia"));
        JsonNode erro = api.post("/publico/inscricoes/" + codigoDoLink, null, semNada, 422);
        assertThat(erro.path("codigo").asString()).isEqualTo("INSCRICAO_INVALIDA");
        assertThat(erro.path("fieldErrors").valueStream().map(e -> e.path("field").asString())).containsExactly("plano_combinado");
        assertThat(api.get("/inscricoes?situacao=TODAS&busca=" + semPlano, admin, 200).path("itens")).isEmpty();
    }

    @Test
    void fichaRapidaComPlanoDescartaOTextoDeOutroESoTextoContinuaValendo() throws Exception {
        JsonNode plano = criarPlano(admin, "Ficha", 80_00L, "TRIMESTRAL");
        JsonNode ficha = api.post("/inscricoes/links/ficha-rapida", admin, null, 201);
        String codigoFicha = ficha.path("codigo").asString();
        String versaoId = pagina(codigoFicha).path("perguntas").path("versaoId").asString();

        String comPlano = whatsappUnico();
        Map<String, Object> corpo = comEmail(corpoDaInscricao("Pessoa Fictícia Ficha Plano", comPlano));
        corpo.put("questionarioVersaoId", versaoId);
        corpo.put("respostas", Map.of("plano_combinado", "Texto que deve ser descartado"));
        corpo.put("planoComercialId", plano.path("id").asString());
        JsonNode resumo = inscreverEBuscar(codigoFicha, corpo, comPlano);
        assertThat(resumo.path("planoComercialNome").asString()).isEqualTo(plano.path("nome").asString());
        JsonNode detalhe = api.get("/inscricoes/" + resumo.path("id").asString(), admin, 200);
        assertThat(detalhe.path("respostas").path("respostas").path("plano_combinado").isMissingNode()).isTrue();
        assertThat(detalhe.toString()).doesNotContain("Texto que deve ser descartado");

        String soTexto = whatsappUnico();
        Map<String, Object> outro = comEmail(corpoDaInscricao("Pessoa Fictícia Ficha Outro", soTexto));
        outro.put("questionarioVersaoId", versaoId);
        outro.put("respostas", Map.of("plano_combinado", "Plano de um amigo"));
        JsonNode resumoOutro = inscreverEBuscar(codigoFicha, outro, soTexto);
        assertThat(resumoOutro.path("planoComercialId").isNull()).isTrue();
        assertThat(api.get("/inscricoes/" + resumoOutro.path("id").asString(), admin, 200)
                .path("respostas").path("respostas").path("plano_combinado").asString()).isEqualTo("Plano de um amigo");
    }

    // ---- V139: plano interno fora da inscrição, link sem a pergunta do plano, Instagram escondível, e-mail da ficha rápida ----

    private JsonNode planoInterno(JsonNode login, boolean mostrar) throws Exception {
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("nome", "Interno " + UUID.randomUUID());
        corpo.put("valorCentavos", 10_00L);
        corpo.put("periodicidade", "MENSAL");
        corpo.put("mostrarNaInscricao", mostrar);
        return api.post("/financeiro/planos", login, corpo, 200);
    }

    @Test
    void planoInternoFicaForaDaInscricaoPublicaMasContinuaNoFinanceiro() throws Exception {
        JsonNode aberto = criarPlano(admin, "Aberto", 50_00L, "MENSAL");
        assertThat(aberto.path("mostrarNaInscricao").asBoolean()).as("sem o campo, o plano nasce à mostra").isTrue();
        JsonNode interno = planoInterno(admin, false);
        assertThat(interno.path("mostrarNaInscricao").asBoolean()).isFalse();
        String id = interno.path("id").asString();

        assertThat(pagina(codigo).path("planos").valueStream().map(p -> p.path("id").asString()))
                .containsExactly(aberto.path("id").asString());
        assertThat(api.get("/financeiro/planos", admin, 200).valueStream().map(p -> p.path("id").asString()))
                .contains(id, aberto.path("id").asString());

        // Plano interno enviado por quem montou o POST à mão: a mesma resposta de id inexistente, e nada é gravado.
        String whatsapp = whatsappUnico();
        Map<String, Object> corpo = corpoDaInscricao("Pessoa Fictícia Interna", whatsapp);
        corpo.put("planoComercialId", id);
        JsonNode erro = api.post("/publico/inscricoes/" + codigo, null, corpo, 422);
        assertThat(erro.path("fieldErrors").get(0).path("field").asString()).isEqualTo("planoComercialId");
        assertThat(erro.path("fieldErrors").get(0).path("message").asString()).isEqualTo(MENSAGEM_FIXA);
        assertThat(api.get("/inscricoes?situacao=TODAS&busca=" + whatsapp, admin, 200).path("itens")).isEmpty();

        // PUT sem o campo mantém; com o campo troca. O plano interno segue contratável pelo treinador (arquivado é outro caso).
        Map<String, Object> put = new HashMap<>();
        put.put("nome", interno.path("nome").asString());
        put.put("valorCentavos", 10_00L);
        put.put("periodicidade", "MENSAL");
        put.put("versao", interno.path("versao").asLong());
        JsonNode mantido = api.put("/financeiro/planos/" + id, admin, put, 200);
        assertThat(mantido.path("mostrarNaInscricao").asBoolean()).isFalse();
        put.put("versao", mantido.path("versao").asLong());
        put.put("mostrarNaInscricao", true);
        assertThat(api.put("/financeiro/planos/" + id, admin, put, 200).path("mostrarNaInscricao").asBoolean()).isTrue();
        assertThat(pagina(codigo).path("planos").valueStream().map(p -> p.path("id").asString())).contains(id);
    }

    private JsonNode configurarPerguntarPlano(JsonNode login, String questionarioId, Boolean perguntar) throws Exception {
        JsonNode atual = api.get("/questionarios/" + questionarioId + "/link", login, 200);
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("aberta", true);
        corpo.put("versao", atual.path("versao").asLong());
        if (perguntar != null) corpo.put("perguntarPlano", perguntar);
        return api.put("/questionarios/" + questionarioId + "/link", login, corpo, 200);
    }

    @Test
    void linkSemPerguntarPlanoEscondeASecaoInteiraEIgnoraOPlanoEnviado() throws Exception {
        JsonNode plano = criarPlano(admin, "Escondido", 60_00L, "MENSAL");
        JsonNode ficha = api.post("/inscricoes/links/ficha-rapida", admin, null, 201);
        String idFicha = ficha.path("id").asString();
        String codigoFicha = ficha.path("codigo").asString();

        // Padrão da coluna: pergunta (a página traz os planos e a pergunta "Qual plano combinou?").
        assertThat(ficha.path("perguntarPlano").asBoolean()).isTrue();
        JsonNode comPergunta = pagina(codigoFicha);
        assertThat(comPergunta.path("perguntarPlano").asBoolean()).isTrue();
        assertThat(comPergunta.path("planos")).hasSize(1);
        assertThat(comPergunta.path("perguntas").path("conteudo").path("secoes")).hasSize(1);
        String versaoId = comPergunta.path("perguntas").path("versaoId").asString();

        // Desliga: PUT sem o campo mantém, com false esconde tudo, o preço não tem efeito sem a pergunta.
        assertThat(configurarPerguntarPlano(admin, idFicha, false).path("perguntarPlano").asBoolean()).isFalse();
        assertThat(configurarPerguntarPlano(admin, idFicha, null).path("perguntarPlano").asBoolean()).isFalse();
        assertThat(api.get("/inscricoes/links", admin, 200).valueStream()
                .filter(l -> l.path("id").asString().equals(idFicha)).findFirst().orElseThrow()
                .path("perguntarPlano").asBoolean()).isFalse();
        JsonNode sem = pagina(codigoFicha);
        assertThat(sem.path("perguntarPlano").asBoolean()).isFalse();
        assertThat(sem.path("planos")).isEmpty();
        assertThat(sem.path("perguntas").isNull()).as("a única seção era a do plano").isTrue();
        assertThat(sem.toString()).doesNotContain("plano_combinado", "Qual plano combinou?", plano.path("id").asString());
        // O link padrão não foi tocado.
        assertThat(pagina(codigo).path("perguntarPlano").asBoolean()).isTrue();
        assertThat(api.get("/inscricoes/configuracao", admin, 200).path("perguntarPlano").asBoolean()).isTrue();

        // Página antiga que ainda manda o plano e o texto: aceita a inscrição e ignora os dois.
        String whatsapp = whatsappUnico();
        Map<String, Object> corpo = comEmail(corpoDaInscricao("Pessoa Fictícia Sem Pergunta", whatsapp));
        corpo.put("questionarioVersaoId", versaoId);
        corpo.put("respostas", Map.of("plano_combinado", "Texto que deve ser ignorado"));
        corpo.put("planoComercialId", plano.path("id").asString());
        corpo.put("planoOutroTexto", "Outro que deve ser ignorado");
        JsonNode resumo = inscreverEBuscar(codigoFicha, corpo, whatsapp);
        assertThat(resumo.path("planoComercialId").isNull()).isTrue();
        JsonNode detalhe = api.get("/inscricoes/" + resumo.path("id").asString(), admin, 200);
        assertThat(detalhe.path("planoOutroTexto").isNull()).isTrue();
        assertThat(detalhe.toString()).doesNotContain("Texto que deve ser ignorado", "Outro que deve ser ignorado");

        // Liga de novo: volta tudo.
        configurarPerguntarPlano(admin, idFicha, true);
        assertThat(pagina(codigoFicha).path("planos")).hasSize(1);
    }

    @Test
    void linkSemPerguntarPlanoNaoExigeAPerguntaObrigatoriaDoPlano() throws Exception {
        String codigoDoLink = linkComPlanoCombinadoObrigatorio();
        String questionarioId = pagina(codigoDoLink).path("questionarioId").asString();
        assertThat(configurarPerguntarPlano(admin, questionarioId, false).path("perguntarPlano").asBoolean()).isFalse();
        JsonNode sem = pagina(codigoDoLink);
        // Só a pergunta do plano sai; a outra obrigatória continua.
        assertThat(sem.path("perguntas").path("conteudo").path("secoes").get(0).path("perguntas")
                .valueStream().map(p -> p.path("id").asString())).containsExactly("cidade");
        String whatsapp = whatsappUnico();
        Map<String, Object> corpo = comEmail(corpoDaInscricao("Pessoa Fictícia Sem Plano Obrigatório", whatsapp));
        corpo.put("questionarioVersaoId", sem.path("perguntas").path("versaoId").asString());
        corpo.put("respostas", Map.of("cidade", "Cidade fictícia"));
        assertThat(inscreverEBuscar(codigoDoLink, corpo, whatsapp).path("planoComercialId").isNull()).isTrue();
    }

    @Test
    void instagramPodeSerEscondidoPorLinkELinkAntigoSegueMostrando() throws Exception {
        assertThat(pagina(codigo).path("campos").valueStream().map(JsonNode::asString)).contains("INSTAGRAM");
        String comInstagram = whatsappUnico();
        Map<String, Object> corpo = corpoDaInscricao("Pessoa Fictícia Com Instagram", comInstagram);
        corpo.put("instagram", "@pessoa.ficticia");
        assertThat(api.get("/inscricoes/" + inscreverEBuscar(codigo, corpo, comInstagram).path("id").asString(), admin, 200)
                .path("instagram").asString()).isEqualTo("pessoa.ficticia");

        JsonNode atual = api.get("/inscricoes/configuracao", admin, 200);
        JsonNode salvo = api.put("/inscricoes/configuracao/campos-ocultos", admin,
                Map.of("camposOcultos", List.of("INSTAGRAM"), "versao", atual.path("versao").asLong()), 200);
        assertThat(salvo.path("camposOcultos").valueStream().map(JsonNode::asString)).containsExactly("INSTAGRAM");
        assertThat(pagina(codigo).path("campos").valueStream().map(JsonNode::asString)).doesNotContain("INSTAGRAM");

        // Escondido, o que chegar é ignorado (página de antes da mudança), até o inválido.
        String escondido = whatsappUnico();
        Map<String, Object> outro = corpoDaInscricao("Pessoa Fictícia Sem Instagram", escondido);
        outro.put("instagram", "isto não é um perfil válido!!");
        JsonNode resumo = inscreverEBuscar(codigo, outro, escondido);
        assertThat(api.get("/inscricoes/" + resumo.path("id").asString(), admin, 200).path("instagram").isNull()).isTrue();
    }

    @Test
    void fichaRapidaPedeEmailEOutrosLinksNao() throws Exception {
        JsonNode ficha = api.post("/inscricoes/links/ficha-rapida", admin, null, 201);
        String codigoFicha = ficha.path("codigo").asString();
        JsonNode pagina = pagina(codigoFicha);
        assertThat(pagina.path("campos").valueStream().map(JsonNode::asString)).containsExactly("EMAIL");
        assertThat(pagina.path("emailObrigatorio").asBoolean()).isTrue();
        assertThat(pagina(codigo).path("emailObrigatorio").asBoolean()).isFalse();

        String whatsapp = whatsappUnico();
        for (String vazio : new String[] {null, ""}) {
            Map<String, Object> semEmail = corpoDaInscricao("Pessoa Fictícia Sem E-mail", whatsapp);
            if (vazio != null) semEmail.put("email", vazio);
            JsonNode erro = api.post("/publico/inscricoes/" + codigoFicha, null, semEmail, 422);
            assertThat(erro.path("codigo").asString()).isEqualTo("INSCRICAO_INVALIDA");
            assertThat(erro.path("fieldErrors").get(0).path("field").asString()).isEqualTo("email");
        }
        assertThat(api.get("/inscricoes?situacao=TODAS&busca=" + whatsapp, admin, 200).path("itens")).isEmpty();
        Map<String, Object> corpoComEmail = comEmail(corpoDaInscricao("Pessoa Fictícia Com E-mail", whatsapp));
        JsonNode resumo = inscreverEBuscar(codigoFicha, corpoComEmail, whatsapp);
        assertThat(resumo.path("email").asString()).isEqualTo(corpoComEmail.get("email"));

        // Treinador que esconde o e-mail da ficha rápida desliga a exigência: ele decidiu não pedir.
        JsonNode link = api.get("/questionarios/" + ficha.path("id").asString() + "/link", admin, 200);
        api.put("/questionarios/" + ficha.path("id").asString() + "/link/campos-ocultos", admin,
                Map.of("camposOcultos", List.of("EMAIL"), "versao", link.path("versao").asLong()), 200);
        assertThat(pagina(codigoFicha).path("emailObrigatorio").asBoolean()).isFalse();
        String semEmail = whatsappUnico();
        assertThat(inscreverEBuscar(codigoFicha, corpoDaInscricao("Pessoa Fictícia Sem E-mail Escondido", semEmail), semEmail)
                .path("email").isNull()).isTrue();
    }
}
