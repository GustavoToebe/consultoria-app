package br.com.treinos.api.whatsapp;

import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.MinioDeTeste;
import br.com.treinos.api.conversas.ConversasDaFila;
import br.com.treinos.api.conversas.MetaDeMidia;
import br.com.treinos.api.conversas.MidiaDaFila;
import br.com.treinos.api.conversas.MidiaDasConversas;
import br.com.treinos.api.fotos.ArmazenamentoDeFotos;
import br.com.treinos.api.fotos.FotosDeTeste;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import tools.jackson.databind.JsonNode;

import java.awt.Color;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Arquivo nas conversas (Mensagens, T-003), com a Meta de mentira e o bucket de teste: baixar o que chega e enviar pelo app sem
 * duplicar; outra consultoria, colega com a trava e quem não é o dono do número não veem; apagada e anonimizada saem do bucket;
 * tipo e tamanho errados são recusados; nome de arquivo e endereço fora do log.
 */
@ExtendWith(OutputCaptureExtension.class)
class ConversasMidiaIntegrationTest extends WhatsAppIntegrationTestBase {

    private static final String NOME = "exame-ficticio-que-nao-pode-vazar.pdf";
    private static final byte[] PDF = "%PDF-1.4 arquivo ficticio".getBytes(StandardCharsets.US_ASCII);

    @Autowired private ConversasDaFila fila;
    @Autowired private MidiaDaFila midias;
    @Autowired private ArmazenamentoDeFotos armazenamento;
    @Autowired @Qualifier("verificacaoDasConversas") private ApplicationRunner verificacao;

    private final HttpClient http = HttpClient.newHttpClient();
    private String numero;

    private void ligar() throws Exception {
        numero = idDaMeta();
        META.numeroNaConta(numero, "+55 45 90000-1234");
        api.put("/whatsapp/conversas/conexao", admin, Map.of("phoneNumberId", numero, "wabaId", idDaMeta(), "accessToken", token), 200);
    }

    private static String wamid() {
        return "wamid." + UUID.randomUUID().toString().replace("-", "");
    }

    private void receber(String de, String id, String tipo, Object conteudo) throws Exception {
        Map<String, Object> mensagem = new LinkedHashMap<>();
        mensagem.put("from", de);
        mensagem.put("id", id);
        mensagem.put("timestamp", String.valueOf(Instant.now().getEpochSecond()));
        mensagem.put("type", tipo);
        mensagem.put(tipo, conteudo);
        Map<String, Object> valor = Map.of("messaging_product", "whatsapp", "metadata", Map.of("phone_number_id", numero),
                "messages", List.of(mensagem));
        assertThat(avisar(json.writeValueAsString(Map.of("object", "whatsapp_business_account", "entry",
                List.of(Map.of("id", "1", "changes", List.of(Map.of("field", "messages", "value", valor)))))))).isEqualTo(200);
        fila.rodar();
    }

    /** Um PDF que chega, com a Meta de mentira pronta para entregá-lo. Devolve o id da mensagem na Meta. */
    private String receberPdf(String de) throws Exception {
        String media = idDaMeta();
        META.responder("/" + media + "?", 200, json.writeValueAsString(Map.of("url", META.url() + "/baixar/" + media,
                "file_size", PDF.length)));
        META.responder("/baixar/" + media, 200, new String(PDF, StandardCharsets.US_ASCII));
        String id = wamid();
        receber(de, id, "document", Map.of("id", media, "mime_type", "application/pdf", "filename", NOME));
        return id;
    }

    private static String telefoneQualquer() {
        return "554598" + ThreadLocalRandom.current().nextInt(1_000_000, 9_999_999);
    }

    private String conversa() throws Exception {
        return api.get("/whatsapp/conversas", admin, 200).path("conversas").get(0).path("id").asString();
    }

    private JsonNode mensagem(String conversa, String id) throws Exception {
        for (JsonNode m : api.get("/whatsapp/conversas/" + conversa + "/mensagens", admin, 200).path("mensagens")) {
            if (id == null || m.path("id").asString().equals(id)) {
                return m;
            }
        }
        throw new AssertionError("mensagem não está na conversa");
    }

    /** O banco é compartilhado e o job baixa poucos por rodada: roda até a fila chegar no arquivo deste teste. */
    private void baixar(UUID consultoria) {
        for (int volta = 0; volta < 50 && pendentes(consultoria) > 0; volta++) {
            midias.rodar();
        }
        assertThat(pendentes(consultoria)).isZero();
    }

    private int pendentes(UUID consultoria) {
        return jdbc.queryForObject("select count(*) from whatsapp_midia where consultoria_id = ? and situacao = 'BAIXAR'",
                Integer.class, consultoria);
    }

    private static String midiaDe(String conversa, String mensagem) {
        return "/whatsapp/conversas/" + conversa + "/mensagens/" + mensagem + "/midia";
    }

    private String chave(UUID consultoria) {
        return "consultorias/" + consultoria + "/mensagens/"
                + jdbc.queryForObject("select id::text from whatsapp_midia where consultoria_id = ?", String.class, consultoria);
    }

    private int linhas(UUID consultoria) {
        return jdbc.queryForObject("select count(*) from whatsapp_midia where consultoria_id = ?", Integer.class, consultoria);
    }

    private byte[] buscar(String url) throws Exception {
        return http.send(HttpRequest.newBuilder(URI.create(url)).build(), HttpResponse.BodyHandlers.ofByteArray()).body();
    }

    private void subir(String url, String mime, byte[] bytes) throws Exception {
        assertThat(http.send(HttpRequest.newBuilder(URI.create(url)).header("Content-Type", mime)
                .PUT(HttpRequest.BodyPublishers.ofByteArray(bytes)).build(), HttpResponse.BodyHandlers.discarding()).statusCode())
                .isEqualTo(200);
    }

    private static Map<String, Object> pedido(UUID idDoAparelho, String mime, long bytes) {
        return Map.of("idDoAparelho", idDoAparelho, "tipoMime", mime, "bytes", bytes, "nome", NOME);
    }

    private JsonNode colega(boolean soProprios) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes",
                Set.of("ALUNO_LER", "WHATSAPP_CONVERSAS_VER", "WHATSAPP_CONVERSAS_RESPONDER"), "soAlunosProprios", soProprios), 200)
                .path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    /** O envio do arquivo é o único pedido à Graph API fora do MetaCliente: a versão não pode ficar para trás. */
    @Test
    void mesmaVersaoDaApiNoEnvioDoArquivo() {
        assertThat(MetaDeMidia.VERSAO_DA_API).isEqualTo(MetaCliente.VERSAO_DA_API);
    }

    @Test
    void baixaUmaVezSoEQuemNaoVeAConversaNaoVeOArquivo(CapturedOutput saida) throws Exception {
        ligar();
        UUID consultoria = consultoriaDe(admin);
        String de = telefoneQualquer();
        String entrada = receberPdf(de);
        String conversa = conversa();
        String id = mensagem(conversa, null).path("id").asString();
        assertThat(mensagem(conversa, id).path("midia").path("pronta").asBoolean()).isFalse();
        api.get(midiaDe(conversa, id), admin, 404);

        baixar(consultoria);
        midias.rodar();
        // O webhook repetido não cria outro arquivo.
        receber(de, entrada, "document", Map.of("id", idDaMeta(), "mime_type", "application/pdf", "filename", NOME));

        JsonNode m = mensagem(conversa, id);
        assertThat(m.path("midia").path("pronta").asBoolean()).isTrue();
        assertThat(m.path("midia").path("nome").asString()).isEqualTo(NOME);
        assertThat(m.path("midia").path("bytes").asLong()).isEqualTo(PDF.length);
        assertThat(linhas(consultoria)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select nome_cifrado from whatsapp_midia where consultoria_id = ?", String.class, consultoria))
                .doesNotContain("exame");
        assertThat(META.chamadasDe(token).stream().filter(c -> c.caminho().startsWith("/baixar/"))).hasSize(1);

        String url = api.get(midiaDe(conversa, id), admin, 200).path("url").asString();
        assertThat(url).doesNotContain("exame");
        assertThat(buscar(url)).isEqualTo(PDF);

        api.get(midiaDe(conversa, id), novaConsultoria(), 404);
        api.get(midiaDe(conversa, id), colega(false), 404); // sem cadastro: só o dono do número
        assertThat(saida.getAll()).doesNotContain("exame-ficticio").doesNotContain("X-Amz-Signature").doesNotContain(token);
    }

    @Test
    void colegaComATravaNaoVeEApagadaOuAnonimizadaSaiDoBucket() throws Exception {
        ligar();
        UUID consultoria = consultoriaDe(admin);
        String nome = "Aluno Fictício Arquivo " + UUID.randomUUID();
        AlunoDeTeste aluno = alunoComTelefone(admin, nome);
        receberPdf(aluno.destino());
        baixar(consultoria);
        String conversa = conversa();
        String id = mensagem(conversa, null).path("id").asString();
        api.get(midiaDe(conversa, id), colega(false), 200);
        api.get(midiaDe(conversa, id), colega(true), 404);
        String chave = chave(consultoria);
        assertThat(MinioDeTeste.existe(chave)).isTrue();

        assertThat(api.get("/alunos/" + aluno.id() + "/exportacao", admin, 200).path("conversasDoWhatsApp").path("itens").get(0)
                .path("texto").asString()).contains(NOME, "application/pdf");
        api.patch("/alunos/" + aluno.id() + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + aluno.id() + "/anonimizar", admin, Map.of("nomeConfirmado", nome), 200);
        midias.rodar();

        assertThat(MinioDeTeste.existe(chave)).isFalse();
        assertThat(linhas(consultoria)).isZero();

        // Apagada para todos no WhatsApp.
        String de = telefoneQualquer();
        String entrada = receberPdf(de);
        baixar(consultoria);
        String outra = chave(consultoria);
        receber(de, wamid(), "revoke", Map.of("original_message_id", entrada));
        midias.rodar();

        assertThat(MinioDeTeste.existe(outra)).isFalse();
        assertThat(linhas(consultoria)).isZero();
    }

    @Test
    void apagarAConversaTiraOArquivoDoBucket() throws Exception {
        ligar();
        UUID consultoria = consultoriaDe(admin);
        receberPdf(telefoneQualquer());
        baixar(consultoria);
        String chave = chave(consultoria);
        assertThat(MinioDeTeste.existe(chave)).isTrue();

        api.delete("/whatsapp/conversas/" + conversa(), admin, 204);
        midias.rodar();

        assertThat(MinioDeTeste.existe(chave)).isFalse();
        assertThat(linhas(consultoria)).isZero();
    }

    @Test
    void enviaUmaVezSoSemMetadadosERecusaOQueNaoServe() throws Exception {
        ligar();
        UUID consultoria = consultoriaDe(admin);
        receber(telefoneQualquer(), wamid(), "text", Map.of("body", "Texto fictício"));
        String conversa = conversa();
        String midiasDaConversa = "/whatsapp/conversas/" + conversa + "/midias";

        api.post(midiasDaConversa, admin, pedido(UUID.randomUUID(), "application/zip", 10), 422);
        api.post(midiasDaConversa, admin, pedido(UUID.randomUUID(), "image/jpeg", 6L * 1024 * 1024), 422);
        api.post(midiasDaConversa, novaConsultoria(), pedido(UUID.randomUUID(), "image/jpeg", 10), 404);

        byte[] foto = FotosDeTeste.comMetadados(FotosDeTeste.jpeg(Color.RED));
        UUID aparelho = UUID.randomUUID();
        JsonNode inicio = api.post(midiasDaConversa, admin, pedido(aparelho, "image/jpeg", foto.length), 200);
        String id = inicio.path("mensagemId").asString();
        String concluir = midiasDaConversa + "/" + id + "/concluir";
        api.post(concluir, admin, Map.of(), 409); // o arquivo ainda não chegou
        JsonNode denovo = api.post(midiasDaConversa, admin, pedido(aparelho, "image/jpeg", foto.length), 200);
        assertThat(denovo.path("mensagemId").asString()).isEqualTo(id);
        subir(denovo.path("urlDeEnvio").asString(), "image/jpeg", foto);
        META.responder("/media", 200, "{\"id\":\"777888\"}");

        api.post(concluir, admin, Map.of(), 200);
        api.post(concluir, admin, Map.of(), 200);
        fila.rodar();
        fila.rodar();

        assertThat(mensagem(conversa, id).path("situacao").asString()).isEqualTo("ENVIADA");
        List<MetaFalsa.Chamada> envios = META.enviosDe(token).stream().filter(c -> c.caminho().endsWith("/messages")).toList();
        assertThat(envios).hasSize(1);
        assertThat(envios.getFirst().corpo()).contains("\"type\":\"image\"", "\"id\":\"777888\"").doesNotContain("exame");
        assertThat(new String(MinioDeTeste.ler(chave(consultoria)), StandardCharsets.ISO_8859_1)).doesNotContain(FotosDeTeste.MARCA_EXIF);
        assertThat(MinioDeTeste.existe(chave(consultoria) + ".envio")).isFalse();

        // Diz que é foto e não é.
        byte[] falso = "isto nao e uma foto".getBytes(StandardCharsets.US_ASCII);
        JsonNode errado = api.post(midiasDaConversa, admin, pedido(UUID.randomUUID(), "image/jpeg", falso.length), 200);
        subir(errado.path("urlDeEnvio").asString(), "image/jpeg", falso);
        String idErrado = errado.path("mensagemId").asString();
        api.post(midiasDaConversa + "/" + idErrado + "/concluir", admin, Map.of(), 422);
        assertThat(mensagem(conversa, idErrado).path("situacao").asString()).isEqualTo("NAO_ENVIADA");
        assertThat(mensagem(conversa, idErrado).path("motivo").asString()).isEqualTo("ARQUIVO_INVALIDO");
    }

    /** A gravação do navegador: Ogg com OPUS mono sai como mensagem de voz; estéreo, outro tipo e fora das 24 horas não saem. */
    @Test
    void gravacaoSaiComoMensagemDeVozERecusaOQueAMetaNaoAceita() throws Exception {
        ligar();
        UUID consultoria = consultoriaDe(admin);
        receber(telefoneQualquer(), wamid(), "text", Map.of("body", "Texto fictício"));
        String conversa = conversa();
        String midiasDaConversa = "/whatsapp/conversas/" + conversa + "/midias";
        META.responder("/media", 200, "{\"id\":\"777999\"}");

        api.post(midiasDaConversa, admin, pedido(UUID.randomUUID(), "audio/webm", 10), 422);
        api.post(midiasDaConversa, admin, pedido(UUID.randomUUID(), "audio/ogg", 17L * 1024 * 1024), 422);
        api.post(midiasDaConversa, novaConsultoria(), pedido(UUID.randomUUID(), "audio/ogg", 47), 404);

        byte[] estereo = ogg(2);
        JsonNode errado = api.post(midiasDaConversa, admin, pedido(UUID.randomUUID(), "audio/ogg", estereo.length), 200);
        subir(errado.path("urlDeEnvio").asString(), "audio/ogg", estereo);
        api.post(midiasDaConversa + "/" + errado.path("mensagemId").asString() + "/concluir", admin, Map.of(), 422);

        byte[] voz = ogg(1);
        JsonNode inicio = api.post(midiasDaConversa, admin, pedido(UUID.randomUUID(), "audio/ogg", voz.length), 200);
        String id = inicio.path("mensagemId").asString();
        subir(inicio.path("urlDeEnvio").asString(), "audio/ogg", voz);
        api.post(midiasDaConversa + "/" + id + "/concluir", novaConsultoria(), Map.of(), 404);
        api.post(midiasDaConversa + "/" + id + "/concluir", admin, Map.of(), 200);
        fila.rodar();

        assertThat(mensagem(conversa, id).path("situacao").asString()).isEqualTo("ENVIADA");
        List<MetaFalsa.Chamada> envios = META.enviosDe(token).stream().filter(c -> c.caminho().endsWith("/messages")).toList();
        assertThat(envios).hasSize(1);
        assertThat(envios.getFirst().corpo()).contains("\"type\":\"audio\"", "\"id\":\"777999\"", "\"voice\":true");

        jdbc.update("update whatsapp_conversa set ultima_recebida_em = now() - interval '25 hours' where consultoria_id = ?", consultoria);
        assertThat(api.post(midiasDaConversa, admin, pedido(UUID.randomUUID(), "audio/ogg", voz.length), 409).path("codigo").asString())
                .isEqualTo("WHATSAPP_FORA_DA_JANELA");
    }

    @Test
    void concluirAoMesmoTempoEArquivosEsperandoPorPessoaTemTeto() throws Exception {
        ligar();
        receber(telefoneQualquer(), wamid(), "text", Map.of("body", "Texto fictício"));
        String midiasDaConversa = "/whatsapp/conversas/" + conversa() + "/midias";
        byte[] voz = ogg(1);
        JsonNode inicio = api.post(midiasDaConversa, admin, pedido(UUID.randomUUID(), "audio/ogg", voz.length), 200);
        subir(inicio.path("urlDeEnvio").asString(), "audio/ogg", voz);
        String concluir = midiasDaConversa + "/" + inicio.path("mensagemId").asString() + "/concluir";

        int vagas = MidiaDasConversas.CONCLUINDO.drainPermits();
        try {
            assertThat(api.post(concluir, admin, Map.of(), 503).path("codigo").asString()).isEqualTo("WHATSAPP_MIDIA_OCUPADA");
        } finally {
            MidiaDasConversas.CONCLUINDO.release(vagas);
        }

        UUID repetido = UUID.randomUUID();
        api.post(midiasDaConversa, admin, pedido(repetido, "audio/ogg", voz.length), 200);
        for (int i = 2; i < MidiaDasConversas.ESPERANDO_POR_PESSOA; i++) {
            api.post(midiasDaConversa, admin, pedido(UUID.randomUUID(), "audio/ogg", voz.length), 200);
        }
        assertThat(api.post(midiasDaConversa, admin, pedido(UUID.randomUUID(), "audio/ogg", voz.length), 409).path("codigo").asString())
                .isEqualTo("WHATSAPP_MIDIA_MUITAS_ESPERANDO");
        api.post(midiasDaConversa, admin, pedido(repetido, "audio/ogg", voz.length), 200); // repetir não é um a mais
        api.post(concluir, admin, Map.of(), 200);
        api.post(midiasDaConversa, admin, pedido(UUID.randomUUID(), "audio/ogg", voz.length), 200);
    }

    @Test
    void arquivoGravadoSemConfirmacaoNoBancoSaiDoBucketComAConsultoriaSuspensa() throws Exception {
        ligar();
        UUID consultoria = consultoriaDe(admin);
        receberPdf(telefoneQualquer());
        String chave = chave(consultoria);
        armazenamento.gravar(chave, PDF, "application/pdf"); // o bucket gravou e o banco falhou em seguida
        jdbc.update("""
                insert into direitos_locais (consultoria_id, contratacao_id, versao, situacao, acesso_liberado, plano_codigo,
                    plano_nome, confirmado_em) values (?, ?, 1, 'BLOQUEADA', false, 'PLANO_FICTICIO', 'Plano Fictício', now())
                on conflict (consultoria_id) do update set situacao = 'BLOQUEADA', acesso_liberado = false""",
                consultoria, UUID.randomUUID());

        baixar(consultoria);
        midias.rodar();

        assertThat(MinioDeTeste.existe(chave)).isFalse();
        assertThat(linhas(consultoria)).isZero();
    }

    @Test
    void falhaDefinitivaDaMetaDesisteNaPrimeiraVez() throws Exception {
        ligar();
        UUID consultoria = consultoriaDe(admin);
        String semEndereco = idDaMeta();
        META.responder("/" + semEndereco + "?", 404, "{\"error\":{\"code\":100}}");
        receber(telefoneQualquer(), wamid(), "document", Map.of("id", semEndereco, "mime_type", "application/pdf"));
        String semArquivo = idDaMeta();
        META.responder("/" + semArquivo + "?", 200, json.writeValueAsString(Map.of("url", META.url() + "/baixar/" + semArquivo,
                "file_size", PDF.length)));
        META.responder("/baixar/" + semArquivo, 404, "");
        receber(telefoneQualquer(), wamid(), "document", Map.of("id", semArquivo, "mime_type", "application/pdf"));

        baixar(consultoria);
        midias.rodar();

        assertThat(linhas(consultoria)).isZero();
    }

    @Test
    void nomeCifradoComChaveForaDaListaImpedeASubida() throws Exception {
        ligar();
        UUID consultoria = consultoriaDe(admin);
        receberPdf(telefoneQualquer());
        String nome = jdbc.queryForObject("select nome_cifrado from whatsapp_midia where consultoria_id = ?", String.class, consultoria);
        String trocar = "update whatsapp_midia set nome_cifrado = ? where consultoria_id = ?";
        jdbc.update(trocar, "v1:chave-que-saiu:a:b", consultoria);
        try {
            assertThatThrownBy(() -> verificacao.run(null)).isInstanceOf(IllegalStateException.class);
        } finally {
            jdbc.update(trocar, nome, consultoria); // o banco é compartilhado: outra subida não pode achar a chave falsa
        }
    }

    private static byte[] ogg(int canais) {
        ByteBuffer b = ByteBuffer.allocate(47);
        b.put("OggS".getBytes(StandardCharsets.US_ASCII)).position(26);
        b.put((byte) 1).put((byte) 19).put("OpusHead".getBytes(StandardCharsets.US_ASCII)).put((byte) 1).put((byte) canais);
        return b.array();
    }
}
