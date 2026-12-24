import { arranjoDoEditorDePost, capasPorLinha, paginasNaMesa, sugestoesNaTela, VAO_DAS_CAPAS, vizinhasDaPagina } from './arranjoDosPosts';

const VAO = 24;

test('a prévia é sempre a maior coluna e os painéis ficam de 400 a 480', () => {
  for (let largura = 960; largura <= 3400; largura += 20) {
    const { aoLado, semAbas, painel } = arranjoDoEditorDePost(largura);
    expect(aoLado).toBe(true);
    expect(painel).toBeGreaterThanOrEqual(400);
    expect(painel).toBeLessThanOrEqual(480);
    const previa = largura - (semAbas ? 3 : 1) * (painel + VAO);
    expect([largura, previa > painel]).toEqual([largura, true]);
  }
  expect(arranjoDoEditorDePost(720).aoLado).toBe(false);
  expect(arranjoDoEditorDePost(1648).semAbas).toBe(false);
  expect(arranjoDoEditorDePost(2288).semAbas).toBe(true);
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
