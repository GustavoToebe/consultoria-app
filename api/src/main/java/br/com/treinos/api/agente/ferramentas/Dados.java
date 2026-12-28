package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.agente.ValidadorDaResposta;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.UUID;
import java.util.regex.Pattern;

/** Ajudantes de leitura da entrada do modelo e de montagem do resultado. */
public final class Dados {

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
            UUID id = UUID.fromString(t);
            // o fromString aceita grupos curtos ("1-1-1-1-1"): só a forma canônica vale
            if (id.toString().equalsIgnoreCase(t)) return id;
        } catch (IllegalArgumentException e) {
            // cai no erro abaixo
        }
        throw new ErroDaFerramenta("O campo '" + campo + "' não é um identificador válido.");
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

    /**
     * Texto curto opcional: até {@code maximo} caracteres e nenhum de controle; fora disso é {@link ErroDaFerramenta} (o esquema
     * do modelo não basta).
     */
    public static String textoAte(JsonNode entrada, String campo, int maximo) {
        return limitado(entrada, campo, maximo, false);
    }

    /** Como {@link #textoAte}, para texto longo: só a quebra de linha passa. */
    public static String textoLongoAte(JsonNode entrada, String campo, int maximo) {
        return limitado(entrada, campo, maximo, true);
    }

    private static String limitado(JsonNode entrada, String campo, int maximo, boolean comQuebra) {
        String t = texto(entrada, campo);
        if (t == null) return null;
        if (t.length() > maximo) throw new ErroDaFerramenta("O campo '" + campo + "' pode ter no máximo " + maximo + " caracteres.");
        if (t.chars().anyMatch(c -> Character.isISOControl(c) && !(comQuebra && c == '\n'))) {
            throw new ErroDaFerramenta("O campo '" + campo + "' tem caractere não permitido.");
        }
        return t;
    }

    /** Texto que o modelo escreve no plano passa pela mesma checagem da resposta; o que a pessoa escreveu é conhecido. */
    static void conferirTextoDoModelo(ContextoDoAgente ctx, String... textos) {
        for (String t : textos) {
            if (t != null && ValidadorDaResposta.temDadoEstranho(t, ctx.textoDoTurno())) {
                throw new ErroDaFerramenta("O texto tem estimativa de gordura, ou endereço, contato, documento ou identificador que a "
                        + "pessoa não escreveu. Nada foi preparado.");
            }
        }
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
}
