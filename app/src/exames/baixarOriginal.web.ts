import type { TipoDoArquivoDoExame } from '../api/exames';
import { nomeDoArquivoBaixado } from '../dominio/exames';

/** Web: baixa pelo navegador (Blob + link com `download`, como o contrato); os bytes vêm pelo cliente da API, com o token. */
export async function baixarOriginal(baixar: () => Promise<Blob>, tipo: TipoDoArquivoDoExame, nome?: string): Promise<void> {
  const blob = await baixar();
  const url = URL.createObjectURL(new Blob([blob], { type: tipo === 'JPEG' ? 'image/jpeg' : 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = nomeDoArquivoBaixado(tipo, nome);
  document.body.append(link);
  link.click();
  link.remove();
  // shortcut: solta a URL depois de 60 s, trocar se um navegador demorar mais que isso para começar o download.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
