import { blobParaBase64, salvarArquivoComoDesktop } from '../../../desktop/arquivosDesktop';
import { ehDesktop } from '../../../plataforma/ambiente';

/** Web: o SVG vira PNG num canvas, na página (a CSP permite `data:` em imagem), e baixa. `false` = cancelou no "Salvar como" do computador. */
export async function baixarQr(svg: string, nome: string): Promise<boolean> {
  const imagem = new Image();
  imagem.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await imagem.decode();
  const canvas = document.createElement('canvas');
  canvas.width = imagem.naturalWidth;
  canvas.height = imagem.naturalHeight;
  canvas.getContext('2d')?.drawImage(imagem, 0, 0);
  const blob = await new Promise<Blob | null>((resolver) => canvas.toBlob(resolver, 'image/png'));
  if (!blob?.size) throw new Error('O navegador não gerou a imagem.');
  if (ehDesktop()) {
    try {
      const { salvo, cancelado } = await salvarArquivoComoDesktop({ nomePadrao: 'overtraining-imagem.png', extensao: 'png', conteudoBase64: await blobParaBase64(blob) });
      if (salvo || cancelado) return salvo;
    } catch {
      // Sem o comando nativo, baixa como na web.
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${nome}.png`;
  document.body.append(link);
  link.click();
  link.remove();
  // shortcut: solta a URL depois de 60 s (na hora, o Safari baixa um arquivo vazio), trocar se um navegador demorar mais que isso.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}
