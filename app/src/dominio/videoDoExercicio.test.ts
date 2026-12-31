import {
  LIMITE_DOS_VIDEOS_NO_APARELHO, medidasDoVideo, recomecaDoInicio, segundosParaEnviar, tamanhoDoVideo, TEXTO_DA_RECUSA, textoDoUso,
  VideoRecusado, videosASair,
} from './videoDoExercicio';

const MB = 1_048_576;

describe('medidasDoVideo', () => {
  it('reduz pelo menor lado, em pé ou deitado, sem deformar', () => {
    expect(medidasDoVideo(3840, 2160, 720)).toEqual({ width: 1280, height: 720 });
    expect(medidasDoVideo(1080, 1920, 720)).toEqual({ width: 720, height: 1280 });
    expect(medidasDoVideo(1080, 2340, 720)).toEqual({ width: 720, height: 1560 });
  });
  it('nunca amplia e sai sempre par', () => {
    expect(medidasDoVideo(480, 640, 720)).toEqual({ width: 480, height: 640 });
    const { width, height } = medidasDoVideo(1079, 1917, 720);
    expect([width % 2, height % 2]).toEqual([0, 0]);
    expect(medidasDoVideo(1, 3, 720)).toEqual({ width: 2, height: 4 });
  });
});

it('segundosParaEnviar arredonda para cima sem passar do máximo', () => {
  expect(segundosParaEnviar(12.2, 20)).toBe(13);
  expect(segundosParaEnviar(20.03, 20)).toBe(20);
  expect(segundosParaEnviar(0.2, 20)).toBe(1);
});

it('tamanhos e uso em linguagem de tela', () => {
  expect(tamanhoDoVideo(850 * 1024)).toBe('850 KB');
  expect(tamanhoDoVideo(3.46 * MB)).toBe('3,5 MB');
  expect(tamanhoDoVideo(212.4 * MB)).toBe('212 MB');
  expect(tamanhoDoVideo(1024 * MB)).toBe('1 GB');
  expect(textoDoUso({ usadoBytes: 0, limiteBytes: 1024 * MB })).toBe('Vídeos da consultoria: 0 MB de 1 GB.');
});

it('a recusa leva o texto do motivo', () => {
  expect(new VideoRecusado('grande').message).toBe(TEXTO_DA_RECUSA.grande);
});

it('recomecaDoInicio: só quando o arquivo guardado não serve', () => {
  expect(['MIDIA_NAO_ENVIADA', 'VIDEO_COM_METADADOS', 'MIDIA_INVALIDA', 'NAO_ENCONTRADO'].every(recomecaDoInicio)).toBe(true);
  expect(recomecaDoInicio('FOTOS_INDISPONIVEIS')).toBe(false);
  expect(recomecaDoInicio(null)).toBe(false);
});

describe('videosASair', () => {
  const guardado = (videoId: string, tamanho: number, usadoEm: number) => ({ videoId, tamanho, usadoEm });
  it('com espaço, ninguém sai', () => {
    expect(videosASair([guardado('a', 5 * MB, 1)], 5 * MB)).toEqual([]);
  });
  it('sem espaço, saem os usados há mais tempo, só os necessários', () => {
    const cheios = [guardado('novo', 40 * MB, 3), guardado('velho', 40 * MB, 1), guardado('meio', 18 * MB, 2)];
    expect(videosASair(cheios, 5 * MB)).toEqual(['velho']);
    expect(videosASair(cheios, LIMITE_DOS_VIDEOS_NO_APARELHO)).toEqual(['velho', 'meio', 'novo']);
  });
});
