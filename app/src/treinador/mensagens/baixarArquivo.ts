import { File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { novoArquivoTemporario } from '../../offline/arquivosTemporarios';

/** Celular: baixa do endereço de 5 min (sem token nem cookie) para os temporários e abre o compartilhar; sai no "Sair". */
export async function baixarArquivo(url: string, nome: string, tipoMime: string): Promise<void> {
  const baixado = await File.downloadFileAsync(url, novoArquivoTemporario(nome.replace(/[/\\]/g, '_')), { idempotent: true });
  if (!(await Sharing.isAvailableAsync())) throw new Error('Este aparelho não consegue compartilhar arquivos.');
  await Sharing.shareAsync(baixado.uri, { mimeType: tipoMime, dialogTitle: nome });
}
