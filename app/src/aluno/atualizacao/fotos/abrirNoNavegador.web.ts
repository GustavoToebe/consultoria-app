import {
  formatoPelaAssinatura, MEGAPIXELS_MAXIMOS_HEIC, medidasReduzidas, MENSAGEM_FORMATO_NAO_ACEITO, MENSAGEM_FOTO_NAO_LIDA,
  MENSAGEM_HEIC_GRANDE,
} from '../../../dominio/fotosAtualizacao';
import { fatorDosBlocos, reduzirBloco } from '../../../dominio/blocosDaFoto';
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

// Constantes da API em C do libheif (`heif_colorspace_RGB`, `heif_chroma_interleaved_RGBA`, `heif_channel_interleaved`).
const RGB = 1;
const RGBA_INTERCALADO = 11;
const CANAL_INTERCALADO = 10;

/**
 * Decodifica bloco a bloco (22/12): as câmeras gravam a HEIC em blocos de 512 px, e cada um é reduzido e solto antes do
 * próximo. A imagem inteira de uma foto de 50 MP pedia centenas de MB de uma vez, que o navegador do celular pode negar.
 * HEIC gravada sem blocos vem como um bloco só, do tamanho da foto.
 */
async function decodificarHeif(arquivo: Blob, ladoMaximo: number): Promise<FotoAberta> {
  const { default: libheif } = await import('libheif-js');
  const decoder = new libheif.HeifDecoder();
  const imagens = decoder.decode(new Uint8Array(await arquivo.arrayBuffer()));
  // Rascunho para o que o libheif escreve: erro (12 bytes), ponteiro do bloco, passo da linha e a grade (até 80 bytes).
  const rascunho = libheif._malloc(128);
  const [erro, saida, passo, dadosDaGrade] = [rascunho, rascunho + 16, rascunho + 20, rascunho + 32];
  const inteiro = (ponteiro: number) => libheif.HEAPU32[ponteiro >> 2]!;
  const conferir = () => {
    if (inteiro(erro) !== 0) throw new FotoRecusada(MENSAGEM_FOTO_NAO_LIDA, 'leitura');
  };
  try {
    const imagem = imagens.find((i) => i.is_primary()) ?? imagens[0];
    if (!imagem) throw new FotoRecusada(MENSAGEM_FOTO_NAO_LIDA, 'leitura');
    const largura = imagem.get_width();
    const altura = imagem.get_height();
    if (largura * altura > MEGAPIXELS_MAXIMOS_HEIC * 1_000_000) throw new FotoRecusada(MENSAGEM_HEIC_GRANDE, 'grande');
    const { width, height } = medidasReduzidas(largura, altura, ladoMaximo);

    const ponteiro = imagem.handle.$$.ptr;
    libheif._heif_image_handle_get_image_tiling(erro, ponteiro, 1, dadosDaGrade);
    conferir();
    // `heif_image_tiling`: versão, colunas, linhas, largura e altura do bloco, largura e altura da imagem, sobra em cima e à esquerda.
    const [colunas, linhas, larguraDoBloco, alturaDoBloco, , , sobraEmCima, sobraAEsquerda] = Array.from({ length: 8 }, (_, i) => inteiro(dadosDaGrade + 4 * (i + 1))) as
      [number, number, number, number, number, number, number, number];
    const grade = { colunas, linhas, larguraDoBloco, alturaDoBloco };
    const fator = fatorDosBlocos(grade, Math.max(largura, altura), ladoMaximo);
    const [passoX, passoY] = [Math.ceil(larguraDoBloco / fator), Math.ceil(alturaDoBloco / fator)];

    const montagem = document.createElement('canvas');
    montagem.width = colunas * passoX;
    montagem.height = linhas * passoY;
    const pincel = montagem.getContext('2d');
    if (!pincel) throw new FotoRecusada(MENSAGEM_FOTO_NAO_LIDA, 'leitura');
    for (let linha = 0; linha < linhas; linha++) {
      // Solta a tela entre as linhas de blocos: o "carregando" continua girando.
      await new Promise((resolve) => setTimeout(resolve, 0));
      for (let coluna = 0; coluna < colunas; coluna++) {
        libheif._heif_image_handle_decode_image_tile(erro, ponteiro, saida, RGB, RGBA_INTERCALADO, 0, coluna, linha);
        conferir();
        const bloco = inteiro(saida);
        try {
          const w = libheif._heif_image_get_width(bloco, CANAL_INTERCALADO);
          const h = libheif._heif_image_get_height(bloco, CANAL_INTERCALADO);
          const inicio = libheif._heif_image_get_plane_readonly(bloco, CANAL_INTERCALADO, passo);
          const pixels = new ImageData(Math.ceil(w / fator), Math.ceil(h / fator));
          reduzirBloco(libheif.HEAPU8.subarray(inicio), inteiro(passo), w, h, fator, pixels.data);
          pincel.putImageData(pixels, coluna * passoX, linha * passoY);
        } finally {
          libheif._heif_image_release(bloco);
        }
      }
    }

    // A grade passa do tamanho da foto: a sobra fica à direita e embaixo, ou do outro lado quando a foto está girada.
    const x = sobraAEsquerda ? (colunas * larguraDoBloco - largura) / fator : 0;
    const y = sobraEmCima ? (linhas * alturaDoBloco - altura) / fator : 0;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const final = canvas.getContext('2d');
    if (!final) throw new FotoRecusada(MENSAGEM_FOTO_NAO_LIDA, 'leitura');
    final.imageSmoothingQuality = 'high';
    final.drawImage(montagem, x, y, largura / fator, altura / fator, 0, 0, width, height);
    // Solta a memória da montagem já, sem esperar o coletor.
    montagem.width = 0;
    // PNG: sem perda no meio do caminho; o JPEG final é do `prepararFoto`. O canvas não grava metadados.
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!png) throw new FotoRecusada(MENSAGEM_FOTO_NAO_LIDA, 'leitura');
    const uri = URL.createObjectURL(png);
    return { uri, width, height, liberar: () => URL.revokeObjectURL(uri) };
  } finally {
    libheif._free(rascunho);
    for (const i of imagens) i.free();
    if (decoder.decoder) libheif.heif_context_free(decoder.decoder);
  }
}
