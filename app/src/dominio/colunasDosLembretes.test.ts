import {
  AREA_DAS_COLUNAS_NAS_CONFIGURACOES, arranjoDosLembretes, LARGURA_DA_CONFIGURACAO, LARGURA_MINIMA_DA_PREVIA_LADO_A_LADO, LARGURA_PARA_TRES_PREVIAS, tituloDaPrevia,
} from './colunasDosLembretes';

const VAO = 24;
const FOLGA = 42;

/** O que a tela faz com a regra (flex, sem teto): a coluna 2 é o que sobra da área depois da coluna 1 e do vão. */
function previa(largura: number) {
  const coluna2 = largura - LARGURA_DA_CONFIGURACAO - VAO;
  return arranjoDosLembretes('larga', largura) === 'tres' ? (coluna2 - FOLGA - 2 * VAO) / 3 : coluna2;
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

  it('dentro de Configurações (07/12): colunas sempre que cabem a configuração, o vão e um e-mail de 440, qualquer faixa', () => {
    expect(AREA_DAS_COLUNAS_NAS_CONFIGURACOES).toBe(LARGURA_DA_CONFIGURACAO + VAO + LARGURA_MINIMA_DA_PREVIA_LADO_A_LADO);
    expect(arranjoDosLembretes('compacta', 708, 'configuracoes')).toBe('empilhado'); // 1280 de janela, com a lista ao lado
    expect(arranjoDosLembretes('compacta', AREA_DAS_COLUNAS_NAS_CONFIGURACOES - 1, 'configuracoes')).toBe('empilhado');
    expect(arranjoDosLembretes('compacta', AREA_DAS_COLUNAS_NAS_CONFIGURACOES, 'configuracoes')).toBe('segmento');
    expect(arranjoDosLembretes('normal', 1348, 'configuracoes')).toBe('segmento'); // 1920
    expect(arranjoDosLembretes('larga', 1988, 'configuracoes')).toBe('tres'); // 2560
    expect(arranjoDosLembretes('compacta', 0, 'configuracoes')).toBe('empilhado'); // sem medida
  });
});

describe('largura das prévias (sem teto, 30/11)', () => {
  it('as três nascem perto de 440 e crescem com a área, sem parar em 640 nem sobrar margem', () => {
    expect(previa(LARGURA_PARA_TRES_PREVIAS)).toBeGreaterThan(LARGURA_MINIMA_DA_PREVIA_LADO_A_LADO - 20);
    expect(previa(2288)).toBeGreaterThan(previa(LARGURA_PARA_TRES_PREVIAS));
    expect(previa(3104)).toBeGreaterThan(640); // 3440 com o menu aberto
  });

  it('uma prévia ocupa toda a coluna 2, sem o teto de 900', () => {
    expect(previa(1648)).toBe(1648 - LARGURA_DA_CONFIGURACAO - VAO);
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
