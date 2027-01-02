import { BITS_POR_SEGUNDO, ehOggOpusMono, formatoParaGravar, motivoDoMicrofone, VozRecusada } from '../dominio/gravacaoDeVoz';
import type { GravacaoEmCurso } from './gravadorDeVoz';

/**
 * Grava pelo próprio navegador e entrega Ogg com OPUS, um canal. O Mediabunny (já usado no vídeo do exercício) só é baixado quando
 * o navegador grava o OPUS em outra embalagem (WebM no Chrome), e só ao abrir o gravador. O áudio não sai do aparelho aqui.
 */
const biblioteca = () => import('mediabunny');

export const gravaVoz = true;

export async function gravar(): Promise<GravacaoEmCurso> {
  const tipo = typeof MediaRecorder === 'undefined' ? null : formatoParaGravar((t) => MediaRecorder.isTypeSupported(t));
  // `mediaDevices` não existe em navegador antigo nem em página sem https.
  if (!tipo || !navigator.mediaDevices?.getUserMedia) throw new VozRecusada('sem-opus');
  // Já vai baixando; se falhar, `prepararVoz` baixa de novo.
  if (!tipo.startsWith('audio/ogg')) void biblioteca().catch(() => undefined);
  const microfone = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    .catch((e: unknown) => { throw new VozRecusada(motivoDoMicrofone((e as { name?: string } | null)?.name)); });
  const soltar = () => { for (const t of microfone.getTracks()) t.stop(); };
  try {
    const gravador = new MediaRecorder(microfone, { mimeType: tipo, audioBitsPerSecond: BITS_POR_SEGUNDO });
    const partes: Blob[] = [];
    gravador.ondataavailable = (e) => { if (e.data.size) partes.push(e.data); };
    const terminou = new Promise<Blob>((pronto) => {
      gravador.onstop = () => { soltar(); pronto(new Blob(partes, { type: tipo })); };
    });
    gravador.start();
    return { terminou, parar: () => { if (gravador.state !== 'inactive') gravador.stop(); soltar(); } };
  } catch {
    soltar();
    throw new VozRecusada('falhou');
  }
}

/** O arquivo que o WhatsApp aceita. O OPUS de um canal é só copiado; em dois canais, o navegador o codifica de novo. */
export async function prepararVoz(bruto: Blob): Promise<Blob> {
  const serve = async (b: Blob) => ehOggOpusMono(new Uint8Array(await b.slice(0, 300).arrayBuffer()));
  if (await serve(bruto)) return new Blob([bruto], { type: 'audio/ogg' });
  try {
    const m = await biblioteca();
    const input = new m.Input({ source: new m.BlobSource(bruto), formats: m.ALL_FORMATS });
    try {
      const target = new m.BufferTarget();
      const conversao = await m.Conversion.init({
        input, output: new m.Output({ format: new m.OggOutputFormat(), target }), tracks: 'primary', tags: {}, showWarnings: false,
        video: { discard: true }, audio: { codec: 'opus', numberOfChannels: 1 },
      });
      await conversao.execute();
      const pronto = new Blob([target.buffer!], { type: 'audio/ogg' });
      if (!(await serve(pronto))) throw new Error('não é OPUS de um canal');
      return pronto;
    } finally {
      input.dispose();
    }
  } catch {
    throw new VozRecusada('preparo');
  }
}
