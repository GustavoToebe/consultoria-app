import type { SerieFeita } from '../api/tipos';
import type { MontagemDoAparelho, SuporteDeAnilhas } from './aparelho';
import { montagensDoAparelho } from './aparelho';
import { pedidoEFeito, pedidosPorPonto, semOQueOQuadroDiz } from './pedidoEFeito';

// Dados fictícios.
const DIVISAO = [{ nome: 'Em cima', percentual: 70 }, { nome: 'No meio', percentual: 0 }, { nome: 'Embaixo', percentual: 30 }];
const lado = (...pesos: [string, number][]): SuporteDeAnilhas[] => pesos.map(([nome, kg]) => ({ nome, anilhas: [{ kg, quantidade: 1 }] }));
const montagem = (esquerdo: SuporteDeAnilhas[] = [], direito = esquerdo, extra: Partial<MontagemDoAparelho> = {}): MontagemDoAparelho => ({ aparelhoId: 'a', apelido: 'Máquina 1', ajustes: [], esquerdo, direito, ...extra });
const feita = (m: MontagemDoAparelho | null, extra: Partial<SerieFeita> = {}): SerieFeita => ({
  id: 's', serieUid: 'u', tipo: 'WS', trabalho: true, carga: 80, unidade: 'kg', repeticoes: 8, concluida: true, observacao: null, montagem: m, divisaoPedida: DIVISAO, ...extra,
});
/** Sem o espaço que não quebra. */
const quadros = (series: SerieFeita[], unidade: 'kg' | 'lb' = 'kg') => JSON.parse(JSON.stringify(pedidoEFeito(series, unidade)).replaceAll('\u00a0', ' ')) as ReturnType<typeof pedidoEFeito>;

describe('pedido e feito', () => {
  it('a conta da porcentagem sobre o que ele pôs de cada lado, ao lado do peso de cada ponto', () => {
    const [q] = quadros([feita(montagem(lado(['Em cima', 27.5], ['Embaixo', 12.5])))]);
    expect(q!.linhas).toEqual([
      { ponto: 'Em cima', pedido: '70% · 28 kg', feito: ['27,5 kg'] },
      { ponto: 'Embaixo', pedido: '30% · 12 kg', feito: ['12,5 kg'] },
    ]);
    expect(q!.semFeito).toBeNull();
  });

  it('ponto pedido sem peso, ponto que ele não pediu e suporte a mais aparecem', () => {
    const [q] = quadros([feita(montagem(lado(['em cima ', 20], ['No meio', 10], ['Lateral', 10])))]);
    expect(q!.linhas).toEqual([
      { ponto: 'Em cima', pedido: '70% · 28 kg', feito: ['20 kg'] },
      { ponto: 'No meio', pedido: '—', feito: ['10 kg'] },
      { ponto: 'Embaixo', pedido: '30% · 12 kg', feito: ['sem peso'] },
      { ponto: 'Lateral', pedido: '—', feito: ['10 kg'] },
    ]);
  });

  it('lados diferentes ou um só: cada lado no seu lugar e o pedido só em porcentagem', () => {
    expect(quadros([feita(montagem(lado(['Em cima', 20]), lado(['Em cima', 17.5], ['Embaixo', 5])))])[0]!.linhas).toEqual([
      { ponto: 'Em cima', pedido: '70%', feito: ['Esquerdo 20 kg', 'Direito 17,5 kg'] },
      { ponto: 'Embaixo', pedido: '30%', feito: ['Esquerdo sem peso', 'Direito 5 kg'] },
    ]);
    expect(quadros([feita(montagem(lado(['Em cima', 20]), []))])[0]!.linhas[0]!.feito).toEqual(['Esquerdo 20 kg']);
  });

  it('máquina sem esse ajuste; sem o peso por ponto, diz que não informou', () => {
    const pedido = [{ ponto: 'Em cima', pedido: '70%', feito: [] }, { ponto: 'Embaixo', pedido: '30%', feito: [] }];
    expect(quadros([feita(montagem([], [], { semDivisao: true }))])[0]).toMatchObject({ semFeito: 'Máquina sem esse ajuste', linhas: pedido });
    expect(quadros([feita(montagem(lado(['Suporte 1', 40]), undefined, { semDivisao: true }))])[0]!.semFeito).toBe('Máquina sem esse ajuste');
    for (const m of [null, montagem(), montagem(lado(['Suporte 1', 40]))]) expect(quadros([feita(m)])[0]).toMatchObject({ semFeito: 'Não informou o peso por ponto', linhas: pedido });
  });

  it('séries iguais num quadro só; sem pedido ou não feita, fora', () => {
    const m = montagem(lado(['Em cima', 27.5], ['Embaixo', 12.5]));
    const lista = quadros([feita(m), feita(m, { repeticoes: 7 }), feita(montagem([], [], { semDivisao: true }), { tipo: 'Back off', carga: 60 }), feita(m, { divisaoPedida: undefined }), feita(m, { concluida: false })]);
    expect(lista.map((q) => q.series)).toEqual(['WS 80 kg × 8, WS 80 kg × 7', 'Back off 60 kg × 8']);
  });

  it('em libra, e com etapas sem o total montado as anilhas não contam', () => {
    expect(quadros([feita(montagem(lado(['Em cima', 20], ['Embaixo', 10])))], 'lb')[0]!.linhas[0]!.feito).toEqual(['44,1 lb']);
    const etapas = [{ posicao: 1, repeticoes: 5, carga: 50, situacao: 'FEITA' as const }];
    expect(quadros([feita(montagem(lado(['Em cima', 20])), { etapas })])[0]!.semFeito).toBe('Não informou o peso por ponto');
  });

  it('a linha do aparelho não repete o que o quadro diz; sem pedido, continua inteira', () => {
    const m = montagem(lado(['Em cima', 27.5]), undefined, { ajustes: [{ nome: 'Banco', posicao: 4, limite: null }] });
    expect(montagensDoAparelho(semOQueOQuadroDiz([feita(m)]))).toBe('Máquina 1 · Banco 4');
    expect(montagensDoAparelho(semOQueOQuadroDiz([feita(m, { divisaoPedida: undefined })]))).toContain('Cada lado');
    expect(montagensDoAparelho(semOQueOQuadroDiz([feita(montagem([], [], { semDivisao: true }))]))).toBe('Máquina 1');
    // Peso fora dos pontos não está no quadro: continua na linha.
    expect(montagensDoAparelho(semOQueOQuadroDiz([feita(montagem(lado(['Suporte 1', 40])))]))).toContain('por lado');
  });

  it('o pedido numa linha para os históricos', () => {
    expect(pedidosPorPonto([feita(null), feita(null)])?.replaceAll('\u00a0', ' ')).toBe('70% em cima · 30% embaixo');
    expect(pedidosPorPonto([feita(null, { divisaoPedida: null }), {}])).toBeNull();
  });
});
