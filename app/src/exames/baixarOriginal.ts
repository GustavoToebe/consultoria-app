import * as Sharing from 'expo-sharing';

import { bytesDoBlob } from '../api/bytesDoBlob';
import type { TipoDoArquivoDoExame } from '../api/exames';
import { nomeDoArquivoBaixado } from '../dominio/exames';
import { novoArquivoTemporario } from '../offline/arquivosTemporarios';

/**
 * Celular: grava o original do exame (ou da liberação médica, com `nome`) na pasta dos temporários (apagada no próximo arquivo e no "Sair") e abre o compartilhar do
 * sistema. É dado de saúde: nada fica guardado além do temporário.
 */
export async function baixarOriginal(baixar: () => Promise<Blob>, tipo: TipoDoArquivoDoExame, nome?: string): Promise<void> {
  const blob = await baixar();
  const arquivo = novoArquivoTemporario(nomeDoArquivoBaixado(tipo, nome));
  arquivo.write(new Uint8Array(await bytesDoBlob(blob)));
  if (!(await Sharing.isAvailableAsync())) throw new Error('Este aparelho não consegue abrir o arquivo.');
  const pdf = tipo !== 'JPEG';
  await Sharing.shareAsync(arquivo.uri, {
    mimeType: pdf ? 'application/pdf' : 'image/jpeg', UTI: pdf ? 'com.adobe.pdf' : 'public.jpeg', dialogTitle: nome ? 'Arquivo' : 'Exame',
  });
}
