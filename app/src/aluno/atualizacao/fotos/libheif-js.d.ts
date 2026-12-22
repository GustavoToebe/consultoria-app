/** O pacote não traz os tipos da parte em JavaScript: só o que `abrirNoNavegador.web` usa. */
declare module 'libheif-js' {
  interface HeifImage {
    /** O ponteiro da imagem na memória do libheif, para as funções da API em C (com `_` na frente). */
    handle: { $$: { ptr: number } };
    is_primary(): boolean;
    get_width(): number;
    get_height(): number;
    free(): void;
  }
  const libheif: {
    HeifDecoder: new () => { decoder: unknown; decode(arquivo: Uint8Array): HeifImage[] };
    heif_context_free(contexto: unknown): void;
    /** A memória do libheif: trocada quando ela cresce, então nunca guardar entre chamadas. */
    HEAPU8: Uint8Array;
    HEAPU32: Uint32Array;
    _malloc(bytes: number): number;
    _free(ponteiro: number): void;
    /** As que devolvem `heif_error` em C o escrevem no primeiro ponteiro (o código é o primeiro inteiro; 0 = deu certo). */
    _heif_image_handle_get_image_tiling(erro: number, imagem: number, jaGirada: number, saida: number): void;
    _heif_image_handle_decode_image_tile(
      erro: number, imagem: number, saida: number, espacoDeCor: number, formato: number, opcoes: number, coluna: number, linha: number
    ): void;
    _heif_image_get_width(bloco: number, canal: number): number;
    _heif_image_get_height(bloco: number, canal: number): number;
    _heif_image_get_plane_readonly(bloco: number, canal: number, passo: number): number;
    _heif_image_release(bloco: number): void;
  };
  export default libheif;
}
