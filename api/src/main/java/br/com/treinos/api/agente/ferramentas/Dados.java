package br.com.treinos.api.agente.ferramentas;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;

/** Ajudantes de leitura da entrada do modelo e de montagem do resultado. */
public final class Dados {

    private static final int PROBLEMAS_MAXIMOS = 20;
    private static final JsonMapper JSON = JsonMapper.builder().build();
    // abertura ou fechamento da tag, em qualquer caixa, com espaços e atributos ("</ DADOS_do_sistema >"): nenhuma variante passa
    private static final Pattern TAG_DO_ENVELOPE = Pattern.compile("<\\s*(/?)\\s*dados_do_sistema[^>]*>", Pattern.CASE_INSENSITIVE);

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

    /** Inteiro opcional dentro de [minimo, maximo]; fora disso (ou fracionário) é {@link ErroDaFerramenta} e nada é gravado. */
    public static Integer inteiroNaFaixa(JsonNode entrada, String campo, int minimo, int maximo) {
        JsonNode n = entrada == null ? null : entrada.get(campo);
        if (n == null || n.isNull()) return null;
        if (!n.isIntegralNumber() || !n.canConvertToInt() || n.asInt() < minimo || n.asInt() > maximo) {
            throw new ErroDaFerramenta("O campo '" + campo + "' deve ser um número inteiro de " + minimo + " a " + maximo + ".");
        }
        return n.asInt();
    }

    /** Texto opcional de até {@code maximo} caracteres; maior que isso é {@link ErroDaFerramenta} (o esquema do modelo não basta). */
    public static String textoAte(JsonNode entrada, String campo, int maximo) {
        String t = texto(entrada, campo);
        if (t != null && t.length() > maximo) throw new ErroDaFerramenta("O campo '" + campo + "' pode ter no máximo " + maximo + " caracteres.");
        return t;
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
        String limpo = TAG_DO_ENVELOPE.matcher(conteudo).replaceAll(m -> "[" + m.group(1) + "dados_do_sistema]");
        return "<dados_do_sistema>" + limpo + "</dados_do_sistema>";
    }

    /** Neutraliza marcadores do envelope em texto livre vindo do banco (nome, observação) antes de ele entrar no JSON do resultado. */
    public static String neutro(String texto) {
        return texto == null ? null : TAG_DO_ENVELOPE.matcher(texto).replaceAll(m -> m.group(1).isEmpty() ? "[" : "]");
    }

    /**
     * Erros ou avisos do validador no resultado: os primeiros e quantos ficaram de fora. Plano com muito aviso não pode estourar o teto
     * e fazer uma alteração já gravada parecer que falhou.
     */
    public static void problemas(ObjectNode o, String campo, List<String> problemas) {
        ArrayNode a = o.putArray(campo);
        problemas.stream().limit(PROBLEMAS_MAXIMOS).forEach(p -> a.add(neutro(p)));
        if (problemas.size() > PROBLEMAS_MAXIMOS) a.add("e mais " + (problemas.size() - PROBLEMAS_MAXIMOS));
    }

    /** "caminho: mensagem" do validador; o que é de medicação e ergogênicos (dado sensível) não vai ao provedor. */
    public static String problema(String caminho, String mensagem) {
        return (caminho + mensagem).contains("ergog") ? "plano: há um item a conferir no editor." : caminho + ": " + mensagem;
    }
}
