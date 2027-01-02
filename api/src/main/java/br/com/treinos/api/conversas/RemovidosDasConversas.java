package br.com.treinos.api.conversas;

import br.com.treinos.api.whatsapp.NumeroDoWhatsApp;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HexFormat;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * Histórico de quem foi removido (anonimização, "Excluir minha conta", "Apagar conversa") não volta. Guarda só o hash com chave do
 * telefone ou do id de usuário, por consultoria, nunca o número. Assina com o segredo do login (existe sempre, mesmo sem as chaves
 * das conversas) e com cada chave das conversas.
 */
@Component
class RemovidosDasConversas {

    private static final Pattern TELEFONE = Pattern.compile("[+0-9() .-]+");

    private final FilaDasConversas fila;
    private final List<SecretKeySpec> chaves = new ArrayList<>();

    RemovidosDasConversas(FilaDasConversas fila, ConversasProperties propriedades,
                          @Value("${plataforma.auth.jwt.secret}") String segredoDoLogin) {
        this.fila = fila;
        for (String chave : (segredoDoLogin + "," + propriedades.chaves()).split(",", -1)) {
            if (!chave.isBlank()) {
                chaves.add(new SecretKeySpec(chave.strip().getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            }
        }
    }

    /** Na transação de quem apaga. {@code contatos}: telefones (só dígitos ou como no cadastro) e ids de usuário. */
    void guardar(UUID consultoriaId, Collection<String> contatos) {
        Set<String> valores = new LinkedHashSet<>();
        for (String contato : contatos) {
            if (contato == null || contato.isBlank()) {
                continue;
            }
            if (!TELEFONE.matcher(contato).matches()) {
                valores.add(contato);
                continue;
            }
            String digitos = contato.replaceAll("\\D", "");
            if (digitos.length() >= 8) {
                valores.addAll(NumeroDoWhatsApp.variantes(digitos));
                valores.add(finalDe(digitos));
            }
        }
        fila.guardarRemovidos(consultoriaId, valores.stream().flatMap(v -> marcas(consultoriaId, v)).toList());
    }

    /**
     * {@code guardadas}: as de {@link FilaDasConversas#removidos}. {@code telefone}: só dígitos, com DDI. {@code peloFinal}: vale
     * também o mesmo final de 8 dígitos (só para descartar histórico).
     */
    boolean removido(Set<String> guardadas, UUID consultoriaId, String telefone, String usuario, boolean peloFinal) {
        if (guardadas.isEmpty()) {
            return false;
        }
        List<String> valores = new ArrayList<>();
        if (telefone != null) {
            valores.addAll(NumeroDoWhatsApp.variantes(telefone));
            if (peloFinal && telefone.length() >= 8) {
                valores.add(finalDe(telefone));
            }
        }
        if (usuario != null) {
            valores.add(usuario);
        }
        return valores.stream().flatMap(v -> marcas(consultoriaId, v)).anyMatch(guardadas::contains);
    }

    private static String finalDe(String digitos) {
        return "*" + digitos.substring(digitos.length() - 8);
    }

    private Stream<String> marcas(UUID consultoriaId, String valor) {
        byte[] dado = (consultoriaId + ":whatsapp-removido:" + valor).getBytes(StandardCharsets.UTF_8);
        return chaves.stream().map(chave -> {
            try {
                Mac mac = Mac.getInstance("HmacSHA256");
                mac.init(chave);
                return HexFormat.of().formatHex(mac.doFinal(dado));
            } catch (GeneralSecurityException e) {
                throw new IllegalStateException("HmacSHA256 indisponível", e);
            }
        });
    }
}
