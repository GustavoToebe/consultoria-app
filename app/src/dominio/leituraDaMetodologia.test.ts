import type { Carga } from '../api/tipos';
import { chipsDoTipo, explicacaoSemONome, geralPorColuna, listasPorColuna, tamanhoDaCombinacao, textoDoRodape } from './leituraDaMetodologia';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';

const carga = (modo: Carga['modo'], extra: Partial<Carga> = {}): Carga => ({ modo, percentualMin: null, percentualMax: null, ...extra });
const tipo = (min: number | null, max: number | null, cargaPadrao: Carga | null, rir: number | null = null) =>
  ({ repeticoes: min == null ? null : { min, max }, cargaPadrao, esforcoPadrao: rir == null ? null : { rir, rpe: null } });
const textos = (t: ReturnType<typeof tipo>, ws = 'Working set') => chipsDoTipo(t, ws).map((c) => `${c.parte}:${c.texto}`);

describe('chipsDoTipo (os cinco exemplos do pedido, com a WS chamada "Working set")', () => {
  it('Aquecimento: só as repetições', () => {
    expect(textos(tipo(10, 15, null))).toEqual(['repeticoes:10 a 15 reps']);
  });
  it('Feeder set: repetições e o percentual da WS pelo nome dela', () => {
    expect(textos(tipo(3, 3, carga('PERCENTUAL_WS', { percentualMin: 85 })))).toEqual(['repeticoes:3 reps', 'carga:85% da Working set']);
  });
  it('Working set: repetições, carga de trabalho e RIR', () => {
    expect(textos(tipo(3, 6, carga('CARGA_TRABALHO'), 1))).toEqual(['repeticoes:3 a 6 reps', 'carga:carga de trabalho', 'esforco:1 RIR']);
  });
  it('Back off: repetições e percentual', () => {
    expect(textos(tipo(6, 8, carga('PERCENTUAL_WS', { percentualMin: 85 })))).toEqual(['repeticoes:6 a 8 reps', 'carga:85% da Working set']);
  });
  it('Top set: acima da anterior curto e "até a falha" para RIR 0', () => {
    expect(textos(tipo(6, 8, carga('ACIMA_DA_ANTERIOR', { percentualMin: 5, percentualMax: 10 }), 0)))
      .toEqual(['repeticoes:6 a 8 reps', 'carga:5% a 10% acima', 'esforco:até a falha']);
  });
  it('acima da anterior sem faixa: a regra automática de máquina e livre; em kg, o acréscimo', () => {
    expect(textos(tipo(null, null, carga('ACIMA_DA_ANTERIOR')))).toEqual(['carga:máquina 5% a 10% acima', 'carga:livre 1% a 5% acima']);
    expect(textos(tipo(null, null, carga('ACIMA_DA_ANTERIOR', { kgMin: 2.5, kgMax: 5 })))).toEqual(['carga:+2,5 a 5 kg acima']);
  });
  it('campo vazio ou incompleto não vira chip', () => {
    expect(textos(tipo(3, null, carga('NENHUMA')))).toEqual([]);
    expect(textos(tipo(null, null, carga('PERCENTUAL_WS')))).toEqual([]);
    expect(textos(tipo(null, null, carga('CARGA_FIXA', { valorKg: 0 })))).toEqual([]);
  });
  it('a metodologia padrão (WS chamada "WS")', () => {
    const [, fs, ws] = CONFIGURACAO_PADRAO.tipos;
    expect(chipsDoTipo(fs, 'WS').map((c) => c.texto)).toEqual(['3 a 5 reps', '85% da WS']);
    expect(chipsDoTipo(ws, 'WS').map((c) => c.texto)).toEqual(['3 a 6 reps', 'carga de trabalho', 'até a falha']);
  });
});

describe('explicacaoSemONome', () => {
  it('tira o nome repetido no começo e põe a maiúscula', () => {
    expect(explicacaoSemONome('Feeder set: série de reconhecimento.', 'Feeder set')).toBe('Série de reconhecimento.');
    expect(explicacaoSemONome('Working set: a série de trabalho.', ' working  SET ')).toBe('A série de trabalho.');
    expect(explicacaoSemONome('Muscle Round: a série é dividida em blocos.', 'Muscle Round')).toBe('A série é dividida em blocos.');
    expect(explicacaoSemONome('Pré-exaustão: dois exercícios.', 'Pre-exaustao')).toBe('Dois exercícios.');
  });
  it('com os nomes padrão, tira o rótulo que o texto padrão do sistema usa para o mesmo código', () => {
    expect(explicacaoSemONome('Feeder set: série de reconhecimento.', 'FS', 'FEEDER')).toBe('Série de reconhecimento.');
    expect(explicacaoSemONome('Working set: a série de trabalho.', 'WS', 'WORKING')).toBe('A série de trabalho.');
    expect(explicacaoSemONome('Muscle Round: blocos.', 'Cluster', 'CLUSTER')).toBe('Blocos.');
    for (const t of [...CONFIGURACAO_PADRAO.tipos.map((x) => [x.explicacao, x.nome, x.codigo]), ...CONFIGURACAO_PADRAO.tecnicas.map((x) => [x.explicacao, x.nome, x.tipo])]) {
      expect(explicacaoSemONome(t[0], t[1], t[2])).not.toMatch(/^(Feeder set|Working set|Muscle Round):/);
    }
  });
  it('mantém outro rótulo (um "Atenção:" do treinador, o rótulo do padrão em outro item, sem código)', () => {
    expect(explicacaoSemONome('Feeder set: série de reconhecimento.', 'FS')).toBe('Feeder set: série de reconhecimento.');
    expect(explicacaoSemONome('Muscle Round: blocos.', 'Rest pause', 'REST_PAUSE')).toBe('Muscle Round: blocos.');
    expect(explicacaoSemONome('Atenção: só com parceiro.', 'Forced reps', 'FORCED_REPS')).toBe('Atenção: só com parceiro.');
    expect(explicacaoSemONome('Máquinas: 5% a 10%.', '', 'TOP_SET')).toBe('Máquinas: 5% a 10%.');
  });
  it('sem explicação, vazio', () => {
    expect(explicacaoSemONome(null, 'FS')).toBe('');
    expect(explicacaoSemONome('  ', 'FS')).toBe('');
  });
});

describe('tamanhoDaCombinacao', () => {
  it('pelo mínimo do editor de treino', () => {
    expect(tamanhoDaCombinacao('SUPERSET')).toBe('2 exercícios');
    expect(tamanhoDaCombinacao('TRI_SET')).toBe('3 exercícios');
    expect(tamanhoDaCombinacao('GIANT_SET')).toBe('4+ exercícios');
    expect(tamanhoDaCombinacao('CIRCUITO')).toBe('3+ exercícios · voltas');
    expect(tamanhoDaCombinacao('PRE_EXAUSTAO')).toBe('2 exercícios');
  });
});

describe('listasPorColuna e textoDoRodape', () => {
  it('ordem fixa por número de colunas, cada lista uma vez', () => {
    expect(listasPorColuna(3)).toEqual([['tipos'], ['tecnicas'], ['combinacoes']]);
    expect(listasPorColuna(2)).toEqual([['tipos'], ['tecnicas', 'combinacoes']]);
    expect(listasPorColuna(1)).toEqual([['tipos', 'tecnicas', 'combinacoes']]);
  });
  it('"Geral": três colunas no pedido; com duas, as curtas juntas e as instruções ao lado', () => {
    expect(geralPorColuna(3)).toEqual([['carga'], ['instrucoes'], ['rodape']]);
    expect(geralPorColuna(2)).toEqual([['carga', 'rodape'], ['instrucoes']]);
    expect(geralPorColuna(1)).toEqual([['carga', 'instrucoes', 'rodape']]);
  });
  it('rodapé vazio diz "Sem rodapé"', () => {
    expect(textoDoRodape('')).toBe('Sem rodapé');
    expect(textoDoRodape(null)).toBe('Sem rodapé');
    expect(textoDoRodape(' Consultoria fictícia ')).toBe('Consultoria fictícia');
  });
});
