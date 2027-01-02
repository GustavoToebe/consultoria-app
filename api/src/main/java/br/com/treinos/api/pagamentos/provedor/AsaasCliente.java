package br.com.treinos.api.pagamentos.provedor;

import br.com.treinos.api.pagamentos.AsaasProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Cliente HTTP da API v3 do Asaas. Tempo limite de conexão (5 s) e resposta (15 s), sem redirecionamento e leitura máxima
 * de 256 KiB. Nunca executa dentro de transação ativa e nunca registra segredos, CPF/CNPJ, API keys ou corpos de
 * erro em log nem em exceção. Qualquer falha HTTP, rede, tamanho ou JSON vira {@link ProvedorIndisponivelException}; chave
 * recusada (401/403) e recurso inexistente (404) saem como subclasses dela, para o worker de cancelamento distinguir.
 */
@Component
public class AsaasCliente {

    public static final long VALOR_MINIMO_CENTAVOS = 500L;

    /** Estorno parcial e chargeback: o dinheiro pode ter voltado ao pagador. Só viram CONFERIR; nada mexe na baixa. */
    public static final Set<String> EVENTOS_DE_ESTORNO = Set.of("PAYMENT_REFUNDED", "PAYMENT_PARTIALLY_REFUNDED",
            "PAYMENT_CHARGEBACK_REQUESTED", "PAYMENT_CHARGEBACK_DISPUTE", "PAYMENT_AWAITING_CHARGEBACK_REVERSAL");

    /** Eventos assinados no webhook da subconta (criado em {@link #configurarWebhook}). */
    static final List<String> EVENTOS_DO_WEBHOOK = List.of("PAYMENT_RECEIVED", "PAYMENT_CONFIRMED", "PAYMENT_OVERDUE",
            "PAYMENT_REFUNDED", "PAYMENT_PARTIALLY_REFUNDED", "PAYMENT_CHARGEBACK_REQUESTED",
            "PAYMENT_CHARGEBACK_DISPUTE", "PAYMENT_AWAITING_CHARGEBACK_REVERSAL", "PAYMENT_DELETED");

    /** 401 ou 403: a chave não foi aceita agora. Nada diz sobre a cobrança. */
    public static final class CredencialRecusada extends ProvedorIndisponivelException {
        private static final long serialVersionUID = 1L;
    }

    /** 400: o Asaas recusou o pedido, então nada foi criado. */
    public static final class PedidoRecusado extends ProvedorIndisponivelException {
        private static final long serialVersionUID = 1L;
    }

    /** 404: não existe nesta conta. */
    public static final class NaoExisteNoProvedor extends ProvedorIndisponivelException {
        private static final long serialVersionUID = 1L;
    }

    private static final Logger log = LoggerFactory.getLogger(AsaasCliente.class);
    private static final Duration CONEXAO = Duration.ofSeconds(5);
    private static final Duration RESPOSTA = Duration.ofSeconds(15);
    private static final int MAXIMO_BYTES = 256 * 1024;
    private static final DateTimeFormatter EXPIRACAO_ASAAS = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    public record DadosCriacaoSubconta(String nome, String email, String cpfCnpj, String telefone,
                                       Long rendaMensalCentavos, String cep, String endereco, String numeroEndereco,
                                       String bairro, String tipoEmpresa, LocalDate dataNascimento, String site) {
        @Override
        public String toString() {
            return "[PROTEGIDO]";
        }
    }

    public record SubcontaCriada(String contaId, String walletId, String apiKey) {
        @Override
        public String toString() {
            return "SubcontaCriada[contaId=" + contaId + "]";
        }
    }

    public record StatusContaAsaas(String general, String commercialInfo, String bankAccountInfo,
                                   String documentation, String onboardingUrl) {
        public boolean aprovada() {
            return "APPROVED".equalsIgnoreCase(general)
                    || ("APPROVED".equalsIgnoreCase(documentation) && !"REJECTED".equalsIgnoreCase(general));
        }

        public boolean rejeitada() {
            return "REJECTED".equalsIgnoreCase(general) || "REJECTED".equalsIgnoreCase(documentation);
        }

        @Override
        public String toString() {
            return "StatusContaAsaas[general=" + general + ", documentation=" + documentation + "]";
        }
    }

    public record SplitAsaas(String walletId, Long fixedValueCentavos, BigDecimal percentualValue) {
    }

    public record PedidoPixAsaas(String customerId, long valorCentavos, LocalDate vencimento, String descricao,
                                 String referenciaExterna, String walletIdSubconta, List<SplitAsaas> splits) {
        @Override
        public String toString() {
            return "PedidoPixAsaas[referenciaExterna=" + referenciaExterna + ", valorCentavos=" + valorCentavos + "]";
        }
    }

    public record CobrancaPixCriada(String paymentId, String status, String invoiceUrl, String qrCodeBase64,
                                    String pixCopiaECola, Instant expiraEm) {
        @Override
        public String toString() {
            return "CobrancaPixCriada[paymentId=" + paymentId + ", status=" + status + "]";
        }
    }

    public record CobrancaConsultadaAsaas(String id, String status, String billingType, Long valorCentavos,
                                          Long valorLiquidoCentavos, String externalReference, LocalDate pagoEm,
                                          Integer parcelas, String invoiceUrl) {
        @Override
        public String toString() {
            return "CobrancaConsultadaAsaas[id=" + id + ", status=" + status + "]";
        }
    }

    private final String base;
    private final String apiKeyMatriz;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(CONEXAO)
            .followRedirects(HttpClient.Redirect.NEVER).build();
    private final JsonMapper json = new JsonMapper();

    public AsaasCliente(AsaasProperties propriedades) {
        this.base = propriedades.urlBase();
        this.apiKeyMatriz = propriedades.apiKeyMatriz();
    }

    public SubcontaCriada criarSubconta(DadosCriacaoSubconta dados) {
        exigirForaDeTransacao();
        ObjectNode corpo = json.createObjectNode();
        corpo.put("name", dados.nome());
        corpo.put("email", dados.email());
        corpo.put("cpfCnpj", dados.cpfCnpj());
        if (dados.telefone() != null && !dados.telefone().isBlank()) {
            corpo.put("mobilePhone", dados.telefone());
        }
        if (dados.rendaMensalCentavos() != null && dados.rendaMensalCentavos() > 0) {
            corpo.put("incomeValue", reais(dados.rendaMensalCentavos()));
        }
        if (dados.endereco() != null && !dados.endereco().isBlank()) {
            corpo.put("address", dados.endereco());
        }
        if (dados.numeroEndereco() != null && !dados.numeroEndereco().isBlank()) {
            corpo.put("addressNumber", dados.numeroEndereco());
        }
        if (dados.bairro() != null && !dados.bairro().isBlank()) {
            corpo.put("province", dados.bairro());
        }
        if (dados.cep() != null && !dados.cep().isBlank()) {
            corpo.put("postalCode", dados.cep());
        }
        if (dados.tipoEmpresa() != null && !dados.tipoEmpresa().isBlank()) {
            corpo.put("companyType", dados.tipoEmpresa());
        }
        if (dados.dataNascimento() != null) {
            corpo.put("birthDate", dados.dataNascimento().toString());
        }
        if (dados.site() != null) {
            corpo.put("site", dados.site());
        }
        JsonNode resp = postar("/accounts", apiKeyMatriz, corpo, "criação de subconta");
        String contaId = texto(resp, "id");
        String walletId = texto(resp, "walletId");
        String apiKey = texto(resp, "apiKey");
        if (contaId == null || walletId == null || apiKey == null) {
            log.warn("Asaas: criação de subconta devolveu resposta incompleta.");
            throw new ProvedorIndisponivelException();
        }
        return new SubcontaCriada(contaId, walletId, apiKey);
    }

    public StatusContaAsaas consultarStatusConta(String apiKeySubconta) {
        exigirForaDeTransacao();
        JsonNode status = buscar("/myAccount/status", apiKeySubconta, "status da subconta");
        String general = texto(status, "general");
        String commercialInfo = texto(status, "commercialInfo");
        String bankAccountInfo = texto(status, "bankAccountInfo");
        String documentation = texto(status, "documentation");

        String onboardingUrl = null;
        if (!"APPROVED".equalsIgnoreCase(general) || !"APPROVED".equalsIgnoreCase(documentation)) {
            JsonNode docs = buscar("/myAccount/documents", apiKeySubconta, "documentos da subconta");
            onboardingUrl = extrairOnboardingUrl(docs);
        }
        return new StatusContaAsaas(general, commercialInfo, bankAccountInfo, documentation, onboardingUrl);
    }

    public void configurarWebhook(String apiKeySubconta, String urlWebhook, String authToken) {
        exigirForaDeTransacao();
        ObjectNode corpo = json.createObjectNode();
        corpo.put("name", "Overtraining Pay");
        corpo.put("url", urlWebhook);
        corpo.put("enabled", true);
        corpo.put("interrupted", false);
        corpo.put("authToken", authToken);
        corpo.put("sendType", "SEQUENTIALLY");
        ArrayNode eventos = corpo.putArray("events");
        EVENTOS_DO_WEBHOOK.forEach(eventos::add);
        postar("/webhooks", apiKeySubconta, corpo, "configuração de webhook");
    }

    public String criarCliente(String apiKeySubconta, String nome, String cpfCnpjSemPontuacao,
                               String email, UUID referenciaAluno) {
        exigirForaDeTransacao();
        ObjectNode corpo = json.createObjectNode();
        corpo.put("name", nome);
        corpo.put("cpfCnpj", cpfCnpjSemPontuacao);
        if (email != null && !email.isBlank()) {
            corpo.put("email", email);
        }
        if (referenciaAluno != null) {
            corpo.put("externalReference", referenciaAluno.toString());
        }
        corpo.put("notificationDisabled", true);
        JsonNode resp = postar("/customers", apiKeySubconta, corpo, "criação de cliente");
        String customerId = texto(resp, "id");
        if (customerId == null) {
            log.warn("Asaas: criação de cliente veio sem id.");
            throw new ProvedorIndisponivelException();
        }
        return customerId;
    }

    public CobrancaPixCriada criarCobrancaPix(String apiKeySubconta, PedidoPixAsaas pedido) {
        return criarCobranca(apiKeySubconta, pedido, "PIX", null);
    }

    /**
     * Cobrança do aluno com {@code billingType} UNDEFINED: a página da fatura (invoiceUrl) deixa escolher Pix ou cartão e o
     * app nunca recebe dado de cartão; o QR Code Pix da mesma cobrança vem de {@link #consultarQrCodePix}.
     */
    public CobrancaPixCriada criarCobrancaDoAluno(String apiKeySubconta, PedidoPixAsaas pedido) {
        return criarCobranca(apiKeySubconta, pedido, "UNDEFINED", null);
    }

    /**
     * Como {@link #criarCobrancaDoAluno(String, PedidoPixAsaas)}, com o endereço para onde a página da fatura volta depois de
     * pagar (só https). O Asaas só aceita o domínio cadastrado na conta: recusado o pedido (400, nada foi criado), cria sem
     * ele, porque a volta é conforto e o pagamento não pode depender dela. Falha de rede ou 5xx não repete.
     */
    public CobrancaPixCriada criarCobrancaDoAluno(String apiKeySubconta, PedidoPixAsaas pedido, String urlDeRetorno) {
        String retorno = urlDeRetorno.startsWith("https://") ? urlDeRetorno : null;
        try {
            return criarCobranca(apiKeySubconta, pedido, "UNDEFINED", retorno);
        } catch (PedidoRecusado e) {
            if (retorno == null) {
                throw e;
            }
            log.warn("Asaas: pedido com endereço de volta recusado (400); tentando sem ele.");
            return criarCobranca(apiKeySubconta, pedido, "UNDEFINED", null);
        }
    }

    private CobrancaPixCriada criarCobranca(String apiKeySubconta, PedidoPixAsaas pedido, String billingType,
                                            String urlDeRetorno) {
        exigirForaDeTransacao();
        if (pedido.valorCentavos() < VALOR_MINIMO_CENTAVOS) {
            throw new IllegalArgumentException("Valor mínimo para cobrança no Asaas é R$ 5,00.");
        }
        ObjectNode corpo = json.createObjectNode();
        corpo.put("billingType", billingType);
        corpo.put("customer", pedido.customerId());
        corpo.put("value", reais(pedido.valorCentavos()));
        corpo.put("dueDate", pedido.vencimento().toString());
        if (pedido.descricao() != null && !pedido.descricao().isBlank()) {
            corpo.put("description", pedido.descricao());
        }
        if (pedido.referenciaExterna() != null && !pedido.referenciaExterna().isBlank()) {
            corpo.put("externalReference", pedido.referenciaExterna());
        }
        adicionarSplits(corpo, pedido.walletIdSubconta(), pedido.splits());
        if (urlDeRetorno != null) {
            corpo.putObject("callback").put("successUrl", urlDeRetorno).put("autoRedirect", true);
        }

        JsonNode pagamento = postar("/payments", apiKeySubconta, corpo, "criação de cobrança");
        String paymentId = texto(pagamento, "id");
        String status = texto(pagamento, "status");
        String invoiceUrl = texto(pagamento, "invoiceUrl");
        if (paymentId == null) {
            log.warn("Asaas: criação de cobrança veio sem id.");
            throw new ProvedorIndisponivelException();
        }
        if ("PIX".equals(billingType)) {
            CobrancaPixCriada qr = consultarQrCodePix(apiKeySubconta, paymentId);
            return new CobrancaPixCriada(paymentId, status, invoiceUrl, qr.qrCodeBase64(), qr.pixCopiaECola(),
                    qr.expiraEm());
        }
        return new CobrancaPixCriada(paymentId, status, invoiceUrl, null, null, null);
    }

    public CobrancaPixCriada consultarQrCodePix(String apiKeySubconta, String paymentId) {
        exigirForaDeTransacao();
        JsonNode qr = buscar("/payments/" + codificar(paymentId) + "/pixQrCode", apiKeySubconta, "QR Code Pix");
        return new CobrancaPixCriada(paymentId, null, null, texto(qr, "encodedImage"), texto(qr, "payload"),
                lerInstant(texto(qr, "expirationDate")));
    }

    public CobrancaConsultadaAsaas consultarCobranca(String apiKeySubconta, String paymentId) {
        exigirForaDeTransacao();
        JsonNode resp = buscar("/payments/" + codificar(paymentId), apiKeySubconta, "consulta de cobrança");
        String id = texto(resp, "id");
        String status = texto(resp, "status");
        if (id == null || status == null) {
            log.warn("Asaas: consulta de cobrança veio sem id ou status.");
            throw new ProvedorIndisponivelException();
        }
        // Cobrança apagada continua sendo devolvida, com o status de antes e a marca deleted.
        if (resp.path("deleted").asBoolean(false)) {
            status = "DELETED";
        }
        String billingType = texto(resp, "billingType");
        Long valorCentavos = centavosDeReais(resp.path("value"));
        Long valorLiquidoCentavos = centavosDeReais(resp.path("netValue"));
        String externalReference = texto(resp, "externalReference");
        LocalDate pagoEm = lerData(texto(resp, "confirmedDate"));
        if (pagoEm == null) {
            pagoEm = lerData(texto(resp, "paymentDate"));
        }
        Integer parcelas = resp.path("installmentCount").isIntegralNumber()
                && resp.path("installmentCount").intValue() >= 1
                ? resp.path("installmentCount").intValue() : null;
        return new CobrancaConsultadaAsaas(id, status, billingType, valorCentavos, valorLiquidoCentavos,
                externalReference, pagoEm, parcelas, texto(resp, "invoiceUrl"));
    }

    /**
     * {@code DELETE /payments/{id}}: apaga a cobrança que ficou órfã, para ninguém pagá-la. {@code true} = apagada ou já não
     * existe (404); {@code false} = o Asaas recusou (outro 4xx, por exemplo cobrança já paga). Chave recusada lança
     * {@link CredencialRecusada}; falha de rede ou 5xx, {@link ProvedorIndisponivelException}: vale tentar de novo. Corpo de
     * resposta nunca é lido nem logado.
     */
    public boolean excluirCobranca(String apiKeySubconta, String paymentId) {
        exigirForaDeTransacao();
        HttpRequest req = HttpRequest.newBuilder(URI.create(base + "/payments/" + codificar(paymentId)))
                .timeout(RESPOSTA)
                .header("Accept", "application/json")
                .header("access_token", apiKeySubconta)
                .DELETE()
                .build();
        try {
            int status = http.send(req, HttpResponse.BodyHandlers.discarding()).statusCode();
            if ((status >= 200 && status < 300) || status == 404) {
                return true;
            }
            log.warn("Asaas: exclusão de cobrança respondeu {}.", status);
            if (status == 401 || status == 403) {
                throw new CredencialRecusada();
            }
            if (status >= 500 || status == 429 || status == 408) {
                throw new ProvedorIndisponivelException();
            }
            return false;
        } catch (IOException e) {
            log.warn("Asaas: exclusão de cobrança sem resposta ({}).", e.getClass().getSimpleName());
            throw new ProvedorIndisponivelException();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ProvedorIndisponivelException();
        }
    }

    JsonMapper json() {
        return json;
    }

    // ---- helpers internos ----

    private static void adicionarSplits(ObjectNode corpo, String walletIdSubconta, List<SplitAsaas> splits) {
        if (splits == null || splits.isEmpty()) {
            return;
        }
        ArrayNode array = jsonSplitArray(corpo, walletIdSubconta, splits);
        if (array.isEmpty()) {
            corpo.remove("split");
        }
    }

    private static ArrayNode jsonSplitArray(ObjectNode corpo, String walletIdSubconta, List<SplitAsaas> splits) {
        ArrayNode array = corpo.putArray("split");
        for (SplitAsaas item : splits) {
            if (item == null || item.walletId() == null || item.walletId().isBlank()) {
                continue;
            }
            // Regra crítica do Asaas: a walletId da própria subconta emissora NUNCA pode entrar no split.
            if (walletIdSubconta != null && walletIdSubconta.equals(item.walletId())) {
                continue;
            }
            ObjectNode no = array.addObject();
            no.put("walletId", item.walletId());
            if (item.fixedValueCentavos() != null && item.fixedValueCentavos() > 0) {
                no.put("fixedValue", reais(item.fixedValueCentavos()));
            } else if (item.percentualValue() != null && item.percentualValue().compareTo(BigDecimal.ZERO) > 0) {
                no.put("percentualValue", item.percentualValue());
            }
        }
        return array;
    }

    private static String extrairOnboardingUrl(JsonNode docs) {
        JsonNode data = docs.path("data");
        if (!data.isArray()) {
            return texto(docs, "onboardingUrl");
        }
        String fallback = null;
        for (JsonNode item : data) {
            String url = texto(item, "onboardingUrl");
            if (url == null) {
                continue;
            }
            String st = texto(item, "status");
            if (st == null || !"APPROVED".equalsIgnoreCase(st)) {
                return url;
            }
            if (fallback == null) {
                fallback = url;
            }
        }
        return fallback;
    }

    private JsonNode postar(String caminho, String accessToken, ObjectNode corpo, String operacao) {
        HttpRequest req = HttpRequest.newBuilder(URI.create(base + caminho))
                .timeout(RESPOSTA)
                .header("Content-Type", "application/json")
                .header("Accept", "application/json")
                .header("access_token", accessToken)
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(corpo)))
                .build();
        return executar(req, operacao);
    }

    private JsonNode buscar(String caminho, String accessToken, String operacao) {
        HttpRequest req = HttpRequest.newBuilder(URI.create(base + caminho))
                .timeout(RESPOSTA)
                .header("Accept", "application/json")
                .header("access_token", accessToken)
                .GET()
                .build();
        return executar(req, operacao);
    }

    private JsonNode executar(HttpRequest requisicao, String operacao) {
        byte[] bytes;
        try {
            HttpResponse<InputStream> resp = http.send(requisicao, HttpResponse.BodyHandlers.ofInputStream());
            try (InputStream entrada = resp.body()) {
                if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                    log.warn("Asaas: {} respondeu {}.", operacao, resp.statusCode());
                    throw switch (resp.statusCode()) {
                        case 400 -> new PedidoRecusado();
                        case 401, 403 -> new CredencialRecusada();
                        case 404 -> new NaoExisteNoProvedor();
                        default -> new ProvedorIndisponivelException();
                    };
                }
                bytes = entrada.readNBytes(MAXIMO_BYTES + 1);
            }
        } catch (IOException e) {
            log.warn("Asaas: {} sem resposta ({}).", operacao, e.getClass().getSimpleName());
            throw new ProvedorIndisponivelException();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ProvedorIndisponivelException();
        }
        if (bytes.length > MAXIMO_BYTES) {
            log.warn("Asaas: {} respondeu corpo grande demais.", operacao);
            throw new ProvedorIndisponivelException();
        }
        JsonNode raiz;
        try {
            raiz = json.readTree(bytes);
        } catch (RuntimeException e) {
            log.warn("Asaas: {} respondeu algo que não é JSON.", operacao);
            throw new ProvedorIndisponivelException();
        }
        if (raiz == null || !raiz.isObject()) {
            log.warn("Asaas: {} respondeu JSON que não é objeto.", operacao);
            throw new ProvedorIndisponivelException();
        }
        return raiz;
    }

    private static void exigirForaDeTransacao() {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("Chamada ao Asaas dentro de uma transação.");
        }
    }

    private static BigDecimal reais(long centavos) {
        return BigDecimal.valueOf(centavos, 2);
    }

    private static Long centavosDeReais(JsonNode no) {
        if (no == null || no.isMissingNode() || no.isNull()) {
            return null;
        }
        if (no.isNumber()) {
            return no.decimalValue().movePointRight(2).setScale(0, RoundingMode.HALF_UP).longValue();
        }
        return null;
    }

    private static String texto(JsonNode no, String campo) {
        JsonNode valor = no.path(campo);
        return valor.isString() && !valor.asString().isBlank() ? valor.asString().strip() : null;
    }

    private static LocalDate lerData(String valor) {
        if (valor == null) {
            return null;
        }
        try {
            return LocalDate.parse(valor.length() >= 10 ? valor.substring(0, 10) : valor);
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    private static Instant lerInstant(String valor) {
        if (valor == null) {
            return null;
        }
        try {
            return Instant.parse(valor);
        } catch (DateTimeParseException ignored) {
            try {
                return LocalDateTime.parse(valor, EXPIRACAO_ASAAS).toInstant(ZoneOffset.UTC);
            } catch (DateTimeParseException e) {
                return null;
            }
        }
    }

    private static String codificar(String valor) {
        return URLEncoder.encode(valor, StandardCharsets.UTF_8);
    }
}
