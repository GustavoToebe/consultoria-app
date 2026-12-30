/* eslint-disable @typescript-eslint/no-require-imports */
import type { ResumoDoBloco } from '../../dominio/editorDeTreino';
import { colunasDasSeries } from './colunasDasSeries';
import { descansoSemQuebra, TabelaDeBlocos, type LinhaDoBloco } from './TabelaDeBlocos';

jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, variante: 'escuro', bordas: { item: 1 }, fatorTexto: 1 }),
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../FolhaDeAcoes', () => ({ FolhaDeAcoes: () => null }));
jest.mock('../../ui/ArrasteDaLista', () => ({
  LARGURA_DA_ALCA: 24, useArrasteDaLista: () => ({}), AlcaDeArraste: () => null,
  ItemArrastavel: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').View, null, children),
}));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: () => undefined }) }));
jest.mock('@rn-primitives/portal', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/slot', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/switch', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/label', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children, testID }: { children?: unknown; testID?: string }) => require('react').createElement(require('react-native').Text, { testID }, children),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Raiz = import('react-test-renderer').ReactTestRenderer;
const textos = (raiz: Raiz) => raiz.root.findAll((x) => typeof x.type === 'string' && typeof x.props.children === 'string').map((x) => x.props.children as string);

const resumo = (r: Partial<ResumoDoBloco> = {}): ResumoDoBloco => ({
  nome: 'Trabalho · WS', quantidade: 1, repeticoes: '3 a 6 reps', descanso: '3 min', variacao: [], semDescanso: false, tecnica: null, ...r,
});
const linha = (valor: string, r: Partial<ResumoDoBloco> = {}, extra: Partial<LinhaDoBloco> = {}): LinhaDoBloco => ({
  valor, rotulo: `Série ${valor} · WS`, serie: `Série ${valor}`, tipo: 'WS', carga: 'Carga de trabalho', resumo: resumo(r), edicao: `Editando série ${valor}`, ...extra,
});

function montar(props: Partial<Parameters<typeof TabelaDeBlocos>[0]> = {}) {
  let raiz!: Raiz;
  Renderer.act(() => {
    raiz = Renderer.create(<TabelaDeBlocos linhas={[linha('1')]} ativa={null} aoMudar={() => undefined} {...props} />);
  });
  return raiz;
}

describe('colunasDasSeries', () => {
  it('todas as colunas por padrão, na ordem do cabeçalho', () => {
    expect(colunasDasSeries()).toEqual(['tipo', 'carga', 'reps', 'descanso']);
  });
  it('sem carga, sem a coluna Carga', () => {
    expect(colunasDasSeries({ semCarga: true })).toEqual(['tipo', 'reps', 'descanso']);
  });
});

describe('TabelaDeBlocos (linha fechada, 27/11)', () => {
  it('cluster: "6 séries · cluster" embaixo do número e "5 × 5 (25)" na Reps, sem repetir a técnica no Tipo', () => {
    const t = textos(montar({ linhas: [linha('1', { quantidade: 6, tecnica: 'cluster', repeticoes: '5 × 5 (25)', nome: 'Trabalho · WS + Cluster' })] }));
    expect(t).toContain('6 séries · cluster');
    expect(t).toContain('5 × 5 (25)');
    expect(t).not.toContain('Trabalho · WS + Cluster');
  });

  it('sem técnica: só a quantidade e o nome por extenso quando diz mais que o selo', () => {
    const t = textos(montar({ linhas: [linha('1', { quantidade: 1, nome: 'Preparação · FS' }, { tipo: 'FS' })] }));
    expect(t).toContain('1 série');
    expect(t).toContain('Preparação · FS');
  });

  it('série sem descanso: "● Falta o descanso" no lugar do valor, também no nome acessível', () => {
    const raiz = montar({ linhas: [linha('1', { semDescanso: true, descanso: '—' })] });
    expect(textos(raiz)).toContain('● Falta o descanso');
    expect(textos(raiz)).not.toContain('—');
    const botao = raiz.root.find((x) => x.props.accessibilityRole === 'button' && typeof x.props.onPress === 'function' && x.props['aria-expanded'] !== undefined);
    expect(botao.props.accessibilityLabel).toContain('falta o descanso');
  });

  it('empilhado (390): a falta do descanso sai da linha corrida e vira linha própria', () => {
    const t = textos(montar({ empilhado: true, linhas: [linha('1', { semDescanso: true, descanso: '—' })] }));
    expect(t).toContain('● Falta o descanso');
    expect(t.some((x) => x.includes('descanso —'))).toBe(false);
  });

  it('sem carga: sem a coluna Carga no cabeçalho e nas linhas', () => {
    const com = montar();
    expect(com.root.findAll((x) => x.props.testID === 'cabecalho-carga')).not.toHaveLength(0);
    const sem = montar({ semCarga: true });
    expect(sem.root.findAll((x) => x.props.testID === 'cabecalho-carga')).toHaveLength(0);
    expect(textos(sem)).not.toContain('Carga de trabalho');
  });

  it('"+ Nova série" é a última linha e chama quem usa', () => {
    const aoTocar = jest.fn();
    const raiz = montar({ nova: { rotulo: 'Nova série', aoTocar } });
    Renderer.act(() => raiz.root.find((x) => x.props.testID === 'nova-serie' && typeof x.props.onPress === 'function').props.onPress());
    expect(aoTocar).toHaveBeenCalledTimes(1);
  });
});

describe('TabelaDeBlocos: descanso que quebra só entre os valores (D12, modo simples)', () => {
  it('espaço não separável dentro de cada valor, vírgula e espaço comum entre eles; o nome acessível não muda', () => {
    expect(descansoSemQuebra('1 min 30 s, 2 min')).toBe('1 min 30 s, 2 min');
    const raiz = montar({ linhas: [linha('1', { descanso: '1 min 30 s, 2 min' })] });
    expect(textos(raiz)).toContain('1 min 30 s, 2 min');
    const botao = raiz.root.findAll((x) => x.props.accessibilityRole === 'button' && typeof x.props.onPress === 'function')[0];
    expect(botao.props.accessibilityLabel).toContain('1 min 30 s, 2 min');
  });
});

describe('TabelaDeBlocos: somente leitura (exercício avançado no modo Simples)', () => {
  it('itens de lista com o mesmo nome, sem botão, ⋯, "+ Nova série" nem a coluna do chevron', () => {
    const raiz = montar({ somenteLeitura: true, linhas: [linha('1'), linha('2')], nova: { rotulo: 'Nova série', aoTocar: () => undefined }, aoMover: () => undefined, aoSoltar: () => undefined });
    const itens = raiz.root.findAll((x) => x.props.role === 'listitem' && typeof x.type === 'string');
    expect(itens).toHaveLength(2);
    expect(String(itens[0].props['aria-label'])).toContain('Série 1 · WS');
    expect(raiz.root.findAll((x) => typeof x.props.onPress === 'function')).toHaveLength(0);
    expect(raiz.root.findAll((x) => x.props.testID === 'cabecalho-chevron')).toHaveLength(0);
    expect(raiz.root.findAll((x) => x.props.role === 'list' && typeof x.type === 'string')).toHaveLength(1);
  });

  it('sem a prop, igual a hoje: a coluna do chevron e a linha como botão', () => {
    const raiz = montar();
    expect(raiz.root.findAll((x) => x.props.testID === 'cabecalho-chevron').length).toBeGreaterThan(0);
    expect(raiz.root.findAll((x) => x.props.accessibilityRole === 'button').length).toBeGreaterThan(0);
  });
});

describe('leitura direta ("Prescrição no envio", 29/12)', () => {
  const ws = linha('1', { quantidade: 2, descanso: '3 min', repeticoes: '3 a 5' }, { esforco: 'falha', nota: 'Pausa de 20 s', carga: '80 kg' });
  it('em colunas: o esforço, a nota e nenhuma linha que abra', () => {
    const raiz = montar({ linhas: [ws], somenteLeitura: true });
    expect(textos(raiz)).toEqual(expect.arrayContaining(['80 kg', 'falha', '3 a 5', '3\u00a0min', 'Pausa de 20 s']));
    expect(raiz.root.findAll((x) => x.props.accessibilityRole === 'button')).toHaveLength(0);
  });
  it('sem o nome por extenso nem o "Varia entre as séries", que a tabela do editor mostra', () => {
    const varia = linha('1', { nome: 'Preparação · FS', variacao: ['carga'] });
    const extras = (duasPontas: boolean) => textos(montar({ linhas: [varia], somenteLeitura: true, duasPontas })).filter((t) => /^(Preparação|Varia)/.test(t));
    expect(extras(false)).toHaveLength(2);
    expect(extras(true)).toEqual([]);
  });
  it('em duas pontas: séries e carga de um lado, esforço e descanso do outro; o que falta não vira "—" solto', () => {
    const t = textos(montar({ linhas: [ws, linha('2', { descanso: '—' }, { carga: '—' })], somenteLeitura: true, empilhado: true, duasPontas: true }));
    expect(t).toEqual(expect.arrayContaining(['2 séries · 80 kg', 'falha · 3\u00a0min', '1 série']));
    expect(t).not.toContain('—');
  });
});
