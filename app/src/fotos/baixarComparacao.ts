import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { bytesDoBlob } from '../api/bytesDoBlob';
import { apagarArquivo, novoArquivoTemporario } from '../offline/arquivosTemporarios';

/** No Android o compartilhar volta antes de o outro app ler o arquivo: ele ainda fica este tempo. */
const ESPERA_NO_ANDROID = 5 * 60_000;
let limpeza: ReturnType<typeof setTimeout> | undefined;

/**
 * Celular: grava o arquivo na pasta dos temporários e abre o compartilhar. Depois a foto sai do aparelho: na hora no iOS, em
 * cinco minutos no Android (e, se o app fechar antes, no próximo arquivo ou no "Sair").
 */
export async function baixarComparacao(blob: Blob, nome: string): Promise<void> {
  const [mimeType, UTI] = nome.endsWith('.zip') ? ['application/zip', 'public.zip-archive']
    : nome.endsWith('.mp4') ? ['video/mp4', 'public.mpeg-4']
      : nome.endsWith('.png') ? ['image/png', 'public.png'] : ['image/jpeg', 'public.jpeg'];
  clearTimeout(limpeza);
  const arquivo = novoArquivoTemporario(nome);
  try {
    arquivo.write(await blobEmBase64(blob), { encoding: 'base64' });
    if (!(await Sharing.isAvailableAsync())) throw new Error('Este aparelho não consegue compartilhar arquivos.');
    await Sharing.shareAsync(arquivo.uri, {
      mimeType,
      UTI,
      dialogTitle: nome,
    });
  } finally {
    if (Platform.OS === 'android') limpeza = setTimeout(() => apagarArquivo(arquivo.uri), ESPERA_NO_ANDROID);
    else apagarArquivo(arquivo.uri);
  }
}

async function blobEmBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await bytesDoBlob(blob));
  let texto = '';
  const passo = 0x8000;
  for (let i = 0; i < bytes.length; i += passo) {
    texto += String.fromCharCode(...bytes.subarray(i, i + passo));
  }
  return btoa(texto);
}
