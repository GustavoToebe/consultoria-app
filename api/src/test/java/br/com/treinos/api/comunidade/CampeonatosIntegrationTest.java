package br.com.treinos.api.comunidade;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.MinioDeTeste;
import br.com.treinos.api.fotos.FotosManutencao;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.function.Supplier;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * V245/V246: campeonatos de marca. Alunas e alunos fictícios; o vídeo é de mentira (só a assinatura de MP4) e vai ao MinIO de teste.
 * Ana e Bia têm sexo feminino, Caio masculino (os três adultos); Davi é menor e Eva não tem data de nascimento.
 */
@AutoConfigureMockMvc
class CampeonatosIntegrationTest extends AbstractIntegrationTest {

    private static final String EQUIPE = "/comunidade/desafios";
    private static final String ALUNO = "/aluno/comunidade/desafios";
    private static final String FILA = EQUIPE + "/tentativas";
    private static final int ANA = 0;
    private static final int BIA = 1;
    private static final int CAIO = 2;
    private static final int DAVI = 3;
    private static final int EVA = 4;

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private ApuracaoDosDesafios apuracao;
    @Autowired
    private FotosManutencao manutencao;
    @Autowired
    private ComunidadeDesafioParticipanteRepository participantes;
    @Autowired
    private PlatformTransactionManager transacoes;

    private final HttpClient http = HttpClient.newHttpClient();
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
    private final List<UUID> alunos = new ArrayList<>();
    private final List<JsonNode> logins = new ArrayList<>();
    private ApiDeTeste api;
    private JsonNode admin;
    private String exercicio;
    private UUID consultoria;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        for (String nome : List.of("Ana Alfa", "Bia Beta", "Caio Gama", "Davi Delta", "Eva Epsilon")) {
            UUID aluno = api.criarAluno(admin, nome + " Fictício");
            alunos.add(aluno);
            logins.add(api.convidarEEntrar(admin, aluno));
        }
        nascimento(ANA, hoje.minusYears(30), "FEMININO");
        nascimento(BIA, hoje.minusYears(25), "FEMININO");
        nascimento(CAIO, hoje.minusYears(40), "MASCULINO");
        nascimento(DAVI, hoje.minusYears(15), "MASCULINO");
        exercicio = api.criarExercicio(admin, "Supino fictício").toString();
        consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, alunos.getFirst());
    }

    // ---- ajudantes ----

    private void nascimento(int i, LocalDate data, String sexo) {
        jdbc.update("update aluno set data_nascimento = ?, sexo = ? where id = ?", data, sexo, alunos.get(i));
    }

    private Map<String, Object> corpo() {
        Map<String, Object> c = new LinkedHashMap<>();
        c.put("tipo", "MARCA");
        c.put("titulo", "Supino de dezembro");
        c.put("descricao", "Barra toca o peito e sobe até o fim.");
        c.put("premio", "Uma camiseta");
        c.put("inicio", hoje.minusDays(10).toString());
        c.put("fim", hoje.plusDays(5).toString());
        c.put("exercicioId", exercicio);
        c.put("criterio", "CARGA");
        c.put("separaPorSexo", true);
        return c;
    }

    private String publicado(Map<String, Object> corpo) throws Exception {
        String id = api.post(EQUIPE, admin, corpo, 200).get("id").asString();
        api.post(EQUIPE + "/" + id + "/publicar", admin, Map.of(), 200);
        return id;
    }

    private void inscrever(int i, String campeonato) throws Exception {
        api.put(ALUNO + "/" + campeonato + "/participacao", logins.get(i), Map.of("aceitouRegras", true), 204);
    }

    private static byte[] video() {
        byte[] bytes = new byte[2048];
        System.arraycopy(new byte[]{0, 0, 0, 24, 'f', 't', 'y', 'p', 'i', 's', 'o', 'm'}, 0, bytes, 0, 12);
        return bytes;
    }

    private static String tentativa(String campeonato, UUID id) {
        return ALUNO + "/" + campeonato + "/tentativas/" + id;
    }

    private static Map<String, Object> envio(String carga, int repeticoes) {
        return Map.of("cargaKg", carga, "repeticoes", repeticoes,
                "video", Map.of("tamanho", video().length, "contentType", "video/mp4", "duracaoSegundos", 20));
    }

    /** O que o app faz: pede a URL, manda o arquivo ao bucket (sem confirmar ainda). */
    private UUID subir(int i, String campeonato, String carga, int repeticoes) throws Exception {
        UUID id = UUID.randomUUID();
        JsonNode iniciado = api.put(tentativa(campeonato, id), logins.get(i), envio(carga, repeticoes), 200);
        aoBucket(iniciado);
        return id;
    }

    private void aoBucket(JsonNode iniciado) throws Exception {
        HttpRequest.Builder pedido = HttpRequest.newBuilder(URI.create(iniciado.path("urlPut").asString()))
                .PUT(HttpRequest.BodyPublishers.ofByteArray(video()));
        iniciado.path("cabecalhos").properties().forEach(e -> pedido.header(e.getKey(), e.getValue().asString()));
        assertThat(http.send(pedido.build(), HttpResponse.BodyHandlers.ofString()).statusCode()).isEqualTo(200);
    }

    private JsonNode confirmar(int i, String campeonato, UUID id, int esperado) throws Exception {
        return api.post(tentativa(campeonato, id) + "/confirmar", logins.get(i), null, esperado);
    }

    private UUID enviar(int i, String campeonato, String carga, int repeticoes) throws Exception {
        UUID id = subir(i, campeonato, carga, repeticoes);
        assertThat(confirmar(i, campeonato, id, 200).get("situacao").asString()).isEqualTo("AGUARDANDO");
        return id;
    }

    private JsonNode validar(UUID id) throws Exception {
        return api.post(FILA + "/" + id + "/validar", admin, Map.of(), 200);
    }

    private static JsonNode um(JsonNode lista, String id) {
        for (JsonNode d : lista) {
            if (d.get("id").asString().equals(id)) {
                return d;
            }
        }
        return null;
    }

    private JsonNode equipe(String id) throws Exception {
        return um(api.get(EQUIPE, admin, 200), id);
    }

    private JsonNode aluno(int i, String id) throws Exception {
        return um(api.get(ALUNO, logins.get(i), 200), id);
    }

    private static List<String> placar(JsonNode campeonato) {
        List<String> r = new ArrayList<>();
        campeonato.get("placar").forEach(l -> r.add(l.get("posicao").asInt() + " " + l.get("nome").asString() + " "
                + l.get("cargaKg").decimalValue().stripTrailingZeros().toPlainString() + " " + l.path("categoria").asString("-") + " "
                + l.path("posicaoCategoria").asInt(0)));
        return r;
    }

    private int contar(String sql, Object... args) {
        return jdbc.queryForObject(sql, Integer.class, args);
    }

    /** Adianta a espera das remoções agendadas (URL de envio ainda válida) e esvazia a fila. */
    private void esvaziarFila() {
        jdbc.update("update foto_remocao set proxima_tentativa = now() where consultoria_id = ?", consultoria);
        manutencao.esvaziarFila();
    }

    /** Segundos até a fila poder apagar o vídeo (0 ou menos = já). */
    private int espera(UUID video) {
        return contar("select round(extract(epoch from proxima_tentativa - now()))::int from foto_remocao where objeto = ?", video);
    }

    private UUID videoDe(UUID tentativa) {
        return jdbc.queryForObject("select video_id from campeonato_tentativa where id = ?", UUID.class, tentativa);
    }

    private void urlEmitidaHa(UUID tentativa, int minutos) {
        jdbc.update("update campeonato_tentativa set criada_em = now() - make_interval(mins => ?) where id = ?", minutos, tentativa);
    }

    private String chaveDoVideo(UUID tentativa) {
        UUID video = jdbc.queryForObject("select video_id from campeonato_tentativa where id = ?", UUID.class, tentativa);
        return "consultorias/" + consultoria + "/campeonato/" + video + ".mp4";
    }

    private JsonNode membro(Set<String> permissoes, boolean soAlunosProprios, String email) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes,
                "soAlunosProprios", soAlunosProprios), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro fictício", "email", email, "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private int paraValidarNoCartao(JsonNode quem, String campeonato) throws Exception {
        for (JsonNode d : api.get(EQUIPE, quem, 200)) {
            if (campeonato.equals(d.get("id").asString())) return d.get("paraValidar").asInt();
        }
        throw new AssertionError("campeonato fora da lista");
    }

    private int status(MockHttpServletRequestBuilder pedido, JsonNode login, Object corpo) {
        try {
            pedido.header("X-Treinos-Cliente", "nativo").header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login));
            if (corpo != null) {
                pedido.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(corpo));
            }
            return mvc.perform(pedido).andReturn().getResponse().getStatus();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    /** Os dois pedidos saem juntos; devolve os status em ordem crescente. */
    private static List<Integer> juntos(Supplier<Integer> um, Supplier<Integer> outro) {
        CountDownLatch largada = new CountDownLatch(1);
        List<CompletableFuture<Integer>> pedidos = List.of(um, outro).stream().map(p -> CompletableFuture.supplyAsync(() -> {
            try {
                largada.await();
            } catch (InterruptedException e) {
                throw new IllegalStateException(e);
            }
            return p.get();
        })).toList();
        largada.countDown();
        return pedidos.stream().map(CompletableFuture::join).sorted().toList();
    }

    // ---- testes ----

    @Test
    void fluxoCompletoDaPublicacaoAsMedalhas() throws Exception {
        String id = publicado(corpo());
        assertThat(contar("select count(*) from notificacao where tipo = 'DESAFIO' and chave = ?", id))
                .as("menor e sem data de nascimento não são chamados").isEqualTo(3);
        assertThat(equipe(id).at("/marca/tentativasMaximas").asInt()).isEqualTo(3);

        assertThat(api.put(ALUNO + "/" + id + "/participacao", logins.get(ANA), Map.of(), 422).get("codigo").asString())
                .isEqualTo("CAMPEONATO_REGRAS");
        for (int i : List.of(DAVI, EVA)) {
            JsonNode recusa = api.put(ALUNO + "/" + id + "/participacao", logins.get(i), Map.of("aceitouRegras", true), 409);
            assertThat(recusa.get("codigo").asString()).isEqualTo("CAMPEONATO_SO_MAIORES");
            assertThat(aluno(i, id).get("podeParticipar").asBoolean()).isFalse();
        }
        for (int i : List.of(ANA, BIA, CAIO)) {
            inscrever(i, id);
        }

        // Envia, repete a confirmação e não duplica.
        UUID primeira = enviar(ANA, id, "100", 1);
        assertThat(confirmar(ANA, id, primeira, 200).get("situacao").asString()).isEqualTo("AGUARDANDO");
        assertThat(contar("select count(*) from campeonato_tentativa where desafio_id = ?::uuid", id)).isEqualTo(1);
        assertThat(api.put(tentativa(id, primeira), logins.get(ANA), envio("100", 1), 409).get("codigo").asString())
                .isEqualTo("TENTATIVA_JA_ENVIADA");
        JsonNode fila = api.get(FILA, admin, 200);
        assertThat(fila.get("total").asInt()).isEqualTo(1);
        assertThat(fila.at("/itens/0/alunoNome").asString()).isEqualTo("Ana Alfa Fictício");
        assertThat(equipe(id).get("paraValidar").asInt()).isEqualTo(1);

        // Recusa com motivo: o vídeo sai pela fila de remoção e a decisão não muda.
        String recusado = chaveDoVideo(primeira);
        api.post(FILA + "/" + primeira + "/recusar", admin, Map.of("motivo", "OUTRO"), 422);
        api.post(FILA + "/" + primeira + "/recusar", admin, Map.of("motivo", "CARGA_NAO_APARECE", "observacao", "Filme as anilhas."), 200);
        assertThat(api.post(FILA + "/" + primeira + "/validar", admin, Map.of(), 409).get("codigo").asString())
                .isEqualTo("TENTATIVA_JA_DECIDIDA");
        api.delete(tentativa(id, primeira), logins.get(ANA), 409);
        JsonNode vista = aluno(ANA, id).at("/minhasTentativas/0");
        assertThat(vista.get("situacao").asString()).isEqualTo("RECUSADA");
        assertThat(vista.get("motivo").asString()).isEqualTo("CARGA_NAO_APARECE");
        assertThat(vista.get("temVideo").asBoolean()).isFalse();
        esvaziarFila();
        assertThat(MinioDeTeste.existe(recusado)).isFalse();

        // Reenvio corrigido pelo treinador: o enviado fica guardado.
        UUID segunda = enviar(ANA, id, "102.5", 1);
        assertThat(api.get(FILA, admin, 200).at("/itens/0/anteriores")).hasSize(1);
        api.post(FILA + "/" + segunda + "/validar", admin, Map.of("cargaKg", "100"), 200);
        assertThat(jdbc.queryForObject("select carga_kg = 102.5 and carga_validada_kg = 100 from campeonato_tentativa where id = ?",
                Boolean.class, segunda)).isTrue();
        assertThat(contar("select count(*) from auditoria where acao = 'CAMPEONATO_TENTATIVA_CORRIGIDA' and entidade_id = ?", segunda))
                .isEqualTo(1);
        validar(enviar(BIA, id, "100", 1));
        validar(enviar(CAIO, id, "90", 1));
        UUID pendente = enviar(CAIO, id, "95", 1);

        assertThat(api.post(EQUIPE + "/" + id + "/encerrar", admin, Map.of(), 409).get("codigo").asString())
                .isEqualTo("CAMPEONATO_EM_ANDAMENTO");
        jdbc.update("update comunidade_desafio set fim = ? where id = ?::uuid", hoje.minusDays(2), id);
        assertThat(equipe(id).get("situacao").asString()).isEqualTo("EM_VALIDACAO");
        apuracao.apurar(Instant.now().plus(10, ChronoUnit.DAYS));
        assertThat(equipe(id).get("situacao").asString()).as("o de marca não fecha sozinho").isEqualTo("EM_VALIDACAO");
        JsonNode falta = api.post(EQUIPE + "/" + id + "/encerrar", admin, Map.of(), 409);
        assertThat(falta.get("codigo").asString()).isEqualTo("TENTATIVAS_PENDENTES");
        assertThat(falta.toString()).contains("Falta validar 1 tentativa antes de encerrar.");
        // Com a trava "só os próprios alunos", o aviso sai sem número.
        JsonNode travado = membro(Set.of("TREINO_LER", "COMUNIDADE_MODERAR"), true, ApiDeTeste.emailUnico("travado"));
        assertThat(api.post(EQUIPE + "/" + id + "/encerrar", travado, Map.of(), 409).toString())
                .contains("Ainda há tentativas a validar antes de encerrar.");
        api.put(tentativa(id, UUID.randomUUID()), logins.get(BIA), envio("120", 1), 409);
        // Enviada a tempo, validada depois do fim: conta.
        validar(pendente);

        api.post(EQUIPE + "/" + id + "/encerrar", admin, Map.of(), 200);
        JsonNode fechado = api.post(EQUIPE + "/" + id + "/encerrar", admin, Map.of(), 200);
        assertThat(fechado.get("situacao").asString()).isEqualTo("ENCERRADO");
        assertThat(placar(fechado)).containsExactly("1 Ana Alfa Fictício 100 FEMININO 1", "1 Bia Beta Fictício 100 FEMININO 1",
                "3 Caio Gama Fictício 95 MASCULINO 1");
        assertThat(contar("select count(*) from campeonato_medalha where desafio_id = ?::uuid", id)).isEqualTo(3);
        assertThat(contar("select count(*) from comunidade_mural_post where texto like 'O campeonato %' and consultoria_id = ?",
                consultoria)).isEqualTo(1);
        assertThat(contar("select count(*) from notificacao where tipo = 'DESAFIO_RESULTADO' and chave = ?", id)).isEqualTo(3);

        UUID usuarioDaAna = jdbc.queryForObject("select usuario_id from aluno where id = ?", UUID.class, alunos.get(ANA));
        JsonNode medalha = api.get("/aluno/comunidade/perfis/" + usuarioDaAna, logins.get(BIA), 200).at("/medalhas/0");
        assertThat(medalha.get("titulo").asString()).isEqualTo("Supino de dezembro");
        assertThat(medalha.get("posicao").asInt()).isEqualTo(1);
        assertThat(medalha.get("categoria").asString()).isEqualTo("FEMININO");
        JsonNode exportado = api.get("/alunos/" + alunos.get(ANA) + "/exportacao", admin, 200).get("comunidade");
        assertThat(exportado.get("tentativasDeCampeonato")).hasSize(2);
        assertThat(exportado.get("medalhas")).hasSize(1);
    }

    @Test
    void envioQueNaoChegouAteOFimDoDiaNaoEntra() throws Exception {
        String id = publicado(corpo());
        inscrever(ANA, id);
        UUID noMeio = subir(ANA, id, "100", 1);
        String chave = chaveDoVideo(noMeio);
        jdbc.update("update comunidade_desafio set fim = ? where id = ?::uuid", hoje.minusDays(1), id);

        assertThat(confirmar(ANA, id, noMeio, 409).get("codigo").asString()).isEqualTo("CAMPEONATO_ENVIOS_FECHADOS");
        assertThat(contar("select count(*) from campeonato_tentativa where id = ?", noMeio)).isZero();
        esvaziarFila();
        assertThat(MinioDeTeste.existe(chave)).isFalse();
    }

    @Test
    void doisEnviosAoMesmoTempoNaoPassamDoLimiteEDoisTreinadoresNaoTrocamADecisao() throws Exception {
        Map<String, Object> corpo = corpo();
        corpo.put("tentativasMaximas", 1);
        String id = publicado(corpo);
        inscrever(ANA, id);
        UUID um = UUID.randomUUID();
        UUID outro = UUID.randomUUID();
        JsonNode login = logins.get(ANA);
        assertThat(juntos(() -> status(MockMvcRequestBuilders.put(tentativa(id, um)), login, envio("100", 1)),
                () -> status(MockMvcRequestBuilders.put(tentativa(id, outro)), login, envio("101", 1))))
                .containsExactly(200, 200);
        assertThat(contar("select count(*) from campeonato_tentativa where desafio_id = ?::uuid", id))
                .as("só o último envio começado fica").isEqualTo(1);
        UUID ficou = jdbc.queryForObject("select id from campeonato_tentativa where desafio_id = ?::uuid", UUID.class, id);
        UUID saiu = ficou.equals(um) ? outro : um;
        aoBucket(api.put(tentativa(id, ficou), login, envio("100", 1), 200));
        assertThat(juntos(() -> status(MockMvcRequestBuilders.post(tentativa(id, ficou) + "/confirmar"), login, null),
                () -> status(MockMvcRequestBuilders.post(tentativa(id, saiu) + "/confirmar"), login, null)))
                .containsExactly(200, 404);
        assertThat(api.put(tentativa(id, saiu), login, envio("100", 1), 409).get("codigo").asString())
                .isEqualTo("CAMPEONATO_SEM_TENTATIVAS");

        assertThat(juntos(() -> status(MockMvcRequestBuilders.post(FILA + "/" + ficou + "/validar"), admin, Map.of()),
                () -> status(MockMvcRequestBuilders.post(FILA + "/" + ficou + "/recusar"), admin, Map.of("motivo", "TEVE_AJUDA"))))
                .containsExactly(200, 409);
        assertThat(contar("select count(*) from auditoria where entidade_id = ?", ficou)).isEqualTo(1);
    }

    @Test
    void placarEscondidoVideoSoComAutorizacaoEPerfilReservado() throws Exception {
        Map<String, Object> corpo = corpo();
        corpo.put("placarEscondido", true);
        String escondido = publicado(corpo);
        String aberto = publicado(corpo());
        jdbc.update("update aluno set perfil_reservado = true where id = ?", alunos.get(ANA));
        for (String id : List.of(escondido, aberto)) {
            inscrever(ANA, id);
            inscrever(BIA, id);
        }
        UUID noEscondido = enviar(ANA, escondido, "100", 1);
        UUID noAberto = enviar(ANA, aberto, "100", 1);
        validar(noEscondido);
        validar(noAberto);

        assertThat(aluno(BIA, escondido).get("placar")).isEmpty();
        assertThat(placar(equipe(escondido))).containsExactly("1 Ana Alfa Fictício 100 FEMININO 1");
        // Reservada aparece como os colegas já a veem: o primeiro nome.
        assertThat(placar(aluno(BIA, aberto))).containsExactly("1 Ana 100 FEMININO 1");

        assertThat(api.get(tentativa(aberto, noAberto) + "/link", logins.get(ANA), 200).get("url").asString()).contains("/campeonato/");
        assertThat(api.get(FILA + "/" + noAberto + "/link", admin, 200).get("url").asString()).isNotBlank();
        api.get(tentativa(aberto, noAberto) + "/link", logins.get(BIA), 404);
        assertThat(aluno(BIA, aberto).at("/placar/0").has("videoTentativaId")).isFalse();

        for (String id : List.of(escondido, aberto)) {
            api.put(ALUNO + "/" + id + "/video-publico", logins.get(ANA), Map.of("mostrar", true), 204);
        }
        api.get(tentativa(escondido, noEscondido) + "/link", logins.get(BIA), 404);
        api.get(tentativa(aberto, noAberto) + "/link", logins.get(BIA), 200);
        assertThat(aluno(BIA, aberto).at("/placar/0/videoTentativaId").asString()).isEqualTo(noAberto.toString());
        // Quem está fora (período encerrado) fica com o vídeo fechado aos colegas; o nome segue no placar e a equipe vê.
        jdbc.update("update aluno set acesso_ate = ?, acesso_origem = 'LIBERACAO', acesso_definido_em = now() where id = ?",
                hoje.minusDays(1), alunos.get(ANA));
        api.get(tentativa(aberto, noAberto) + "/link", logins.get(BIA), 404);
        assertThat(placar(aluno(BIA, aberto))).containsExactly("1 Ana 100 FEMININO 1");
        assertThat(aluno(BIA, aberto).at("/placar/0").has("videoTentativaId")).isFalse();
        assertThat(api.get(FILA + "/" + noAberto + "/link", admin, 200).get("url").asString()).isNotBlank();
        jdbc.update("update aluno set acesso_ate = null, acesso_origem = null, acesso_definido_em = null where id = ?", alunos.get(ANA));
        api.get(tentativa(aberto, noAberto) + "/link", logins.get(BIA), 200);
        // Quem não está inscrito não abre.
        api.get(tentativa(aberto, noAberto) + "/link", logins.get(CAIO), 404);
        api.put(ALUNO + "/" + aberto + "/video-publico", logins.get(ANA), Map.of("mostrar", false), 204);
        api.get(tentativa(aberto, noAberto) + "/link", logins.get(BIA), 404);
    }

    @Test
    void outraConsultoriaOutroAlunoEMembroSemPermissaoFicamDeFora() throws Exception {
        String id = publicado(corpo());
        inscrever(ANA, id);
        inscrever(BIA, id);
        UUID daAna = enviar(ANA, id, "100", 1);
        UUID daBia = enviar(BIA, id, "90", 1);
        api.post("/alunos/" + alunos.get(ANA) + "/lesoes", admin, Map.of("regiao", "Ombro", "situacao", "ATIVA"), 200);

        // Colega: não envia por cima, não apaga e não abre.
        api.put(tentativa(id, daAna), logins.get(BIA), envio("100", 1), 404);
        confirmar(BIA, id, daAna, 404);
        api.delete(tentativa(id, daAna), logins.get(BIA), 204);
        assertThat(contar("select count(*) from campeonato_tentativa where id = ?", daAna)).isEqualTo(1);
        api.get(tentativa(id, daAna) + "/link", logins.get(BIA), 404);
        api.get(FILA, logins.get(BIA), 403);

        JsonNode outra = api.novoTreinador();
        assertThat(api.get(FILA, outra, 200).get("total").asInt()).isZero();
        api.get(FILA + "/" + daAna + "/link", outra, 404);
        api.post(FILA + "/" + daAna + "/validar", outra, Map.of(), 404);
        api.post(FILA + "/" + daAna + "/recusar", outra, Map.of("motivo", "TEVE_AJUDA"), 404);
        api.post(EQUIPE + "/" + id + "/encerrar", outra, Map.of(), 404);
        UUID deFora = api.criarAluno(outra, "Outro Fictício");
        JsonNode loginDeFora = api.convidarEEntrar(outra, deFora);
        jdbc.update("update aluno set data_nascimento = ? where id = ?", hoje.minusYears(30), deFora);
        api.put(ALUNO + "/" + id + "/participacao", loginDeFora, Map.of("aceitouRegras", true), 404);
        api.put(tentativa(id, UUID.randomUUID()), loginDeFora, envio("100", 1), 404);
        api.get(tentativa(id, daAna) + "/link", loginDeFora, 404);

        JsonNode leitor = membro(Set.of("TREINO_LER"), false, ApiDeTeste.emailUnico("leitor"));
        api.get(FILA, leitor, 403);
        api.post(FILA + "/" + daAna + "/validar", leitor, Map.of(), 403);

        // Travado: só os próprios alunos, e sem o aviso de lesão (não lê dado sensível).
        String email = ApiDeTeste.emailUnico("travado");
        JsonNode travado = membro(Set.of("TREINO_LER", "COMUNIDADE_MODERAR"), true, email);
        jdbc.update("update aluno set responsavel_id = (select id from usuario where email = ?) where id = ?", email, alunos.get(BIA));
        // A contagem do cartão é só dos próprios alunos, como a fila.
        assertThat(paraValidarNoCartao(travado, id)).isEqualTo(1);
        assertThat(paraValidarNoCartao(admin, id)).isEqualTo(2);
        JsonNode dele = api.get(FILA, travado, 200);
        assertThat(dele.get("total").asInt()).isEqualTo(1);
        assertThat(dele.at("/itens/0/id").asString()).isEqualTo(daBia.toString());
        assertThat(dele.at("/itens/0").has("lesaoAtiva")).isFalse();
        api.get(FILA + "/" + daAna + "/link", travado, 404);
        api.post(FILA + "/" + daAna + "/validar", travado, Map.of(), 404);
        api.post(FILA + "/" + daBia + "/validar", travado, Map.of(), 200);

        assertThat(api.get(FILA, admin, 200).at("/itens/0/lesaoAtiva").asBoolean()).isTrue();
    }

    @Test
    void sairAbandonarAnonimizarEExcluirOGrupoLevamOsVideos() throws Exception {
        String id = publicado(corpo());
        inscrever(ANA, id);
        inscrever(BIA, id);
        UUID validada = enviar(ANA, id, "100", 1);
        validar(validada);
        UUID aguardando = enviar(ANA, id, "101", 1);
        String doAguardando = chaveDoVideo(aguardando);
        api.delete(ALUNO + "/" + id + "/participacao", logins.get(ANA), 204);
        assertThat(contar("select count(*) from campeonato_tentativa where id = ?", aguardando)).isZero();
        assertThat(contar("select count(*) from campeonato_tentativa where id = ?", validada)).isEqualTo(1);
        inscrever(ANA, id);

        UUID abandonada = subir(BIA, id, "80", 1);
        String doAbandonado = chaveDoVideo(abandonada);
        apuracao.apurar(Instant.now().plus(2, ChronoUnit.HOURS));
        assertThat(contar("select count(*) from campeonato_tentativa where id = ?", abandonada)).isZero();

        String daValidada = chaveDoVideo(validada);
        api.patch("/alunos/" + alunos.get(ANA) + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + alunos.get(ANA) + "/anonimizar", admin, Map.of("nomeConfirmado", "Ana Alfa Fictício"), 200);
        assertThat(contar("select count(*) from campeonato_tentativa where aluno_id = ?", alunos.get(ANA))).isZero();

        String pod = api.post("/comunidade/pods", admin, Map.of("nome", "Turma " + UUID.randomUUID().toString().substring(0, 8)), 200)
                .get("id").asString();
        api.put("/alunos/" + alunos.get(BIA) + "/pod", admin, Map.of("podId", pod), 204);
        Map<String, Object> doGrupo = corpo();
        doGrupo.put("podId", pod);
        String grupo = publicado(doGrupo);
        inscrever(BIA, grupo);
        String daTurma = chaveDoVideo(enviar(BIA, grupo, "90", 1));
        api.delete("/comunidade/pods/" + pod, admin, 204);
        assertThat(contar("select count(*) from campeonato_tentativa where desafio_id = ?::uuid", grupo)).isZero();

        esvaziarFila();
        assertThat(List.of(doAguardando, doAbandonado, daValidada, daTurma)).noneMatch(MinioDeTeste::existe);
    }

    @Test
    void envioDeclaradoDeNovoNaoEAbandonado() throws Exception {
        String id = publicado(corpo());
        inscrever(ANA, id);
        UUID tentativa = UUID.randomUUID();
        api.put(tentativa(id, tentativa), logins.get(ANA), envio("100", 1), 200);
        urlEmitidaHa(tentativa, 120);
        aoBucket(api.put(tentativa(id, tentativa), logins.get(ANA), envio("100", 1), 200));
        apuracao.apurar(Instant.now());
        assertThat(confirmar(ANA, id, tentativa, 200).get("situacao").asString()).isEqualTo("AGUARDANDO");
    }

    @Test
    void videoSoSaiDoBucketDepoisDeAUrlDeEnvioVencer() throws Exception {
        String id = publicado(corpo());
        inscrever(ANA, id);
        // Apagada antes de o PUT terminar: o arquivo chega depois e a fila ainda o encontra.
        UUID emCurso = UUID.randomUUID();
        JsonNode iniciado = api.put(tentativa(id, emCurso), logins.get(ANA), envio("100", 1), 200);
        UUID video = videoDe(emCurso);
        String chave = chaveDoVideo(emCurso);
        api.delete(tentativa(id, emCurso), logins.get(ANA), 204);
        assertThat(espera(video)).isGreaterThan(15 * 60);
        manutencao.esvaziarFila();
        aoBucket(iniciado);
        assertThat(MinioDeTeste.existe(chave)).isTrue();
        esvaziarFila();
        assertThat(MinioDeTeste.existe(chave)).isFalse();

        // Recusa nos primeiros minutos espera também; com a URL vencida, sai na hora.
        UUID recente = enviar(ANA, id, "100", 1);
        UUID doRecente = videoDe(recente);
        api.post(FILA + "/" + recente + "/recusar", admin, Map.of("motivo", "VIDEO_CORTADO"), 200);
        assertThat(espera(doRecente)).isGreaterThan(15 * 60);
        UUID antiga = enviar(ANA, id, "100", 1);
        UUID doAntigo = videoDe(antiga);
        urlEmitidaHa(antiga, 30);
        api.delete(tentativa(id, antiga), logins.get(ANA), 204);
        assertThat(espera(doAntigo)).isLessThanOrEqualTo(0);
    }

    @Test
    void mostrarVideoEResultadoCongeladoNaoSeSobrescrevem() throws Exception {
        String id = publicado(corpo());
        inscrever(ANA, id);
        UUID desafio = UUID.fromString(id);
        TransactionTemplate tx = new TransactionTemplate(transacoes);
        String onde = " where desafio_id = '" + desafio + "'";
        jdbc.update("update comunidade_desafio_participante set mostrar_video = true" + onde);
        // Cada bloco lê a linha, outra pessoa grava (aqui o UPDATE direto) e só então ele grava o que é dele.
        TenantContext.executarComo(consultoria, () -> tx.execute(s -> {
            var p = participantes.findByDesafioIdAndAlunoId(desafio, alunos.get(ANA)).orElseThrow();
            jdbc.update("update comunidade_desafio_participante set mostrar_video = false" + onde);
            p.congelarMarca(1, null, null, new RegrasDoCampeonato.Marca(UUID.randomUUID(), BigDecimal.TEN, 1));
            return null;
        }));
        assertThat(contar("select count(*) from comunidade_desafio_participante" + onde + " and not mostrar_video and posicao = 1"))
                .isEqualTo(1);
        TenantContext.executarComo(consultoria, () -> tx.execute(s -> {
            var p = participantes.findByDesafioIdAndAlunoId(desafio, alunos.get(ANA)).orElseThrow();
            jdbc.update("update comunidade_desafio_participante set posicao = 2" + onde);
            p.mostrarVideo(true);
            return null;
        }));
        assertThat(contar("select count(*) from comunidade_desafio_participante" + onde + " and mostrar_video and posicao = 2"))
                .isEqualTo(1);
    }

    @Test
    void desafioAntigoViraConstanciaComOMesmoPlacar() throws Exception {
        UUID id = UUID.randomUUID();
        // Só as colunas de antes da V245, como a linha que já estava no banco.
        jdbc.update("insert into comunidade_desafio(id, consultoria_id, titulo, premio, empate, inicio, fim, publicado_em, criado_em) "
                + "values (?, ?, 'Desafio antigo', 'Uma camiseta', 'Sorteio', ?, ?, now(), now())", id, consultoria, hoje.minusDays(3),
                hoje.plusDays(3));
        api.put(ALUNO + "/" + id + "/participacao", logins.get(DAVI), Map.of(), 204);
        JsonNode antigo = equipe(id.toString());
        assertThat(antigo.get("tipo").asString()).isEqualTo("CONSTANCIA");
        assertThat(antigo.at("/placar/0/treinos").asInt()).isZero();
        assertThat(antigo.at("/placar/0").has("cargaKg")).isFalse();
        api.put(tentativa(id.toString(), UUID.randomUUID()), logins.get(DAVI), envio("10", 1), 409);
    }
}
