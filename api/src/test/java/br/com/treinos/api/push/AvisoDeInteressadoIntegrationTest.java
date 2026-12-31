package br.com.treinos.api.push;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.inscricoes.ContatoDaReserva;
import br.com.treinos.api.inscricoes.InscricaoService;
import br.com.treinos.api.pagamentos.InscricaoDoPagamento;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Formatos;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Aviso na hora de interessado (V411): quem recebe (responsável, ou quem tem {@code INSCRICAO_LER}), cadastro manual, reenvio,
 * várias seguidas num push só, preferências, pagamento antes do aceite, o resumo diário dos retornos, "Quero conversar", reserva,
 * troca de responsável e isolamento. Expo de mentira; só dados fictícios.
 */
@AutoConfigureMockMvc
class AvisoDeInteressadoIntegrationTest extends AbstractIntegrationTest {

    private static final ExpoFalso EXPO = new ExpoFalso();
    private static final String NOME = "Aderbal Sentinela Int7";
    private static final String TELEFONE = "11987651234";

    @DynamicPropertySource
    static void expoDeMentira(DynamicPropertyRegistry registry) {
        registry.add("treinos.push.expo-url", EXPO::url);
        registry.add("treinos.push.timeout-segundos", () -> "1");
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private PushDoExpo job;
    @Autowired private ResumoDeRetornos resumo;
    @Autowired private InscricaoDoPagamento pagamento;
    @Autowired private PlatformTransactionManager transacoes;
    @Autowired private InscricaoService inscricoes;
    @Autowired private ContatoDaReserva contato;

    private ApiDeTeste api;
    private JsonNode admin;
    private UUID consultoria;
    private String tokenDoAdmin;
    private String codigo;

    @BeforeEach
    void preparar() throws Exception {
        EXPO.zerar();
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        consultoria = jdbc.queryForObject("select consultoria_id from usuario where id = ?", UUID.class, idDe(admin));
        tokenDoAdmin = registrar(admin);
        codigo = abrirLink(null);
    }

    @AfterEach
    void limpar() {
        jdbc.update("update push_envio set situacao = 'CANCELADO', motivo = 'TESTE' where situacao = 'PENDENTE' and consultoria_id = ?",
                consultoria);
    }

    @Test
    void semResponsavelAvisaQuemVeInteressadosSemNomeNemTelefoneEOToqueLevaAInscricao() throws Exception {
        JsonNode atende = membro(Set.of("INSCRICAO_LER"));
        JsonNode naoVe = membro(Set.of("ALUNO_LER"));
        JsonNode deFora = api.novoTreinador();
        String tokenDeQuemAtende = registrar(atende);
        String tokenDeQuemNaoVe = registrar(naoVe);
        String tokenDeFora = registrar(deFora);

        inscrever(NOME, TELEFONE);
        UUID inscricao = ultimaInscricao();

        assertThat(avisos(admin, "INSCRICAO_NOVA")).isEqualTo(1);
        assertThat(avisos(atende, "INSCRICAO_NOVA")).isEqualTo(1);
        assertThat(avisos(naoVe, "INSCRICAO_NOVA")).isZero();
        assertThat(avisos(deFora, "INSCRICAO_NOVA")).isZero();
        assertThat(api.get("/notificacoes", admin, 200).path("itens").get(0).path("destino").asString())
                .isEqualTo("/treinador/interessados/" + inscricao);

        job.rodar();
        JsonNode m = mensagensPara(tokenDeQuemAtende).get(0);
        assertThat(m.path("title").asString()).isEqualTo("Novo interessado");
        assertThat(m.path("body").asString()).isEqualTo("Alguém acabou de se inscrever.");
        assertThat(m.path("data").path("tipo").asString()).isEqualTo("interessado");
        assertThat(m.path("data").path("inscricao").asString()).isEqualTo(inscricao.toString());
        assertThat(m.toString()).doesNotContain("Aderbal", TELEFONE);
        assertThat(mensagensPara(tokenDoAdmin)).hasSize(1);
        assertThat(mensagensPara(tokenDeQuemNaoVe)).isEmpty();
        assertThat(mensagensPara(tokenDeFora)).isEmpty();
    }

    @Test
    void comResponsavelSoEleEQuemNaoVeInteressadosDevolveAEquipe() throws Exception {
        JsonNode responsavel = membro(Set.of("INSCRICAO_LER"));
        codigo = abrirLink(idDe(responsavel));
        inscrever(NOME, TELEFONE);
        assertThat(avisos(responsavel, "INSCRICAO_NOVA")).isEqualTo(1);
        assertThat(avisos(admin, "INSCRICAO_NOVA")).isZero();

        JsonNode cego = membro(Set.of("ALUNO_LER"));
        codigo = abrirLink(idDe(cego));
        inscrever("Outra Pessoa", "11987650001");
        assertThat(avisos(cego, "INSCRICAO_NOVA")).isZero();
        assertThat(avisos(admin, "INSCRICAO_NOVA")).isEqualTo(1);
    }

    @Test
    void reenvioDoFormularioNaoRepeteOAviso() throws Exception {
        inscrever(NOME, TELEFONE);
        inscrever(NOME, TELEFONE);

        assertThat(jdbc.queryForObject("select count(*) from inscricao where consultoria_id = ?", Integer.class, consultoria))
                .isEqualTo(2); // a criação não mudou
        assertThat(avisos(admin, "INSCRICAO_NOVA")).isEqualTo(1);
        assertThat(envios(admin)).isEqualTo(1);
    }

    @Test
    void cadastroAMaoAntesNaoCalaOAvisoDeQuemDepoisSeInscrevePeloLink() throws Exception {
        api.post("/inscricoes", admin, manual(null), 201);
        inscrever("Pessoa Manual", "11987652000");

        assertThat(avisos(admin, "INSCRICAO_NOVA")).isEqualTo(1);
    }

    @Test
    void variasSeguidasSaemNumPushSoComAQuantidadeEAProximaEsperaAJanela() throws Exception {
        for (int i = 1; i <= 3; i++) {
            inscrever("Pessoa " + i, "1198765100" + i);
        }
        job.rodar();

        List<JsonNode> primeiras = mensagensPara(tokenDoAdmin);
        assertThat(primeiras).hasSize(1);
        assertThat(primeiras.get(0).path("body").asString()).isEqualTo("3 pessoas se inscreveram.");
        assertThat(primeiras.get(0).path("data").has("inscricao")).isFalse();
        assertThat(avisos(admin, "INSCRICAO_NOVA")).isEqualTo(3);

        inscrever("Pessoa 4", "11987651004");
        job.rodar();
        assertThat(mensagensPara(tokenDoAdmin)).hasSize(1);
        assertThat(jdbc.queryForObject("select count(*) from push_envio where usuario_id = ? and situacao = 'PENDENTE' "
                + "and proxima_tentativa > now() + interval '4 minutes'", Integer.class, idDe(admin))).isEqualTo(1);
    }

    @Test
    void cadastroManualSoAvisaOutraPessoaAtribuidaEUmaVez() throws Exception {
        JsonNode outro = membro(Set.of("INSCRICAO_LER"));
        api.post("/inscricoes", admin, manual(null), 201);
        assertThat(avisos(admin, "INSCRICAO_NOVA")).isZero();
        assertThat(avisos(outro, "INSCRICAO_NOVA")).isZero();

        Map<String, Object> atribuido = manual(idDe(outro));
        api.post("/inscricoes", admin, atribuido, 201);
        api.post("/inscricoes", admin, atribuido, 200);
        assertThat(avisos(outro, "INSCRICAO_NOVA")).isEqualTo(1);
        assertThat(avisos(admin, "INSCRICAO_NOVA")).isZero();

        api.post("/inscricoes", admin, manual(idDe(membro(Set.of("ALUNO_LER")))), 201);
        assertThat(avisos(admin, "INSCRICAO_NOVA")).isZero();
    }

    @Test
    void cadaTipoSeDesligaNaPreferenciaEPerderAPermissaoEsconde() throws Exception {
        JsonNode atende = membro(Set.of("INSCRICAO_LER"));
        String token = registrar(atende);
        JsonNode padrao = api.get("/eu/preferencias-de-push", atende, 200);
        assertThat(padrao.path("inscricao").asBoolean()).isTrue();
        assertThat(padrao.path("inscricaoPaga").asBoolean()).isTrue();

        // Enfileirado e desligado antes do envio: o job cancela e guarda o token.
        inscrever(NOME, TELEFONE);
        api.put("/eu/preferencias-de-push", atende, Map.of("atencao", true, "inscricao", false), 200);
        job.rodar();
        assertThat(mensagensPara(token)).isEmpty();
        assertThat(ultimoMotivo(atende)).isEqualTo("NAO_ELEGIVEL");
        assertThat(jdbc.queryForObject("select count(*) from push_token where usuario_id = ?", Integer.class, idDe(atende)))
                .isEqualTo(1);

        // Desligado: fica o sino, sem push. O PUT só com "atencao" (app antigo) não mexe nos outros.
        JsonNode mantido = api.put("/eu/preferencias-de-push", atende, Map.of("atencao", false), 200);
        assertThat(mantido.path("inscricao").asBoolean()).isFalse();
        assertThat(mantido.path("inscricaoPaga").asBoolean()).isTrue();
        inscrever("Outra Pessoa", "11987650002");
        assertThat(avisos(atende, "INSCRICAO_NOVA")).isEqualTo(2);
        assertThat(envios(atende)).isEqualTo(1);

        // Sem INSCRICAO_LER o item some do sino e da contagem (a linha fica no banco).
        assertThat(api.get("/notificacoes", atende, 200).path("itens")).hasSize(2);
        // Direto no banco: a permissão é lida a cada requisição, e a sessão do membro continua de pé.
        jdbc.update("delete from perfil_permissao where codigo = 'INSCRICAO_LER' and perfil_id = (select perfil_id from usuario where id = ?)",
                idDe(atende));
        assertThat(api.get("/notificacoes", atende, 200).path("itens")).isEmpty();
        assertThat(api.get("/notificacoes/contagem", atende, 200).path("naoLidas").asLong()).isZero();
    }

    @Test
    void pagamentoAntesDoAceiteAvisaQueFaltaAprovarEEncerradaNaoAvisa() throws Exception {
        inscrever(NOME, TELEFONE);
        UUID inscricao = ultimaInscricao();
        job.rodar();
        EXPO.zerar();

        pagar(inscricao);
        assertThat(avisos(admin, "INSCRICAO_PAGA")).isEqualTo(1);
        job.rodar();
        JsonNode m = mensagensPara(tokenDoAdmin).get(0);
        assertThat(m.path("title").asString()).isEqualTo("Pagamento recebido, falta aprovar");
        assertThat(m.path("data").path("inscricao").asString()).isEqualTo(inscricao.toString());
        assertThat(m.toString()).doesNotContain("Aderbal", TELEFONE);

        inscrever("Outra Pessoa", "11987650003");
        UUID encerrada = ultimaInscricao();
        jdbc.update("update inscricao set situacao = 'RECUSADA', motivo_encerramento = 'OUTRO', encerrada_em = now() where id = ?",
                encerrada);
        pagar(encerrada);
        assertThat(avisos(admin, "INSCRICAO_PAGA")).isEqualTo(1);
    }

    @Test
    void resumoDosRetornosSaiUmaVezPorDiaMesmoComDuasInstancias() throws Exception {
        JsonNode outro = membro(Set.of("INSCRICAO_LER"));
        JsonNode deFora = api.novoTreinador();
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        inscrever(NOME, TELEFONE);
        UUID inscricao = ultimaInscricao();
        marcarRetorno(inscricao, hoje, admin);
        marcarRetorno(inscricao, hoje.minusDays(3), admin);
        marcarRetorno(inscricao, hoje.plusDays(1), admin); // futuro: não conta
        inscrever("Outra Pessoa", "11987650004");
        UUID encerrada = ultimaInscricao();
        marcarRetorno(encerrada, hoje, outro);
        jdbc.update("update inscricao set situacao = 'RECUSADA', motivo_encerramento = 'OUTRO', encerrada_em = now() where id = ?",
                encerrada);
        job.rodar();
        EXPO.zerar();

        var instancias = Executors.newFixedThreadPool(2);
        var juntas = new CyclicBarrier(2);
        Callable<Integer> rodada = () -> {
            juntas.await();
            return resumo.rodar(hoje);
        };
        for (var f : instancias.invokeAll(List.of(rodada, rodada))) f.get();
        instancias.shutdown();
        resumo.rodar(hoje);

        assertThat(avisos(admin, "RETORNOS_DO_DIA")).isEqualTo(1);
        assertThat(avisos(outro, "RETORNOS_DO_DIA")).isZero();
        assertThat(avisos(deFora, "RETORNOS_DO_DIA")).isZero();
        job.rodar();
        resumo.rodar(hoje); // depois de enviado também não repete
        job.rodar();
        List<JsonNode> mensagens = mensagensPara(tokenDoAdmin);
        assertThat(mensagens).hasSize(1);
        assertThat(mensagens.get(0).path("title").asString()).isEqualTo("Retornos de hoje");
        assertThat(mensagens.get(0).path("body").asString()).isEqualTo("Você tem 2 retornos hoje");
        assertThat(mensagens.get(0).path("data").path("tipo").asString()).isEqualTo("retornos");
        assertThat(mensagens.get(0).toString()).doesNotContain("Aderbal", TELEFONE);
    }

    @Test
    void resumoEntregaORetornoAntigoSemResponsavelAoDonoQueTemATrava() throws Exception {
        JsonNode daInscricao = membroTravado();
        JsonNode queMarcou = membroTravado();
        JsonNode livre = membro(Set.of("INSCRICAO_LER", "INSCRICAO_ALTERAR"));
        String tokenDaInscricao = registrar(daInscricao);
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        marcarAntigo("Do travado", "11987650011", admin, idDe(daInscricao), hoje);
        marcarAntigo("De quem marcou", "11987650012", queMarcou, null, hoje);
        marcarAntigo("Marcado pelo livre", "11987650013", livre, null, hoje);
        marcarAntigo("Do livre", "11987650014", admin, idDe(livre), hoje);
        job.rodar();
        EXPO.zerar();

        resumo.rodar(hoje);
        job.rodar();

        assertThat(avisos(daInscricao, "RETORNOS_DO_DIA")).isEqualTo(1);
        assertThat(avisos(queMarcou, "RETORNOS_DO_DIA")).isEqualTo(1);
        assertThat(avisos(livre, "RETORNOS_DO_DIA")).isZero();
        assertThat(avisos(admin, "RETORNOS_DO_DIA")).isZero();
        assertThat(mensagensPara(tokenDaInscricao)).extracting(m -> m.path("body").asString())
                .containsExactly("Você tem 1 retorno hoje");
    }

    @Test
    void retornoConcluidoAntesDoEnvioCancelaEPreferenciaDesligadaDeixaSoOSino() throws Exception {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        inscrever(NOME, TELEFONE);
        UUID inscricao = ultimaInscricao();
        job.rodar();
        EXPO.zerar();
        marcarRetorno(inscricao, hoje, admin);
        resumo.rodar(hoje);
        jdbc.update("update inscricao_retorno set concluido_em = now() where inscricao_id = ?", inscricao);
        job.rodar();
        assertThat(mensagensPara(tokenDoAdmin)).isEmpty();
        assertThat(ultimoMotivo(admin)).isEqualTo("NAO_ELEGIVEL");

        JsonNode outro = membro(Set.of("INSCRICAO_LER"));
        registrar(outro);
        api.put("/eu/preferencias-de-push", outro, Map.of("atencao", true, "retornos", false), 200);
        marcarRetorno(inscricao, hoje, outro);
        resumo.rodar(hoje);
        assertThat(avisos(outro, "RETORNOS_DO_DIA")).isEqualTo(1);
        assertThat(envios(outro)).isZero();
    }

    @Test
    void queroConversarEReservaAvisamOResponsavelSoQuandoNasceOInteressado() throws Exception {
        JsonNode atende = membro(Set.of("INSCRICAO_LER"));
        String token = registrar(atende);

        conversar(NOME, TELEFONE, idDe(atende));
        job.rodar();
        // A mesma pessoa de novo, pelo perfil e depois reservando com o mesmo WhatsApp: já está no CRM.
        conversar(NOME, TELEFONE, idDe(atende));
        reservar(NOME, TELEFONE, "aderbal@exemplo.test", idDe(atende));
        job.rodar();

        assertThat(avisos(atende, "INSCRICAO_NOVA")).isEqualTo(1);
        assertThat(avisos(admin, "INSCRICAO_NOVA")).isZero();
        assertThat(envios(atende)).isEqualTo(1);
        assertThat(mensagensPara(token)).hasSize(1);
        assertThat(mensagensPara(token).get(0).toString()).doesNotContain("Aderbal", TELEFONE, "98765-1234", "exemplo.test", "Reservou");

        reservar("Outra Pessoa", "11987650007", "outra@exemplo.test", idDe(atende));
        reservar("Outra Pessoa", "11987650007", "outra@exemplo.test", idDe(atende));
        assertThat(avisos(atende, "INSCRICAO_NOVA")).isEqualTo(2);
        assertThat(envios(atende)).isEqualTo(2);
    }

    @Test
    void trocaDeResponsavelDeInteressadosAvisaSoQuemRecebeUmaVezPorTroca() throws Exception {
        List<UUID> ids = new ArrayList<>();
        for (int i = 1; i <= 3; i++) {
            inscrever("Pessoa " + i, "1198765300" + i);
            ids.add(ultimaInscricao());
        }
        JsonNode outro = membro(Set.of("INSCRICAO_LER"));
        String token = registrar(outro);
        JsonNode cego = membro(Set.of("ALUNO_LER"));

        responsavelEmLote(ids, idDe(outro));
        responsavelEmLote(ids, idDe(outro)); // ninguém mudou
        assertThat(avisos(outro, "INSCRICAO_RECEBIDA")).isEqualTo(1);
        assertThat(envios(outro, "INSCRICAO_RECEBIDA")).isEqualTo(1);
        assertThat(destino(outro)).isEqualTo("/treinador/interessados?meus=true");
        job.rodar();
        JsonNode m = mensagensPara(token).get(0);
        assertThat(mensagensPara(token)).hasSize(1);
        assertThat(m.path("body").asString()).isEqualTo("Abra o app para ver os interessados.");
        assertThat(m.path("data").path("tipo").asString()).isEqualTo("interessado");
        assertThat(m.toString()).doesNotContain("Pessoa", "1198765300");

        responsavelEmLote(ids, idDe(admin)); // para si
        responsavelEmLote(ids, null);
        responsavelEmLote(ids, idDe(cego));
        assertThat(avisos(admin, "INSCRICAO_RECEBIDA")).isZero();
        assertThat(avisos(cego, "INSCRICAO_RECEBIDA")).isZero();

        // Uma só, pela ficha da inscrição: o item do sino abre ela. Com o aviso desligado, fica o sino.
        api.put("/eu/preferencias-de-push", outro, Map.of("atencao", true, "inscricao", false), 200);
        JsonNode atual = api.get("/inscricoes/" + ids.get(0), admin, 200);
        api.put("/inscricoes/" + ids.get(0), admin, Map.of("situacao", "NOVA", "pagamento", atual.path("pagamento").asString(),
                "responsavelId", idDe(outro), "versao", atual.path("versao").asLong()), 200);
        assertThat(avisos(outro, "INSCRICAO_RECEBIDA")).isEqualTo(2);
        assertThat(envios(outro, "INSCRICAO_RECEBIDA")).isEqualTo(1);
        assertThat(destino(outro)).isEqualTo("/treinador/interessados/" + ids.get(0));
    }

    @Test
    void trocaDeResponsavelDeAlunosAvisaSoQuemRecebeUmaVezPorTroca() throws Exception {
        JsonNode outro = membro(Set.of("ALUNO_LER"));
        String token = registrar(outro);
        UUID um = api.criarAluno(admin, "Aluno Fictício Um");
        UUID dois = api.criarAluno(admin, "Aluno Fictício Dois");
        Map<String, Object> lote = Map.of("alunoIds", List.of(um, dois), "responsavelId", idDe(outro));

        api.post("/alunos/lote/responsavel", admin, lote, 200);
        api.post("/alunos/lote/responsavel", admin, lote, 200); // ninguém mudou
        assertThat(avisos(outro, "ALUNO_RECEBIDO")).isEqualTo(1);
        assertThat(envios(outro, "ALUNO_RECEBIDO")).isEqualTo(1);
        assertThat(destino(outro)).isEqualTo("/treinador/alunos?meus=true");
        job.rodar();
        List<JsonNode> mensagens = mensagensPara(token);
        assertThat(mensagens).hasSize(1);
        assertThat(mensagens.get(0).path("body").asString()).isEqualTo("Abra o app para ver os alunos.");
        assertThat(mensagens.get(0).path("data").path("tipo").asString()).isEqualTo("responsavel");
        assertThat(mensagens.get(0).toString()).doesNotContain("Fictício");

        api.post("/alunos/lote/responsavel", admin, Map.of("alunoIds", List.of(um, dois), "responsavelId", idDe(admin)), 200);
        assertThat(avisos(admin, "ALUNO_RECEBIDO")).isZero();

        long versao = api.get("/alunos/" + um, admin, 200).path("versao").asLong();
        api.put("/alunos/" + um, admin, Map.of("nome", "Aluno Fictício Um", "responsavelId", idDe(outro), "versao", versao), 200);
        assertThat(avisos(outro, "ALUNO_RECEBIDO")).isEqualTo(2);
        assertThat(destino(outro)).isEqualTo("/treinador/alunos/" + um);
    }

    // ---- apoio ----

    private void conversar(String nome, String whatsapp, UUID profissional) {
        foraDeRequisicao(() -> inscricoes.registrarInteresse(nome, whatsapp, "Autorizo o contato.", profissional, "Profissional"));
    }

    private void reservar(String nome, String whatsapp, String email, UUID membro) {
        // Como o controller da reserva: o WhatsApp chega já no formato gravado.
        foraDeRequisicao(() -> contato.registrar(nome, Formatos.telefone(whatsapp), email, membro, "Reservou um horário.",
                "Ciência fictícia."));
    }

    private void responsavelEmLote(List<UUID> ids, UUID responsavel) throws Exception {
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("ids", ids);
        corpo.put("responsavelId", responsavel);
        api.put("/inscricoes/lote/responsavel", admin, corpo, 200);
    }

    private int envios(JsonNode quem, String tipo) {
        return jdbc.queryForObject("select count(*) from push_envio where usuario_id = ? and tipo = ?", Integer.class, idDe(quem), tipo);
    }

    private String destino(JsonNode quem) {
        return jdbc.queryForObject("select destino from notificacao where usuario_id = ? order by criada_em desc limit 1",
                String.class, idDe(quem));
    }

    private void marcarRetorno(UUID inscricao, LocalDate data, JsonNode responsavel) throws Exception {
        api.post("/inscricoes/" + inscricao + "/retornos", admin,
                Map.of("descricao", "Ligar de volta", "data", data.toString(), "responsavelId", idDe(responsavel)), 200);
    }

    /** Como a rotina de conciliação: fora de requisição (o MockMvc deixa uma, sem fim, na thread do teste). */
    private void pagar(UUID inscricao) {
        foraDeRequisicao(() -> pagamento.pagaOnline(inscricao, 10_000));
    }

    private void foraDeRequisicao(Runnable acao) {
        RequestAttributes anterior = RequestContextHolder.getRequestAttributes();
        RequestContextHolder.resetRequestAttributes();
        try {
            TenantContext.executarComo(consultoria, () -> new TransactionTemplate(transacoes).execute(s -> {
                acao.run();
                return null;
            }));
        } finally {
            RequestContextHolder.setRequestAttributes(anterior);
        }
    }

    private static UUID idDe(JsonNode quem) {
        return UUID.fromString(quem.path("usuario").path("id").asString());
    }

    private String abrirLink(UUID responsavel) throws Exception {
        JsonNode atual = api.get("/inscricoes/configuracao", admin, 200);
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("aberta", true);
        corpo.put("responsavelId", responsavel);
        corpo.put("texto", null);
        corpo.put("versao", atual.path("versao").isNull() ? null : atual.path("versao").asLong());
        return api.put("/inscricoes/configuracao", admin, corpo, 200).path("codigo").asString();
    }

    private void inscrever(String nome, String whatsapp) throws Exception {
        api.post("/publico/inscricoes/" + codigo, null, Map.of("nome", nome, "whatsapp", whatsapp), 202);
    }

    private UUID ultimaInscricao() {
        return jdbc.queryForObject("select id from inscricao where consultoria_id = ? order by criada_em desc limit 1", UUID.class,
                consultoria);
    }

    private static Map<String, Object> manual(UUID responsavel) {
        Map<String, Object> m = new HashMap<>();
        m.put("pedidoId", UUID.randomUUID().toString());
        m.put("nome", "Pessoa Manual");
        m.put("whatsapp", "11987652000");
        m.put("responsavelId", responsavel);
        return m;
    }

    private JsonNode membro(Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes), 200)
                .path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private JsonNode membroTravado() throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "soAlunosProprios", true,
                "permissoes", Set.of("INSCRICAO_LER", "INSCRICAO_ALTERAR")), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    /** Retorno sem responsável, como os antigos, numa inscrição nova (com ou sem responsável). */
    private void marcarAntigo(String nome, String whatsapp, JsonNode quemMarca, UUID responsavelDaInscricao, LocalDate data)
            throws Exception {
        inscrever(nome, whatsapp);
        UUID inscricao = ultimaInscricao();
        jdbc.update("update inscricao set responsavel_id = ? where id = ?", responsavelDaInscricao, inscricao);
        api.post("/inscricoes/" + inscricao + "/retornos", quemMarca,
                Map.of("descricao", "Ligar de volta", "data", data.toString()), 200);
        jdbc.update("update inscricao_retorno set responsavel_id = null where inscricao_id = ?", inscricao);
    }

    private String registrar(JsonNode quem) throws Exception {
        String token = "ExponentPushToken[" + UUID.randomUUID().toString().replace("-", "") + "]";
        api.put("/eu/push-token", quem, Map.of("token", token, "plataforma", "ANDROID"), 204);
        return token;
    }

    private int avisos(JsonNode quem, String tipo) {
        return jdbc.queryForObject("select count(*) from notificacao where usuario_id = ? and tipo = ?", Integer.class, idDe(quem), tipo);
    }

    private int envios(JsonNode quem) {
        return jdbc.queryForObject("select count(*) from push_envio where usuario_id = ?", Integer.class, idDe(quem));
    }

    private String ultimoMotivo(JsonNode quem) {
        return jdbc.queryForObject("select motivo from push_envio where usuario_id = ? order by criado_em desc limit 1", String.class,
                idDe(quem));
    }

    private List<JsonNode> mensagensPara(String token) throws Exception {
        List<JsonNode> minhas = new ArrayList<>();
        for (ExpoFalso.Chamada c : EXPO.chamadas()) {
            for (JsonNode m : json.readTree(c.corpo())) {
                if (token.equals(m.path("to").asString())) minhas.add(m);
            }
        }
        return minhas;
    }
}
