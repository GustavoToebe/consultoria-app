package br.com.treinos.api.agente.fontes;

/**
 * A imagem avulsa que vai à leitura com IA (o print de "Trazer um link ou print" dos posts) pelo mesmo caminho das fontes: só JPG
 * ou PNG pelos primeiros bytes, com os mesmos tetos de arquivo e de pixels, reduzida e sem metadados. Nada é gravado.
 */
public final class ImagemParaLeitura {

    private ImagemParaLeitura() {
    }

    /** O JPEG a enviar. 422 {@code FONTE_FORMATO_NAO_ACEITO}, {@code FONTE_GRANDE_DEMAIS} ou {@code FONTE_ILEGIVEL}. */
    public static byte[] jpeg(byte[] bytes) {
        // Antes de abrir: PDF, Word e planilha nem chegam aos extratores.
        if (bytes == null || bytes.length < 4 || !((bytes[0] == (byte) 0xFF && bytes[1] == (byte) 0xD8)
                || (bytes[0] == (byte) 0x89 && bytes[1] == 'P' && bytes[2] == 'N' && bytes[3] == 'G'))) {
            throw LeitorDaFonte.recusa("FONTE_FORMATO_NAO_ACEITO", "Envie o print em JPG ou PNG.");
        }
        return LeitorDaFonte.ler("print.jpg", bytes).paraProvedor();
    }
}
