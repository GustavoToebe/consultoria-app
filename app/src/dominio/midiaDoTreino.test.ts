import {
  contentTypeDoVideo,
  destinoDaFalha,
  ESPERAS_DA_MIDIA_MS,
  esperaDaMidia,
  FOTO_BYTES_MAXIMOS,
  MOTIVO_RECUSADA,
  MOTIVO_SEM_ARQUIVO,
  urlDeEnvioValida,
  validarMidia,
  VIDEO_BYTES_MAXIMOS, midiasEnviadas
} from './midiaDoTreino';

describe('validarMidia (D6)', () => {
  const vazio = { fotos: 0, video: false };

  it('foto: até 1 MB e até 4 por treino', () => {
    expect(validarMidia({ tipo: 'FOTO', tamanho: FOTO_BYTES_MAXIMOS }, vazio)).toBeNull();
    expect(validarMidia({ tipo: 'FOTO', tamanho: FOTO_BYTES_MAXIMOS + 1 }, vazio)).toMatch(/1 MB/);
    expect(validarMidia({ tipo: 'FOTO', tamanho: 1000 }, { fotos: 3, video: false })).toBeNull();
    expect(validarMidia({ tipo: 'FOTO', tamanho: 1000 }, { fotos: 4, video: false })).toMatch(/4 fotos/);
  });

  it('vídeo: até 25 MB, 30 s e um por treino; sem duração não passa', () => {
    expect(validarMidia({ tipo: 'VIDEO', tamanho: VIDEO_BYTES_MAXIMOS, duracaoSegundos: 30 }, vazio)).toBeNull();
    expect(validarMidia({ tipo: 'VIDEO', tamanho: VIDEO_BYTES_MAXIMOS + 1, duracaoSegundos: 10 }, vazio)).toMatch(/25 MB/);
    expect(validarMidia({ tipo: 'VIDEO', tamanho: 1000, duracaoSegundos: 30.5 }, vazio)).toMatch(/30 segundos/);
    expect(validarMidia({ tipo: 'VIDEO', tamanho: 1000 }, vazio)).toMatch(/duração/);
    expect(validarMidia({ tipo: 'VIDEO', tamanho: 1000, duracaoSegundos: 5 }, { fotos: 0, video: true })).toMatch(/um vídeo/i);
  });

  it('arquivo vazio não passa', () => {
    expect(validarMidia({ tipo: 'FOTO', tamanho: 0 }, vazio)).toBe('Arquivo vazio.');
  });
});

describe('espera entre tentativas', () => {
  it('30 s, 2 min, 10 min, 30 min, 2 h e fica em 2 h', () => {
    expect([1, 2, 3, 4, 5, 6, 20].map(esperaDaMidia)).toEqual([...ESPERAS_DA_MIDIA_MS, 7_200_000, 7_200_000]);
  });
});

describe('destinoDaFalha', () => {
  it('rota nova ausente (404, 405, 501, 503) não trava: espera maior, sem recusar', () => {
    for (const status of [404, 405, 501, 503]) expect(destinoDaFalha({ status })).toEqual({ tipo: 'rotaNova' });
  });

  it('sem rede, servidor fora, limite e sessão a renovar repetem', () => {
    expect(destinoDaFalha({ status: 0, semConexao: true })).toEqual({ tipo: 'repetir' });
    expect(destinoDaFalha({ status: null })).toEqual({ tipo: 'repetir' });
    for (const status of [401, 408, 429, 500, 502, 504]) expect(destinoDaFalha({ status })).toEqual({ tipo: 'repetir' });
  });

  it('4xx de validação marca falhou, sem repetir o que o servidor disse', () => {
    for (const status of [400, 403, 409, 413, 415, 422]) expect(destinoDaFalha({ status })).toEqual({ tipo: 'falhou', motivo: MOTIVO_RECUSADA });
  });

  it('falha local sem remédio (o arquivo sumiu) marca falhou', () => {
    expect(destinoDaFalha({ status: null, permanente: true })).toEqual({ tipo: 'falhou', motivo: MOTIVO_SEM_ARQUIVO });
  });
});

describe('endereço de envio e tipo do vídeo', () => {
  it('https vale; http só em máquina local; o resto não', () => {
    expect(urlDeEnvioValida('https://bucket.exemplo.com/obj?assinatura=1')).toBe(true);
    expect(urlDeEnvioValida('http://localhost:9000/obj')).toBe(true);
    expect(urlDeEnvioValida('http://exemplo.com/obj')).toBe(false);
    expect(urlDeEnvioValida('ftp://exemplo.com/obj')).toBe(false);
    expect(urlDeEnvioValida('não é url')).toBe(false);
  });

  it('.mov é quicktime e o resto é mp4', () => {
    expect(contentTypeDoVideo('file:///a/b.MOV')).toBe('video/quicktime');
    expect(contentTypeDoVideo('file:///a/b.mp4')).toBe('video/mp4');
    expect(contentTypeDoVideo('file:///a/b')).toBe('video/mp4');
  });
});

describe('midiasEnviadas (o que o aluno pode apagar do treino salvo)', () => {
  const servidor = [
    { id: 'v', tipo: 'VIDEO' as const, ordem: 2 },
    { id: 'f2', tipo: 'FOTO' as const, ordem: 1 },
    { id: 'f1', tipo: 'FOTO' as const, ordem: 0 },
  ];
  it('põe na ordem e numera só as fotos', () => {
    expect(midiasEnviadas(servidor, []).map((m) => [m.id, m.nome])).toEqual([['f1', 'Foto 1'], ['f2', 'Foto 2'], ['v', 'Vídeo']]);
  });
  it('o que a fila ainda está mandando fica com ela; o enviado e o que falhou mas está no servidor entram', () => {
    const fila = [{ id: 'f1', estado: 'enviada' as const }, { id: 'f2', estado: 'aguardando' as const }, { id: 'v', estado: 'falhou' as const }];
    expect(midiasEnviadas(servidor, fila).map((m) => m.id)).toEqual(['f1', 'v']);
    expect(midiasEnviadas(servidor, [{ id: 'f2', estado: 'enviando' as const }]).map((m) => m.id)).toEqual(['f1', 'v']);
  });
});
