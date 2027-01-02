package br.com.treinos.api.conversas;

import br.com.treinos.api.security.CifraAesGcm;
import org.springframework.stereotype.Component;

import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/** A cifra das conversas (token, texto e evento do webhook), com a consultoria como dado associado. */
@Component
class CifraDasConversas {

    private final CifraAesGcm cifra;

    CifraDasConversas(ConversasProperties propriedades) {
        this.cifra = new CifraAesGcm("consultoria:whatsapp-conversas:", propriedades.chaves(), propriedades.chaveAtiva(),
                "TREINOS_WHATSAPP_CONVERSAS_CHAVES", "TREINOS_WHATSAPP_CONVERSAS_CHAVE_ATIVA");
    }

    String cifrar(UUID consultoriaId, String texto) {
        Objects.requireNonNull(consultoriaId); // sem ela o texto é gravado e nunca mais abre
        return texto == null ? null : cifra.cifrar(consultoriaId, texto);
    }

    /** Nulo se não há o que ler ou se a chave não abre: quem lê mostra a mensagem sem o texto, nunca um erro com conteúdo. */
    String decifrar(UUID consultoriaId, String cifrado) {
        if (cifrado == null) {
            return null;
        }
        try {
            return cifra.decifrar(consultoriaId, cifrado);
        } catch (CifraAesGcm.Falha e) {
            return null;
        }
    }

    Set<String> idsDasChaves() {
        return cifra.idsDasChaves();
    }
}
