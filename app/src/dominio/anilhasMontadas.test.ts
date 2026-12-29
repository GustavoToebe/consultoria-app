import { anilhasQueSomam, ladosParaOTotal, montagemPronta, pesoAMontar, textoDoPedido, type PesosDaSerie } from './anilhasMontadas';
import { QUANTIDADE_MAXIMA, type MontagemDoAparelho, type SuporteDeAnilhas } from './aparelho';
import type { Academia } from './cargasPossiveis';

const academia = (...anilhasKg: number[]): Academia => ({ anilhasKg, halteresKg: [], pilha: { passoKg: null, maximoKg: null, auxiliaresKg: [] } });
const lado = (...anilhas: [number, number][]): SuporteDeAnilhas[] => [{ nome: 'Suporte 1', anilhas: anilhas.map(([kg, quantidade]) => ({ kg, quantidade })) }];
const montagem = (esquerdo: SuporteDeAnilhas[], direito = esquerdo): MontagemDoAparelho => ({ aparelhoId: 'a1', apelido: 'Máquina 1', ajustes: [], esquerdo, direito });
const pesos = (p: Partial<PesosDaSerie> = {}): PesosDaSerie => ({ serieKg: null, fixaKg: null, sugestaoKg: null, ultimaKg: null, ...p });
const pronta = (p: Partial<Parameters<typeof montagemPronta>[0]> = {}) => montagemPronta({ salva: null, ultima: null, pesos: pesos(), academia: academia(20, 15, 10, 5, 2.5), ...p });
const nb = (t: string) => t.replace(/\u00a0/g, ' ');
const soma = (kg: number, ...anilhas: number[]) => anilhasQueSomam(kg, anilhas)?.map((a) => [a.kg, a.quantidade]) ?? null;

describe('anilhas que somam o peso de um lado', () => {
  it('15 e 10: a maior primeiro erraria', () => {
    expect(soma(20, 15, 10)).toEqual([[10, 2]]);
    expect(soma(25, 10, 15)).toEqual([[15, 1], [10, 1]]);
    expect(soma(30, 25, 15, 10)).toEqual([[15, 2]]);
    expect(soma(30, 15, 10)).toEqual([[15, 2]]);
  });

  it('20, 10, 5 e 2,5: o menor número de peças', () => {
    expect(soma(57.5, 20, 10, 5, 2.5)).toEqual([[20, 2], [10, 1], [5, 1], [2.5, 1]]);
    expect(soma(40, 20, 10, 5, 2.5)).toEqual([[20, 2]]);
    expect(soma(2.5, 20, 10, 5, 2.5)).toEqual([[2.5, 1]]);
    expect(soma(3.75, 2.5, 1.25)).toEqual([[2.5, 1], [1.25, 1]]);
  });

  it('empate: a mais pesada', () => {
    expect(soma(30, 20, 15, 10)).toEqual([[20, 1], [10, 1]]);
  });

  it('confere com a busca por força bruta, em qualquer peso até 60', () => {
    const anilhas = [25, 15, 10, 2.5];
    for (let kg = 2.5; kg <= 60; kg += 2.5) {
      let menor = Infinity;
      for (let a = 0; a <= 2; a++) for (let b = 0; b <= 4; b++) for (let c = 0; c <= 6; c++) {
        const d = (kg - a * 25 - b * 15 - c * 10) / 2.5;
        if (d >= 0 && Number.isInteger(d)) menor = Math.min(menor, a + b + c + d);
      }
      const achadas = anilhasQueSomam(kg, anilhas)!;
      expect(achadas.reduce((s, x) => s + x.kg * x.quantidade, 0)).toBe(kg);
      expect(achadas.reduce((s, x) => s + x.quantidade, 0)).toBe(menor);
    }
  });

  it('não fecha, não inventa: impossível, zero, sem anilhas, casa demais, peso absurdo ou mais peças do que a folha aceita', () => {
    expect(soma(41, 20, 10, 5, 2.5)).toBeNull();
    expect(soma(5, 15, 10)).toBeNull();
    expect(soma(0, 10)).toBeNull();
    expect(soma(-10, 10)).toBeNull();
    expect(soma(NaN, 10)).toBeNull();
    expect(soma(10)).toBeNull();
    expect(soma(2.505, 2.5)).toBeNull();
    expect(soma(5000, 20)).toBeNull();
    expect(soma(QUANTIDADE_MAXIMA, 1)).toEqual([[1, QUANTIDADE_MAXIMA]]);
    expect(soma(QUANTIDADE_MAXIMA + 1, 1)).toBeNull();
  });

  it('o total vai metade para cada lado', () => {
    expect(ladosParaOTotal(80, [20, 10])).toEqual({ esquerdo: lado([20, 2]), direito: lado([20, 2]) });
    expect(ladosParaOTotal(82, [20, 10, 5, 2.5])).toBeNull();
  });
});

describe('o peso a montar', () => {
  it('série, carga fixa, sugestão, última vez; sem nenhum, nada', () => {
    expect(pesoAMontar({ serieKg: 60, fixaKg: 80, sugestaoKg: 70, ultimaKg: 50 })).toEqual({ kg: 60, origem: 'SERIE' });
    expect(pesoAMontar(pesos({ fixaKg: 80, sugestaoKg: 70, ultimaKg: 50 }))).toEqual({ kg: 80, origem: 'TREINO' });
    expect(pesoAMontar(pesos({ sugestaoKg: 70, ultimaKg: 50 }))).toEqual({ kg: 70, origem: 'SUGESTAO' });
    expect(pesoAMontar(pesos({ serieKg: 0, ultimaKg: 50 }))).toEqual({ kg: 50, origem: 'ULTIMA' });
    expect(pesoAMontar(pesos())).toBeNull();
  });

  it('diz de onde veio, na unidade do aluno', () => {
    expect(nb(textoDoPedido({ kg: 82, origem: 'TREINO' }, 'kg'))).toBe('O treino pede 82 kg');
    expect(nb(textoDoPedido({ kg: 82.5, origem: 'SERIE' }, 'kg'))).toBe('Você informou 82,5 kg');
    expect(nb(textoDoPedido({ kg: 45.36, origem: 'TREINO' }, 'lb'))).toBe('O treino pede 100 lb');
  });
});

describe('a montagem que a folha traz pronta', () => {
  it('calcula com as anilhas da academia', () => {
    expect(pronta({ pesos: pesos({ sugestaoKg: 80 }) })).toEqual({ lados: { esquerdo: lado([20, 2]), direito: lado([20, 2]) }, origem: 'CALCULADA', naoFecha: null, pedido: null });
  });

  it('sem peso ou sem academia abre vazia, com o pedido à vista', () => {
    expect(pronta()).toEqual({ lados: null, origem: null, naoFecha: null, pedido: null });
    expect(pronta({ pesos: pesos({ fixaKg: 80 }), academia: null })).toEqual({ lados: null, origem: null, naoFecha: null, pedido: { kg: 80, origem: 'TREINO' } });
    expect(pronta({ pesos: pesos({ fixaKg: 80 }), academia: academia() }).lados).toBeNull();
  });

  it('a montagem da série vale sempre, com lados diferentes também', () => {
    const salva = montagem(lado([20, 1]), lado([15, 1]));
    expect(pronta({ salva, pesos: pesos({ serieKg: 35 }) })).toMatchObject({ lados: { esquerdo: salva.esquerdo, direito: salva.direito }, origem: 'COPIA', naoFecha: null });
    expect(pronta({ salva, pesos: pesos({ serieKg: 90 }) }).lados).toEqual({ esquerdo: salva.esquerdo, direito: salva.direito });
  });

  it('a da última vez vale mais que a calculada só com o mesmo peso', () => {
    const ultima = montagem(lado([10, 4]));
    expect(pronta({ ultima, pesos: pesos({ sugestaoKg: 80, ultimaKg: 80 }) })).toMatchObject({ lados: { esquerdo: lado([10, 4]) }, origem: 'COPIA' });
    expect(pronta({ ultima, pesos: pesos({ sugestaoKg: 90, ultimaKg: 80 }) })).toMatchObject({ lados: { esquerdo: lado([20, 2], [5, 1]) }, origem: 'CALCULADA' });
  });

  it('sem academia a última vez serve de ponto de partida, menos com outro peso já informado', () => {
    const ultima = montagem(lado([10, 4]));
    expect(pronta({ ultima, academia: null, pesos: pesos({ sugestaoKg: 90, ultimaKg: 80 }) })).toMatchObject({ lados: { esquerdo: lado([10, 4]) }, pedido: { kg: 90, origem: 'SUGESTAO' } });
    expect(pronta({ ultima, academia: null, pesos: pesos({ serieKg: 90, ultimaKg: 80 }) })).toMatchObject({ lados: null, pedido: { kg: 90, origem: 'SERIE' } });
  });

  it('peso impossível: monta o mais perto, oferece o vizinho e guarda o pedido', () => {
    const p = pronta({ pesos: pesos({ fixaKg: 82 }), academia: academia(20, 10, 5, 2.5) });
    expect(p.lados).toEqual({ esquerdo: lado([20, 2]), direito: lado([20, 2]) });
    expect(p.naoFecha).toMatchObject({ kg: 82, origem: 'TREINO', opcoes: [{ kg: 80, rotulo: 'O mais perto' }, { kg: 85, rotulo: 'Logo acima' }] });
    expect(pronta({ pesos: pesos({ fixaKg: 84 }), academia: academia(20, 10, 5, 2.5) }).naoFecha?.opcoes.map((o) => [o.kg, o.rotulo])).toEqual([[85, 'O mais perto'], [80, 'Logo abaixo']]);
  });

  it('menor que a menor anilha: só há o vizinho de cima', () => {
    expect(pronta({ pesos: pesos({ fixaKg: 3 }), academia: academia(20, 10) }).naoFecha?.opcoes.map((o) => o.kg)).toEqual([20]);
  });

  it('a carga fixa do treinador fica à vista com qualquer peso na série', () => {
    expect(pronta({ pesos: pesos({ serieKg: 60, fixaKg: 80 }) })).toMatchObject({ lados: { esquerdo: lado([20, 1], [10, 1]) }, pedido: { kg: 80, origem: 'TREINO' }, naoFecha: null });
    const escolhida = montagem(lado([20, 2]));
    expect(pronta({ salva: escolhida, pesos: pesos({ serieKg: 80, fixaKg: 82 }) })).toMatchObject({ lados: { esquerdo: escolhida.esquerdo }, naoFecha: { kg: 82, origem: 'TREINO' } });
  });

  it('vários suportes: não divide, copia a última e diz o peso pedido', () => {
    const suportes = [{ nome: 'Superior', anilhas: [{ kg: 20, quantidade: 1 }] }, { nome: 'Inferior', anilhas: [{ kg: 10, quantidade: 1 }] }];
    const ultima = montagem(suportes);
    expect(pronta({ ultima, pesos: pesos({ fixaKg: 80, ultimaKg: 60 }) })).toEqual({ lados: { esquerdo: suportes, direito: suportes }, origem: 'COPIA', naoFecha: null, pedido: { kg: 80, origem: 'TREINO' } });
    expect(pronta({ ultima, pesos: pesos({ serieKg: 80, ultimaKg: 60 }) })).toMatchObject({ lados: null, pedido: { kg: 80, origem: 'SERIE' } });
  });
});
