package br.com.treinos.api.contratos;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.comunicacao.tags.ImportadorDocx;
import br.com.treinos.api.contratos.ContratoDtos.ImportarDocxResponse;
import br.com.treinos.api.web.ValidacaoException;

import java.util.List;

/**
 * Delega a importação segura de {@code .docx} (OOXML) para {@link ImportadorDocx} (proteção contra Zip Bomb e XXE com
 * {@code SUPPORT_DTD=false}, {@code IS_SUPPORTING_EXTERNAL_ENTITIES=false} e {@code IS_REPLACING_ENTITY_REFERENCES=false}).
 */
final class ImportadorDocxContrato {

    static final int MAX_COMPRIMIDO_BYTES = 2 * 1024 * 1024;
    static final int MAX_DESCOMPRIMIDO_BYTES = 5 * 1024 * 1024;
    static final int MAX_ENTRADAS = 80;

    private ImportadorDocxContrato() { }

    static ImportarDocxResponse importar(String nomeArquivoOriginal, byte[] bytesDocx) {
        ImportadorDocx.ResultadoDocx resultado = ImportadorDocx.importar(nomeArquivoOriginal, bytesDocx);
        return new ImportarDocxResponse(resultado.nomeSugerido(), resultado.html());
    }

    static ValidacaoException docxInvalido() {
        return new ValidacaoException(
                "Não foi possível importar o arquivo .docx. Verifique se é um documento Word válido.",
                ImportadorDocx.CODIGO_ERRO,
                List.of(new ApiError.FieldError("arquivo", "Envie um arquivo .docx válido de até 2 MB.")));
    }
}
