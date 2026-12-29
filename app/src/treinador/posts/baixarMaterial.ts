import { File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import type { ArquivoDeMaterial } from '../../api/posts';
import { nomeDoMaterial, utiDoArquivo } from '../../dominio/materiais';
import { novoArquivoTemporario } from '../../offline/arquivosTemporarios';

/**
 * Celular: baixa direto do endereço de 5 min (sem token nem cookie) para a pasta dos temporários e abre o compartilhar. O arquivo sai
 * no próximo que o app gravar ou no "Sair".
 */
export async function baixarMaterial(url: string, titulo: string, arquivo: ArquivoDeMaterial): Promise<void> {
  const nome = nomeDoMaterial(titulo, arquivo);
  // O temporário já nasce criado: sem `idempotent` o download recusaria escrever nele.
  const baixado = await File.downloadFileAsync(url, novoArquivoTemporario(nome), { idempotent: true });
  if (!(await Sharing.isAvailableAsync())) throw new Error('Este aparelho não consegue compartilhar arquivos.');
  await Sharing.shareAsync(baixado.uri, { mimeType: arquivo.tipoDeConteudo, UTI: utiDoArquivo(arquivo), dialogTitle: titulo });
}
