package br.com.treinos.api.conversas;

import br.com.treinos.api.conversas.ConversasDtos.Situacao;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

import java.time.Instant;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * O {@code account_update} da Meta nas conexões das conversas. Quem chama (o webhook) já conferiu a assinatura e a chave. Nada
 * do corpo vai a log; só se gravam códigos conhecidos.
 */
@Component
public class EventosDaContaDaMeta {

    private static final Pattern CONTA = Pattern.compile("^[0-9]{5,40}$");
    private static final Set<String> MOTIVOS_DA_REMOCAO = Set.of("ACCOUNT_DISCONNECTED", "BUSINESS_DOWNGRADE", "CHANGE_NUMBER",
            "COMPANION_INACTIVITY", "PRIMARY_INACTIVITY", "USER_RE_REGISTERED");

    private final EventosDaContaRepositorio repositorio;

    EventosDaContaDaMeta(EventosDaContaRepositorio repositorio) {
        this.repositorio = repositorio;
    }

    /** {@code entrada} é um item de {@code entry}; {@code valor}, o {@code value} da mudança {@code account_update}. */
    public void aplicar(JsonNode entrada, JsonNode valor) {
        // No PARTNER_REMOVED o entry.id é o parceiro e a conta vem em waba_info; nos outros formatos é o próprio entry.id.
        String conta = valor.path("waba_info").path("waba_id").asString("");
        if (conta.isEmpty()) {
            conta = entrada.path("id").asString("");
        }
        if (!CONTA.matcher(conta).matches()) {
            return;
        }
        long hora = entrada.path("time").asLong(0);
        Instant quando = hora > 0 ? Instant.ofEpochSecond(hora) : Instant.now();
        String evento = valor.path("event").asString("");
        switch (evento) {
            case "PARTNER_REMOVED" -> {
                String motivo = valor.path("disconnection_info").path("reason").asString("");
                // A conta pode ter vários números: com o número no evento, só a conexão dele cai.
                repositorio.desconectar(conta, valor.path("phone_number").asString("").replaceAll("\\D", ""),
                        MOTIVOS_DA_REMOCAO.contains(motivo) ? motivo : evento, quando);
            }
            case "ACCOUNT_DELETED" -> repositorio.desconectar(conta, "", evento, quando);
            // Offboarded guarda o token: a mesma conta pode voltar (ACCOUNT_RECONNECTED).
            case "ACCOUNT_OFFBOARDED", "ACCOUNT_RESTRICTION", "ACCOUNT_VIOLATION" ->
                    repositorio.mudarSituacao(conta, Situacao.ATENCAO, evento, quando);
            case "DISABLED_UPDATE" -> {
                boolean voltou = "REINSTATE".equals(valor.path("ban_info").path("waba_ban_state").asString(""));
                repositorio.mudarSituacao(conta, voltou ? Situacao.CONECTADA : Situacao.ATENCAO, voltou ? null : evento, quando);
            }
            case "ACCOUNT_RECONNECTED" -> repositorio.mudarSituacao(conta, Situacao.CONECTADA, null, quando);
            default -> {
                // Os outros eventos (preço, anúncios, certificação...) não mudam a conexão.
            }
        }
    }
}
