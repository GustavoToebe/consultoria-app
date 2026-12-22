import { FotoRecusada } from '../aluno/atualizacao/fotos/prepararFoto';

/**
 * Web: abre o PDF em outra aba. A aba nasce na primeira linha, dentro do clique, senão o navegador a bloqueia; os bytes vêm pela
 * API com o token e o tipo é fixo (nunca o que o servidor ou o arquivo dizem ser). Falhou ao baixar: a aba fecha e o erro volta.
 */
export async function verPdf(ler: () => Promise<Blob>): Promise<void> {
  const aba = window.open('about:blank', '_blank');
  if (!aba) throw new FotoRecusada('O navegador bloqueou a nova aba. Libere os pop-ups deste site e tente de novo.');
  try {
    const url = URL.createObjectURL(new Blob([await ler()], { type: 'application/pdf' }));
    aba.location.href = url;
    // shortcut: solta a URL depois de 60 s, trocar se um PDF grande demorar mais que isso para abrir.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (e) {
    aba.close();
    throw e;
  }
}
