import { arranjoDoEditorDePost, capasPorLinha, gradeDaEscrita, paginasNaMesa, sugestoesNaTela, VAO_DA_ESCRITA, VAO_DAS_CAPAS, vizinhasDaPagina } from './arranjoDosPosts';

const VAO = 24;

const arranjo = (largura: number, janela: number) => arranjoDoEditorDePost({ largura, alturaMaxima: janela - 232, moldura: 148 });

test('a prévia é sempre a maior coluna e os painéis ficam de 400 a 480', () => {
  for (const janela of [720, 1080, 1440, 2160]) {
    for (let largura = 960; largura <= 3400; largura += 20) {
      const { aoLado, colunas, painel } = arranjo(largura, janela);
      expect(aoLado).toBe(true);
      expect(painel).toBeGreaterThanOrEqual(400);
      expect(painel).toBeLessThanOrEqual(480);
      const previa = largura - colunas * (painel + VAO);
      expect([largura, janela, previa > painel]).toEqual([largura, janela, true]);
    }
  }
  expect(arranjo(720, 1080).aoLado).toBe(false);
});

test('três colunas só onde a página fica alta; senão duas, e a página cresce', () => {
  // Conteúdo de 1920, 2560 e 3440 px com o menu aberto e recolhido.
  expect([1623, 1791].map((l) => arranjo(l, 1080).colunas)).toEqual([1, 1]);
  expect([2263, 2431].map((l) => arranjo(l, 1080).colunas)).toEqual([3, 3]);
  expect([2263, 2431].map((l) => arranjo(l, 1440).colunas)).toEqual([2, 2]);
  expect([3143, 3311].map((l) => arranjo(l, 1440).colunas)).toEqual([3, 3]);
  const { colunas, painel } = arranjo(2263, 1440);
  expect(paginasNaMesa({ largura: 2263 - colunas * (painel + VAO) - 148, alturaMaxima: 1208, proporcao: 4 / 5, alturaFixa: false }).altura).toBeGreaterThan(1000);
});

test('as páginas cabem na mesa em qualquer formato; vizinhas inteiras, na altura da página e nunca maiores que a metade', () => {
  for (const proporcao of [1, 4 / 5, 9 / 16]) {
    for (const largura of [280, 440, 600, 760, 1000, 1500]) {
      for (const alturaFixa of [true, false]) {
        const { altura, pagina, vizinha, sobra } = paginasNaMesa({ largura, alturaMaxima: 668, proporcao, alturaFixa });
        expect(altura).toBeLessThanOrEqual(668);
        expect(pagina / proporcao).toBeLessThanOrEqual(altura + 2);
        expect(vizinha).toBeLessThanOrEqual(pagina / 2);
        expect(pagina + (vizinha ? vizinha + VAO : 0)).toBeLessThanOrEqual(largura);
        expect(sobra).toBeGreaterThanOrEqual(0);
        expect(2 * (vizinha / proporcao)).toBeLessThanOrEqual(altura);
        if (largura >= 760) expect(vizinha).toBeGreaterThan(0);
        if (alturaFixa && largura < 760) expect(vizinha).toBe(0);
      }
    }
  }
  const noCelular = (proporcao: number) => paginasNaMesa({ largura: 326, alturaMaxima: 420, proporcao, alturaFixa: true }).altura;
  expect(noCelular(1)).toBe(noCelular(9 / 16));
});

test('vizinhas: a anterior e a próxima; nas pontas, as duas mais perto', () => {
  expect([0, 1, 4].map((i) => vizinhasDaPagina(i, 5))).toEqual([[1, 2], [0, 2], [2, 3]]);
  expect(vizinhasDaPagina(1, 2)).toEqual([0]);
  expect(vizinhasDaPagina(0, 1)).toEqual([]);
});

test('capas: duas no celular, no mínimo três no resto, e a linha é toda usada', () => {
  expect(capasPorLinha(358)).toEqual({ colunas: 2, capa: 171 });
  expect(capasPorLinha(600).colunas).toBe(3);
  for (const largura of [600, 1008, 1648, 2288, 3104]) {
    const { colunas, capa } = capasPorLinha(largura);
    expect(largura - (colunas * capa + (colunas - 1) * VAO_DAS_CAPAS)).toBeLessThan(colunas);
    expect(sugestoesNaTela(colunas)).toBe(colunas);
  }
  expect(capasPorLinha(3311).colunas).toBe(12);
  expect(sugestoesNaTela(2)).toBe(4);
});

test('as páginas sendo escritas cabem na largura e, fora do celular, também na altura', () => {
  for (const [largura, altura] of [[326, 500], [390, 560], [960, 520], [1560, 800], [2300, 1160], [3100, 1160]]) {
    for (const proporcao of [1, 4 / 5, 9 / 16]) {
      for (let total = 1; total <= 10; total++) {
        const { colunas, pagina } = gradeDaEscrita({ largura, altura, total, proporcao });
        expect(colunas * pagina + (colunas - 1) * VAO_DA_ESCRITA).toBeLessThanOrEqual(largura);
        const linhas = Math.ceil(total / colunas);
        // Na janela baixa demais a página para no menor tamanho legível e a tela rola.
        if (largura >= 480 && pagina > 132) expect(linhas * (pagina / proporcao + 28) + (linhas - 1) * VAO_DA_ESCRITA).toBeLessThanOrEqual(altura + 1);
      }
    }
  }
  expect(gradeDaEscrita({ largura: 390, altura: 560, total: 6, proporcao: 4 / 5 }).colunas).toBe(2);
  // Na tela ultralarga, cinco páginas numa linha só.
  expect(gradeDaEscrita({ largura: 3100, altura: 1160, total: 5, proporcao: 4 / 5 }).colunas).toBe(5);
});
