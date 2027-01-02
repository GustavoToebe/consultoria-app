package br.com.treinos.api.whatsapp;

import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Chamada à Cloud API da Meta (Graph API), SEMPRE fora de transação: envia a mensagem por modelo (template) e lê os modelos da
 * conta. Conexão e resposta com tempo máximo curto, sem redirecionamento (o token de acesso iria junto) e leitura da resposta
 * limitada. O token só vai no cabeçalho {@code Authorization}; nada da resposta (que pode repetir o telefone) nem o token vai a
 * log ou à exceção: o erro vira só um código curto ({@code META_<código>}, {@code HTTP_<status>} ou a classe do erro de rede).
 */
@Component
public class MetaCliente {

    /** Versão da Graph API na URL. shortcut: fixa no código, trocar quando a Meta aposentar a versão (não vale uma variável). */
    static final String VERSAO_DA_API = "v23.0";
    static final int LIMITE_DA_RESPOSTA = 64 * 1024;
    static final int LIMITE_DA_RESPOSTA_TEMPLATES = 512 * 1024;
    static final int MODELOS_POR_CHAMADA = 250;
    private static final Pattern PLACEHOLDER_VARIAVEL = Pattern.compile("\\{\\{([1-9][0-9]*)\\}\\}");

    /**
     * Códigos de erro da Meta que passam sozinhos (limite de taxa, instabilidade): tentam de novo. Qualquer outro erro 4xx da
     * Meta (token inválido, modelo inexistente ou não aprovado, parâmetros, número que não tem WhatsApp...) é definitivo,
     * inclusive o 368 (bloqueio da conta, que repetir o envio não desfaz).
     * Lista escrita de memória da documentação da Cloud API, sem consulta ao Context7 (indisponível na sessão).
     */
    private static final Set<Integer> CODIGOS_PASSAGEIROS = Set.of(1, 2, 4, 17, 32, 341, 613, 80007, 130429, 131000, 131016,
            131048, 131056);

    /** Falha da chamada. {@code codigo} é curto e sem dado; {@code definitiva}: não adianta tentar de novo. */
    public static class FalhaNaMeta extends RuntimeException {
        private static final long serialVersionUID = 1L;

        private final boolean definitiva;
        /** Status HTTP da resposta; 0 = não houve resposta. */
        private int status;

        FalhaNaMeta(String codigo, boolean definitiva) {
            super(codigo, null, false, false);
            this.definitiva = definitiva;
        }

        FalhaNaMeta(String codigo, boolean definitiva, int status) {
            this(codigo, definitiva);
            this.status = status;
        }

        public String codigo() {
            return getMessage();
        }

        public boolean definitiva() {
            return definitiva;
        }
    }

    /** Um modelo da conta da Meta: nome, idioma e a situação ({@code APPROVED}, {@code PENDING}, {@code REJECTED}...). */
    record ModeloDaMeta(String nome, String idioma, String situacao) {
    }

    /** Número conectado na Meta (exibição e nome verificado). {@code toString()} omite o telefone. */
    record NumeroDaMeta(String numeroExibicao, String nomeVerificado) {
        @Override
        public String toString() {
            return "NumeroDaMeta[...]";
        }
    }

    /** Template aprovado ({@code APPROVED}) na conta da Meta com seus componentes textuais e maior índice {@code {{N}}} no corpo. */
    record TemplateAprovadoDaMeta(String nome, String idioma, String categoria, String cabecalho, String corpo,
                                  String rodape, int quantidadeVariaveis) {
    }

    private final WhatsAppProperties propriedades;
    private final HttpClient http;
    private final JsonMapper json = new JsonMapper();

    MetaCliente(WhatsAppProperties propriedades) {
        this.propriedades = propriedades;
        this.http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(propriedades.timeoutSegundos()))
                .followRedirects(HttpClient.Redirect.NEVER).build();
    }

    /**
     * Envia o modelo ao número ({@code para}: só dígitos, com DDI) com as variáveis do corpo, na ordem. Devolve o id da mensagem na
     * Meta ({@code wamid...}), pelo qual o webhook acha a linha da fila. Lança {@link FalhaNaMeta} se não der.
     */
    String enviarModelo(String token, String phoneNumberId, String para, String modelo, String idioma, List<String> variaveis) {
        HttpRequest pedido = base(token, "/" + VERSAO_DA_API + "/" + phoneNumberId + "/messages")
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(corpoDoModelo(para, modelo, idioma, variaveis))))
                .build();
        JsonNode resposta = chamar(pedido);
        String id = resposta.path("messages").path(0).path("id").asString("");
        // Um 200 sem o id não diz o que aconteceu com a mensagem: tenta de novo (a Meta sempre devolve o id).
        if (id.isBlank() || id.length() > 120) {
            throw new FalhaNaMeta("RESPOSTA_INVALIDA", false);
        }
        return id;
    }

    private ObjectNode corpoDoModelo(String para, String modelo, String idioma, List<String> variaveis) {
        ObjectNode corpo = json.createObjectNode();
        corpo.put("messaging_product", "whatsapp");
        corpo.put("recipient_type", "individual");
        corpo.put("to", para);
        corpo.put("type", "template");
        ObjectNode template = corpo.putObject("template");
        template.put("name", modelo);
        template.putObject("language").put("code", idioma);
        if (!variaveis.isEmpty()) {
            ObjectNode componente = template.putArray("components").addObject();
            componente.put("type", "body");
            ArrayNode parametros = componente.putArray("parameters");
            for (String variavel : variaveis) {
                ObjectNode p = parametros.addObject();
                p.put("type", "text");
                p.put("text", variavel);
            }
        }
        return corpo;
    }

    /** O que se sabe de um envio de texto: {@code INCERTA} pode ter saído e nunca se repete sozinho. */
    public enum Desfecho { ENVIADA, RECUSADA, ESPERAR, INCERTA }

    /** {@code motivo}: código curto, nunca texto da Meta. */
    public record EnvioDeTexto(Desfecho desfecho, String idMeta, String motivo) {
    }

    private static final Set<String> CODIGOS_DE_TAXA = Set.of("META_4", "META_80007", "META_130429", "META_131056", "HTTP_429");

    /**
     * Texto livre das conversas (dentro da janela de 24 h). Só há certeza de que não saiu quando a Meta responde 4xx; tempo
     * esgotado, rede, 5xx e resposta sem id são {@code INCERTA}. {@code respondeA}: id da mensagem citada, ou nulo.
     */
    public EnvioDeTexto enviarTexto(String token, String phoneNumberId, String para, String texto, String respondeA) {
        ObjectNode corpo = json.createObjectNode();
        corpo.put("messaging_product", "whatsapp");
        corpo.put("recipient_type", "individual");
        corpo.put("to", para);
        corpo.put("type", "text");
        corpo.putObject("text").put("body", texto);
        if (respondeA != null) {
            corpo.putObject("context").put("message_id", respondeA);
        }
        return entregar(token, phoneNumberId, corpo);
    }

    /** O modelo aprovado das conversas, com o mesmo cuidado do texto: resultado incerto não se repete sozinho. */
    public EnvioDeTexto enviarModeloDaConversa(String token, String phoneNumberId, String para, String modelo, String idioma,
                                               List<String> variaveis) {
        return entregar(token, phoneNumberId, corpoDoModelo(para, modelo, idioma, variaveis));
    }

    private EnvioDeTexto entregar(String token, String phoneNumberId, ObjectNode corpo) {
        try {
            JsonNode resposta = chamar(base(token, "/" + VERSAO_DA_API + "/" + phoneNumberId + "/messages")
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(corpo))).build());
            String id = resposta.path("messages").path(0).path("id").asString("");
            return id.isBlank() || id.length() > 255 ? new EnvioDeTexto(Desfecho.INCERTA, null, "RESPOSTA_INVALIDA")
                    : new EnvioDeTexto(Desfecho.ENVIADA, id, null);
        } catch (FalhaNaMeta e) {
            boolean recusada = e.status / 100 == 4 && e.status != 408;
            Desfecho desfecho = !recusada ? Desfecho.INCERTA
                    : CODIGOS_DE_TAXA.contains(e.codigo()) ? Desfecho.ESPERAR : Desfecho.RECUSADA;
            return new EnvioDeTexto(desfecho, null, e.codigo());
        } catch (RuntimeException e) {
            return new EnvioDeTexto(Desfecho.INCERTA, null, "FALHA");
        }
    }

    /**
     * Os modelos da conta (WABA) com a situação de cada um. shortcut: uma página de {@value #MODELOS_POR_CHAMADA}, sem seguir a
     * paginação; conta com mais modelos que isso mostra "não encontrado" para o que ficou de fora, trocar se aparecer o caso.
     */
    List<ModeloDaMeta> listarModelos(String token, String wabaId) {
        HttpRequest pedido = base(token, "/" + VERSAO_DA_API + "/" + wabaId + "/message_templates?fields=name,language,status&limit="
                + MODELOS_POR_CHAMADA).GET().build();
        JsonNode dados = chamar(pedido).path("data");
        if (!dados.isArray()) {
            throw new FalhaNaMeta("RESPOSTA_INVALIDA", false);
        }
        List<ModeloDaMeta> modelos = new ArrayList<>();
        for (JsonNode m : dados) {
            modelos.add(new ModeloDaMeta(m.path("name").asString(""), m.path("language").asString(""), m.path("status").asString("")));
        }
        return modelos;
    }

    /** Número conectado na Meta (display_phone_number e verified_name). */
    NumeroDaMeta obterNumero(String token, String phoneNumberId) {
        HttpRequest pedido = base(token, "/" + VERSAO_DA_API + "/" + phoneNumberId
                + "?fields=display_phone_number,verified_name").GET().build();
        JsonNode resposta = chamar(pedido, LIMITE_DA_RESPOSTA);
        String numeroExibicao = textoOuNulo(resposta.path("display_phone_number").asString(""));
        String nomeVerificado = textoOuNulo(resposta.path("verified_name").asString(""));
        return new NumeroDaMeta(numeroExibicao, nomeVerificado);
    }

    /**
     * Para a conexão das conversas com token colado à mão: confere que o número está na conta (WABA) e assina o webhook dela no
     * aplicativo do token. Vazio se a Meta não confirmar (token recusado, número de outra conta, fora do ar); senão, o número como
     * a Meta o exibe (pode ser vazio). shortcut: uma página de 100 números; conta com mais que isso não acha o que ficou de fora.
     * O {@code appsecret_proof} faz a Meta recusar token de outro aplicativo (os eventos iriam para lá).
     */
    public Optional<String> confirmarNumeroEAssinar(String token, String wabaId, String phoneNumberId) {
        try {
            JsonNode numeros = chamar(base(token, "/" + VERSAO_DA_API + "/" + wabaId
                    + "/phone_numbers?fields=id,display_phone_number&limit=100&appsecret_proof=" + prova(token)).GET().build())
                    .path("data");
            for (JsonNode n : numeros) {
                if (phoneNumberId.equals(n.path("id").asString(""))) {
                    JsonNode assinado = chamar(base(token, "/" + VERSAO_DA_API + "/" + wabaId + "/subscribed_apps")
                            .header("Content-Type", "application/x-www-form-urlencoded")
                            .POST(HttpRequest.BodyPublishers.ofString("appsecret_proof=" + prova(token))).build());
                    return assinado.path("success").asBoolean(false)
                            ? Optional.of(n.path("display_phone_number").asString("")) : Optional.empty();
                }
            }
            return Optional.empty();
        } catch (FalhaNaMeta e) {
            return Optional.empty();
        }
    }

    /**
     * Troca o código do Cadastro Incorporado (vale 5 minutos) pelo token da empresa. O segredo do aplicativo vai no endereço, como
     * a Meta pede: nada desta chamada vai a log ou à exceção além do código curto.
     */
    public String trocarCodigo(String appId, String codigo) {
        HttpRequest pedido = HttpRequest.newBuilder(URI.create(propriedades.metaUrl() + "/" + VERSAO_DA_API + "/oauth/access_token"
                        + "?client_id=" + noEndereco(appId) + "&client_secret=" + noEndereco(propriedades.metaAppSecret())
                        + "&code=" + noEndereco(codigo)))
                .timeout(Duration.ofSeconds(propriedades.timeoutSegundos())).header("Accept", "application/json").GET().build();
        String token = chamar(pedido).path("access_token").asString("");
        if (token.isBlank() || token.length() > 1024) {
            throw new FalhaNaMeta("RESPOSTA_INVALIDA", false);
        }
        return token;
    }

    /** Os ids dos números da conta (WABA). shortcut: uma página de 100, como em {@link #confirmarNumeroEAssinar}. */
    public List<String> numerosDaConta(String token, String wabaId) {
        JsonNode dados = chamar(base(token, "/" + VERSAO_DA_API + "/" + wabaId + "/phone_numbers?fields=id&limit=100&appsecret_proof="
                + prova(token)).GET().build()).path("data");
        List<String> ids = new ArrayList<>();
        for (JsonNode n : dados) {
            ids.add(n.path("id").asString(""));
        }
        return ids;
    }

    private static String noEndereco(String valor) {
        return URLEncoder.encode(valor, StandardCharsets.UTF_8);
    }

    /**
     * Templates aprovados ({@code APPROVED}) da conta (WABA) com cabeçalho textual, corpo, rodapé e quantidade de variáveis
     * ({@code {{1}}..{{N}}} no corpo). Usa limite ampliado de {@value #LIMITE_DA_RESPOSTA_TEMPLATES} bytes.
     */
    List<TemplateAprovadoDaMeta> listarTemplatesAprovados(String token, String wabaId) {
        HttpRequest pedido = base(token, "/" + VERSAO_DA_API + "/" + wabaId
                + "/message_templates?fields=name,language,status,category,components&limit=" + MODELOS_POR_CHAMADA)
                .GET().build();
        return interpretarTemplatesAprovados(chamar(pedido, LIMITE_DA_RESPOSTA_TEMPLATES));
    }

    static List<TemplateAprovadoDaMeta> interpretarTemplatesAprovados(JsonNode resposta) {
        JsonNode dados = resposta.path("data");
        if (!dados.isArray()) {
            throw new FalhaNaMeta("RESPOSTA_INVALIDA", false);
        }
        List<TemplateAprovadoDaMeta> aprovados = new ArrayList<>();
        for (JsonNode m : dados) {
            if (!"APPROVED".equals(m.path("status").asString(""))) {
                continue;
            }
            String nome = m.path("name").asString("").trim();
            String idioma = m.path("language").asString("").trim();
            if (nome.isEmpty() || idioma.isEmpty()) {
                continue;
            }
            String categoria = textoOuNulo(m.path("category").asString(""));
            String cabecalho = null;
            String corpo = "";
            String rodape = null;
            JsonNode componentes = m.path("components");
            if (componentes.isArray()) {
                for (JsonNode c : componentes) {
                    String tipo = c.path("type").asString("");
                    if ("HEADER".equalsIgnoreCase(tipo)) {
                        if ("TEXT".equalsIgnoreCase(c.path("format").asString(""))) {
                            cabecalho = textoOuNulo(c.path("text").asString(""));
                        }
                    } else if ("BODY".equalsIgnoreCase(tipo)) {
                        corpo = c.path("text").asString("");
                    } else if ("FOOTER".equalsIgnoreCase(tipo)) {
                        rodape = textoOuNulo(c.path("text").asString(""));
                    }
                }
            }
            aprovados.add(new TemplateAprovadoDaMeta(nome, idioma, categoria, cabecalho, corpo, rodape,
                    contarVariaveis(corpo)));
        }
        return aprovados;
    }

    /** Maior índice {@code N} dos placeholders {@code {{1}}..{{N}}} no corpo (0 se não houver). */
    static int contarVariaveis(String corpo) {
        if (corpo == null || corpo.isEmpty()) {
            return 0;
        }
        int maior = 0;
        Matcher matcher = PLACEHOLDER_VARIAVEL.matcher(corpo);
        while (matcher.find()) {
            try {
                int indice = Integer.parseInt(matcher.group(1));
                if (indice > maior) {
                    maior = indice;
                }
            } catch (NumberFormatException ignorado) {
                // Índice fora do limite de int não é placeholder válido da Meta.
            }
        }
        return maior;
    }

    private static String textoOuNulo(String valor) {
        if (valor == null) {
            return null;
        }
        String limpo = valor.trim();
        return limpo.isEmpty() ? null : limpo;
    }

    /**
     * Chamada à Graph API para o que as partes das conversas criam ({@code caminho} sem a versão, começando por "/", montado pelo
     * servidor). Com {@code corpoJson} nulo é GET; senão, POST. Lança {@link FalhaNaMeta}.
     */
    public JsonNode graph(String token, String caminho, String corpoJson) {
        HttpRequest.Builder pedido = base(token, "/" + VERSAO_DA_API + caminho);
        return chamar(corpoJson == null ? pedido.GET().build() : pedido.header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(corpoJson)).build(), LIMITE_DA_RESPOSTA_TEMPLATES);
    }

    /** HMAC do token com o app secret, em hexadecimal. */
    private String prova(String token) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(propriedades.metaAppSecret().getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(token.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HmacSHA256 indisponível.", e);
        }
    }

    private HttpRequest.Builder base(String token, String caminho) {
        return HttpRequest.newBuilder(URI.create(propriedades.metaUrl() + caminho))
                .timeout(Duration.ofSeconds(propriedades.timeoutSegundos())).header("Accept", "application/json")
                .header("Authorization", "Bearer " + token);
    }

    /** Faz a chamada e devolve o JSON de uma resposta 2xx; o resto vira {@link FalhaNaMeta} com só o código. */
    private JsonNode chamar(HttpRequest pedido) {
        return chamar(pedido, LIMITE_DA_RESPOSTA);
    }

    private JsonNode chamar(HttpRequest pedido, int limiteBytes) {
        // O timeout do pedido só vale até os cabeçalhos: este vale para a chamada inteira, corpo incluído.
        var futuro = http.sendAsync(pedido,
                HttpResponse.BodyHandlers.limiting(HttpResponse.BodyHandlers.ofByteArray(), limiteBytes));
        HttpResponse<byte[]> resposta;
        try {
            resposta = futuro.get(propriedades.timeoutSegundos(), TimeUnit.SECONDS);
        } catch (TimeoutException e) {
            futuro.cancel(true);
            throw new FalhaNaMeta("HttpTimeoutException", false);
        } catch (ExecutionException e) {
            throw new FalhaNaMeta(e.getCause().getClass().getSimpleName(), false);
        } catch (InterruptedException e) {
            futuro.cancel(true);
            Thread.currentThread().interrupt();
            throw new FalhaNaMeta("InterruptedException", false);
        }
        byte[] corpo = resposta.body();
        int status = resposta.statusCode();
        if (status / 100 == 2) {
            try {
                return json.readTree(corpo);
            } catch (RuntimeException e) {
                throw new FalhaNaMeta("RESPOSTA_INVALIDA", false);
            }
        }
        throw falha(status, corpo);
    }

    /** Erro da Meta: o código dela ({@code META_190}) quando há; senão o status. Definitivo só em 4xx que não é passageiro. */
    private FalhaNaMeta falha(int status, byte[] corpo) {
        int codigo = -1;
        try {
            codigo = json.readTree(corpo).path("error").path("code").asInt(-1);
        } catch (RuntimeException semJson) {
            // Resposta que não é JSON (proxy, gateway): vale o status.
        }
        String rotulo = codigo > 0 ? "META_" + codigo : "HTTP_" + status;
        boolean cliente = status / 100 == 4 && status != 429 && status != 408;
        return new FalhaNaMeta(rotulo, cliente && !CODIGOS_PASSAGEIROS.contains(codigo), status);
    }
}
