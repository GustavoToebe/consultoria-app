package br.com.treinos.api.conversas;

import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * O que o webhook faz com uma mensagem: acha a consultoria pelo número, cifra o {@code value} e guarda na caixa, para a Meta ter a
 * resposta na hora. Número que não está conectado não é guardado. Quem chama já conferiu a assinatura e a chave e abriu a transação.
 */
@Component
public class RecebimentoDaMeta {

    private static final Pattern NUMERO = Pattern.compile("^[0-9]{5,40}$");
    private static final Set<String> CAMPOS = Set.of("messages", "smb_message_echoes", "history", "smb_app_state_sync");

    private final FilaDasConversas fila;
    private final CifraDasConversas cifra;
    private final JsonMapper json;

    RecebimentoDaMeta(FilaDasConversas fila, CifraDasConversas cifra, JsonMapper json) {
        this.fila = fila;
        this.cifra = cifra;
        this.json = json;
    }

    public void guardar(String campo, JsonNode valor) {
        if (!CAMPOS.contains(campo)) {
            return;
        }
        String numero = valor.path("metadata").path("phone_number_id").asString("");
        if (!NUMERO.matcher(numero).matches()) {
            return;
        }
        fila.consultoriaDoNumero(numero).ifPresent((UUID consultoria) ->
                fila.guardarEvento(consultoria, numero, campo, cifra.cifrar(consultoria, json.writeValueAsString(valor))));
    }
}
