/* eslint-disable @typescript-eslint/no-require-imports */
import type { Configuracao } from '../../api/tipos';
import { COR_DO_WORKING_SET } from '../../dominio/corDaSerie';
import { contagensDaSessao } from '../treino/ContadoresDoTreino';
import { LinhaDeContagens, partesDaContagem, SeloContagem } from './SeloContagem';

/**
 * Selo de contagem dos editores (10/12) e a variante "de trabalho" (11/12): o mesmo selo de categoria das Sessões, com a cor
 * de identificação do tema; o "N de trabalho" na cor do Working set e com a dica "Séries de trabalho (Working set)".
 */
const mockIcones = new Map<string, () => null>();
jest.mock('lucide-react-native', () => new Proxy({}, {
  get: (_alvo, nome: string) => {
    if (!mockIcones.has(nome)) mockIcones.set(nome, Object.assign(() => null, { displayName: nome }));
    return mockIcones.get(nome);
  },
}));
jest.mock('@rn-primitives/slot', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, variante: 'escuro', identificacao: require('../../tema/tokens').coresDeIdentificacao(require('../../tema/tokens').ESCURO, 'escuro'), bordas: { bloco: 2, item: 2 }, fatorTexto: 1 }),
}));
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('../../ui/Selo', () => ({
  Selo: (p: { texto: string }) => require('react').createElement(require('react-native').Text, { testID: 'selo', ...p }, p.texto),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const RN = require('react-native') as typeof import('react-native');
const tokens = require('../../tema/tokens');
const IDENTIFICACAO = tokens.coresDeIdentificacao(tokens.ESCURO, 'escuro');
type Raiz = import('react-test-renderer').ReactTestRenderer;

function montar(no: React.ReactElement) {
  let raiz!: Raiz;
  Renderer.act(() => { raiz = Renderer.create(no); });
  const selos = () => raiz.root.findAll((x) => x.props.testID === 'selo' && typeof x.type !== 'string');
  const textos = () => raiz.root.findAllByType(RN.Text).map((t) => String(t.props.children));
  return { raiz, selos, textos };
}

describe('SeloContagem', () => {
  it('o selo de categoria com o texto, o ícone e a cor de identificação do tema', () => {
    const Icone = require('lucide-react-native').Dumbbell;
    const { selos } = montar(<SeloContagem texto="6 exercícios" Icone={Icone} cor="CIANO" />);
    expect(selos()).toHaveLength(1);
    expect(selos()[0].props).toMatchObject({ texto: '6 exercícios', Icone, categoria: IDENTIFICACAO.CIANO });
  });

  it('com dica: o selo sai da leitura e o leitor ouve "texto, dica" uma vez só', () => {
    const { raiz, textos } = montar(<SeloContagem texto="9 de trabalho" Icone={require('lucide-react-native').Target} cor="INDIGO" dica="Séries de trabalho (Working set)" />);
    expect(textos()).toContain('9 de trabalho, Séries de trabalho (Working set)');
    const escondido = raiz.root.find((x) => x.props['aria-hidden'] === true && typeof x.type !== 'string');
    expect(escondido.findAll((x) => x.props.testID === 'selo')).not.toHaveLength(0);
  });
});

describe('contagensDaSessao: os totais da sessão em selos (Resumo e cabeçalho da sessão)', () => {
  const RESUMO = { exercicios: 6, series: 25, seriesDeTrabalho: 9 };

  it('exercícios e séries com o ícone e a cor das Sessões; "de trabalho" na cor do Working set, com a dica', () => {
    const { Dumbbell, Layers, Target } = require('lucide-react-native');
    expect(contagensDaSessao(RESUMO)).toEqual([
      { texto: '6 exercícios', Icone: Dumbbell, cor: 'CIANO' },
      { texto: '25 séries', Icone: Layers, cor: 'VIOLETA' },
      { texto: '9 de trabalho', Icone: Target, cor: COR_DO_WORKING_SET, dica: 'Séries de trabalho (Working set)' },
    ]);
    // A mesma chave do ladrilho "WS" do Resumo e do selo da série (`corDoTipoDeSerie('WORKING')`).
    expect(COR_DO_WORKING_SET).toBe(require('../../dominio/corDaSerie').corDoTipoDeSerie('WORKING', null));
  });

  it('"de trabalho" na cor do Working set do treinador e, no modo daltônico, na da paleta distinguível (a do ladrilho "WS")', () => {
    const { CONFIGURACAO_PADRAO } = require('../../dominio/metodologiaPadrao');
    const { PALETA_DALTONICA } = require('../../dominio/coresDeSerie');
    const config: Configuracao = { ...CONFIGURACAO_PADRAO, tipos: CONFIGURACAO_PADRAO.tipos.map((t: Configuracao['tipos'][number]) => (t.codigo === 'WORKING' ? { ...t, cor: '#c2410c' } : t)) };
    const doTrabalho = (cfg: Configuracao | null, prefs?: { modoDaltonico: boolean }) => contagensDaSessao(RESUMO, false, cfg, prefs)[2].cor;
    expect(doTrabalho(config)).toBe('#C2410C');
    expect(doTrabalho(config, { modoDaltonico: true })).toBe(PALETA_DALTONICA.INDIGO);
    expect(doTrabalho(null, { modoDaltonico: false })).toBe(COR_DO_WORKING_SET);
  });

  it('os números e o singular são os do texto de antes (`textoDosTotaisDaSessao`)', () => {
    expect(contagensDaSessao({ exercicios: 1, series: 1, seriesDeTrabalho: 0 }).map((c) => c.texto)).toEqual(['1 exercício', '1 série', '0 de trabalho']);
  });

  it('sessão toda simples: sem o selo "de trabalho"', () => {
    expect(contagensDaSessao(RESUMO, true).map((c) => c.texto)).toEqual(['6 exercícios', '25 séries']);
  });

  it('LinhaDeContagens: um selo por contagem, no grupo com nome', () => {
    const { raiz, selos } = montar(<LinhaDeContagens rotulo="Totais da sessão" contagens={contagensDaSessao(RESUMO)} />);
    expect(selos().map((s) => s.props.texto)).toEqual(['6 exercícios', '25 séries', '9 de trabalho']);
    expect(selos()[2].props.categoria).toEqual(IDENTIFICACAO[COR_DO_WORKING_SET]);
    expect(raiz.root.findAll((x) => x.props.role === 'group' && x.props['aria-label'] === 'Totais da sessão' && typeof x.type !== 'string')).not.toHaveLength(0);
  });
});

describe('faixa de colunas do Resumo da sessão (12/12)', () => {
  it('o número em cima e o rótulo embaixo, com o mesmo texto do selo', () => {
    expect(partesDaContagem('7 exercícios')).toEqual(['7', 'exercícios', true]);
    expect(partesDaContagem('15 de trabalho')).toEqual(['15', 'de trabalho', true]);
    expect(partesDaContagem('Cardio 20 min')).toEqual(['20 min', 'Cardio', false]);
    expect(partesDaContagem('1.234 itens')).toEqual(['1.234', 'itens', true]);
    expect(partesDaContagem('sem número')).toEqual(['sem número', '', true]);
  });
});
