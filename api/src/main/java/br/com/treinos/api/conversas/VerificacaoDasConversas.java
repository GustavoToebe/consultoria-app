package br.com.treinos.api.conversas;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/**
 * Na subida, só com as conversas ligadas: as chaves configuradas precisam cobrir o que já está cifrado (token, texto, evento e nome de arquivo).
 * Sem isso a API não sobe, em vez de mostrar conversa sem texto ou recusar envio depois.
 */
@Component
class VerificacaoDasConversas implements ApplicationRunner {

    private final ConversasProperties propriedades;
    private final CifraDasConversas cifra;
    private final FilaDasConversas fila;

    VerificacaoDasConversas(ConversasProperties propriedades, CifraDasConversas cifra, FilaDasConversas fila) {
        this.propriedades = propriedades;
        this.cifra = cifra;
        this.fila = fila;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (propriedades.habilitado() && fila.idsDasChavesGravadas().stream().anyMatch(id -> !cifra.idsDasChaves().contains(id))) {
            throw new IllegalStateException("Há conversa do WhatsApp cifrada com uma chave que não está em "
                    + "TREINOS_WHATSAPP_CONVERSAS_CHAVES. Mantenha a chave antiga na lista até recifrar o que existe.");
        }
    }
}
