package br.com.treinos.api.inscricoes;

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
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * CRM de interessados (V045, docs/planos/interessados-crm.md): qualificação e origem do formulário, etapas, encerrar com
 * motivo, reabrir em ciclos, proposta, retornos, respostas prontas e mensagem preparada, busca, filtros e contagens,
 * mesma pessoa e indicadores. Isolamento por consultoria em cada parte. Só dados fictícios.
 */
@AutoConfigureMockMvc
class InscricoesCrmIntegrationTest extends AbstractIntegrationTest {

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
        codigo = abrirLink(admin);
    }

    // ---- auxiliares ----

    private static String usuarioId(JsonNode login) {
        return login.path("usuario").path("id").asString();
    }

    private UUID consultoriaDe(JsonNode login) {
        return banco.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class, usuarioId(login));
    }

    private void perfil(JsonNode login, String nome) {
        banco.update("update usuario u set perfil_id = p.id from perfil p where u.id = ?::uuid "
                + "and p.consultoria_id = u.consultoria_id and p.nome = ?", usuarioId(login), nome);
    }

    private String abrirLink(JsonNode login) throws Exception {
        JsonNode atual = api.get("/inscricoes/configuracao", login, 200);
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("aberta", true);
        corpo.put("responsavelId", null);
        corpo.put("texto", null);
        corpo.put("versao", atual.path("versao").isNull() ? null : atual.path("versao").asLong());
        return api.put("/inscricoes/configuracao", login, corpo, 200).path("codigo").asString();
    }

    private static Map<String, Object> corpo(String nome, String whatsapp, String email) {
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("nome", nome);
        corpo.put("whatsapp", whatsapp);
        corpo.put("email", email);
        return corpo;
    }

    /** Inscreve pelo link e devolve o id da inscrição mais nova. */
    private String inscrever(Map<String, Object> corpo) throws Exception {
        api.post("/publico/inscricoes/" + codigo, null, corpo, 202);
        return api.get("/inscricoes?situacao=TODAS", admin, 200).path("itens").get(0).path("id").asString();
    }

    private String inscrever(String nome) throws Exception {
        return inscrever(corpo(nome, "11987654321", null));
    }

    private JsonNode detalhe(String id) throws Exception {
        return api.get("/inscricoes/" + id, admin, 200);
    }

    private long versao(String id) throws Exception {
        return detalhe(id).path("versao").asLong();
    }

    private static List<String> tipos(JsonNode detalhe) {
        List<String> tipos = new ArrayList<>();
        detalhe.path("eventos").forEach(e -> tipos.add(e.path("tipo").asString()));
        return tipos;
    }

    private static Map<String, Object> mapa(Object... pares) {
        Map<String, Object> m = new HashMap<>();
        for (int k = 0; k < pares.length; k += 2) m.put((String) pares[k], pares[k + 1]);
        return m;
    }

    /** Corpo do cadastro manual: cada chamada é um pedido novo. */
    private static Map<String, Object> manual(Object... pares) {
        Map<String, Object> m = mapa(pares);
        m.put("pedidoId", UUID.randomUUID().toString());
        return m;
    }

    private static String hoje() {
        return LocalDate.now(Fuso.BRASILIA).toString();
    }

    // ---- cadastro manual (Lote 1, V200) ----

    @Test
    void cadastroManualCompletoEMinimoComNotaDuplicidadeEAuditoriaSemDadoPessoal() throws Exception {
        JsonNode completo = api.post("/inscricoes", admin, manual("nome", "  Pessoa Fictícia Manual  ", "whatsapp", "11987654321",
                "email", "manual@exemplo.invalid", "instagram", "@pessoa.ficticia", "origem", "INSTAGRAM",
                "situacaoInicial", "EM_CONTATO", "objetivo", "Objetivo fictício", "notaInicial", "Nota fictícia"), 201);
        assertThat(completo.path("nome").asString()).isEqualTo("Pessoa Fictícia Manual");
        assertThat(completo.path("whatsapp").asString()).isEqualTo("(11) 98765-4321");
        assertThat(completo.path("instagram").asString()).isEqualTo("pessoa.ficticia");
        assertThat(completo.path("origem").asString()).isEqualTo("INSTAGRAM");
        assertThat(completo.path("situacao").asString()).isEqualTo("EM_CONTATO");
        assertThat(completo.path("origemCadastro").asString()).isEqualTo("MANUAL");
        assertThat(completo.path("criadaPorNome").isNull()).isFalse();
        assertThat(completo.path("responsavelId").asString()).isEqualTo(usuarioId(admin));
        assertThat(completo.path("questionarioId").isNull()).isTrue();
        assertThat(completo.path("cienciaEm").isNull()).isTrue();
        assertThat(completo.path("notas").get(0).path("texto").asString()).isEqualTo("Nota fictícia");
        assertThat(tipos(completo)).containsExactly("CRIADA");
        assertThat(completo.path("eventos").get(0).path("detalhe").asString()).isEqualTo("Cadastrado manualmente");

        JsonNode minimo = api.post("/inscricoes", admin, manual("nome", "Zé", "whatsapp", "(11) 98765-4321", "email", ""), 201);
        assertThat(minimo.path("situacao").asString()).isEqualTo("NOVA");
        assertThat(minimo.path("email").isNull()).isTrue();
        assertThat(minimo.path("notas").size()).isZero();
        assertThat(minimo.path("duplicidade").path("outrasInscricoesAbertas").asInt()).isEqualTo(1);

        assertThat(api.get("/inscricoes", admin, 200).path("itens").get(0).path("origemCadastro").asString()).isEqualTo("MANUAL");
        assertThat(detalhe(inscrever("Pessoa Fictícia Do Link")).path("origemCadastro").asString()).isEqualTo("LINK_PUBLICO");

        assertThat(banco.queryForList("select resumo from auditoria where consultoria_id = ? and acao = 'INSCRICAO_CRIADA_MANUAL'",
                String.class, consultoriaDe(admin))).hasSize(2).containsOnly("Cadastrou um interessado manualmente.");
    }

    @Test
    void cadastroManualRecusaCamposInvalidosResponsavelDeForaEPerfilSemAlterar() throws Exception {
        JsonNode outro = api.novoTreinador();
        api.post("/inscricoes", admin, manual("nome", "Pessoa Fictícia", "whatsapp", "11987654321",
                "responsavelId", usuarioId(outro)), 404);
        api.post("/inscricoes", admin, manual("nome", " A ", "whatsapp", "11987654321"), 422);
        api.post("/inscricoes", admin, manual("nome", "Pessoa Fictícia", "whatsapp", "11987654321", "situacaoInicial", "ACEITA"), 422);
        api.post("/inscricoes", admin, manual("nome", "Pessoa Fictícia", "whatsapp", "11987654321", "instagram", "não vale!"), 422);
        api.post("/inscricoes", admin, manual("nome", "Pessoa Fictícia", "whatsapp", "123"), 400);
        api.post("/inscricoes", admin, manual("nome", "Pessoa Fictícia", "whatsapp", "11987654321", "email", "sem-arroba"), 400);
        api.post("/inscricoes", admin, manual("nome", "Pessoa Fictícia", "whatsapp", "11987654321", "notaInicial", "a".repeat(1001)), 400);
        assertThat(api.get("/inscricoes?situacao=TODAS", admin, 200).path("total").asLong()).isZero();
        assertThat(api.get("/inscricoes?situacao=TODAS", outro, 200).path("total").asLong()).isZero();

        perfil(admin, "Nutricionista");
        api.post("/inscricoes", admin, manual("nome", "Pessoa Fictícia", "whatsapp", "11987654321"), 403);
    }

    @Test
    void reenvioDoMesmoPedidoDevolveAMesmaInscricaoSemDuplicar() throws Exception {
        Map<String, Object> pedido = manual("nome", "Pessoa Fictícia", "whatsapp", "11987654321", "notaInicial", "Nota fictícia");
        JsonNode primeira = api.post("/inscricoes", admin, pedido, 201);
        JsonNode segunda = api.post("/inscricoes", admin, pedido, 200);
        assertThat(segunda.path("id").asString()).isEqualTo(primeira.path("id").asString());
        assertThat(segunda.path("notas").size()).isEqualTo(1);
        assertThat(api.get("/inscricoes?situacao=TODAS", admin, 200).path("total").asLong()).isEqualTo(1);
        assertThat(banco.queryForObject("select count(*) from auditoria where consultoria_id = ? and acao = 'INSCRICAO_CRIADA_MANUAL'",
                Integer.class, consultoriaDe(admin))).isEqualTo(1);
        // O mesmo identificador em outra consultoria é outro cadastro.
        JsonNode outra = api.post("/inscricoes", api.novoTreinador(), pedido, 201);
        assertThat(outra.path("id").asString()).isNotEqualTo(primeira.path("id").asString());
        api.post("/inscricoes", admin, mapa("nome", "Pessoa Fictícia", "whatsapp", "11987654321"), 400);
    }

    @Test
    void perfilSoOsPropriosCadastraParaSiSemVerOAlunoDeOutroResponsavel() throws Exception {
        String email = ApiDeTeste.emailUnico("interessada");
        api.post("/alunos", admin, Map.of("nome", "Aluna Alheia Fictícia", "email", email, "responsavelId", usuarioId(admin)), 200);
        JsonNode perfilTravado = api.post("/perfis", admin, Map.of("nome", "Vendas travado fictício", "soAlunosProprios", true,
                "permissoes", Set.of("INSCRICAO_LER", "INSCRICAO_ALTERAR", "ALUNO_LER")), 200);
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfilTravado.path("id").asString()), 200);
        JsonNode travado = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);

        JsonNode criada = api.post("/inscricoes", travado,
                manual("nome", "Pessoa Fictícia", "whatsapp", "11987654321", "email", email), 201);
        assertThat(criada.path("responsavelId").asString()).isEqualTo(usuarioId(travado));
        assertThat(criada.path("duplicidade").path("alunoExistente").asBoolean()).isTrue();
        assertThat(criada.path("duplicidade").path("alunoId").isNull()).isTrue();
        api.get("/inscricoes/" + criada.path("id").asString(), travado, 200);
    }

    // ---- formulário público ----

    @Test
    void qualificacaoEOrigemDoFormularioFicamGuardadasEOLinkInvalidoEIgnorado() throws Exception {
        Map<String, Object> completo = corpo("Pessoa Fictícia Qualificada", "11987654321", null);
        completo.put("interesse", "TREINO_E_DIETA");
        completo.put("modalidade", "ONLINE");
        completo.put("previsaoInicio", "ESTE_MES");
        completo.put("origem", "INDICACAO");
        completo.put("origemLink", "Campanha-Outubro");
        String id = inscrever(completo);
        JsonNode d = detalhe(id);
        assertThat(d.path("interesse").asString()).isEqualTo("TREINO_E_DIETA");
        assertThat(d.path("modalidadeDesejada").asString()).isEqualTo("ONLINE");
        assertThat(d.path("previsaoInicio").asString()).isEqualTo("ESTE_MES");
        assertThat(d.path("origemInformada").asString()).isEqualTo("INDICACAO");
        assertThat(d.path("origemLink").asString()).isEqualTo("campanha-outubro");
        // A respondida vale primeiro; o link fica guardado.
        assertThat(d.path("origem").asString()).isEqualTo("INDICACAO");
        assertThat(tipos(d)).containsExactly("CRIADA");
        assertThat(d.path("ciclo").asInt()).isEqualTo(1);

        Map<String, Object> soLink = corpo("Pessoa Fictícia Do Link", "11912345678", null);
        soLink.put("origemLink", "instagram");
        assertThat(detalhe(inscrever(soLink)).path("origem").asString()).isEqualTo("INSTAGRAM");

        Map<String, Object> invalido = corpo("Pessoa Fictícia Link Ruim", "11912340000", null);
        invalido.put("origemLink", "<script>");
        JsonNode semOrigem = detalhe(inscrever(invalido));
        assertThat(semOrigem.path("origemLink").isNull()).isTrue();
        assertThat(semOrigem.path("origem").isNull()).isTrue();

        // Valor fora da lista fechada: 400, nada gravado.
        Map<String, Object> ruim = corpo("Pessoa Fictícia Ruim", "11912341111", null);
        ruim.put("interesse", "QUALQUER");
        api.post("/publico/inscricoes/" + codigo, null, ruim, 400);
        assertThat(api.get("/inscricoes?situacao=TODAS", admin, 200).path("total").asLong()).isEqualTo(3);

        // A origem da reserva é do servidor: vinda de fora, fugiria do teto diário do link.
        Map<String, Object> daReserva = corpo("Pessoa Fictícia Reserva", "11912342222", null);
        daReserva.put("origemLink", "reserva-online");
        assertThat(detalhe(inscrever(daReserva)).path("origemLink").isNull()).isTrue();
    }

    /** Inscrição do Saraiva (V057): origens novas, "Tô só de passagem" e o link do YouTube e do TikTok. */
    @Test
    void origensNovasEPrevisaoSoDePassagemFicamGuardadasELinkDeYoutubeETiktokViramOrigem() throws Exception {
        // Envio público com a origem e a previsão novas: a origem da equipe herda a respondida.
        Map<String, Object> tiktok = corpo("Pessoa Fictícia TikTok", "11987650001", null);
        tiktok.put("previsaoInicio", "SO_DE_PASSAGEM");
        tiktok.put("origem", "TIKTOK");
        JsonNode d = detalhe(inscrever(tiktok));
        assertThat(d.path("origemInformada").asString()).isEqualTo("TIKTOK");
        assertThat(d.path("origem").asString()).isEqualTo("TIKTOK");
        assertThat(d.path("previsaoInicio").asString()).isEqualTo("SO_DE_PASSAGEM");

        // Todas as novas valem como resposta e viram a origem da equipe sem conversão.
        for (String nova : List.of("YOUTUBE", "INFLUENCIADOR", "ALUNO_DO_TIME")) {
            Map<String, Object> c = corpo("Pessoa Fictícia " + nova, "11987650002", null);
            c.put("origem", nova);
            JsonNode detalhe = detalhe(inscrever(c));
            assertThat(detalhe.path("origemInformada").asString()).isEqualTo(nova);
            assertThat(detalhe.path("origem").asString()).isEqualTo(nova);
        }

        // Só o link: youtube/yt e tiktok/tt; um nome qualquer continua sendo campanha.
        for (String[] par : new String[][] {
                {"youtube", "YOUTUBE"}, {"yt", "YOUTUBE"}, {"tiktok", "TIKTOK"}, {"tt", "TIKTOK"}, {"canal-x", "CAMPANHA"}}) {
            Map<String, Object> c = corpo("Pessoa Fictícia Link " + par[0], "11987650003", null);
            c.put("origemLink", par[0]);
            JsonNode detalhe = detalhe(inscrever(c));
            assertThat(detalhe.path("origemInformada").isNull()).isTrue();
            assertThat(detalhe.path("origem").asString()).as(par[0]).isEqualTo(par[1]);
        }

        // A equipe corrige para uma das novas (as duas listas têm os mesmos valores) e o filtro acha.
        String id = inscrever(corpo("Pessoa Fictícia Corrigida", "11987650004", null));
        JsonNode corrigida = api.put("/inscricoes/" + id + "/origem", admin,
                mapa("origem", "ALUNO_DO_TIME", "versao", versao(id)), 200);
        assertThat(corrigida.path("origem").asString()).isEqualTo("ALUNO_DO_TIME");
        assertThat(api.get("/inscricoes?origem=ALUNO_DO_TIME", admin, 200).path("total").asLong()).isEqualTo(2);
        assertThat(api.get("/inscricoes?origem=TIKTOK", admin, 200).path("total").asLong()).isEqualTo(3);

        // Indicadores por origem contam a origem nova.
        String de = LocalDate.now(Fuso.BRASILIA).minusDays(1).toString();
        JsonNode ind = api.get("/inscricoes/indicadores?de=" + de + "&ate=" + hoje(), admin, 200);
        JsonNode linhaTiktok = null;
        for (JsonNode o : ind.path("porOrigem")) if ("TIKTOK".equals(o.path("origem").asString())) linhaTiktok = o;
        assertThat(linhaTiktok).isNotNull();
        assertThat(linhaTiktok.path("entradas").asLong()).isEqualTo(3);
        assertThat(linhaTiktok.path("aceites").asLong()).isZero();

        // Fora da lista continua 400 (resposta e previsão), sem gravar.
        Map<String, Object> ruim = corpo("Pessoa Fictícia Ruim Nova", "11987650005", null);
        ruim.put("origem", "KWAI");
        api.post("/publico/inscricoes/" + codigo, null, ruim, 400);
        Map<String, Object> ruim2 = corpo("Pessoa Fictícia Ruim Previsao", "11987650006", null);
        ruim2.put("previsaoInicio", "SO_PASSANDO");
        api.post("/publico/inscricoes/" + codigo, null, ruim2, 400);
    }

    /** A origem da equipe começa pela respondida por nome: toda resposta tem de existir também na lista da equipe. */
    @Test
    void todaOrigemRespondidaExisteNaListaDaEquipe() {
        for (Crm.OrigemInformada informada : Crm.OrigemInformada.values()) {
            assertThat(Crm.Origem.valueOf(informada.name()).name()).isEqualTo(informada.name());
        }
    }

    // ---- etapas, encerrar e reabrir ----

    @Test
    void etapaEncerrarComMotivoEReabrirEmCicloNovo() throws Exception {
        String id = inscrever("Pessoa Fictícia Ciclo");
        long v = versao(id);
        JsonNode emContato = api.put("/inscricoes/" + id + "/etapa", admin, mapa("situacao", "EM_CONTATO", "versao", v), 200);
        assertThat(emContato.path("situacao").asString()).isEqualTo("EM_CONTATO");
        assertThat(api.put("/inscricoes/" + id + "/etapa", admin, mapa("situacao", "EM_NEGOCIACAO", "versao", v), 409)
                .path("codigo").asString()).isEqualTo("CONFLITO_EDICAO");
        v = emContato.path("versao").asLong();
        // Etapa e andamento não encerram nem aceitam.
        api.put("/inscricoes/" + id + "/etapa", admin, mapa("situacao", "RECUSADA", "versao", v), 400);
        api.put("/inscricoes/" + id + "/etapa", admin, mapa("situacao", "ACEITA", "versao", v), 400);
        api.put("/inscricoes/" + id, admin, mapa("situacao", "DESISTIU", "pagamento", "NAO_CONTROLADO", "versao", v), 400);
        // Encerrar sem motivo: 400.
        api.post("/inscricoes/" + id + "/encerrar", admin, mapa("situacao", "DESISTIU", "versao", v), 400);

        JsonNode encerrada = api.post("/inscricoes/" + id + "/encerrar", admin, mapa("situacao", "DESISTIU",
                "motivo", "MOMENTO", "detalhe", "Volta no ano que vem.", "versao", v), 200);
        assertThat(encerrada.path("situacao").asString()).isEqualTo("DESISTIU");
        assertThat(encerrada.path("motivoEncerramento").asString()).isEqualTo("MOMENTO");
        assertThat(encerrada.path("motivoDetalhe").asString()).isEqualTo("Volta no ano que vem.");
        assertThat(encerrada.path("encerradaPorNome").asString()).isEqualTo("Treinador Teste");
        v = encerrada.path("versao").asLong();
        assertThat(api.post("/inscricoes/" + id + "/encerrar", admin, mapa("situacao", "RECUSADA", "motivo", "PRECO",
                "versao", v), 409).path("codigo").asString()).isEqualTo("INSCRICAO_ENCERRADA");
        assertThat(api.put("/inscricoes/" + id + "/etapa", admin, mapa("situacao", "NOVA", "versao", v), 409)
                .path("codigo").asString()).isEqualTo("INSCRICAO_ENCERRADA");
        // Encerrada: pagamento e responsável continuam editáveis com a situação igual.
        JsonNode pagamento = api.put("/inscricoes/" + id, admin, mapa("situacao", "DESISTIU", "pagamento", "AGUARDANDO",
                "responsavelId", usuarioId(admin), "versao", v), 200);
        v = pagamento.path("versao").asLong();

        api.post("/inscricoes/" + id + "/reabrir", admin, mapa("motivo", " ", "versao", v), 400);
        JsonNode reaberta = api.post("/inscricoes/" + id + "/reabrir", admin, mapa("motivo", "Voltou a chamar.", "versao", v), 200);
        assertThat(reaberta.path("situacao").asString()).isEqualTo("EM_CONTATO");
        assertThat(reaberta.path("ciclo").asInt()).isEqualTo(2);
        assertThat(reaberta.path("motivoEncerramento").isNull()).isTrue();
        assertThat(reaberta.path("encerradaEm").isNull()).isTrue();
        // O encerramento anterior fica no histórico (eventos do mais novo ao mais antigo).
        List<String> tiposReaberta = tipos(reaberta);
        assertThat(tiposReaberta).containsExactlyInAnyOrder("REABERTA", "RESPONSAVEL", "PAGAMENTO", "ENCERRADA", "ETAPA", "CRIADA");
        assertThat(tiposReaberta.getFirst()).isEqualTo("REABERTA");
        assertThat(tiposReaberta.getLast()).isEqualTo("CRIADA");
        JsonNode evEncerrada = reaberta.path("eventos").get(tiposReaberta.indexOf("ENCERRADA"));
        assertThat(evEncerrada.path("motivo").asString()).isEqualTo("MOMENTO");
        assertThat(evEncerrada.path("ciclo").asInt()).isEqualTo(1);
        assertThat(reaberta.path("eventos").get(0).path("detalhe").asString()).isEqualTo("Voltou a chamar.");
        assertThat(reaberta.path("eventos").get(0).path("ciclo").asInt()).isEqualTo(2);
        assertThat(api.post("/inscricoes/" + id + "/reabrir", admin, mapa("motivo", "De novo.",
                "versao", reaberta.path("versao").asLong()), 409).path("codigo").asString()).isEqualTo("INSCRICAO_ABERTA");

        // Aceita não reabre nem encerra.
        JsonNode aceite = api.post("/inscricoes/" + id + "/aceitar", admin,
                mapa("convidar", false, "versao", reaberta.path("versao").asLong(), "semCobranca", true), 200);
        long va = versao(id);
        assertThat(api.post("/inscricoes/" + id + "/reabrir", admin, mapa("motivo", "x", "versao", va), 409)
                .path("codigo").asString()).isEqualTo("INSCRICAO_JA_ACEITA");
        assertThat(api.put("/inscricoes/" + id + "/etapa", admin, mapa("situacao", "NOVA", "versao", va), 409)
                .path("codigo").asString()).isEqualTo("INSCRICAO_JA_ACEITA");
        JsonNode aceita = detalhe(id);
        assertThat(aceita.path("aceitaEm").isNull()).isFalse();
        assertThat(aceita.path("alunoId").asString()).isEqualTo(aceite.path("alunoId").asString());
        assertThat(tipos(aceita).getFirst()).isEqualTo("ACEITA");

        // Auditoria com resumos fixos, sem o texto da equipe nem o nome.
        List<String> resumos = banco.queryForList("select resumo from auditoria where consultoria_id = ? "
                + "and acao in ('INSCRICAO_ENCERRADA', 'INSCRICAO_REABERTA')", String.class, consultoriaDe(admin));
        assertThat(resumos).hasSize(2).allSatisfy(r -> assertThat(r).doesNotContain("Voltou", "ano que vem", "Fictícia"));

        // Outra consultoria: 404 em tudo.
        JsonNode outra = api.novoTreinador();
        api.put("/inscricoes/" + id + "/etapa", outra, mapa("situacao", "NOVA", "versao", va), 404);
        api.post("/inscricoes/" + id + "/encerrar", outra, mapa("situacao", "RECUSADA", "motivo", "PRECO", "versao", va), 404);
        api.post("/inscricoes/" + id + "/reabrir", outra, mapa("motivo", "x", "versao", va), 404);
    }

    // ---- proposta ----

    @Test
    void reabertaSobeNaListaMasMantemADataDeEntrada() throws Exception {
        String antiga = inscrever("Pessoa Fictícia Antiga");
        String nova = inscrever("Pessoa Fictícia Nova");
        assertThat(api.get("/inscricoes?situacao=TODAS", admin, 200).path("itens").valueStream()
                .map(i -> i.path("id").asString()).toList()).containsExactly(nova, antiga);
        Instant entrada = Instant.parse(detalhe(antiga).path("criadaEm").asString());

        JsonNode encerrada = api.post("/inscricoes/" + antiga + "/encerrar", admin,
                mapa("situacao", "DESISTIU", "motivo", "MOMENTO", "versao", versao(antiga)), 200);
        api.post("/inscricoes/" + antiga + "/reabrir", admin, mapa("motivo", "Voltou.", "versao", encerrada.path("versao").asLong()), 200);

        // A reaberta passa a frente da que chegou depois; a entrada original não muda (filtros, indicadores e a ficha).
        assertThat(api.get("/inscricoes?situacao=TODAS", admin, 200).path("itens").valueStream()
                .map(i -> i.path("id").asString()).toList()).containsExactly(antiga, nova);
        assertThat(Instant.parse(detalhe(antiga).path("criadaEm").asString())).isEqualTo(entrada);
    }

    @Test
    void propostaManualEDoFinanceiroViramCopiaENaoMudamComOPlano() throws Exception {
        String id = inscrever("Pessoa Fictícia Proposta");
        long v = versao(id);
        api.put("/inscricoes/" + id + "/proposta", admin, mapa("valorCentavos", -1, "versao", v), 400);
        JsonNode manual = api.put("/inscricoes/" + id + "/proposta", admin, mapa("planoNome", "Plano Fictício",
                "modalidade", "ONLINE", "periodicidade", "MENSAL", "valorReferenciaCentavos", 30000,
                "valorCentavos", 25000, "condicoes", "Primeiro mês com desconto.", "versao", v), 200);
        assertThat(manual.path("proposta").path("planoNome").asString()).isEqualTo("Plano Fictício");
        assertThat(manual.path("proposta").path("valorCentavos").asLong()).isEqualTo(25000);
        assertThat(manual.path("proposta").path("atualizadaPorNome").asString()).isEqualTo("Treinador Teste");
        assertThat(manual.path("eventos").get(0).path("detalhe").asString()).isEqualTo("Plano Fictício · R$ 250,00 · Mensal");
        // A lista mostra o plano da proposta.
        assertThat(api.get("/inscricoes", admin, 200).path("itens").get(0).path("propostaPlanoNome").asString())
                .isEqualTo("Plano Fictício");

        // Plano do Financeiro: nome, periodicidade e referência saem dele (o corpo é ignorado nesses três).
        JsonNode plano = api.post("/financeiro/planos", admin, mapa("nome", "Trimestral " + UUID.randomUUID(),
                "valorCentavos", 90000, "periodicidade", "TRIMESTRAL"), 200);
        List<JsonNode> referencias = new ArrayList<>();
        api.get("/inscricoes/planos-de-referencia", admin, 200).forEach(referencias::add);
        assertThat(referencias).anySatisfy(p -> assertThat(p.path("id").asString()).isEqualTo(plano.path("id").asString()));
        JsonNode comPlano = api.put("/inscricoes/" + id + "/proposta", admin, mapa("planoId", plano.path("id").asString(),
                "planoNome", "Outro nome", "periodicidade", "MENSAL", "valorReferenciaCentavos", 1, "valorCentavos", 80000,
                "versao", manual.path("versao").asLong()), 200);
        assertThat(comPlano.path("proposta").path("planoNome").asString()).isEqualTo(plano.path("nome").asString());
        assertThat(comPlano.path("proposta").path("periodicidade").asString()).isEqualTo("TRIMESTRAL");
        assertThat(comPlano.path("proposta").path("valorReferenciaCentavos").asLong()).isEqualTo(90000);
        // Arquivar o plano não mexe na proposta já feita.
        api.post("/financeiro/planos/" + plano.path("id").asString() + "/arquivar", admin,
                mapa("versao", plano.path("versao").asLong()), 200);
        assertThat(detalhe(id).path("proposta").path("valorReferenciaCentavos").asLong()).isEqualTo(90000);
        // Plano de outra consultoria (ou arquivado): 404.
        api.put("/inscricoes/" + id + "/proposta", admin, mapa("planoId", plano.path("id").asString(),
                "versao", comPlano.path("versao").asLong()), 404);

        // Limpar: tudo nulo.
        JsonNode limpa = api.put("/inscricoes/" + id + "/proposta", admin, mapa("versao", comPlano.path("versao").asLong()), 200);
        assertThat(limpa.path("proposta").path("planoNome").isNull()).isTrue();
        assertThat(limpa.path("eventos").get(0).path("detalhe").asString()).isEqualTo("Proposta removida");

        // Depois do aceite não muda; a proposta não cria cobrança nem confirma pagamento.
        api.post("/inscricoes/" + id + "/aceitar", admin,
                mapa("convidar", false, "versao", limpa.path("versao").asLong(), "semCobranca", true), 200);
        JsonNode aceita = detalhe(id);
        assertThat(aceita.path("pagamento").asString()).isEqualTo("NAO_CONTROLADO");
        api.put("/inscricoes/" + id + "/proposta", admin, mapa("valorCentavos", 1, "versao", aceita.path("versao").asLong()), 409);
        assertThat(banco.queryForObject("select count(*) from cobranca_aluno where consultoria_id = ?", Long.class,
                consultoriaDe(admin))).isZero();
    }

    // ---- retornos ----

    @Test
    void retornosMarcarReagendarConcluirSemSubirAVersaoDaInscricao() throws Exception {
        String id = inscrever("Pessoa Fictícia Retorno");
        long v = versao(id);
        String ontem = LocalDate.now(Fuso.BRASILIA).minusDays(1).toString();
        JsonNode marcado = api.post("/inscricoes/" + id + "/retornos", admin, mapa("descricao", "Ligar de novo",
                "data", ontem, "responsavelId", usuarioId(admin)), 200);
        assertThat(marcado.path("versao").asLong()).isEqualTo(v);
        assertThat(marcado.path("retornos")).hasSize(1);
        JsonNode retorno = marcado.path("retornos").get(0);
        assertThat(retorno.path("data").asString()).isEqualTo(ontem);
        assertThat(retorno.path("responsavelNome").asString()).isEqualTo("Treinador Teste");
        assertThat(tipos(marcado).getFirst()).isEqualTo("RETORNO_MARCADO");

        // Lista e contagens: atrasado (ontem).
        JsonNode pendentes = api.get("/inscricoes/retornos", admin, 200);
        assertThat(pendentes).hasSize(1);
        assertThat(pendentes.get(0).path("atrasado").asBoolean()).isTrue();
        assertThat(pendentes.get(0).path("inscricaoNome").asString()).isEqualTo("Pessoa Fictícia Retorno");
        assertThat(api.get("/inscricoes/retornos?meus=true", admin, 200)).hasSize(1);
        JsonNode contagens = api.get("/inscricoes/contagens", admin, 200);
        assertThat(contagens.path("retornosAtrasados").asLong()).isEqualTo(1);
        assertThat(contagens.path("retornosHoje").asLong()).isZero();
        assertThat(api.get("/inscricoes", admin, 200).path("itens").get(0).path("proximoRetorno").path("atrasado").asBoolean())
                .isTrue();

        // Reagendar para hoje (versão do retorno); versão velha = 409.
        String retornoId = retorno.path("id").asString();
        long vr = retorno.path("versao").asLong();
        JsonNode reagendado = api.put("/inscricoes/retornos/" + retornoId, admin, mapa("descricao", "Ligar à tarde",
                "data", hoje(), "responsavelId", usuarioId(admin), "versao", vr), 200);
        assertThat(api.put("/inscricoes/retornos/" + retornoId, admin, mapa("descricao", "x", "data", hoje(),
                "versao", vr), 409).path("codigo").asString()).isEqualTo("CONFLITO_EDICAO");
        assertThat(api.get("/inscricoes/contagens", admin, 200).path("retornosHoje").asLong()).isEqualTo(1);
        // Data absurda: 422.
        api.post("/inscricoes/" + id + "/retornos", admin, mapa("descricao", "Longe", "data", "2099-01-01"), 422);
        // C76: faixa de planejamento (2000 até o fim do ano + 5), campo "data", sem repetir o valor.
        JsonNode ano0260 = api.post("/inscricoes/" + id + "/retornos", admin, mapa("descricao", "Antigo", "data", "0260-11-01"), 422);
        assertThat(ano0260.path("codigo").asString()).isEqualTo("RETORNO_INVALIDO");
        assertThat(ano0260.path("fieldErrors").get(0).path("field").asString()).isEqualTo("data");
        // Só as mensagens: o JSON inteiro traz o timestamp, em que "0260" aparece por acaso.
        assertThat(ano0260.path("message").asString()).doesNotContain("0260");
        assertThat(ano0260.path("fieldErrors").get(0).path("message").asString()).doesNotContain("0260");
        api.post("/inscricoes/" + id + "/retornos", admin, mapa("descricao", "Antigo", "data", "1999-12-31"), 422);

        long vr2 = reagendado.path("retornos").get(0).path("versao").asLong();
        JsonNode concluido = api.post("/inscricoes/retornos/" + retornoId + "/concluir", admin, mapa("versao", vr2), 200);
        assertThat(concluido.path("retornos").get(0).path("concluidoEm").isNull()).isFalse();
        assertThat(concluido.path("retornos").get(0).path("concluidoPorNome").asString()).isEqualTo("Treinador Teste");
        // Concluir de novo não muda nada.
        api.post("/inscricoes/retornos/" + retornoId + "/concluir", admin, mapa("versao", vr2), 200);
        assertThat(api.get("/inscricoes/retornos", admin, 200)).isEmpty();
        assertThat(tipos(detalhe(id))).startsWith("RETORNO_CONCLUIDO", "RETORNO_ALTERADO", "RETORNO_MARCADO");
        assertThat(versao(id)).isEqualTo(v);

        // Outra consultoria: 404; encerrada não recebe retorno novo.
        JsonNode outra = api.novoTreinador();
        api.post("/inscricoes/" + id + "/retornos", outra, mapa("descricao", "x", "data", hoje()), 404);
        api.post("/inscricoes/retornos/" + retornoId + "/concluir", outra, mapa("versao", vr2), 404);
        assertThat(api.get("/inscricoes/retornos", outra, 200)).isEmpty();
        api.post("/inscricoes/" + id + "/encerrar", admin, mapa("situacao", "RECUSADA", "motivo", "SEM_RETORNO", "versao", v), 200);
        assertThat(api.post("/inscricoes/" + id + "/retornos", admin, mapa("descricao", "x", "data", hoje()), 409)
                .path("codigo").asString()).isEqualTo("INSCRICAO_ENCERRADA");
    }

    /** Lote 5A: a Agenda pede os retornos de um período. */
    @Test
    void retornosDoPeriodoComPontasIncluidasMeusEsemOutraConsultoria() throws Exception {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        String id = inscrever("Pessoa Fictícia Período");
        for (int dias : new int[] {-3, 0, 5, 6}) retornoEm(id, dias);
        api.post("/inscricoes/" + id + "/retornos", admin, mapa("descricao", "Meu retorno", "data", hoje.plusDays(1).toString(),
                "responsavelId", usuarioId(admin)), 200);
        String encerrada = inscrever("Pessoa Fictícia Encerrada");
        retornoEm(encerrada, 2);
        api.post("/inscricoes/" + encerrada + "/encerrar", admin, mapa("situacao", "RECUSADA", "motivo", "PRECO",
                "versao", versao(encerrada)), 200);
        // Os genéricos como retorno antigo, sem responsável: "Meus" (sem a trava) é só o que tem você.
        banco.update("update inscricao_retorno set responsavel_id = null where inscricao_id = ?::uuid and descricao <> 'Meu retorno'", id);

        String periodo = "/inscricoes/retornos?de=" + hoje + "&ate=" + hoje.plusDays(5);
        List<String> datas = new ArrayList<>();
        api.get(periodo, admin, 200).forEach(r -> datas.add(r.path("data").asString()));
        assertThat(datas).containsExactly(hoje.toString(), hoje.plusDays(1).toString(), hoje.plusDays(5).toString());
        JsonNode meus = api.get(periodo + "&meus=true", admin, 200);
        assertThat(meus).hasSize(1);
        assertThat(meus.get(0).path("descricao").asString()).isEqualTo("Meu retorno");
        // Sem o período, todos os pendentes das abertas, como antes.
        assertThat(api.get("/inscricoes/retornos", admin, 200)).hasSize(5);

        for (String ruim : List.of("?de=" + hoje.plusDays(1) + "&ate=" + hoje, "?de=" + hoje + "&ate=" + hoje.plusDays(366),
                "?de=" + hoje, "?ate=" + hoje, "?de=1999-12-31&ate=2000-01-01")) {
            assertThat(api.get("/inscricoes/retornos" + ruim, admin, 400).path("codigo").asString()).isEqualTo("PERIODO_INVALIDO");
        }
        assertThat(api.get("/inscricoes/retornos?de=" + hoje + "&ate=" + hoje.plusDays(365), admin, 200)).hasSize(4);

        assertThat(api.get(periodo, api.novoTreinador(), 200)).isEmpty();
        perfil(admin, "Nutricionista");
        api.get(periodo, admin, 403);
    }

    // ---- mensagem preparada ----

    @Test
    void mensagemPreparadaSemOTextoUsaLayoutOuMensagemLivre() throws Exception {
        JsonNode layout = api.post("/layouts", admin, mapa(
                "nome", "Apresentação CRM",
                "tipoLayout", "INTERESSADO",
                "tipoEnvio", "WHATSAPP",
                "conteudo", "Oi, #PESSOA.PRIMEIRO_NOME#! Aqui é da #CONSULTORIA.NOME#.",
                "ativo", true,
                "padrao", false), 201);

        // Mensagem preparada: só o nome do layout e a ação no histórico; a versão não sobe.
        String id = inscrever("Pessoa Fictícia Mensagem");
        long v = versao(id);
        api.post("/inscricoes/" + id + "/mensagens", admin, mapa("modeloId", layout.path("id").asString(),
                "acao", "COPIADA"), 204);
        api.post("/inscricoes/" + id + "/mensagens", admin, mapa("acao", "WHATSAPP_ABERTO"), 204);
        JsonNode d = detalhe(id);
        assertThat(d.path("versao").asLong()).isEqualTo(v);
        assertThat(d.path("eventos").get(0).path("tipo").asString()).isEqualTo("MENSAGEM_PREPARADA");
        assertThat(d.path("eventos").get(0).path("para").asString()).isEqualTo("WHATSAPP_ABERTO");
        assertThat(d.path("eventos").get(0).path("detalhe").asString()).isEqualTo("Mensagem livre");
        assertThat(d.path("eventos").get(1).path("detalhe").asString()).isEqualTo("Apresentação CRM");
        assertThat(d.path("eventos").get(1).path("para").asString()).isEqualTo("COPIADA");

        // Permissões e isolamento: outra consultoria recebe 404 e Nutricionista recebe 403.
        JsonNode outra = api.novoTreinador();
        api.post("/inscricoes/" + id + "/mensagens", outra, mapa("acao", "COPIADA"), 404);
        perfil(admin, "Nutricionista");
        api.post("/inscricoes/" + id + "/mensagens", admin, mapa("acao", "COPIADA"), 403);
    }

    // ---- busca, filtros e contagens ----

    @Test
    void buscaSemAcentoPorContatoFiltrosEContagens() throws Exception {
        Map<String, Object> jose = corpo("José Ávila Fictício", "11987650001", "jose.ficticio@teste.local");
        jose.put("origem", "INSTAGRAM");
        String idJose = inscrever(jose);
        inscrever(corpo("Maria Fictícia", "11987650002", null));
        api.put("/inscricoes/" + idJose, admin, mapa("situacao", "EM_CONTATO", "pagamento", "NAO_CONTROLADO",
                "responsavelId", usuarioId(admin), "versao", versao(idJose)), 200);

        assertThat(api.get("/inscricoes?busca=jose avila", admin, 200).path("total").asLong()).isEqualTo(1);
        assertThat(api.get("/inscricoes?busca=JOSÉ", admin, 200).path("total").asLong()).isEqualTo(1);
        assertThat(api.get("/inscricoes?busca=0002", admin, 200).path("itens").get(0).path("nome").asString())
                .isEqualTo("Maria Fictícia");
        assertThat(api.get("/inscricoes?busca=(11) 98765-0001", admin, 200).path("total").asLong()).isEqualTo(1);
        assertThat(api.get("/inscricoes?busca=ficticio@teste", admin, 200).path("total").asLong()).isEqualTo(1);
        assertThat(api.get("/inscricoes?busca=100%", admin, 200).path("total").asLong()).isZero();
        assertThat(api.get("/inscricoes?responsavel=nenhum", admin, 200).path("itens").get(0).path("nome").asString())
                .isEqualTo("Maria Fictícia");
        assertThat(api.get("/inscricoes?responsavel=" + usuarioId(admin), admin, 200).path("total").asLong()).isEqualTo(1);
        assertThat(api.get("/inscricoes?origem=INSTAGRAM", admin, 200).path("total").asLong()).isEqualTo(1);
        assertThat(api.get("/inscricoes?origem=NAO_INFORMADA", admin, 200).path("total").asLong()).isEqualTo(1);
        api.get("/inscricoes?origem=TV", admin, 400);
        api.get("/inscricoes?responsavel=ninguem", admin, 400);

        JsonNode contagens = api.get("/inscricoes/contagens", admin, 200);
        assertThat(contagens.path("porSituacao").path("NOVA").asLong()).isEqualTo(1);
        assertThat(contagens.path("porSituacao").path("EM_CONTATO").asLong()).isEqualTo(1);
        assertThat(contagens.path("porSituacao").path("ACEITA").asLong()).isZero();
        assertThat(contagens.path("abertas").asLong()).isEqualTo(2);
        assertThat(contagens.path("todas").asLong()).isEqualTo(2);
        assertThat(api.get("/inscricoes/contagens?meus=true", admin, 200).path("abertas").asLong()).isEqualTo(1);
        assertThat(api.get("/inscricoes/contagens?busca=maria", admin, 200).path("porSituacao").path("NOVA").asLong())
                .isEqualTo(1);
        // Outra consultoria não conta nada daqui.
        assertThat(api.get("/inscricoes/contagens", api.novoTreinador(), 200).path("todas").asLong()).isZero();
    }

    // ---- mesma pessoa ----

    @Test
    void duplicidadeContaAnterioresESemelhantesERelacionarSemJuntar() throws Exception {
        String antiga = inscrever(corpo("Pessoa Fictícia Antiga", "11987650003", "mesma@teste.local"));
        api.post("/inscricoes/" + antiga + "/encerrar", admin, mapa("situacao", "DESISTIU", "motivo", "PRECO",
                "versao", versao(antiga)), 200);
        String nova = inscrever(corpo("Pessoa Fictícia Nova", "11987650003", null));

        JsonNode d = detalhe(nova);
        assertThat(d.path("duplicidade").path("outrasInscricoesAbertas").asInt()).isZero();
        assertThat(d.path("duplicidade").path("outrasInscricoesAnteriores").asInt()).isEqualTo(1);

        JsonNode semelhantes = api.get("/inscricoes/" + nova + "/semelhantes", admin, 200);
        assertThat(semelhantes.path("inscricoes")).hasSize(1);
        JsonNode s = semelhantes.path("inscricoes").get(0);
        assertThat(s.path("id").asString()).isEqualTo(antiga);
        assertThat(s.path("situacao").asString()).isEqualTo("DESISTIU");
        assertThat(s.path("coincide").get(0).asString()).isEqualTo("WHATSAPP");
        assertThat(s.path("relacionada").asBoolean()).isFalse();
        assertThat(semelhantes.path("aluno").isNull()).isTrue();

        long v = versao(nova);
        api.put("/inscricoes/" + nova + "/relacao", admin, mapa("outraId", nova, "versao", v), 400);
        api.put("/inscricoes/" + nova + "/relacao", admin, mapa("outraId", UUID.randomUUID().toString(), "versao", v), 404);
        JsonNode relacionada = api.put("/inscricoes/" + nova + "/relacao", admin, mapa("outraId", antiga, "versao", v), 200);
        assertThat(relacionada.path("relacionadaA").path("id").asString()).isEqualTo(antiga);
        assertThat(relacionada.path("relacionadaA").path("nome").asString()).isEqualTo("Pessoa Fictícia Antiga");
        assertThat(api.get("/inscricoes/" + nova + "/semelhantes", admin, 200).path("inscricoes").get(0)
                .path("relacionada").asBoolean()).isTrue();
        // Sem círculo: a antiga não aponta de volta.
        assertThat(api.put("/inscricoes/" + antiga + "/relacao", admin, mapa("outraId", nova, "versao", versao(antiga)), 409)
                .path("codigo").asString()).isEqualTo("INSCRICAO_JA_RELACIONADA");
        // Nada foi juntado nem apagado.
        assertThat(api.get("/inscricoes?situacao=TODAS", admin, 200).path("total").asLong()).isEqualTo(2);

        JsonNode desfeita = api.delete("/inscricoes/" + nova + "/relacao?versao=" + relacionada.path("versao").asLong(), admin, 200);
        assertThat(desfeita.path("relacionadaA").isNull()).isTrue();
        assertThat(tipos(desfeita)).startsWith("RELACAO_DESFEITA", "RELACIONADA");

        JsonNode outra = api.novoTreinador();
        api.get("/inscricoes/" + nova + "/semelhantes", outra, 404);
        api.put("/inscricoes/" + nova + "/relacao", outra, mapa("outraId", antiga, "versao", 0), 404);
    }

    // ---- indicadores ----

    @Test
    void indicadoresDoPeriodoContamEntradasAceitesMotivosEOrigem() throws Exception {
        Map<String, Object> a = corpo("Pessoa Fictícia A", "11987651001", null);
        a.put("origem", "INSTAGRAM");
        String idA = inscrever(a);
        String idB = inscrever(corpo("Pessoa Fictícia B", "11987651002", null));
        String idC = inscrever(corpo("Pessoa Fictícia C", "11987651001", null));
        api.post("/inscricoes/" + idA + "/aceitar", admin,
                mapa("convidar", false, "versao", versao(idA), "semCobranca", true), 200);
        api.post("/inscricoes/" + idB + "/encerrar", admin, mapa("situacao", "RECUSADA", "motivo", "PRECO",
                "versao", versao(idB)), 200);
        api.post("/inscricoes/" + idB + "/reabrir", admin, mapa("motivo", "Voltou.", "versao", versao(idB)), 200);
        api.post("/inscricoes/" + idC + "/encerrar", admin, mapa("situacao", "DESISTIU", "motivo", "MOMENTO",
                "versao", versao(idC)), 200);

        String de = LocalDate.now(Fuso.BRASILIA).minusDays(1).toString();
        JsonNode ind = api.get("/inscricoes/indicadores?de=" + de + "&ate=" + hoje(), admin, 200);
        assertThat(ind.path("entradas").asLong()).isEqualTo(3);
        assertThat(ind.path("pessoas").asLong()).isEqualTo(2);
        assertThat(ind.path("aceites").asLong()).isEqualTo(1);
        assertThat(ind.path("aceitesDasEntradas").asLong()).isEqualTo(1);
        assertThat(ind.path("conversao").asDouble()).isBetween(0.33, 0.34);
        assertThat(ind.path("recusadas").asLong()).isEqualTo(1);
        assertThat(ind.path("desistencias").asLong()).isEqualTo(1);
        assertThat(ind.path("reaberturas").asLong()).isEqualTo(1);
        assertThat(ind.path("diasAteAceite").path("mediana").isNull()).isFalse();
        List<String> motivos = new ArrayList<>();
        ind.path("porMotivo").forEach(m -> motivos.add(m.path("motivo").asString() + "=" + m.path("quantidade").asLong()));
        assertThat(motivos).containsExactlyInAnyOrder("PRECO=1", "MOMENTO=1");
        JsonNode instagram = null;
        for (JsonNode o : ind.path("porOrigem")) if ("INSTAGRAM".equals(o.path("origem").asString())) instagram = o;
        assertThat(instagram).isNotNull();
        assertThat(instagram.path("entradas").asLong()).isEqualTo(1);
        assertThat(instagram.path("aceites").asLong()).isEqualTo(1);

        // Período sem nada: zeros e nulos (nunca zero inventado na conversão nem nos dias).
        JsonNode vazio = api.get("/inscricoes/indicadores?de=2020-01-01&ate=2020-01-31", admin, 200);
        assertThat(vazio.path("entradas").asLong()).isZero();
        assertThat(vazio.path("conversao").isNull()).isTrue();
        assertThat(vazio.path("diasAteAceite").path("media").isNull()).isTrue();
        // Período inválido: 400.
        assertThat(api.get("/inscricoes/indicadores?de=2025-01-01&ate=2026-06-01", admin, 400).path("codigo").asString())
                .isEqualTo("PERIODO_INVALIDO");
        api.get("/inscricoes/indicadores?de=" + hoje() + "&ate=" + de, admin, 400);
        // Outra consultoria: zeros.
        assertThat(api.get("/inscricoes/indicadores?de=" + de + "&ate=" + hoje(), api.novoTreinador(), 200)
                .path("entradas").asLong()).isZero();
        perfil(admin, "Nutricionista");
        api.get("/inscricoes/indicadores", admin, 403);
    }

    @Test
    void indicadoresComerciaisTrazemPrimeiroContatoFunilCanalResponsavelEPropostas() throws Exception {
        String porMensagem = inscrever(corpo("Pessoa Fictícia Mensagem", "11987651101", null));
        String porEtapa = inscrever(corpo("Pessoa Fictícia Etapa", "11987651102", null));
        inscrever(corpo("Pessoa Fictícia Parada", "11987651103", null));
        String manual = api.post("/inscricoes", admin, mapa("pedidoId", UUID.randomUUID().toString(),
                "nome", "Pessoa Fictícia Manual", "whatsapp", "11987651104", "situacaoInicial", "EM_CONTATO"), 201)
                .path("id").asString();
        // Entradas recuadas no banco para os tempos terem valor conhecido: 2 h por mensagem e 4 h por etapa.
        banco.update("update inscricao set criada_em = now() - interval '2 hours' where id = ?::uuid", porMensagem);
        banco.update("update inscricao set criada_em = now() - interval '4 hours' where id = ?::uuid", porEtapa);
        api.post("/inscricoes/" + porMensagem + "/mensagens", admin, mapa("acao", "COPIADA"), 204);
        api.put("/inscricoes/" + porEtapa + "/etapa", admin,
                mapa("situacao", "EM_NEGOCIACAO", "versao", versao(porEtapa)), 200);
        api.put("/inscricoes/" + porEtapa + "/proposta", admin,
                mapa("planoNome", "Plano Fictício", "valorCentavos", 30000, "versao", versao(porEtapa)), 200);
        long v = api.put("/inscricoes/" + manual + "/proposta", admin,
                mapa("planoNome", "Plano Fictício", "valorCentavos", 25000, "versao", versao(manual)), 200)
                .path("versao").asLong();
        api.post("/inscricoes/" + manual + "/aceitar", admin, mapa("convidar", false, "versao", v, "semCobranca", true), 200);

        String periodo = "/inscricoes/indicadores?de=" + LocalDate.now(Fuso.BRASILIA).minusDays(1) + "&ate=" + hoje();
        JsonNode ind = api.get(periodo, admin, 200);
        assertThat(ind.path("horasAtePrimeiroContato").path("mediana").asDouble()).isEqualTo(3.0);
        assertThat(ind.path("horasAtePrimeiroContato").path("media").asDouble()).isEqualTo(3.0);
        JsonNode funil = ind.path("funil");
        assertThat(List.of("novas", "emContato", "emNegociacao", "aceitas", "recusadas", "desistencias").stream()
                .map(c -> funil.path(c).asLong()).toList()).containsExactly(2L, 0L, 1L, 1L, 0L, 0L);
        assertThat(ind.path("porOrigemCadastro").valueStream()
                .map(o -> o.path("origemCadastro").asString() + " " + o.path("entradas").asLong() + " " + o.path("aceites").asLong())
                .toList()).containsExactly("LINK_PUBLICO 3 0", "MANUAL 1 1");
        long somaDasEntradas = ind.path("porResponsavel").valueStream().mapToLong(r -> r.path("entradas").asLong()).sum();
        assertThat(somaDasEntradas).isEqualTo(4);
        JsonNode daEquipe = ind.path("porResponsavel").valueStream()
                .filter(r -> usuarioId(admin).equals(r.path("responsavelId").asString(""))).findFirst().orElseThrow();
        assertThat(daEquipe.path("responsavelNome").asString()).isEqualTo("Treinador Teste");
        JsonNode propostas = ind.path("propostas");
        assertThat(propostas.path("abertasCentavos").asLong()).isEqualTo(30000);
        assertThat(propostas.path("abertasQuantidade").asLong()).isEqualTo(1);
        assertThat(propostas.path("aceitasCentavos").asLong()).isEqualTo(25000);
        assertThat(propostas.path("aceitasQuantidade").asLong()).isEqualTo(1);

        // Outra consultoria não soma nada desta: sem base é nulo, nunca zero inventado.
        JsonNode outra = api.get(periodo, api.novoTreinador(), 200);
        assertThat(outra.path("horasAtePrimeiroContato").path("mediana").isNull()).isTrue();
        assertThat(outra.path("porResponsavel").size()).isZero();
        assertThat(outra.path("porOrigemCadastro").size()).isZero();
        assertThat(outra.path("propostas").path("abertasCentavos").isNull()).isTrue();
        assertThat(outra.path("propostas").path("aceitasCentavos").isNull()).isTrue();
    }

    // ---- esfriando, ordem, soma e lote (lote 3 do v2) ----

    private void paradaHa(String id, int horas) {
        banco.update("update inscricao set ultima_atividade_em = now() - make_interval(hours => ?) where id = ?::uuid", horas, id);
    }

    private void retornoEm(String id, int dias) throws Exception {
        api.post("/inscricoes/" + id + "/retornos", admin, mapa("descricao", "Retorno fictício",
                "data", LocalDate.now(Fuso.BRASILIA).plusDays(dias).toString()), 200);
    }

    private void etapa(String id, String situacao) throws Exception {
        api.put("/inscricoes/" + id + "/etapa", admin, mapa("situacao", situacao, "versao", versao(id)), 200);
    }

    private List<String> ids(String consulta) throws Exception {
        List<String> ids = new ArrayList<>();
        api.get("/inscricoes" + consulta, admin, 200).path("itens").forEach(i -> ids.add(i.path("id").asString()));
        return ids;
    }

    @Test
    void esfriandoPorEtapaESemRetornoNaListaENasContagens() throws Exception {
        String novaRecente = inscrever("Pessoa Fictícia Nova Recente");
        String novaParada = inscrever("Pessoa Fictícia Nova Parada");
        String contatoRecente = inscrever("Pessoa Fictícia Contato Recente");
        String contatoParado = inscrever("Pessoa Fictícia Contato Parado");
        String comFuturo = inscrever("Pessoa Fictícia Com Retorno Futuro");
        String comVencido = inscrever("Pessoa Fictícia Com Retorno Vencido");
        for (String id : List.of(contatoRecente, contatoParado, comFuturo, comVencido)) etapa(id, "EM_CONTATO");
        retornoEm(comFuturo, 2);
        // Um vencido junto de um de hoje: o de hoje segura.
        retornoEm(comFuturo, -2);
        retornoEm(comVencido, -1);
        paradaHa(novaRecente, 23);
        paradaHa(novaParada, 25);
        paradaHa(contatoRecente, 71);
        for (String id : List.of(contatoParado, comFuturo, comVencido)) paradaHa(id, 73);

        assertThat(ids("?esfriando=true")).containsExactlyInAnyOrder(novaParada, contatoParado, comVencido);
        assertThat(ids("?semRetorno=true")).containsExactlyInAnyOrder(novaRecente, novaParada, contatoRecente, contatoParado);
        assertThat(ids("?semRetorno=true&esfriando=true")).containsExactlyInAnyOrder(novaParada, contatoParado);
        JsonNode contagens = api.get("/inscricoes/contagens?esfriando=true", admin, 200);
        assertThat(contagens.path("porSituacao").path("NOVA").asLong()).isEqualTo(1);
        assertThat(contagens.path("porSituacao").path("EM_CONTATO").asLong()).isEqualTo(2);
        api.get("/inscricoes?situacao=TODAS", admin, 200).path("itens").forEach(i -> assertThat(
                i.path("temRetornoEmDia").asBoolean()).isEqualTo(i.path("id").asString().equals(comFuturo)));
    }

    @Test
    void ordensDaListaEOrdemDesconhecida() throws Exception {
        String a = inscrever("Pessoa Fictícia A");
        String b = inscrever("Pessoa Fictícia B");
        String c = inscrever("Pessoa Fictícia C");
        retornoEm(a, 5);
        retornoEm(a, 3);
        retornoEm(c, 1);
        paradaHa(a, 1);
        paradaHa(b, 50);
        paradaHa(c, 10);
        assertThat(ids("")).containsExactly(c, b, a);
        assertThat(ids("?ordem=FILA")).containsExactly(c, b, a);
        assertThat(ids("?ordem=ENTRADA")).containsExactly(c, b, a);
        assertThat(ids("?ordem=SEM_ATIVIDADE")).containsExactly(b, c, a);
        assertThat(ids("?ordem=RETORNO")).containsExactly(c, a, b);
        assertThat(ids("?ordem=RETORNO&tamanho=1&pagina=1")).containsExactly(a);
        assertThat(api.get("/inscricoes?ordem=RETORNO&tamanho=1", admin, 200).path("total").asLong()).isEqualTo(3);
        assertThat(api.get("/inscricoes?ordem=NOME", admin, 400).path("codigo").asString()).isEqualTo("FILTRO_INVALIDO");
    }

    @Test
    void contagensSomamAsPropostasPorSituacaoComOsMesmosFiltros() throws Exception {
        String a = inscrever("Pessoa Fictícia Soma A");
        String b = inscrever("Pessoa Fictícia Soma B");
        inscrever("Pessoa Fictícia Sem Proposta");
        api.put("/inscricoes/" + a + "/proposta", admin, mapa("valorCentavos", 20000, "versao", versao(a)), 200);
        api.put("/inscricoes/" + b + "/proposta", admin, mapa("valorCentavos", 4000, "versao", versao(b)), 200);

        JsonNode soma = api.get("/inscricoes/contagens", admin, 200).path("valorPropostasPorSituacao");
        assertThat(soma.path("NOVA").asLong()).isEqualTo(24000);
        assertThat(soma.path("EM_CONTATO").asLong()).isZero();
        assertThat(api.get("/inscricoes/contagens?busca=Soma A", admin, 200).path("valorPropostasPorSituacao").path("NOVA")
                .asLong()).isEqualTo(20000);
        assertThat(api.get("/inscricoes/contagens", api.novoTreinador(), 200).path("valorPropostasPorSituacao").path("NOVA")
                .asLong()).isZero();
    }

    @Test
    void loteTrocaResponsavelEEncerraTudoOuNada() throws Exception {
        String a = inscrever("Pessoa Fictícia Lote A");
        String b = inscrever("Pessoa Fictícia Lote B");
        JsonNode outroTreinador = api.novoTreinador();
        String alheia = api.post("/inscricoes", outroTreinador, manual("nome", "Pessoa Fictícia Alheia", "whatsapp",
                "11987654321"), 201).path("id").asString();

        // De outra consultoria: 404 e nada muda; responsável de fora também.
        api.put("/inscricoes/lote/responsavel", admin, mapa("ids", List.of(a, alheia), "responsavelId", usuarioId(admin)), 404);
        api.put("/inscricoes/lote/responsavel", admin, mapa("ids", List.of(a), "responsavelId", usuarioId(outroTreinador)), 404);
        api.put("/inscricoes/lote/responsavel", admin, mapa("ids", List.of(a, a), "responsavelId", null), 400);
        api.post("/inscricoes/lote/encerrar", admin, mapa("ids", List.of(a, alheia), "situacao", "RECUSADA", "motivo", "PRECO"), 404);
        assertThat(detalhe(a).path("responsavelId").isNull()).isTrue();
        assertThat(detalhe(a).path("situacao").asString()).isEqualTo("NOVA");

        assertThat(api.put("/inscricoes/lote/responsavel", admin, mapa("ids", List.of(a, b), "responsavelId", usuarioId(admin)), 200)
                .path("alteradas").asInt()).isEqualTo(2);
        assertThat(api.put("/inscricoes/lote/responsavel", admin, mapa("ids", List.of(a, b), "responsavelId", usuarioId(admin)), 200)
                .path("alteradas").asInt()).isZero();
        assertThat(detalhe(b).path("responsavelId").asString()).isEqualTo(usuarioId(admin));
        assertThat(tipos(detalhe(b))).contains("RESPONSAVEL");

        api.post("/inscricoes/" + b + "/encerrar", admin, mapa("situacao", "DESISTIU", "motivo", "PRECO", "versao", versao(b)), 200);
        assertThat(api.post("/inscricoes/lote/encerrar", admin, mapa("ids", List.of(a, b), "situacao", "RECUSADA",
                "motivo", "PRECO"), 409).path("codigo").asString()).isEqualTo("INSCRICAO_ENCERRADA");
        assertThat(detalhe(a).path("situacao").asString()).isEqualTo("NOVA");

        String aceita = inscrever("Pessoa Fictícia Aceita");
        api.post("/inscricoes/" + aceita + "/aceitar", admin, mapa("convidar", false, "versao", versao(aceita), "semCobranca", true), 200);
        assertThat(api.post("/inscricoes/lote/encerrar", admin, mapa("ids", List.of(a, aceita), "situacao", "RECUSADA",
                "motivo", "PRECO"), 409).path("codigo").asString()).isEqualTo("INSCRICAO_JA_ACEITA");
        api.post("/inscricoes/lote/encerrar", admin, mapa("ids", List.of(a), "situacao", "ACEITA", "motivo", "PRECO"), 400);

        assertThat(api.post("/inscricoes/lote/encerrar", admin, mapa("ids", List.of(a), "situacao", "RECUSADA",
                "motivo", "MOMENTO", "detalhe", "Detalhe fictício"), 200).path("alteradas").asInt()).isEqualTo(1);
        assertThat(detalhe(a).path("situacao").asString()).isEqualTo("RECUSADA");
        assertThat(detalhe(a).path("motivoEncerramento").asString()).isEqualTo("MOMENTO");
        assertThat(tipos(detalhe(a))).contains("ENCERRADA");
        assertThat(banco.queryForList("select resumo from auditoria where consultoria_id = ? and acao like 'INSCRICAO\\_%\\_LOTE' "
                + "order by acao", String.class, consultoriaDe(admin)))
                .containsExactly("Encerrou inscrições em lote: 1.", "Trocou o responsável de inscrições em lote: 2.");
    }

    @Test
    void loteComSoOsPropriosNaoAlcancaAceitaDeOutroResponsavel() throws Exception {
        String aceita = inscrever("Pessoa Fictícia Aceita Alheia");
        api.post("/inscricoes/" + aceita + "/aceitar", admin, mapa("convidar", false, "versao", versao(aceita), "semCobranca", true), 200);
        String aberta = inscrever("Pessoa Fictícia Aberta");
        JsonNode perfilTravado = api.post("/perfis", admin, Map.of("nome", "Lote travado fictício", "soAlunosProprios", true,
                "permissoes", Set.of("INSCRICAO_LER", "INSCRICAO_ALTERAR", "ALUNO_LER")), 200);
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfilTravado.path("id").asString()), 200);
        JsonNode travado = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);

        api.put("/inscricoes/lote/responsavel", travado, mapa("ids", List.of(aberta, aceita), "responsavelId", usuarioId(travado)), 404);
        assertThat(api.put("/inscricoes/lote/responsavel", travado, mapa("ids", List.of(aberta), "responsavelId",
                usuarioId(travado)), 200).path("alteradas").asInt()).isEqualTo(1);
        // A aceita alheia é 404 (não 409 com o aluno), também no encerrar.
        api.post("/inscricoes/lote/encerrar", travado, mapa("ids", List.of(aberta, aceita), "situacao", "RECUSADA",
                "motivo", "PRECO"), 404);

        JsonNode soLeitura = api.post("/perfis", admin, Map.of("nome", "Lote só leitura fictício",
                "permissoes", Set.of("INSCRICAO_LER")), 200);
        JsonNode conviteDeLeitura = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", soLeitura.path("id").asString()), 200);
        JsonNode leitor = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", conviteDeLeitura.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        api.put("/inscricoes/lote/responsavel", leitor, mapa("ids", List.of(aberta), "responsavelId", null), 403);
        api.post("/inscricoes/lote/encerrar", leitor, mapa("ids", List.of(aberta), "situacao", "RECUSADA", "motivo", "PRECO"), 403);
    }

    // ---- privacidade ----

    @Test
    void exportacaoLevaQualificacaoEPropostaEAnonimizarApagaHistoricoERetornos() throws Exception {
        Map<String, Object> c = corpo("Aluna Fictícia CRM", "11987652001", "crm-" + UUID.randomUUID() + "@teste.local");
        c.put("interesse", "TREINO");
        c.put("origem", "GOOGLE");
        String id = inscrever(c);
        long v = api.put("/inscricoes/" + id + "/proposta", admin, mapa("planoNome", "Plano Fictício",
                "valorCentavos", 20000, "versao", versao(id)), 200).path("versao").asLong();
        api.post("/inscricoes/" + id + "/retornos", admin, mapa("descricao", "Retorno fictício", "data", hoje()), 200);
        String alunoId = api.post("/inscricoes/" + id + "/aceitar", admin,
                mapa("convidar", false, "versao", v, "semCobranca", true), 200)
                .path("alunoId").asString();

        JsonNode item = api.get("/alunos/" + alunoId + "/exportacao", admin, 200).path("inscricao").path("itens").get(0);
        assertThat(item.path("interesse").asString()).isEqualTo("TREINO");
        assertThat(item.path("origemInformada").asString()).isEqualTo("GOOGLE");
        assertThat(item.path("origemCadastro").asString()).isEqualTo("LINK_PUBLICO");
        assertThat(item.has("criadaPorNome")).isFalse();
        assertThat(item.path("proposta").path("planoNome").asString()).isEqualTo("Plano Fictício");
        assertThat(item.path("proposta").path("valorCentavos").asLong()).isEqualTo(20000);

        // Anonimizar o aluno apaga a inscrição, e com ela eventos e retornos.
        api.patch("/alunos/" + alunoId + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + alunoId + "/anonimizar", admin, Map.of("nomeConfirmado", "Aluna Fictícia CRM"), 200);
        UUID consultoria = consultoriaDe(admin);
        assertThat(banco.queryForObject("select count(*) from inscricao_evento where consultoria_id = ?", Long.class,
                consultoria)).isZero();
        assertThat(banco.queryForObject("select count(*) from inscricao_retorno where consultoria_id = ?", Long.class,
                consultoria)).isZero();
    }
}
