import {
  formatoPelaAssinatura, MEGAPIXELS_MAXIMOS_HEIC, medidasReduzidas, MENSAGEM_FORMATO_NAO_ACEITO, MENSAGEM_FOTO_NAO_LIDA,
  MENSAGEM_HEIC_GRANDE,
} from '../../../dominio/fotosAtualizacao';
import type { ArquivoEscolhido, FotoAberta } from './abrirNoNavegador';
import { FotoRecusada } from './prepararFoto';

/**
 * Web: a foto que o navegador não abre sozinho. O Chrome (computador e Android) não lê HEIC, o padrão das câmeras da
 * Samsung e do iPhone: ela é decodificada aqui, NO APARELHO, pelo libheif em JavaScript puro (sem WebAssembly nem
 * `eval`, que a CSP de produção barra), carregado só quando aparece uma HEIC. A imagem sai já reduzida a `ladoMaximo`
 * (girada pelo `irot` da própria foto, que o libheif aplica) e passa pelo `prepararFoto`, que reencoda em JPEG sem EXIF.
 * O que o navegador já abre (JPEG, PNG, e HEIC no Safari) volta como veio.
 */
export async function abrirNoNavegador(asset: ArquivoEscolhido, ladoMaximo: number): Promise<FotoAberta> {
  if (asset.width > 0 && asset.height > 0) return { uri: asset.uri, width: asset.width, height: asset.height, liberar: () => undefined };
  if (!asset.file) throw new FotoRecusada(MENSAGEM_FOTO_NAO_LIDA, 'leitura');
  const formato = formatoPelaAssinatura(new Uint8Array(await asset.file.slice(0, 64).arrayBuffer()));
  // Formato que o navegador lê mas não abriu: arquivo estragado.
  if (formato && formato !== 'heif') throw new FotoRecusada(MENSAGEM_FOTO_NAO_LIDA, 'leitura');
  if (!formato) throw new FotoRecusada(MENSAGEM_FORMATO_NAO_ACEITO, 'formato');
  return decodificarHeif(asset.file, ladoMaximo);
}

async function decodificarHeif(arquivo: Blob, ladoMaximo: number): Promise<FotoAberta> {
  const { default: libheif } = await import('libheif-js');
  const decoder = new libheif.HeifDecoder();
  const imagens = decoder.decode(new Uint8Array(await arquivo.arrayBuffer()));
  try {
    const imagem = imagens.find((i) => i.is_primary()) ?? imagens[0];
    if (!imagem) throw new FotoRecusada(MENSAGEM_FOTO_NAO_LIDA, 'leitura');
    const largura = imagem.get_width();
    const altura = imagem.get_height();
    if (largura * altura > MEGAPIXELS_MAXIMOS_HEIC * 1_000_000) throw new FotoRecusada(MENSAGEM_HEIC_GRANDE, 'grande');
    const pixels = new ImageData(largura, altura);
    const pronta = await new Promise<ImageData | null>((resolve) => imagem.display(pixels, resolve));
    if (!pronta) throw new FotoRecusada(MENSAGEM_FOTO_NAO_LIDA, 'leitura');
    const { width, height } = medidasReduzidas(largura, altura, ladoMaximo);
    const reduzida = await createImageBitmap(pronta, { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')?.drawImage(reduzida, 0, 0);
    reduzida.close();
    // PNG: sem perda no meio do caminho; o JPEG final é do `prepararFoto`. O canvas não grava metadados.
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!png) throw new FotoRecusada(MENSAGEM_FOTO_NAO_LIDA, 'leitura');
    const uri = URL.createObjectURL(png);
    return { uri, width, height, liberar: () => URL.revokeObjectURL(uri) };
  } finally {
    for (const i of imagens) i.free();
    if (decoder.decoder) libheif.heif_context_free(decoder.decoder);
  }
}
