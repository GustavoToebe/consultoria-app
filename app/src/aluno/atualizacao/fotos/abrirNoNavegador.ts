/** A foto como o seletor a entregou (o `ImagePickerAsset`; `file` só na web). */
export interface ArquivoEscolhido {
  uri: string;
  width: number;
  height: number;
  file?: Blob | null;
}

/** Uma foto que o manipulador abre; `liberar` solta o intermediário (só a web cria um). */
export interface FotoAberta { uri: string; width: number; height: number; liberar: () => void }

/**
 * Celular: o manipulador nativo já abre HEIC (Android 9 ou mais novo e iOS) e reencoda em JPEG sem EXIF. A web, que não
 * abre HEIC, tem a sua versão (`abrirNoNavegador.web.ts`).
 */
export async function abrirNoNavegador(asset: ArquivoEscolhido, _ladoMaximo: number): Promise<FotoAberta> {
  return { uri: asset.uri, width: asset.width, height: asset.height, liberar: () => undefined };
}
