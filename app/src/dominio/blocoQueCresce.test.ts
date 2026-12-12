import { blocoCrescido, ENTRA_COM, SAI_COM } from './blocoQueCresce';

describe('bloco que cresce no vazio', () => {
  it('entra no desenho crescido só com sobra grande', () => {
    expect(blocoCrescido(ENTRA_COM - 1, false)).toBe(false);
    expect(blocoCrescido(ENTRA_COM, false)).toBe(true);
    expect(blocoCrescido(0, false)).toBe(false);
  });

  it('crescido, fica enquanto houver sobra e volta ao normal sem ela (conteúdo novo empurrou o bloco)', () => {
    expect(blocoCrescido(SAI_COM, true)).toBe(true);
    expect(blocoCrescido(ENTRA_COM - 100, true)).toBe(true);
    expect(blocoCrescido(SAI_COM - 1, true)).toBe(false);
    expect(blocoCrescido(0, true)).toBe(false);
  });

  it('a folga entre entrar e sair cobre a linha dos atalhos (não alterna a cada medida)', () => {
    // Entrou com ENTRA_COM; os atalhos (44 px + 12 de vão) comem parte da sobra e ela continua acima de SAI_COM.
    expect(blocoCrescido(ENTRA_COM - 56, true)).toBe(true);
  });
});
