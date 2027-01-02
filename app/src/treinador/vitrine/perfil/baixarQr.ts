import * as Sharing from 'expo-sharing';

import { novoArquivoTemporario } from '../../../offline/arquivosTemporarios';

/** Celular: sem canvas para o PNG, compartilha o próprio SVG. */
export async function baixarQr(svg: string, nome: string): Promise<boolean> {
  const arquivo = novoArquivoTemporario(`${nome}.svg`);
  arquivo.write(svg);
  if (!(await Sharing.isAvailableAsync())) throw new Error('Este aparelho não consegue compartilhar arquivos.');
  await Sharing.shareAsync(arquivo.uri, { mimeType: 'image/svg+xml', UTI: 'public.svg-image', dialogTitle: nome });
  return true;
}
