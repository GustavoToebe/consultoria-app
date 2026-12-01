package br.com.treinos.api.fotos;

import java.util.List;
import java.util.UUID;

/**
 * Nome do objeto no bucket: {@code consultorias/<consultoriaId>/fotos/<fotoId>.jpg}. O id da consultoria vem sempre do banco
 * (da linha do aluno ou da própria foto), nunca do cliente. Só UUIDs: nenhum nome, e-mail ou arquivo de pessoa vai para o
 * bucket. O prefixo por consultoria permite apagar tudo dela de uma vez ({@link #prefixoDaConsultoria}), por exemplo quando
 * a consultoria sai.
 */
final class ChaveDeFoto {

    private ChaveDeFoto() {
    }

    static String prefixoDaConsultoria(UUID consultoriaId) {
        return "consultorias/" + consultoriaId + "/";
    }

    static String de(UUID consultoriaId, UUID fotoId) {
        return prefixoDaConsultoria(consultoriaId) + "fotos/" + fotoId + ".jpg";
    }

    /** Mídia do treino concluído: {@code consultorias/<consultoriaId>/treino/<midiaId>.jpg} (foto) ou {@code .mp4} (vídeo). */
    static String deTreino(UUID consultoriaId, UUID midiaId, String extensao) {
        return prefixoDaConsultoria(consultoriaId) + "treino/" + midiaId + "." + extensao;
    }

    /**
     * As duas chaves possíveis de uma mídia do treino. A fila de remoção só guarda o id (sem o tipo), então quem apaga tenta as duas
     * (apagar o que não existe não é erro).
     */
    static List<String> deTreinoTodas(UUID consultoriaId, UUID midiaId) {
        return List.of(deTreino(consultoriaId, midiaId, "jpg"), deTreino(consultoriaId, midiaId, "mp4"));
    }
}
