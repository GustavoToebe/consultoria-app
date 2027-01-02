package br.com.treinos.api.conversas;

import br.com.treinos.api.fotos.ArmazenamentoDeFotos;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

import java.util.UUID;

/**
 * A mídia das conversas no bucket privado das fotos ({@code TREINOS_FOTOS_HABILITADO}): chave
 * {@code consultorias/<consultoriaId>/mensagens/<midiaId>}, só UUIDs. O app sobe para a chave {@code .envio}; o servidor confere e
 * grava a definitiva, que a URL de envio não alcança. Chave e URL nunca vão a log.
 */
@Component
class BucketDeMidia {

    private final ObjectProvider<ArmazenamentoDeFotos> armazenamento;

    BucketDeMidia(ObjectProvider<ArmazenamentoDeFotos> armazenamento) {
        this.armazenamento = armazenamento;
    }

    boolean ligado() {
        return armazenamento.getIfAvailable() != null;
    }

    ArmazenamentoDeFotos exigir() {
        ArmazenamentoDeFotos bucket = armazenamento.getIfAvailable();
        if (bucket == null) {
            throw MidiaException.indisponivel();
        }
        return bucket;
    }

    static String chave(UUID consultoriaId, UUID midiaId) {
        return "consultorias/" + consultoriaId + "/mensagens/" + midiaId;
    }

    static String chaveDoEnvio(UUID consultoriaId, UUID midiaId) {
        return chave(consultoriaId, midiaId) + ".envio";
    }
}
