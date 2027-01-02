import { BITS_POR_SEGUNDO, ehOggOpusMono, formatoParaGravar, motivoDoMicrofone, SEGUNDOS_MAXIMOS, VozRecusada } from './gravacaoDeVoz';

const ogg = (codec: string, canais: number) => {
  const b = new Uint8Array(47);
  b.set([...'OggS'].map((c) => c.charCodeAt(0)));
  b[26] = 1;
  b.set([...codec].map((c) => c.charCodeAt(0)), 28);
  b[37] = canais;
  return b;
};

it('prefere o Ogg, aceita OPUS em outra embalagem e diz quando não há', () => {
  expect(formatoParaGravar(() => true)).toBe('audio/ogg;codecs=opus');
  expect(formatoParaGravar((t) => t.startsWith('audio/webm'))).toBe('audio/webm;codecs=opus');
  expect(formatoParaGravar(() => false)).toBeNull();
});

it('só o Ogg com OPUS de um canal vai sem preparo', () => {
  expect(ehOggOpusMono(ogg('OpusHead', 1))).toBe(true);
  expect(ehOggOpusMono(ogg('OpusHead', 2))).toBe(false);
  expect(ehOggOpusMono(ogg('\u0001vorbis ', 1))).toBe(false);
  expect(ehOggOpusMono(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]))).toBe(false);
  expect(ehOggOpusMono(new Uint8Array())).toBe(false);
});

it('a gravação mais longa cabe nos 512 KB em que o WhatsApp mostra o botão de ouvir', () => {
  // 5% de folga para a embalagem.
  expect((SEGUNDOS_MAXIMOS * BITS_POR_SEGUNDO) / 8 * 1.05).toBeLessThan(512 * 1024);
});

it('cada falha do microfone tem o seu motivo, com texto próprio', () => {
  expect(['NotAllowedError', 'NotFoundError', 'NotReadableError', undefined].map(motivoDoMicrofone)).toEqual(['sem-permissao', 'sem-microfone', 'ocupado', 'falhou']);
  expect(new VozRecusada('sem-permissao').message).toMatch(/bloqueado/);
});
