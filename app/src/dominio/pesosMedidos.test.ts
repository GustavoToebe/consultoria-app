import { colunasDaAlvenaria } from './alvenaria';
import { pecasQueEsticam, pesosMedidos } from './pesosMedidos';

const CHAVES = ['tema', 'leitura', 'layout', 'treino', 'navegador', 'avisos'];
/** Alturas fictícias de 1280 (coluna de ~500 px). */
const ALTURAS = [1160, 740, 240, 520, 140, 160];
const medidas = (alturas: number[], largura = 508) => Object.fromEntries(CHAVES.map((c, i) => [c, { largura, altura: alturas[i] }]));

describe('pesosMedidos', () => {
  it('peso = altura + vão: a alvenaria põe cada peça, em ordem, na coluna mais baixa de verdade', () => {
    const lidos = pesosMedidos(CHAVES, medidas(ALTURAS), 24)!;
    expect(lidos.pesos.tema).toBe(1184);
    // Tema | Leitura; Layout e Treino na de Leitura (mais baixa); Navegador e Avisos na de Tema.
    expect(colunasDaAlvenaria(CHAVES.map((c) => lidos.pesos[c]), 2)).toEqual([0, 1, 1, 1, 0, 0]);
  });

  it('sem medida de alguma peça, ou com larguras diferentes (redimensionando), ainda não decide', () => {
    const faltando = medidas(ALTURAS);
    delete faltando.avisos;
    expect(pesosMedidos(CHAVES, faltando, 24)).toBeNull();
    expect(pesosMedidos(CHAVES, { ...medidas(ALTURAS), tema: { largura: 800, altura: 900 } }, 24)).toBeNull();
    expect(pesosMedidos([], {}, 24)).toBeNull();
    // Meio pixel de arredondamento da web não conta como outra largura.
    expect(pesosMedidos(CHAVES, { ...medidas(ALTURAS), tema: { largura: 508.5, altura: 1160 } }, 24)).not.toBeNull();
  });

  it('a assinatura muda com a largura e com a peça vazia que ganha conteúdo, não com a altura de uma peça já posta', () => {
    const base = pesosMedidos(CHAVES, medidas(ALTURAS), 24)!;
    const textoMaior = pesosMedidos(CHAVES, medidas(ALTURAS.map((a) => a * 1.2)), 24)!;
    expect(textoMaior.assinatura).toBe(base.assinatura);
    expect(pesosMedidos(CHAVES, medidas(ALTURAS, 810), 24)!.assinatura).not.toBe(base.assinatura);
    // O aviso ainda carregando (altura 0) não pesa nem entra na assinatura.
    const semAviso = pesosMedidos(CHAVES, medidas([...ALTURAS.slice(0, 5), 0]), 24)!;
    expect(semAviso.pesos.avisos).toBe(0);
    expect(semAviso.assinatura).not.toBe(base.assinatura);
  });
});

describe('pecasQueEsticam', () => {
  it('a última peça com conteúdo de cada coluna; a vazia no fim da coluna não estica', () => {
    // colunas: 0 0 1 1 0 ; a última da coluna 0 (índice 4) está vazia, então estica a 1.
    expect([...pecasQueEsticam([0, 0, 1, 1, 0], [300, 200, 400, 100, 0])].sort()).toEqual([1, 3]);
    expect([...pecasQueEsticam([0, 1, 2], [10, 0, 5])].sort()).toEqual([0, 2]);
    expect(pecasQueEsticam([], []).size).toBe(0);
  });
});
