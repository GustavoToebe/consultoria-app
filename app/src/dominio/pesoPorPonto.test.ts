import type { Serie } from '../api/tipos';
import { chaveDoRecorde, montagemDaSerie, montagensDoAparelho, textoDosLados, textoDosPontos, totalDaMontagem, type MontagemDoAparelho } from './aparelho';
import type { Academia } from './cargasPossiveis';
import { exercicio, serie } from './exemplosDeTreino.apoioTeste';
import { divisaoPronta } from './perfilDeResistencia';
import { anilhasDisponiveis, anilhasDoPeso, backoffPorPonto, cabeNosPontos, dividirPelosPontos, ladoComPesos, ladoNosPontos, montagemPeloPedido, pesoPorPontoDaSerie, soNosPontos } from './pesoPorPonto';

const DIVISAO = [{ nome: 'Em cima', percentual: 10 }, { nome: 'No meio', percentual: 90 }, { nome: 'Embaixo', percentual: 0 }];
const academia = (...anilhasKg: number[]): Academia => ({ anilhasKg, pilha: { auxiliaresKg: [] }, halteresKg: [] });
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

  it.each([2, 3, 4, 6])('com %i pontos: divide, soma os dois lados e o back-off sai em cada um', (n) => {
    const d = Array.from({ length: n }, (_, i) => ({ nome: `Ponto de vinte letr${i}`, percentual: i ? 10 : 110 - n * 10 }));
    const m = montagemPeloPedido(200, d, { aparelhoId: 'padrao-x', apelido: 'Máquina 1', ajustes: [] }, [20, 10, 5, 2.5])!;
    expect(m.esquerdo.map((s) => s.nome)).toEqual(d.map((p) => p.nome));
    expect([m.esquerdo.length, totalDaMontagem(m), cabeNosPontos(m, d)]).toEqual([n, 200, true]);
    const b = backoffPorPonto({ serie: backoff(80), divisao: d, ws: { carga: 200, montagem: m }, academia: null })!;
    expect([b.montagem.esquerdo.length, b.totalKg]).toEqual([n, 160]);
    // Ponto removido depois do treino: o registro antigo segue inteiro, e o de hoje não copia o que não existe mais.
    expect(textoDosLados(m, 'kg', true)).toContain('ponto de vinte letr0');
    expect(soNosPontos(m, d.slice(1))).toMatchObject({ esquerdo: [], direito: [] });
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
    expect(textoDosPontos(m.esquerdo)).toBe('10\u00a0kg em cima · 90\u00a0kg no meio');
    expect(textoDosPontos(m.esquerdo, 'lb')).toBe('22\u00a0lb em cima · 198,4\u00a0lb no meio');
    expect(textoDosLados(m)).toBe('Cada lado: 10\u00a0kg em cima · 90\u00a0kg no meio');
    expect(textoDosLados(montagem(lado(10, 90), lado(90, 10)))).toBe('lado esquerdo: 10\u00a0kg em cima · 90\u00a0kg no meio, lado direito: 90\u00a0kg em cima · 10\u00a0kg no meio');
    expect(textoDosLados(montagem(lado(10, 90), []))).toBe('só o lado esquerdo: 10\u00a0kg em cima · 90\u00a0kg no meio');
    expect(textoDosLados(montagem([{ nome: 'Suporte 1', anilhas: [{ kg: 20, quantidade: 1 }] }]))).toBe('20 kg por lado');
    // A carga gravada é o total: o servidor não tira as anilhas.
    expect(montagemDaSerie(m, { carga: 200 })).toEqual(m);
  });

  it('histórico e "Ver treino": o peso de cada ponto com o nome gravado na série, mesmo renomeado depois', () => {
    const suporte = (nome: string, kg: number) => ({ nome, anilhas: [{ kg, quantidade: 1 }] });
    const doDia = montagem([suporte('Alavanca 1', 20), suporte('Alavanca 2', 10)]);
    expect(montagensDoAparelho([{ montagem: doDia }])).toBe('Máquina 1 · Cada lado: 20\u00a0kg alavanca 1 · 10\u00a0kg alavanca 2 • 60\u00a0kg de anilhas');
    expect(montagensDoAparelho([{ montagem: montagem([suporte('Alavanca 1', 20)], [suporte('Alavanca 2', 10)]) }]))
      .toContain('lado esquerdo: 20\u00a0kg alavanca 1, lado direito: 10\u00a0kg alavanca 2');
    expect(montagensDoAparelho([{ montagem: doDia }], 'lb')).toContain('Cada lado: 44,1\u00a0lb alavanca 1 · 22\u00a0lb alavanca 2');
    // Um suporte só com o nome que o app deu não diz nada; dois, sim.
    expect(montagensDoAparelho([{ montagem: montagem([suporte('Suporte 1', 20)]) }])).toContain('20\u00a0kg por lado •');
    expect(montagensDoAparelho([{ montagem: montagem([suporte('Suporte 1', 20), suporte('Suporte 2', 10)]) }])).toContain('Cada lado: 20\u00a0kg suporte 1 · 10\u00a0kg suporte 2');

    // Copiar para hoje, com o ponto renomeado: ficam a máquina e os ajustes, sem as anilhas do nome antigo.
    expect(soNosPontos(doDia, DIVISAO)).toEqual(montagem([]));
    expect(soNosPontos(doDia, null)).toBe(doDia);
    expect(soNosPontos(montagem(), DIVISAO)).toEqual(montagem());
    expect(soNosPontos(null, DIVISAO)).toBeNull();
  });

  it('a divisão do peso não separa recorde; a máquina e a posição de um registro antigo, sim', () => {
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

  it('com as anilhas cadastradas, uma sugestão só: a que dá para montar, com a máquina da WS', () => {
    const r = backoffPorPonto({ ...base, academia: SIMPLES })!;
    expect(textoDosPontos(r.montagem.esquerdo)).toBe('7,5\u00a0kg em cima · 72,5\u00a0kg no meio');
    expect(r).toEqual({ percentual: 80, totalKg: 160, montagem: expect.objectContaining({ aparelhoId: 'padrao-x', apelido: 'Máquina 1' }) });
    expect(totalDaMontagem(r.montagem)).toBe(160);
  });

  it('sem anilhas cadastradas, a conta exata, mesmo com o resto da academia preenchido', () => {
    for (const a of [null, academia()]) expect(textoDosPontos(backoffPorPonto({ ...base, academia: a })!.montagem.esquerdo)).toBe('8\u00a0kg em cima · 72\u00a0kg no meio');
    expect(textoDosPontos(backoffPorPonto({ ...base, academia: academia(20, 10, 5, 2, 1) })!.montagem.esquerdo)).toBe('8\u00a0kg em cima · 72\u00a0kg no meio');
    // Na faixa vale o mínimo.
    expect(backoffPorPonto({ ...base, serie: backoff(50, 60), academia: null })!.totalKg).toBe(100);
  });

  it('o total é o da sugestão montada, e ponto leve demais para as anilhas fica com a conta exata em vez de sumir', () => {
    const r = backoffPorPonto({ ...base, ws: { carga: 164, montagem: montagem(lado(2, 80)) }, academia: academia(20, 5) })!;
    expect(textoDosPontos(r.montagem.esquerdo)).toBe('1,6\u00a0kg em cima · 65\u00a0kg no meio');
    expect(r.totalKg).toBe(133.2);
  });

  it('a posição da alavanca de uma WS antiga não vai para o back-off', () => {
    const ws = { carga: 200, montagem: { ...montagem(), perfil: { id: 'p1', rotulo: '3' } } };
    expect(backoffPorPonto({ ...base, ws, academia: null })!.montagem).not.toHaveProperty('perfil');
  });

  it('cada lado com a própria conta', () => {
    const r = backoffPorPonto({ ...base, ws: { carga: 190, montagem: montagem(lado(10, 90), lado(0, 90)) }, academia: null })!;
    expect([r.totalKg, textoDosPontos(r.montagem.direito)]).toEqual([152, '72\u00a0kg no meio']);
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

  it('o back-off parte da WS de hoje; a própria WS, sem carga de hoje, só tem o pedido', () => {
    expect(pedir()!.sugestao).toMatchObject({ origem: 'PERCENTUAL', percentual: 80, totalKg: 160 });
    expect(pedir(undefined, 0)).toEqual({ divisao: DIVISAO, sugestao: null });
  });

  const MAQUINA = { aparelhoId: 'padrao-x', apelido: 'Máquina 1', ajustes: [{ nome: 'Banco', posicao: 4, limite: null }] };
  const pontosDe = (m: MontagemDoAparelho | undefined) => m && [textoDosPontos(m.esquerdo), textoDosPontos(m.direito)];
  const daCargaDeHoje = (extra: Partial<Parameters<typeof pesoPorPontoDaSerie>[0]> = {}) => pesoPorPontoDaSerie({
    exercicio: exercicio('e', { perfilDeResistencia: { divisao: DIVISAO }, series: [ws, bo] }), indice: 0, cargasDoDia: {}, registroDe: () => null,
    academia: SIMPLES, cargaDeHoje: 200, sugestaoKg: 200, maquina: MAQUINA, ...extra,
  })!.sugestao;

  it('com a carga de trabalho de hoje, a WS já sai dividida pelo pedido, na máquina da última vez', () => {
    const s = daCargaDeHoje()!;
    expect(s).toMatchObject({ origem: 'PEDIDO', totalKg: 200, montagem: MAQUINA });
    expect(pontosDe(s.montagem)).toEqual(['10\u00a0kg em cima · 90\u00a0kg no meio', '10\u00a0kg em cima · 90\u00a0kg no meio']);
    // O que não fecha com as anilhas fica exato: o total é o que o aluno pôs.
    expect(daCargaDeHoje({ cargaDeHoje: 175, sugestaoKg: 175 })).toMatchObject({ totalKg: 175 });
    expect(totalDaMontagem(daCargaDeHoje({ cargaDeHoje: 175, sugestaoKg: 175 })!.montagem)).toBe(175);
  });

  it('o "% da WS" antes da WS feita parte da carga de hoje e dá o mesmo que depois dela', () => {
    const antes = daCargaDeHoje({ indice: 1, sugestaoKg: 160 })!;
    expect(antes).toMatchObject({ origem: 'PERCENTUAL', percentual: 80, totalKg: 160, montagem: MAQUINA });
    expect(pontosDe(antes.montagem)).toEqual(pontosDe(pedir()!.sugestao!.montagem));
  });

  it('a WS seguinte repete a divisão que o aluno fez, não a do pedido', () => {
    const feita = { carga: 200, montagem: montagem(lado(20, 80)) };
    const s = pesoPorPontoDaSerie({ exercicio: exercicio('e', { perfilDeResistencia: { divisao: DIVISAO }, series: [ws, { ...ws, uid: 'ws2' }] }), indice: 1,
      cargasDoDia: { ws: 200 }, registroDe: () => feita, academia: SIMPLES, cargaDeHoje: 200, sugestaoKg: 200, maquina: MAQUINA })!.sugestao!;
    expect(s.origem).toBe('WS_ANTERIOR');
    expect(pontosDe(s.montagem)![0]).toBe('20\u00a0kg em cima · 80\u00a0kg no meio');
  });

  it('sem de onde partir não inventa: carga da última vez, WS feita só com o total, carga fixa ou ponto fora do limite', () => {
    expect(daCargaDeHoje({ cargaDeHoje: null })).toBeNull();
    expect(daCargaDeHoje({ sugestaoKg: null })).toBeNull();
    expect(daCargaDeHoje({ maquina: null })).toBeNull();
    expect(daCargaDeHoje({ indice: 1, cargasDoDia: { ws: 210 }, registroDe: () => ({ carga: 210 }), sugestaoKg: 168 })).toBeNull();
    expect(daCargaDeHoje({ cargaDeHoje: 0.05, sugestaoKg: 0.05 })).toBeNull();
    const fixa = { ...ws, carga: { modo: 'CARGA_FIXA', valorKg: 200 } as Serie['carga'] };
    expect(daCargaDeHoje({ exercicio: exercicio('e', { perfilDeResistencia: { divisao: DIVISAO }, series: [fixa] }) })).toBeNull();
  });

  it('série com outro pedido não herda a divisão da WS; sem divisão, nada', () => {
    const outra = { ...bo, perfilDeResistencia: { divisao: divisaoPronta('FINAL') } };
    expect(pedir(exercicio('e', { perfilDeResistencia: { divisao: DIVISAO }, series: [ws, outra] }))).toEqual({ divisao: divisaoPronta('FINAL'), sugestao: null });
    expect(pedir(exercicio('e', { perfilDeResistencia: { divisao: DIVISAO }, series: [ws, { ...bo, perfilDeResistencia: { recado: 'devagar' } }] }))).toBeNull();
    expect(pedir(exercicio('e', { series: [ws, bo] }))).toBeNull();
  });
});
