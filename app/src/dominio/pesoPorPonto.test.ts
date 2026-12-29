import type { Serie } from '../api/tipos';
import { chaveDoRecorde, montagemDaSerie, textoDosLados, textoDosPontos, totalDaMontagem, type MontagemDoAparelho } from './aparelho';
import type { Academia } from './cargasPossiveis';
import { exercicio, serie } from './exemplosDeTreino.apoioTeste';
import { divisaoPronta } from './perfilDeResistencia';
import { anilhasDisponiveis, anilhasDoPeso, backoffPorPonto, cabeNosPontos, dividirPelosPontos, ladoComPesos, ladoNosPontos, pesoPorPontoDaSerie } from './pesoPorPonto';

const DIVISAO = [{ nome: 'Em cima', percentual: 10 }, { nome: 'No meio', percentual: 90 }, { nome: 'Embaixo', percentual: 0 }];
const academia = (...anilhasKg: number[]): Academia => ({ anilhasKg, pilha: { passoKg: null, maximoKg: null, auxiliaresKg: [] }, halteresKg: [] });
const SIMPLES = academia(20, 10, 5, 2.5);
const lado = (...pesos: number[]) => ladoComPesos(DIVISAO, pesos, [20, 10, 5, 2.5]).filter((s) => s.anilhas.length);
const montagem = (esquerdo = lado(10, 90), direito = esquerdo, aparelhoId = 'padrao-x'): MontagemDoAparelho => ({ aparelhoId, apelido: 'Máquina 1', ajustes: [], esquerdo, direito });
const backoff = (percentualMin: number, percentualMax = percentualMin): Pick<Serie, 'carga'> => ({ carga: { modo: 'PERCENTUAL_WS', percentualMin, percentualMax } }) as Pick<Serie, 'carga'>;

describe('peso de cada ponto', () => {
  it('divide o peso de um lado pela porcentagem e fecha a soma no ponto mais pesado', () => {
    expect(dividirPelosPontos(100, DIVISAO)).toEqual([10, 90, 0]);
    const tercos = [33, 34, 33].map((percentual, i) => ({ nome: `p${i}`, percentual }));
    expect(dividirPelosPontos(0.05, tercos).reduce((a, b) => a + b, 0)).toBeCloseTo(0.05, 10);
    expect(dividirPelosPontos(50, [{ nome: 'a', percentual: null }, { nome: 'b' }])).toEqual([0, 0]);
    expect(dividirPelosPontos(50, divisaoPronta('FINAL'))).toEqual([0, 0, 50]);
  });

  it('vira o menor número de anilhas; o que não fecha fica numa peça com o valor exato', () => {
    expect(anilhasDoPeso(90, [25, 20, 15, 10, 5])).toEqual([{ kg: 25, quantidade: 3 }, { kg: 15, quantidade: 1 }]);
    // O guloso erraria: 15 + 5 × 1 em vez de 10 + 10.
    expect(anilhasDoPeso(20, [15, 10, 1])).toEqual([{ kg: 10, quantidade: 2 }]);
    expect(anilhasDoPeso(8, [20, 10, 5, 2.5])).toEqual([{ kg: 8, quantidade: 1 }]);
    // Passaria de 20 anilhas do mesmo peso, que o servidor recusa.
    expect(anilhasDoPeso(105, [5])).toEqual([{ kg: 105, quantidade: 1 }]);
    expect([0, null, -5, 1001].map((kg) => anilhasDoPeso(kg, [5]))).toEqual([[], [], [], []]);
    expect(anilhasDisponiveis(SIMPLES)).toEqual([20, 10, 5, 2.5]);
    expect(anilhasDisponiveis(null)).toContain(25);
  });

  it('10 em cima e 90 no meio de cada lado = 200 kg', () => {
    const m = montagem();
    expect(totalDaMontagem(m)).toBe(200);
    expect(textoDosPontos(m.esquerdo)).toBe('10 em cima · 90 no meio');
    expect(textoDosLados(m)).toBe('100 kg por lado (10 em cima · 90 no meio)');
    expect(textoDosLados(montagem(lado(10, 90), lado(90, 10)))).toBe('esquerdo 100 kg (10 em cima · 90 no meio), direito 100 kg (90 em cima · 10 no meio)');
    expect(textoDosLados(montagem([{ nome: 'Suporte 1', anilhas: [{ kg: 20, quantidade: 1 }] }]))).toBe('20 kg por lado');
    // A carga gravada é o total: o servidor não tira as anilhas.
    expect(montagemDaSerie(m, { carga: 200 })).toEqual(m);
  });

  it('a divisão do peso não separa recorde; a máquina e a alavanca, sim', () => {
    const chave = (m: MontagemDoAparelho) => chaveDoRecorde('x', m);
    expect(chave(montagem(lado(10, 90)))).toBe(chave(montagem(lado(90, 10))));
    expect(chave(montagem())).toBe('x');
    expect(chave(montagem(undefined, undefined, 'outra'))).not.toBe('x');
    expect(chave({ ...montagem(), perfil: { id: 'p1', rotulo: '3' } })).not.toBe('x');
  });

  it('o que está montado cabe nos pontos, ou não', () => {
    expect(cabeNosPontos(montagem(), DIVISAO)).toBe(true);
    expect(cabeNosPontos(montagem([]), DIVISAO)).toBe(true);
    expect(cabeNosPontos(montagem([{ nome: 'Suporte 1', anilhas: [{ kg: 20, quantidade: 1 }] }]), DIVISAO)).toBe(false);
    expect(cabeNosPontos(montagem([...lado(10), ...lado(20)]), DIVISAO)).toBe(false);
    expect(ladoNosPontos(lado(0, 90), DIVISAO).map((s) => [s.nome, s.anilhas.length > 0])).toEqual([['Em cima', false], ['No meio', true], ['Embaixo', false]]);
  });
});

describe('back-off ponto a ponto', () => {
  const base = { serie: backoff(80), divisao: DIVISAO, ws: { carga: 200, montagem: montagem() } };

  it('80% de 10 + 90 = 8 + 72 por lado, 160 kg; dá para montar 7,5 + 72,5', () => {
    const r = backoffPorPonto({ ...base, academia: SIMPLES })!;
    expect(textoDosPontos(r.exata.esquerdo)).toBe('8 em cima · 72 no meio');
    expect([r.totalKg, r.percentual]).toEqual([160, 80]);
    expect(textoDosPontos(r.montavel!.esquerdo)).toBe('7,5 em cima · 72,5 no meio');
    expect(totalDaMontagem(r.montavel!)).toBe(160);
    expect(r.exata).toMatchObject({ aparelhoId: 'padrao-x', apelido: 'Máquina 1' });
  });

  it('sem academia, ou com a exata já montável, só a exata; na faixa vale o mínimo', () => {
    expect(backoffPorPonto({ ...base, academia: null })!.montavel).toBeNull();
    expect(backoffPorPonto({ ...base, academia: academia(20, 10, 5, 2, 1) })!.montavel).toBeNull();
    expect(backoffPorPonto({ ...base, serie: backoff(50, 60), academia: null })!.totalKg).toBe(100);
  });

  it('cada lado com a própria conta', () => {
    const r = backoffPorPonto({ ...base, ws: { carga: 190, montagem: montagem(lado(10, 90), lado(0, 90)) }, academia: null })!;
    expect([r.totalKg, textoDosPontos(r.exata.direito)]).toEqual([152, '72 no meio']);
  });

  it('sem a divisão da WS não inventa: só o total, outro ponto, um lado só ou outra forma de carga', () => {
    for (const ws of [null, { carga: 200 }, { carga: 210, montagem: montagem() }, { carga: 100, montagem: montagem(lado(10, 90), []) },
      { carga: 40, montagem: montagem([{ nome: 'Suporte 1', anilhas: [{ kg: 20, quantidade: 1 }] }]) }]) {
      expect(backoffPorPonto({ ...base, ws, academia: null })).toBeNull();
    }
    expect(backoffPorPonto({ ...base, serie: { carga: { modo: 'CARGA_TRABALHO' } } as Pick<Serie, 'carga'>, academia: null })).toBeNull();
  });
});

describe('peso por ponto da série', () => {
  const ws = serie('ws', { carga: { modo: 'CARGA_TRABALHO' } as Serie['carga'] });
  const bo = serie('bo', backoff(80));
  const pedir = (e = exercicio('e', { perfilDeResistencia: { divisao: DIVISAO }, series: [ws, bo] }), indice = 1) =>
    pesoPorPontoDaSerie({ exercicio: e, indice, cargasDoDia: { ws: 200 }, registroDe: () => ({ carga: 200, montagem: montagem() }), academia: SIMPLES });

  it('o back-off parte da WS de hoje; a própria WS só tem o pedido', () => {
    expect(pedir()!.backoff!.totalKg).toBe(160);
    expect(pedir(undefined, 0)).toEqual({ divisao: DIVISAO, backoff: null });
  });

  it('série com outro pedido não herda a divisão da WS; sem divisão, nada', () => {
    const outra = { ...bo, perfilDeResistencia: { divisao: divisaoPronta('FINAL') } };
    expect(pedir(exercicio('e', { perfilDeResistencia: { divisao: DIVISAO }, series: [ws, outra] }))).toEqual({ divisao: divisaoPronta('FINAL'), backoff: null });
    expect(pedir(exercicio('e', { perfilDeResistencia: { divisao: DIVISAO }, series: [ws, { ...bo, perfilDeResistencia: { alavanca: '3' } }] }))).toBeNull();
    expect(pedir(exercicio('e', { series: [ws, bo] }))).toBeNull();
  });
});
