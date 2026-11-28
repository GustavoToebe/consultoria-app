import {
  arranjoDosLembretes, LARGURA_DA_CONFIGURACAO, LARGURA_MAXIMA_DA_PREVIA_LADO_A_LADO, LARGURA_MINIMA_DA_PREVIA_LADO_A_LADO,
  larguraMaximaDaColunaDasPrevias, tituloDaPrevia,
} from './colunasDosLembretes';

const VAO = 24;
const FOLGA = 42;

/** O que a tela faz com a regra (flex + centro): a coluna 2 cresce até o teto; a sobra vira margem igual dos dois lados. */
function medidas(largura: number) {
  const arranjo = arranjoDosLembretes('larga', largura);
  const teto = larguraMaximaDaColunaDasPrevias(arranjo, VAO, FOLGA) ?? Infinity;
  const coluna2 = Math.min(largura - LARGURA_DA_CONFIGURACAO - VAO, teto);
  const margem = (largura - LARGURA_DA_CONFIGURACAO - VAO - coluna2) / 2;
  const previa = arranjo === 'tres' ? (coluna2 - FOLGA - 2 * VAO) / 3 : coluna2;
  return { arranjo, margem, previa };
}

describe('arranjoDosLembretes', () => {
  it('empilha abaixo da faixa larga, qualquer que seja a largura', () => {
    expect(arranjoDosLembretes('compacta', 390)).toBe('empilhado');
    expect(arranjoDosLembretes('normal', 1500)).toBe('empilhado');
  });

  it('segmento e uma prévia abaixo de 1880 de área; três prévias de 1880 em diante', () => {
    expect(arranjoDosLembretes('larga', 1648)).toBe('segmento'); // 1920 de janela, menu aberto
    expect(arranjoDosLembretes('larga', 1879)).toBe('segmento');
    expect(arranjoDosLembretes('larga', 1880)).toBe('tres');
    expect(arranjoDosLembretes('larga', 2288)).toBe('tres'); // 2560 de janela, menu aberto
    expect(arranjoDosLembretes('ultralarga', 3104)).toBe('tres'); // 3440, menu aberto
    // Ultralarga com a Largura do conteúdo Limitada (1800): não cabem três de 440.
    expect(arranjoDosLembretes('ultralarga', 1800)).toBe('segmento');
  });
});

describe('larguraMaximaDaColunaDasPrevias', () => {
  it('uma prévia até 900; três de até 640 com os vãos e a folga do cartão; empilhado sem teto próprio', () => {
    expect(larguraMaximaDaColunaDasPrevias('segmento', VAO, FOLGA)).toBe(900);
    expect(larguraMaximaDaColunaDasPrevias('tres', VAO, FOLGA)).toBe(640 * 3 + 2 * VAO + FOLGA);
    expect(larguraMaximaDaColunaDasPrevias('empilhado', VAO, FOLGA)).toBeUndefined();
  });

  it('três prévias: crescem de cerca de 440 a 640 enchendo a área, e só com as três em 640 aparece margem', () => {
    const em2560 = medidas(2288);
    expect(em2560.margem).toBe(0);
    expect(em2560.previa).toBeGreaterThan(LARGURA_MINIMA_DA_PREVIA_LADO_A_LADO);
    expect(em2560.previa).toBeLessThan(LARGURA_MAXIMA_DA_PREVIA_LADO_A_LADO);

    const noTeto = 480 + VAO + 640 * 3 + 2 * VAO + FOLGA;
    expect(medidas(noTeto).margem).toBe(0);
    expect(medidas(noTeto).previa).toBe(640);

    const em3440 = medidas(3104);
    expect(em3440.previa).toBe(640);
    expect(em3440.margem).toBeCloseTo((3104 - noTeto) / 2);
  });
});

describe('tituloDaPrevia', () => {
  it('com os dias reais quando há envio; sem número quando o envio está em 0', () => {
    const d = { diasAntes: 3, noDia: true, diasDepois: 1 };
    expect(tituloDaPrevia('ANTES', d)).toBe('3 dias antes');
    expect(tituloDaPrevia('NO_DIA', d)).toBe('No dia');
    expect(tituloDaPrevia('DEPOIS', d)).toBe('1 dia depois');
    const zerados = { diasAntes: 0, noDia: false, diasDepois: 0 };
    expect(tituloDaPrevia('ANTES', zerados)).toBe('Antes');
    expect(tituloDaPrevia('NO_DIA', zerados)).toBe('No dia');
    expect(tituloDaPrevia('DEPOIS', zerados)).toBe('Depois');
  });
});
