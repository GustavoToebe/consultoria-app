import { exercicio, serie } from '../../dominio/exemplosDeTreino.apoioTeste';
import { CONFIGURACAO_PADRAO } from '../../dominio/metodologiaPadrao';
import { estadoDoExercicio } from './estadoDoExercicio';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

/** Selo do exercício (R1128-C16): um problema só diz qual é; vários contam. */
describe('estadoDoExercicio', () => {
  const pronto = exercicio('e', { nome: 'Supino fictício', series: [serie('s1')] });

  it('pronto, e sem séries diz isso', () => {
    expect(estadoDoExercicio(pronto, CONFIGURACAO_PADRAO)).toMatchObject({ tipo: 'sucesso', texto: 'Pronto' });
    expect(estadoDoExercicio({ ...pronto, series: [] }, CONFIGURACAO_PADRAO)).toMatchObject({ tipo: 'perigo', texto: 'Sem séries' });
  });

  it('um problema: a frase dele, sem o ponto', () => {
    expect(estadoDoExercicio({ ...pronto, nome: ' ' }, CONFIGURACAO_PADRAO)).toMatchObject({ tipo: 'perigo', texto: 'Exercício sem nome' });
  });

  it('frase longa ou vários problemas: conta', () => {
    const doisProblemas = { ...pronto, nome: '', series: [serie('s1', { tipo: null })] };
    expect(estadoDoExercicio(doisProblemas, CONFIGURACAO_PADRAO).texto).toMatch(/^\d+ problemas a corrigir$/);
    const videoRuim = { ...pronto, videoUrl: 'https://exemplo.invalido/video' };
    expect(estadoDoExercicio(videoRuim, CONFIGURACAO_PADRAO).texto).toBe('1 problema a corrigir');
  });
});
