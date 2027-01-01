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

    /** Vídeo de tentativa de campeonato: {@code consultorias/<consultoriaId>/campeonato/<videoId>.mp4} (o id é do servidor). */
    static String deCampeonato(UUID consultoriaId, UUID videoId) {
        return prefixoDaConsultoria(consultoriaId) + "campeonato/" + videoId + ".mp4";
    }

    /** Vídeo do treinador num exercício (e o envio dele ainda não conferido): {@code consultorias/<c>/exercicios/<id>.mp4}. */
    static String deExercicio(UUID consultoriaId, UUID videoId) {
        return prefixoDaConsultoria(consultoriaId) + "exercicios/" + videoId + ".mp4";
    }

    /** Original do exame de sangue: {@code consultorias/<consultoriaId>/exames/<arquivoId>.pdf|jpg} (o id do arquivo do laudo; só UUIDs). */
    static String deExame(UUID consultoriaId, UUID arquivoId, String extensao) {
        return prefixoDaConsultoria(consultoriaId) + "exames/" + arquivoId + "." + extensao;
    }

    /** As duas chaves possíveis do arquivo do laudo: a fila de remoção só guarda o id, então quem apaga tenta as duas. */
    static List<String> deExameTodas(UUID consultoriaId, UUID arquivoId) {
        return List.of(deExame(consultoriaId, arquivoId, "pdf"), deExame(consultoriaId, arquivoId, "jpg"));
    }

    /** Comprovante de um lançamento do financeiro (o id é do servidor). */
    static String deComprovante(UUID consultoriaId, UUID id, String extensao) {
        return prefixoDaConsultoria(consultoriaId) + "comprovantes/" + id + "." + extensao;
    }

    static List<String> deComprovanteTodas(UUID consultoriaId, UUID id) {
        return List.of(deComprovante(consultoriaId, id, "pdf"), deComprovante(consultoriaId, id, "jpg"));
    }
}
