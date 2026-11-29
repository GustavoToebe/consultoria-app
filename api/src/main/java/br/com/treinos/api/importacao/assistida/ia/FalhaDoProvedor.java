package br.com.treinos.api.importacao.assistida.ia;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.http.HttpResponse;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Falha de uma chamada ao provedor de IA. {@link FalhaPassageiraDoProvedor} vale uma nova tentativa;
 * {@link FalhaDefinitivaDoProvedor} (4xx, recusa, evento de erro que não passa sozinho) não. O {@link Detalhe} é só
 * para o log de uso do roteador: nunca vai à mensagem da exceção nem ao app.
 */
abstract class FalhaDoProvedor extends IllegalStateException {

    private static final long serialVersionUID = 1L;

    private final transient Detalhe detalhe;

    FalhaDoProvedor(String mensagem, Detalhe detalhe) {
        super(mensagem);
        this.detalhe = detalhe;
    }

    /** O que o provedor disse do erro; nulo quando a resposta não trouxe nada aproveitável. */
    Detalhe detalhe() {
        return detalhe;
    }

    /**
     * Tipo do erro e id do pedido (para abrir chamado) sempre; a mensagem do provedor só até {@link #MAXIMO_DA_MENSAGEM}
     * caracteres e numa linha. Tudo fica fora do texto da exceção: a mensagem do provedor pode, em tese, repetir o que
     * foi enviado (dado do aluno), então o log é o único destino e o corte limita o que dela chega lá.
     */
    record Detalhe(String tipo, String requestId, String mensagem) {

        static final int MAXIMO_DA_MENSAGEM = 200;
        private static final int MAXIMO_DO_CORPO = 20_000;
        private static final JsonMapper JSON = JsonMapper.builder().build();
        private static final Pattern TIPO = Pattern.compile("[a-z_]{1,40}");
        private static final Pattern ID_DO_PEDIDO = Pattern.compile("[A-Za-z0-9_-]{1,64}");

        /** Tipo só no formato conhecido da Anthropic ({@code invalid_request_error}); o resto vira nulo. */
        static Detalhe doTipo(String tipo) {
            return new Detalhe(tipo != null && TIPO.matcher(tipo).matches() ? tipo : null, null, null);
        }

        /** Lê o cabeçalho {@code request-id} e o {@code error} do corpo; corpo ilegível deixa só o id (nunca falha). */
        static Detalhe doClaude(HttpResponse<?> resposta) {
            String id = resposta.headers().firstValue("request-id")
                    .or(() -> resposta.headers().firstValue("x-request-id"))
                    .filter(v -> ID_DO_PEDIDO.matcher(v).matches()).orElse(null);
            String tipo = null;
            String mensagem = null;
            try {
                JsonNode erro = JSON.readTree(corpo(resposta)).path("error");
                tipo = doTipo(erro.path("type").asText(null)).tipo();
                String texto = erro.path("message").asText(null);
                if (texto != null) {
                    String umaLinha = texto.replaceAll("\\p{Cntrl}+", " ").strip();
                    mensagem = umaLinha.length() > MAXIMO_DA_MENSAGEM
                            ? umaLinha.substring(0, MAXIMO_DA_MENSAGEM) : umaLinha;
                }
            } catch (RuntimeException e) {
                // corpo que não é JSON: fica só o request-id
            }
            return new Detalhe(tipo, id, mensagem);
        }

        private static String corpo(HttpResponse<?> resposta) {
            Object corpo = resposta.body();
            String texto = corpo instanceof Stream<?> linhas
                    ? linhas.limit(100).map(String::valueOf).collect(Collectors.joining("\n"))
                    : String.valueOf(corpo);
            return texto.length() > MAXIMO_DO_CORPO ? texto.substring(0, MAXIMO_DO_CORPO) : texto;
        }
    }
}
