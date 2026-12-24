package br.com.treinos.api.agente;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Assistente com mais autonomia (docs/planos/assistente-autonomia.md): rótulo na auditoria, publicação só pelo clique, conversas
 * só da própria pessoa e as ferramentas de pasta, modelo, ficha e dieta. Provedor simulado; dados fictícios.
 */
@AutoConfigureMockMvc
class AgenteAutonomiaIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        ProvedorDoAgenteDeTeste.limpar();
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    // ---- apoio ----

    private String novaConversa(JsonNode login) throws Exception {
        return api.post("/agente/conversas", login, Map.of(), 200).path("id").asString();
    }

    private JsonNode enviar(JsonNode login, String conversa, String texto) throws Exception {
        return api.post("/agente/conversas/" + conversa + "/mensagens", login, Map.of("texto", texto), 200);
    }

    private JsonNode membro(String perfil) throws Exception {
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private JsonNode membroCom(String... permissoes) throws Exception {
        return membro(api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", Set.of(permissoes)), 200)
                .path("id").asString());
    }

    private String entrada(Object... pares) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < pares.length; i += 2) m.put((String) pares[i], pares[i + 1]);
        return json.writeValueAsString(m);
    }

    /** Uma mensagem em que o modelo pede a ferramenta e depois responde. */
    private JsonNode comFerramenta(JsonNode login, String conversa, String nome, String entradaJson) throws Exception {
        return comFerramenta(login, conversa, "Anote o pedido fictício", nome, entradaJson);
    }

    private JsonNode comFerramenta(JsonNode login, String conversa, String texto, String nome, String entradaJson) throws Exception {
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.ferramenta("t" + UUID.randomUUID(), nome, entradaJson),
                ProvedorDoAgenteDeTeste.texto("Feito."));
        return enviar(login, conversa, texto, 200);
    }

    private String[] chamada(String nome, Object... pares) {
        return new String[] {"t" + UUID.randomUUID(), nome, entrada(pares)};
    }

    private JsonNode comFerramentas(JsonNode login, String conversa, String[]... chamadas) throws Exception {
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.ferramentas(chamadas), ProvedorDoAgenteDeTeste.texto("Feito."));
        return enviar(login, conversa, "Anote o pedido fictício e a tag", 200);
    }

    private String observacoes(UUID aluno) throws Exception {
        return api.get("/alunos/" + aluno, admin, 200).path("observacoes").asString("");
    }

    private JsonNode enviar(JsonNode login, String conversa, String texto, int esperado) throws Exception {
        return api.post("/agente/conversas/" + conversa + "/mensagens", login, Map.of("texto", texto), esperado);
    }

    private String ultimoResultado() {
        return ProvedorDoAgenteDeTeste.ENVIADOS.get(ProvedorDoAgenteDeTeste.ENVIADOS.size() - 1);
    }

    /** Aluno com treino publicado e o rascunho alterado depois (há o que publicar). */
    private String[] treinoAPublicar(JsonNode login, String nome) throws Exception {
        UUID aluno = api.criarAluno(login, nome);
        String plano = api.publicarTreino(login, aluno, ApiDeTeste.treino().conteudo()).path("plano").path("id").asString();
        alterarRascunho(login, plano);
        return new String[] {aluno.toString(), plano};
    }

    private void alterarRascunho(JsonNode login, String plano) throws Exception {
        JsonNode d = api.get("/planos-treino/" + plano, login, 200);
        api.put("/planos-treino/" + plano + "/rascunho", login,
                ApiDeTeste.rascunho("Plano de teste", d.path("rascunho"), d.path("plano").path("versao").asLong()), 200);
    }

    private JsonNode publicarComCabecalho(JsonNode login, String plano, String mensagemId) throws Exception {
        long versao = api.get("/planos-treino/" + plano, login, 200).path("plano").path("versao").asLong();
        var r = mvc.perform(MockMvcRequestBuilders.post("/planos-treino/" + plano + "/publicar")
                .header("X-Treinos-Cliente", "nativo").header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login))
                .header(OrigemDoChat.CABECALHO, mensagemId).contentType("application/json")
                .content(json.writeValueAsString(Map.of("versao", versao, "confirmarAvisos", true)))).andReturn();
        assertThat(r.getResponse().getStatus()).isEqualTo(200);
        return api.ler(r);
    }

    private JsonNode eventos(JsonNode login, String acao) throws Exception {
        return api.get("/auditoria?acao=" + acao, login, 200).path("itens");
    }

    // ---- publicação e auditoria ----

    @Test
    void publicarSoComOCliqueEAAuditoriaDizQueFoiOAssistenteAPedidoDaPessoa() throws Exception {
        String[] p = treinoAPublicar(admin, "Aluno Fictício Publicação");
        String conversa = novaConversa(admin);

        JsonNode r = comFerramenta(admin, conversa, "preparar_publicacao", entrada("alunoId", p[0], "planoId", p[1], "tipo", "TREINO"));
        assertThat(r.path("publicacoes")).hasSize(1);
        assertThat(r.path("publicacoes").get(0).path("planoId").asString()).isEqualTo(p[1]);
        assertThat(r.path("publicacoes").get(0).path("aPublicar").asBoolean()).isTrue();
        assertThat(r.path("alteracoes")).isEmpty();
        long versaoDoCartao = r.path("publicacoes").get(0).path("versao").asLong();
        assertThat(versaoDoCartao).isEqualTo(api.get("/planos-treino/" + p[1], admin, 200).path("plano").path("versao").asLong());
        alterarRascunho(admin, p[1]);
        assertThat(api.post("/planos-treino/" + p[1] + "/publicar", admin, Map.of("versao", versaoDoCartao, "confirmarAvisos", true), 409)
                .path("codigo").asString()).isEqualTo("CONFLITO_EDICAO");
        assertThat(api.get("/planos-treino/" + p[1], admin, 200).path("plano").path("versaoPublicada").asInt()).isEqualTo(1);

        publicarComCabecalho(admin, p[1], r.path("mensagemId").asString());

        JsonNode publicacoes = eventos(admin, "TREINO_PUBLICADO");
        String pessoa = publicacoes.get(1).path("nomeUsuario").asString();
        assertThat(publicacoes.get(1).path("aPedidoDe").isNull()).isTrue();
        assertThat(publicacoes.get(0).path("nomeUsuario").asString()).isEqualTo("Over");
        assertThat(publicacoes.get(0).path("aPedidoDe").asString()).isEqualTo(pessoa);
        assertThat(publicacoes.get(0).path("origem").asString()).isEqualTo("Over, a pedido de " + pessoa);
        assertThat(publicacoes.get(0).path("usuarioId").asString()).isEqualTo(admin.path("usuario").path("id").asString());
        // A busca acha pelo nome do assistente.
        assertThat(api.get("/auditoria?acao=TREINO_PUBLICADO&busca=over", admin, 200).path("total").asInt()).isEqualTo(1);

        // Reaberta, o cartão não oferece publicar de novo; pedir de novo não cria cartão.
        JsonNode lida = api.get("/agente/conversas/" + conversa, admin, 200);
        assertThat(lida.path("mensagens").get(1).path("publicacoes").get(0).path("aPublicar").asBoolean()).isFalse();
        JsonNode outra = comFerramenta(admin, conversa, "preparar_publicacao", entrada("alunoId", p[0], "planoId", p[1], "tipo", "TREINO"));
        assertThat(outra.path("publicacoes")).isEmpty();
        assertThat(ultimoResultado()).contains("já está publicado");
    }

    @Test
    void cabecalhoDeOutraPessoaOutroPlanoOuOutraConsultoriaEhIgnorado() throws Exception {
        String[] p = treinoAPublicar(admin, "Aluno Fictício Cabeçalho");
        String[] outroPlano = treinoAPublicar(admin, "Aluna Fictícia Sem Proposta");
        String conversa = novaConversa(admin);
        String mensagem = comFerramenta(admin, conversa, "preparar_publicacao",
                entrada("alunoId", p[0], "planoId", p[1], "tipo", "TREINO")).path("mensagemId").asString();
        JsonNode outroAdmin = membro(jdbc.queryForObject("select id::text from perfil where nome = 'Administrador' and consultoria_id ="
                + " (select consultoria_id from usuario where id = ?::uuid)", String.class, admin.path("usuario").path("id").asString()));

        publicarComCabecalho(outroAdmin, p[1], mensagem);
        publicarComCabecalho(admin, outroPlano[1], mensagem);
        publicarComCabecalho(admin, outroPlano[1], "não é um id");
        JsonNode adminB = api.novoTreinador();
        String[] deB = treinoAPublicar(adminB, "Aluno Fictício de B");
        publicarComCabecalho(adminB, deB[1], mensagem);

        for (JsonNode login : List.of(admin, adminB)) {
            eventos(login, "TREINO_PUBLICADO").forEach(e -> assertThat(e.path("aPedidoDe").isNull()).isTrue());
        }
    }

    @Test
    void semPermissaoDePublicarOuDeOutraConsultoriaNaoHaCartao() throws Exception {
        String[] p = treinoAPublicar(admin, "Aluno Fictício Permissão");
        String pedido = entrada("alunoId", p[0], "planoId", p[1], "tipo", "TREINO");

        JsonNode semPublicar = membroCom("ALUNO_LER", "TREINO_LER", "TREINO_ALTERAR", "AGENTE_USAR");
        JsonNode r = comFerramenta(semPublicar, novaConversa(semPublicar), "preparar_publicacao", pedido);
        assertThat(r.path("publicacoes")).isEmpty();
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.get(0)).doesNotContain("preparar_publicacao");
        assertThat(ultimoResultado()).contains("não está disponível");

        JsonNode soDieta = membroCom("ALUNO_LER", "TREINO_LER", "DIETA_LER", "DIETA_ALTERAR", "DIETA_PUBLICAR", "AGENTE_USAR");
        assertThat(comFerramenta(soDieta, novaConversa(soDieta), "preparar_publicacao", pedido).path("publicacoes")).isEmpty();
        assertThat(ultimoResultado()).contains("Sem permissão");

        JsonNode adminB = api.novoTreinador();
        assertThat(comFerramenta(adminB, novaConversa(adminB), "preparar_publicacao", pedido).path("publicacoes")).isEmpty();
        assertThat(ultimoResultado()).contains("não encontrado");
        assertThat(api.get("/planos-treino/" + p[1], admin, 200).path("plano").path("versaoPublicada").asInt()).isEqualTo(1);
    }

    // ---- conversas ----

    @Test
    void cadaPessoaListaEReabreSoAsSuasConversas() throws Exception {
        String conversa = novaConversa(admin);
        enviar(admin, conversa, "Qual o treino do aluno fictício?");
        novaConversa(admin); // sem mensagem: não entra na lista

        JsonNode lista = api.get("/agente/conversas", admin, 200);
        assertThat(lista).hasSize(1);
        assertThat(lista.get(0).path("id").asString()).isEqualTo(conversa);
        assertThat(lista.get(0).path("titulo").asString()).isEqualTo("Qual o treino do aluno fictício?");

        JsonNode colega = membroCom("ALUNO_LER", "AGENTE_USAR");
        assertThat(api.get("/agente/conversas", colega, 200)).isEmpty();
        api.get("/agente/conversas/" + conversa, colega, 404);
        JsonNode adminB = api.novoTreinador();
        assertThat(api.get("/agente/conversas", adminB, 200)).isEmpty();
        api.get("/agente/conversas/" + conversa, adminB, 404);
        api.get("/agente/conversas", membroCom("ALUNO_LER"), 403);
    }

    // ---- ferramentas de rascunho e de ficha ----

    @Test
    void aguaEOrientacaoVaoSoAoRascunhoDaDietaComDesfazer() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Água");
        String plano = api.post("/alunos/" + aluno + "/planos-dieta", admin, Map.of("titulo", "Dieta fictícia"), 200)
                .path("plano").path("id").asString();
        String conversa = novaConversa(admin);
        String base = entrada("alunoId", aluno, "planoId", plano);
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.ferramentas(
                        new String[] {"a", "definir_agua_dieta", entrada("alunoId", aluno, "planoId", plano, "litros", 3)},
                        new String[] {"b", "definir_orientacao_dieta", entrada("alunoId", aluno, "planoId", plano, "titulo", "Rotina", "texto", "Um")},
                        new String[] {"c", "definir_orientacao_dieta", entrada("alunoId", aluno, "planoId", plano, "titulo", "rotina", "texto", "Dois")}),
                ProvedorDoAgenteDeTeste.texto("Feito."));
        JsonNode r = enviar(admin, conversa, "Ajuste a água e a orientação de " + base);

        JsonNode rascunho = api.get("/planos-dieta/" + plano, admin, 200).path("rascunho");
        assertThat(rascunho.path("aguaLitros").asInt()).isEqualTo(3);
        assertThat(rascunho.path("orientacoes")).hasSize(1);
        assertThat(rascunho.path("orientacoes").get(0).path("texto").asString()).isEqualTo("Dois");
        assertThat(r.path("alteracoes").get(0).path("descricoes").toString())
                .contains("Escreveu a orientação Rotina", "Trocou o texto da orientação rotina");
        assertThat(eventos(admin, "AGENTE_RASCUNHO_ALTERADO").get(0).path("aPedidoDe").isNull()).isFalse();

        api.post("/agente/alteracoes/" + r.path("alteracoes").get(0).path("id").asString() + "/desfazer", admin, null, 200);
        assertThat(api.get("/planos-dieta/" + plano, admin, 200).path("rascunho").path("orientacoes")).isEmpty();
        assertThat(eventos(admin, "AGENTE_RASCUNHO_DESFEITO").get(0).path("aPedidoDe").isNull()).isFalse();
    }

    @Test
    void semCitarTagOuEtiquetaAEscritaDeTagERecusada() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Sem Tag");
        api.post("/tags-de-alunos", admin, Map.of("nome", "Online", "cor", "#6B7280"), 200);
        String conversa = novaConversa(admin);

        comFerramenta(admin, conversa, "alterar_tags_aluno", entrada("alunoId", aluno, "adicionar", List.of("Online")));
        assertThat(ultimoResultado()).contains("não falou em tag");
        assertThat(api.get("/alunos/" + aluno, admin, 200).path("tags")).isEmpty();

        comFerramenta(admin, conversa, "Etiquete como online", "alterar_tags_aluno", entrada("alunoId", aluno, "adicionar", List.of("Online")));
        assertThat(api.get("/alunos/" + aluno, admin, 200).path("tags")).hasSize(1);
    }

    @Test
    void observacaoSoAcrescentaETagSoAExistenteCadaUmaComAPermissaoDaTela() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Ficha");
        api.post("/tags-de-alunos", admin, Map.of("nome", "Online", "cor", "#6B7280"), 200);
        String conversa = novaConversa(admin);

        comFerramenta(admin, conversa, "acrescentar_observacao_aluno", entrada("alunoId", aluno, "texto", "Primeira nota"));
        comFerramenta(admin, conversa, "acrescentar_observacao_aluno", entrada("alunoId", aluno, "texto", "Segunda nota"));
        comFerramenta(admin, conversa, "Ponha a tag online", "alterar_tags_aluno", entrada("alunoId", aluno, "adicionar", List.of("online")));
        comFerramenta(admin, conversa, "Ponha a tag Inventada", "alterar_tags_aluno", entrada("alunoId", aluno, "adicionar", List.of("Inventada")));
        assertThat(ultimoResultado()).contains("precisa ser criada na tela");

        JsonNode ficha = api.get("/alunos/" + aluno, admin, 200);
        assertThat(ficha.path("observacoes").asString()).isEqualTo("Primeira nota\nSegunda nota");
        assertThat(ficha.path("tags")).hasSize(1);
        assertThat(eventos(admin, "ALUNO_TAGS_ALTERADAS").get(0).path("aPedidoDe").isNull()).isFalse();
        assertThat(eventos(admin, "ALUNO_ALTERADO").get(0).path("nomeUsuario").asString()).isEqualTo("Over");

        String pedido = entrada("alunoId", aluno, "texto", "Não pode");
        JsonNode semAlterar = membroCom("ALUNO_LER", "AGENTE_USAR");
        comFerramenta(semAlterar, novaConversa(semAlterar), "acrescentar_observacao_aluno", pedido);
        assertThat(ultimoResultado()).contains("não está disponível");
        JsonNode adminB = api.novoTreinador();
        comFerramenta(adminB, novaConversa(adminB), "acrescentar_observacao_aluno", pedido);
        assertThat(ultimoResultado()).contains("não encontrado");
        assertThat(api.get("/alunos/" + aluno, admin, 200).path("observacoes").asString()).doesNotContain("Não pode");
    }

    @Test
    void repetirAPastaEAplicarModeloCriamSoRascunho() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Ciclo");
        String pasta = api.post("/alunos/" + aluno + "/pastas", admin,
                Map.of("titulo", "Ciclo fictício", "inicio", "2026-10-01", "fim", "2026-10-30"), 200).path("id").asString();
        api.post("/receitas", admin, Map.of("tipo", "PLANO_TREINO", "nome", "Modelo Força Fictício",
                "conteudo", ApiDeTeste.treino().conteudo()), 200);
        String conversa = novaConversa(admin);

        comFerramenta(admin, conversa, "repetir_pasta_no_proximo_ciclo", entrada("alunoId", aluno, "pastaId", pasta));
        JsonNode nova = api.get("/alunos/" + aluno + "/pastas", admin, 200).get(0);
        assertThat(nova.path("titulo").asString()).isEqualTo("Ciclo fictício (renovada)");
        assertThat(nova.path("inicio").asString()).isEqualTo("2026-10-31");
        assertThat(nova.path("fim").asString()).isEqualTo("2026-11-29");
        assertThat(nova.path("concluidaEm").isNull()).isTrue();

        comFerramenta(admin, conversa, "aplicar_modelo_ao_aluno",
                entrada("alunoId", aluno, "modelo", "força fictício", "pastaId", nova.path("id").asString()));
        JsonNode planos = api.get("/alunos/" + aluno + "/planos-treino", admin, 200);
        assertThat(planos).hasSize(1);
        assertThat(planos.get(0).path("versaoPublicada").asInt()).isZero();
        assertThat(eventos(admin, "PASTA_REPLICADA").get(0).path("aPedidoDe").isNull()).isFalse();
        assertThat(eventos(admin, "AGENTE_MODELO_APLICADO").get(0).path("nomeUsuario").asString()).isEqualTo("Over");

        String repetir = entrada("alunoId", aluno, "pastaId", pasta);
        comFerramentas(admin, conversa, new String[] {"r", "repetir_pasta_no_proximo_ciclo", repetir},
                chamada("aplicar_modelo_ao_aluno", "alunoId", aluno, "modelo", "força fictício", "titulo", "Só modelo"),
                chamada("aplicar_modelo_ao_aluno", "alunoId", aluno, "modelo", "força fictício", "titulo", "Só modelo"));
        assertThat(ultimoResultado()).contains("Já existe uma pasta");
        assertThat(api.get("/alunos/" + aluno + "/pastas", admin, 200)).hasSize(3);

        comFerramenta(admin, conversa, "aplicar_modelo_ao_aluno", entrada("alunoId", aluno, "modelo", "não existe"));
        assertThat(ultimoResultado()).contains("Não achei modelo");

        JsonNode adminB = api.novoTreinador();
        comFerramenta(adminB, novaConversa(adminB), "repetir_pasta_no_proximo_ciclo", entrada("alunoId", aluno, "pastaId", pasta));
        assertThat(ultimoResultado()).contains("não encontrado");
        assertThat(api.get("/alunos/" + aluno + "/pastas", admin, 200)).hasSize(3);
    }

    @Test
    void anonimizarApagaAConversaQueSoCitouOAlunoNumaFerramenta() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Anonimizado");
        String conversa = novaConversa(admin); // sem aluno em foco
        comFerramenta(admin, conversa, "acrescentar_observacao_aluno", entrada("alunoId", aluno, "texto", "Nota fictícia"));

        api.patch("/alunos/" + aluno + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + aluno + "/anonimizar", admin, Map.of("nomeConfirmado", "Aluno Fictício Anonimizado"), 200);

        api.get("/agente/conversas/" + conversa, admin, 404);
    }

    // ---- travas da revisão ----

    @Test
    void cadaMensagemEscreveEmNoMaximoTresAlunos() throws Exception {
        UUID[] a = new UUID[4];
        for (int i = 0; i < a.length; i++) a[i] = api.criarAluno(admin, "Aluno Fictício Teto " + i);
        String plano = api.post("/alunos/" + a[3] + "/planos-dieta", admin, Map.of("titulo", "Dieta fictícia"), 200)
                .path("plano").path("id").asString();

        comFerramentas(admin, novaConversa(admin),
                chamada("acrescentar_observacao_aluno", "alunoId", a[0], "texto", "Um"),
                chamada("acrescentar_observacao_aluno", "alunoId", a[1], "texto", "Dois"),
                chamada("acrescentar_observacao_aluno", "alunoId", a[2], "texto", "Três"),
                chamada("definir_agua_dieta", "alunoId", a[3], "planoId", plano, "litros", 3),
                chamada("acrescentar_observacao_aluno", "alunoId", a[3], "texto", "Quatro"),
                chamada("acrescentar_observacao_aluno", "alunoId", a[0], "texto", "De novo"));

        assertThat(ultimoResultado()).contains("até 3 alunos por mensagem");
        assertThat(observacoes(a[0])).isEqualTo("Um\nDe novo");
        assertThat(observacoes(a[2])).isEqualTo("Três");
        assertThat(observacoes(a[3])).isEmpty();
        assertThat(api.get("/planos-dieta/" + plano, admin, 200).path("rascunho").path("aguaLitros").isNull()).isTrue();
    }

    @Test
    void semPedirParaAnotarNaoGravaEBuscaDeAlunoEntraNaAnonimizacao() throws Exception {
        UUID aluno = api.criarAluno(admin, "Zuleica Fictícia");
        String conversa = novaConversa(admin);
        comFerramenta(admin, conversa, "Veja os registros de treino dela", "acrescentar_observacao_aluno",
                entrada("alunoId", aluno, "texto", "Injetado"));
        assertThat(ultimoResultado()).contains("não pediu para anotar");
        assertThat(observacoes(aluno)).isEmpty();
        // pedido de leitura que cita a observação também não grava
        comFerramenta(admin, conversa, "Por favor, leia as observações dela", "acrescentar_observacao_aluno",
                entrada("alunoId", aluno, "texto", "Injetado"));
        assertThat(observacoes(aluno)).isEmpty();

        String soBusca = novaConversa(admin);
        comFerramenta(admin, soBusca, "buscar_alunos", entrada("busca", "Zuleica"));
        api.patch("/alunos/" + aluno + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + aluno + "/anonimizar", admin, Map.of("nomeConfirmado", "Zuleica Fictícia"), 200);
        api.get("/agente/conversas/" + soBusca, admin, 404);
    }

    @Test
    void ferramentasNovasRespeitamSoOsPropriosAlunos() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício de Outro");
        String pasta = api.post("/alunos/" + aluno + "/pastas", admin,
                Map.of("titulo", "Ciclo fictício", "inicio", "2026-10-01", "fim", "2026-10-30"), 200).path("id").asString();
        JsonNode travado = membro(api.post("/perfis", admin, Map.of("nome", "Travado fictício", "soAlunosProprios", true,
                "permissoes", Set.of("ALUNO_LER", "ALUNO_ALTERAR", "ALUNO_SENSIVEL_LER", "ALUNO_SENSIVEL_ALTERAR", "PASTA_ALTERAR",
                        "MODELO_LER", "MODELO_APLICAR", "TREINO_LER", "TREINO_ALTERAR", "AGENTE_USAR")), 200).path("id").asString());
        String conversa = novaConversa(travado);
        for (String[] c : List.of(chamada("repetir_pasta_no_proximo_ciclo", "alunoId", aluno, "pastaId", pasta),
                chamada("aplicar_modelo_ao_aluno", "alunoId", aluno, "modelo", "qualquer"),
                chamada("acrescentar_observacao_aluno", "alunoId", aluno, "texto", "Não pode"),
                chamada("alterar_tags_aluno", "alunoId", aluno, "adicionar", List.of("qualquer")))) {
            comFerramentas(travado, conversa, c);
            assertThat(ultimoResultado()).as(c[1]).contains("não encontrado");
        }
        assertThat(observacoes(aluno)).isEmpty();
        assertThat(api.get("/alunos/" + aluno + "/pastas", admin, 200)).hasSize(1);
    }

    @Test
    void aplicarModeloExigeAlterarOTipoQueOModeloCria() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Sem Permissão");
        api.post("/receitas", admin, Map.of("tipo", "PLANO_TREINO", "nome", "Treino Fictício",
                "conteudo", ApiDeTeste.treino().conteudo()), 200);
        api.post("/receitas", admin, Map.of("tipo", "PLANO_DIETA", "nome", "Dieta Fictícia",
                "conteudo", Map.of("refeicoes", List.of(), "orientacoes", List.of(), "suplementacao", List.of())), 200);
        JsonNode semAlterar = membroCom("ALUNO_LER", "PASTA_ALTERAR", "MODELO_LER", "MODELO_APLICAR", "TREINO_LER", "DIETA_LER",
                "AGENTE_USAR");

        comFerramentas(semAlterar, novaConversa(semAlterar),
                chamada("aplicar_modelo_ao_aluno", "alunoId", aluno, "modelo", "Treino Fictício"),
                chamada("aplicar_modelo_ao_aluno", "alunoId", aluno, "modelo", "Dieta Fictícia"));

        assertThat(ultimoResultado()).contains("Sem permissão");
        assertThat(api.get("/alunos/" + aluno + "/pastas", admin, 200)).isEmpty();
    }

    @Test
    void publicarAPastaPeloCartaoTambemLevaORotulo() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Pasta");
        api.post("/receitas", admin, Map.of("tipo", "PLANO_TREINO", "nome", "Treino Fictício",
                "conteudo", ApiDeTeste.treino().conteudo()), 200);
        String conversa = novaConversa(admin);
        comFerramenta(admin, conversa, "aplicar_modelo_ao_aluno", entrada("alunoId", aluno, "modelo", "Treino Fictício"));
        JsonNode pasta = api.get("/alunos/" + aluno + "/pastas", admin, 200).get(0);
        String plano = api.get("/alunos/" + aluno + "/planos-treino", admin, 200).get(0).path("id").asString();
        JsonNode r = comFerramenta(admin, conversa, "preparar_publicacao", entrada("alunoId", aluno, "planoId", plano, "tipo", "TREINO"));
        long versao = r.path("publicacoes").get(0).path("versao").asLong();

        var resposta = mvc.perform(MockMvcRequestBuilders.post("/pastas/" + pasta.path("id").asString() + "/publicar")
                .header("X-Treinos-Cliente", "nativo").header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin))
                .header(OrigemDoChat.CABECALHO, r.path("mensagemId").asString()).contentType("application/json")
                .content(json.writeValueAsString(Map.of("confirmarAvisos", true, "versoes", Map.of(plano, versao))))).andReturn();

        assertThat(resposta.getResponse().getStatus()).isEqualTo(200);
        assertThat(eventos(admin, "TREINO_PUBLICADO").get(0).path("nomeUsuario").asString()).isEqualTo("Over");
    }
}
