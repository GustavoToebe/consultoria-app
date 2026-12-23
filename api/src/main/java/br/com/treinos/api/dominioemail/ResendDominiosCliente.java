package br.com.treinos.api.dominioemail;

import br.com.treinos.api.dominioemail.DominioDeEmail.Situacao;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * API de domínios do Resend ({@code /domains}), fora de transação. Tempo máximo curto, sem redirecionamento (a chave iria
 * junto) e resposta limitada. A chave só vai no cabeçalho {@code Authorization}.
 */
@Component
class ResendDominiosCliente implements ProvedorDeDominios {

    private static final int LIMITE_DA_RESPOSTA = 64 * 1024;
    private static final int LIMITE_DE_REGISTROS = 20;
    /** O id entra no caminho da URL: só o que um id do provedor tem. */
    private static final Pattern ID = Pattern.compile("^[A-Za-z0-9_-]{1,80}$");

    private final DominioDeEmailProperties propriedades;
    private final HttpClient http;
    private final JsonMapper json = new JsonMapper();

    ResendDominiosCliente(DominioDeEmailProperties propriedades) {
        this.propriedades = propriedades;
        this.http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(propriedades.timeoutSegundos()))
                .followRedirects(HttpClient.Redirect.NEVER).build();
    }

    @Override
    public DominioNoProvedor criar(String dominio) {
        // Sem rastreio de abertura e de clique: o e-mail do aluno não é acompanhado.
        String corpo = json.writeValueAsString(Map.of("name", dominio, "open_tracking", false, "click_tracking", false));
        return ler(chamar(base("/domains").header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(corpo))));
    }

    @Override
    public DominioNoProvedor obter(String id) {
        return ler(chamar(base(caminho(id)).GET()));
    }

    @Override
    public void verificar(String id) {
        chamar(base(caminho(id) + "/verify").POST(HttpRequest.BodyPublishers.noBody()));
    }

    @Override
    public void apagar(String id) {
        try {
            chamar(base(caminho(id)).DELETE());
        } catch (FalhaNoProvedor e) {
            if (e.falha() != Falha.NAO_ENCONTRADO) {
                throw e;
            }
        }
    }

    private static String caminho(String id) {
        if (!ID.matcher(id).matches()) {
            throw new FalhaNoProvedor(Falha.INDISPONIVEL, "ID_INVALIDO");
        }
        return "/domains/" + id;
    }

    private HttpRequest.Builder base(String caminho) {
        return HttpRequest.newBuilder(URI.create(propriedades.resendUrl() + caminho))
                .timeout(Duration.ofSeconds(propriedades.timeoutSegundos()))
                .header("Accept", "application/json")
                .header("User-Agent", "overtraining-api")
                .header("Authorization", "Bearer " + propriedades.resendApiKey());
    }

    private DominioNoProvedor ler(JsonNode d) {
        String id = d.path("id").asString("");
        if (!ID.matcher(id).matches()) {
            throw new FalhaNoProvedor(Falha.INDISPONIVEL, "RESPOSTA_INVALIDA");
        }
        List<RegistroDns> registros = new ArrayList<>();
        for (JsonNode r : d.path("records")) {
            if (registros.size() == LIMITE_DE_REGISTROS) {
                break;
            }
            JsonNode prioridade = r.path("priority");
            registros.add(new RegistroDns(r.path("record").asString(""), r.path("type").asString(""),
                    r.path("name").asString(""), r.path("value").asString(""),
                    prioridade.isNumber() ? prioridade.asInt() : null, "verified".equals(r.path("status").asString(""))));
        }
        // "not_started", "pending", "temporary_failure" e o que aparecer de novo: ainda não dá para enviar.
        Situacao situacao = switch (d.path("status").asString("")) {
            case "verified" -> Situacao.VERIFICADO;
            case "failed" -> Situacao.FALHOU;
            default -> Situacao.PENDENTE;
        };
        return new DominioNoProvedor(id, situacao, List.copyOf(registros));
    }

    private JsonNode chamar(HttpRequest.Builder pedido) {
        int status;
        byte[] corpo;
        try {
            HttpResponse<InputStream> resposta = http.send(pedido.build(), HttpResponse.BodyHandlers.ofInputStream());
            status = resposta.statusCode();
            try (InputStream entrada = resposta.body()) {
                corpo = entrada.readNBytes(LIMITE_DA_RESPOSTA);
            }
        } catch (IOException e) {
            throw new FalhaNoProvedor(Falha.INDISPONIVEL, e.getClass().getSimpleName());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new FalhaNoProvedor(Falha.INDISPONIVEL, "InterruptedException");
        }
        JsonNode lido;
        try {
            lido = json.readTree(corpo);
        } catch (RuntimeException e) {
            throw new FalhaNoProvedor(Falha.INDISPONIVEL, "HTTP_" + status);
        }
        if (status / 100 == 2) {
            return lido;
        }
        // "The x domain has been registered already." vem como erro de validação: o texto é o que o distingue.
        Falha falha = lido.path("message").asString("").contains("registered already") ? Falha.JA_REGISTRADO
                : status == 404 ? Falha.NAO_ENCONTRADO
                : status == 422 ? Falha.RECUSADO : Falha.INDISPONIVEL;
        throw new FalhaNoProvedor(falha, "HTTP_" + status);
    }
}
