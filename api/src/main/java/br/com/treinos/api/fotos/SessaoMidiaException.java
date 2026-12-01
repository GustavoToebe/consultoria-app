package br.com.treinos.api.fotos;

import br.com.plataforma.comum.web.ApiException;
import org.springframework.http.HttpStatus;

/** Recusas da mídia do treino; a mensagem nunca repete nada do arquivo, do treino nem da pessoa. */
public class SessaoMidiaException extends ApiException {

    private SessaoMidiaException(HttpStatus status, String mensagem, String codigo) {
        super(status, mensagem, codigo);
    }

    static SessaoMidiaException limiteDeFotos() {
        return new SessaoMidiaException(HttpStatus.UNPROCESSABLE_CONTENT,
                "Este treino já tem o máximo de fotos.", "MIDIA_LIMITE");
    }

    static SessaoMidiaException limiteDeVideo() {
        return new SessaoMidiaException(HttpStatus.UNPROCESSABLE_CONTENT,
                "Este treino já tem um vídeo.", "MIDIA_LIMITE");
    }

    static SessaoMidiaException limiteDoDia() {
        return new SessaoMidiaException(HttpStatus.UNPROCESSABLE_CONTENT,
                "Você chegou ao limite de fotos e vídeos por dia. Tente de novo amanhã.", "MIDIA_LIMITE_DIARIO");
    }

    static SessaoMidiaException videoForaDosLimites() {
        return new SessaoMidiaException(HttpStatus.UNPROCESSABLE_CONTENT,
                "O vídeo precisa ser mp4 ou mov, ter de 1 a 30 segundos e até 25 MB.", "MIDIA_INVALIDA");
    }

    static SessaoMidiaException arquivoDeVideoInvalido() {
        return new SessaoMidiaException(HttpStatus.UNPROCESSABLE_CONTENT,
                "O arquivo enviado não é um vídeo mp4 ou mov válido.", "MIDIA_INVALIDA");
    }

    static SessaoMidiaException naoEnviada() {
        return new SessaoMidiaException(HttpStatus.CONFLICT,
                "O vídeo não chegou como esperado. Envie de novo.", "MIDIA_NAO_ENVIADA");
    }

    static SessaoMidiaException emUso() {
        return new SessaoMidiaException(HttpStatus.CONFLICT,
                "Este identificador de mídia já foi usado.", "MIDIA_EM_USO");
    }
}
