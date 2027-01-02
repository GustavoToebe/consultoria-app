import type { ModeloDeLogo, SituacaoDoVideo, VideoDaMarca } from '../api/posts';
import { acaoDoVideo, comVersao, ESPERA_ENTRE_CONSULTAS_MS, intervaloDeConsulta, nomeDoArquivoDoVideo, situacaoDaVersao, versaoEmDestaque } from './videosDaMarca';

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

  it('destaca o que está em preparo, depois o estilo preferido já pedido, depois o pronto e o que falhou', () => {
    const destaque = (neon: SituacaoDoVideo, moderno: SituacaoDoVideo, preferido: ModeloDeLogo) =>
      versaoEmDestaque(video([{ modelo: 'NEON', situacao: neon }, { modelo: 'MODERNO', situacao: moderno }]), preferido).modelo;
    expect(destaque('NOVO', 'NOVO', 'MODERNO')).toBe('MODERNO');
    expect(destaque('PREPARANDO', 'PRONTO', 'MODERNO')).toBe('NEON');
    expect(destaque('PREPARANDO', 'PREPARANDO', 'MODERNO')).toBe('MODERNO');
    expect(destaque('PRONTO', 'FALHOU', 'MODERNO')).toBe('MODERNO');
    expect(destaque('PRONTO', 'NOVO', 'MODERNO')).toBe('NEON');
    expect(destaque('FALHOU', 'NOVO', 'MODERNO')).toBe('NEON');
    expect(versaoEmDestaque(video([{ modelo: null, situacao: 'NOVO' }]), 'NEON')).toEqual({ modelo: null, situacao: 'NOVO' });
  });

  it('troca só a versão pedida do vídeo pedido', () => {
    const lista = [video([{ modelo: 'NEON', situacao: 'NOVO' }, { modelo: 'MODERNO', situacao: 'PRONTO' }]), { ...video([{ modelo: 'NEON', situacao: 'NOVO' }]), id: '2' }];
    const nova = comVersao(lista, '1', { modelo: 'NEON', situacao: 'PREPARANDO' });
    expect(nova[0].versoes).toEqual([{ modelo: 'NEON', situacao: 'PREPARANDO' }, { modelo: 'MODERNO', situacao: 'PRONTO' }]);
    expect(nova[1]).toBe(lista[1]);
  });

  it('dá nome ao arquivo pelo estilo', () => {
    expect(nomeDoArquivoDoVideo('NEON')).toBe('video-da-marca-neon.mp4');
    expect(nomeDoArquivoDoVideo(null)).toBe('papel-de-parede-animado.mp4');
  });

  it('diz o que fazer em cada situação', () => {
    expect(acaoDoVideo('NOVO', 'VIDEO')).toEqual({ aviso: null, botao: 'Terminar com a minha marca', faz: 'pedir' });
    expect(acaoDoVideo('PREPARANDO', 'VIDEO')).toEqual({ aviso: 'Preparando o seu vídeo', botao: null, faz: null });
    expect(acaoDoVideo('PREPARANDO', 'PAPEL_DE_PAREDE').aviso).toBe('Preparando o seu papel de parede');
    expect(acaoDoVideo('FALHOU', 'VIDEO')).toMatchObject({ botao: 'Tentar de novo', faz: 'pedir' });
    expect(acaoDoVideo('PRONTO', 'VIDEO')).toEqual({ aviso: null, botao: 'Baixar', faz: 'baixar' });
  });
});
