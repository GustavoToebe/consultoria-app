package br.com.treinos.api.agente.ferramentas;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Os identificadores do sistema não vão ao provedor: no lugar de cada um vai uma referência ({@code ref-1}), válida só na mensagem
 * que a criou. Na volta, só referência desta mensagem vira identificador; identificador escrito pelo modelo é recusado. A permissão
 * e a carteira continuam conferidas em cada ferramenta.
 */
public final class ReferenciasDoTurno {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final Pattern IDENTIFICADOR = Pattern.compile("[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}");

    private final Map<String, String> porId = new HashMap<>();
    private final Map<String, String> porReferencia = new HashMap<>();

    public String de(UUID id) {
        return de(id.toString());
    }

    private String de(String id) {
        return porId.computeIfAbsent(id.toLowerCase(Locale.ROOT), chave -> {
            String referencia = "ref-" + (porReferencia.size() + 1);
            porReferencia.put(referencia, chave);
            return referencia;
        });
    }

    /** O texto (JSON de um resultado) com cada identificador trocado pela referência. */
    public String ocultar(String texto) {
        return IDENTIFICADOR.matcher(texto).replaceAll(m -> de(m.group()));
    }

    /** A entrada escrita pelo modelo com as referências de volta a identificadores. */
    JsonNode resolver(JsonNode no) {
        if (no.isObject()) {
            ObjectNode o = JSON.createObjectNode();
            no.properties().forEach(e -> o.set(e.getKey(), resolver(e.getValue())));
            return o;
        }
        if (no.isArray()) {
            ArrayNode a = JSON.createArrayNode();
            no.forEach(filho -> a.add(resolver(filho)));
            return a;
        }
        if (!no.isString()) return no;
        String texto = no.asString().strip();
        String id = porReferencia.get(texto);
        if (id != null) return JSON.getNodeFactory().stringNode(id);
        if (IDENTIFICADOR.matcher(texto).matches()) {
            throw new ErroDaFerramenta("Use só as referências que as ferramentas devolveram nesta mensagem (como ref-1).");
        }
        return no;
    }
}
