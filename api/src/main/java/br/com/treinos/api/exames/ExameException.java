package br.com.treinos.api.exames;

import br.com.plataforma.comum.web.ApiException;
import org.springframework.http.HttpStatus;

/** Recusas do exame; a mensagem nunca repete valor, nome de marcador nem nada do laudo. */
public class ExameException extends ApiException {

    private ExameException(HttpStatus status, String mensagem, String codigo) {
        super(status, mensagem, codigo);
    }

    public static ExameException jaConferido() {
        return new ExameException(HttpStatus.CONFLICT,
                "O treinador já conferiu este exame. Peça a ele para corrigir qualquer valor.", "EXAME_CONFERIDO");
    }

    public static ExameException arquivoInvalido() {
        return new ExameException(HttpStatus.UNPROCESSABLE_CONTENT,
                "Envie o laudo em PDF ou em foto JPEG, com até 10 MB.", "EXAME_ARQUIVO_INVALIDO");
    }

    /** O arquivo passou de {@link RegrasDoExame#ARQUIVO_BYTES_MAXIMO}; 413 como o corpo grande demais do resto da API. */
    public static ExameException arquivoGrande() {
        return new ExameException(HttpStatus.CONTENT_TOO_LARGE, "O arquivo passa de 10 MB.", "EXAME_ARQUIVO_GRANDE");
    }

    public static ExameException limiteDeArquivos() {
        return new ExameException(HttpStatus.UNPROCESSABLE_CONTENT,
                "Use até " + RegrasDoExame.ARQUIVOS_POR_EXAME + " arquivos por exame.", "EXAME_ARQUIVOS_LIMITE");
    }

    public static ExameException semArquivo() {
        return new ExameException(HttpStatus.UNPROCESSABLE_CONTENT,
                "Este exame ainda não tem arquivo para ler.", "EXAME_SEM_ARQUIVO");
    }

    /** A soma dos arquivos passou de {@link RegrasDoExame#LEITURA_BYTES_MAXIMO}. */
    public static ExameException leituraGrande() {
        return new ExameException(HttpStatus.UNPROCESSABLE_CONTENT,
                "O laudo passa de 20 MB, o limite da leitura automática. Preencha os valores à mão.", "EXAME_LEITURA_GRANDE");
    }

    public static ExameException limiteDeExames() {
        return new ExameException(HttpStatus.UNPROCESSABLE_CONTENT,
                "Este aluno chegou ao limite de exames cadastrados.", "EXAME_LIMITE");
    }

    public static ExameException leituraIndisponivel() {
        return new ExameException(HttpStatus.SERVICE_UNAVAILABLE,
                "A leitura automática do laudo não está disponível. Preencha os valores à mão.", "EXAME_LEITURA_INDISPONIVEL");
    }

    public static ExameException leituraFalhou() {
        return new ExameException(HttpStatus.SERVICE_UNAVAILABLE,
                "Não foi possível ler o laudo agora. Tente de novo ou preencha os valores à mão.", "EXAME_LEITURA_FALHOU");
    }
}
