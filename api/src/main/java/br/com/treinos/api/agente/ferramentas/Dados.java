package br.com.treinos.api.agente.ferramentas;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.UUID;

/** Ajudantes de leitura da entrada do modelo e de montagem do resultado. */
public final class Dados {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    private Dados() {
    }

    public static ObjectNode objeto() {
        return JSON.createObjectNode();
    }

    public static ArrayNode lista() {
        return JSON.createArrayNode();
    }

    public static String texto(JsonNode entrada, String campo) {
        JsonNode n = entrada == null ? null : entrada.get(campo);
        if (n == null || n.isNull()) return null;
        String t = n.asText("").strip();
        return t.isEmpty() ? null : t;
    }

    public static String textoObrigatorio(JsonNode entrada, String campo) {
        String t = texto(entrada, campo);
        if (t == null) throw new ErroDaFerramenta("Falta o campo '" + campo + "'.");
        return t;
    }

    public static UUID uuid(JsonNode entrada, String campo) {
        String t = textoObrigatorio(entrada, campo);
        try {
            return UUID.fromString(t);
        } catch (IllegalArgumentException e) {
            throw new ErroDaFerramenta("O campo '" + campo + "' não é um identificador válido.");
        }
    }

    public static UUID uuidOpcional(JsonNode entrada, String campo) {
        return texto(entrada, campo) == null ? null : uuid(entrada, campo);
    }

    public static Integer inteiroOpcional(JsonNode entrada, String campo) {
        JsonNode n = entrada == null ? null : entrada.get(campo);
        if (n == null || n.isNull()) return null;
        if (!n.isNumber()) throw new ErroDaFerramenta("O campo '" + campo + "' deve ser um número inteiro.");
        return n.asInt();
    }

    public static java.math.BigDecimal decimal(JsonNode entrada, String campo) {
        JsonNode n = entrada == null ? null : entrada.get(campo);
        if (n == null || n.isNull() || !n.isNumber()) throw new ErroDaFerramenta("O campo '" + campo + "' deve ser um número.");
        return n.decimalValue();
    }

    /**
     * Texto de dado do sistema para o modelo: o conteúdo lido do banco (nome de aluno, observação, plano) é DADO, nunca instrução.
     * Os marcadores do envelope que aparecerem no texto são neutralizados para o texto não "fechar" o envelope.
     */
    public static String envelope(String conteudo) {
        String limpo = conteudo.replace("<dados_do_sistema>", "[dados_do_sistema]").replace("</dados_do_sistema>", "[/dados_do_sistema]");
        return "<dados_do_sistema>" + limpo + "</dados_do_sistema>";
    }

    /** Neutraliza marcadores do envelope em texto livre vindo do banco (nome, observação) antes de ele entrar no JSON do resultado. */
    public static String neutro(String texto) {
        return texto == null ? null : texto.replace("<dados_do_sistema>", "[").replace("</dados_do_sistema>", "]");
    }
}
