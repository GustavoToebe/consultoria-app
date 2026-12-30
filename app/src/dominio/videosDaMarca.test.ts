import type { VideoDaMarca } from '../api/posts';
import { acaoDoVideo, ESPERA_ENTRE_CONSULTAS_MS, intervaloDeConsulta, situacaoDaVersao } from './videosDaMarca';

const video = (versoes: VideoDaMarca['versoes']): VideoDaMarca => ({
  id: '1',
  titulo: 'Treino no app',
  tipo: 'VIDEO',
  legenda: null,
  ate: null,
  temCapa: false,
  versoes,
});

describe('vídeos com a marca', () => {
  it('consulta de novo só enquanto houver algo em preparo', () => {
    expect(intervaloDeConsulta(undefined)).toBe(false);
    expect(intervaloDeConsulta([video([{ modelo: 'NEON', situacao: 'PRONTO' }])])).toBe(false);
    expect(intervaloDeConsulta([video([{ modelo: 'NEON', situacao: 'PREPARANDO' }])])).toBe(ESPERA_ENTRE_CONSULTAS_MS);
  });

  it('acha a versão do estilo, e o papel não tem estilo', () => {
    const doVideo = video([{ modelo: 'NEON', situacao: 'FALHOU' }]);
    expect(situacaoDaVersao(doVideo, 'NEON')).toBe('FALHOU');
    expect(situacaoDaVersao(doVideo, 'MODERNO')).toBeUndefined();
    expect(situacaoDaVersao(video([{ modelo: null, situacao: 'NOVO' }]), null)).toBe('NOVO');
  });

  it('diz o que fazer em cada situação', () => {
    expect(acaoDoVideo('NOVO', 'VIDEO')).toEqual({ aviso: null, botao: 'Terminar com a minha marca', faz: 'pedir' });
    expect(acaoDoVideo('PREPARANDO', 'VIDEO')).toEqual({ aviso: 'Preparando o seu vídeo', botao: null, faz: null });
    expect(acaoDoVideo('PREPARANDO', 'PAPEL_DE_PAREDE').aviso).toBe('Preparando o seu papel de parede');
    expect(acaoDoVideo('FALHOU', 'VIDEO')).toMatchObject({ botao: 'Tentar de novo', faz: 'pedir' });
    expect(acaoDoVideo('PRONTO', 'VIDEO')).toEqual({ aviso: null, botao: 'Baixar', faz: 'baixar' });
  });
});
