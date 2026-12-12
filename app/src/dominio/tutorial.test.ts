import {
  acaoDaTecla,
  andamentoDoTutorial,
  larguraDoPainelDoTutorial,
  normalizarPassoDoTutorial,
  passosVisiveisDoTutorial,
  posicaoParaContinuar,
  rotuloDoBotaoDoTutorial,
} from './tutorial';

const PASSOS = [{}, { rota: '/a' }, { rota: '/b' }, { rota: '/c' }, {}];

describe('tutorial passo a passo', () => {
  it('pula os passos de telas que o perfil não abre; passo sem tela vale sempre', () => {
    expect(passosVisiveisDoTutorial(PASSOS, () => true)).toEqual([0, 1, 2, 3, 4]);
    expect(passosVisiveisDoTutorial(PASSOS, (r) => r !== '/b')).toEqual([0, 1, 3, 4]);
    expect(passosVisiveisDoTutorial(PASSOS, () => false)).toEqual([0, 4]);
  });

  it('continua do passo guardado ou do próximo visível depois dele', () => {
    const visiveis = [0, 1, 3, 4];
    expect(posicaoParaContinuar(visiveis, null)).toBeNull();
    expect(posicaoParaContinuar(visiveis, 3)).toBe(2);
    expect(posicaoParaContinuar(visiveis, 2)).toBe(2); // o passo 2 ficou invisível: segue no 3
    expect(posicaoParaContinuar(visiveis, 9)).toBeNull();
  });

  it('o botão da Ajuda conta só os visíveis', () => {
    const visiveis = [0, 1, 3, 4];
    expect(rotuloDoBotaoDoTutorial(visiveis, null)).toBe('Começar o tutorial');
    expect(rotuloDoBotaoDoTutorial(visiveis, 0)).toBe('Começar o tutorial');
    expect(rotuloDoBotaoDoTutorial(visiveis, 3)).toBe('Continuar (passo\u00a03\u00a0de\u00a04)');
  });

  it('andamento: "Passo N de M", primeiro e último', () => {
    expect(andamentoDoTutorial(0, 17)).toEqual({ posicao: 0, primeiro: true, ultimo: false, progresso: 'Passo 1 de 17' });
    expect(andamentoDoTutorial(16, 17)).toMatchObject({ ultimo: true, progresso: 'Passo 17 de 17' });
    expect(andamentoDoTutorial(40, 17).posicao).toBe(16);
  });

  it('guarda só um índice inteiro plausível', () => {
    expect(normalizarPassoDoTutorial(5)).toBe(5);
    for (const v of [-1, 1.5, '2', null, undefined, 64, {}]) expect(normalizarPassoDoTutorial(v)).toBeNull();
  });

  it('teclas: setas fora de campo de texto, Esc sempre', () => {
    expect(acaoDaTecla('ArrowRight', false)).toBe('proximo');
    expect(acaoDaTecla('ArrowLeft', false)).toBe('anterior');
    expect(acaoDaTecla('ArrowLeft', true)).toBeNull();
    expect(acaoDaTecla('Escape', true)).toBe('fechar');
    expect(acaoDaTecla('Enter', false)).toBeNull();
  });

  it('largura do painel', () => {
    expect(larguraDoPainelDoTutorial(1280)).toBe(400);
    expect(larguraDoPainelDoTutorial(900)).toBe(360);
  });
});
