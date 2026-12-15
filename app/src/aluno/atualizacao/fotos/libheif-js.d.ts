/** O pacote não traz os tipos da parte em JavaScript: só o que `abrirNoNavegador.web` usa. */
declare module 'libheif-js' {
  interface HeifImage {
    is_primary(): boolean;
    get_width(): number;
    get_height(): number;
    display(destino: ImageData, pronto: (imagem: ImageData | null) => void): void;
    free(): void;
  }
  const libheif: {
    HeifDecoder: new () => { decoder: unknown; decode(arquivo: Uint8Array): HeifImage[] };
    heif_context_free(contexto: unknown): void;
  };
  export default libheif;
}
