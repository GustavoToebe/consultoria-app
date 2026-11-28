import type { Serie } from '../../api/tipos';
import { serie } from '../../dominio/exemplosDeTreino.apoioTeste';
import type { PreviaNoEditor } from '../../dominio/preferencias';
import { EditorSeries } from './EditorSeries';

/**
 * A prévia do aluno na série aberta (28/11): minimizar e mostrar gravam a preferência (Sempre minimizada, Sempre aberta),
 * a prévia sai e volta, e o lugar vem da preferência, então a outra série aberta segue igual. Sem medida da coluna (o
 * renderizador de teste não mede), a Automática minimiza e a Sempre aberta fica embaixo (`dominio/lugarDaPrevia`).
 * As peças com primitivos nativos viram falsas, como em `EditorSeries.abas.test.tsx`.
 */
const mockTema = { previa: 'AUTOMATICA' as PreviaNoEditor, escolher: jest.fn() };
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@rn-primitives/label', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/switch', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/alert-dialog', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../../ui/PainelConfirmacao', () => ({ PainelConfirmacao: () => null }));
jest.mock('./PreviaDaSerie', () => ({
  // A falsa mostra a `acao` do título (o "Minimizar prévia"), como a de verdade.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  PreviaDaSerie: ({ acao }: { acao?: unknown }) => require('react').createElement(require('react-native').View, { testID: 'previa-falsa' }, acao),
}));
jest.mock('@rn-primitives/tabs', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/slot', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/portal', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/toggle', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/toggle-group', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cores: require('../../tema/tokens').ESCURO, bordas: { bloco: 2, item: 2 }, marca: '#E11D48', sobreMarca: '#FFFFFF', fatorTexto: 1,
    preferencias: { previaNoEditor: mockTema.previa }, escolherPreferencia: mockTema.escolher,
  }),
}));
jest.mock('../../ui/Botao', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Botao: ({ rotuloAcessivel, rotulo, aoTocar }: { rotuloAcessivel?: string; rotulo: string; aoTocar: () => void }) => require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotuloAcessivel ?? rotulo, onPress: aoTocar }),
}));
jest.mock('../FolhaDeAcoes', () => ({ FolhaDeAcoes: () => null }));
jest.mock('./TabelaDeBlocos', () => ({
  TabelaDeBlocos: ({ linhas, ativa, aoMudar, detalhe }: { linhas: { valor: string; rotulo: string }[]; ativa: string | null; aoMudar: (v: string | null) => void; detalhe?: unknown }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createElement } = require('react'); const { Pressable, View } = require('react-native');
    return createElement(View, null, ...linhas.map((a) => createElement(Pressable, { key: a.valor, accessibilityRole: 'tab', accessibilityLabel: a.rotulo, onPress: () => aoMudar(a.valor === ativa ? null : a.valor) })), detalhe);
  },
}));
jest.mock('../../ui/EscolhaSuspensa', () => ({ EscolhaSuspensa: () => null }));
jest.mock('../../ui/Escolha', () => ({ Escolha: () => null }));
jest.mock('./CamposDaPrescricao', () => new Proxy({ __esModule: true }, { get: (alvo, chave) => (chave === '__esModule' ? true : chave === 'useCamposLadoALado' ? () => false : () => null) }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Arvore = import('react-test-renderer').ReactTestRenderer;

const SERIES: Serie[] = [serie('a1', { tipo: 'FEEDER' }), serie('b1', { tipo: 'WORKING' })];

function montar(): Arvore {
  let arvore: Arvore | undefined;
  Renderer.act(() => { arvore = Renderer.create(<EditorSeries series={SERIES} config={null} cardio={false} aoMudar={() => undefined} />); });
  return arvore as Arvore;
}
const botoes = (arvore: Arvore, rotulo: string) => arvore.root.findAll((n) => n.props.accessibilityLabel === rotulo && typeof n.props.onPress === 'function');
const temPrevia = (arvore: Arvore) => arvore.root.findAll((n) => n.props.testID === 'previa-falsa').length > 0;
function tocar(arvore: Arvore, rotulo: string) {
  const alvo = botoes(arvore, rotulo)[0];
  if (!alvo) throw new Error(`sem "${rotulo}"`);
  Renderer.act(() => alvo.props.onPress());
}
/** A preferência gravada chega de volta pelo `useTema`, como faz o `TemaProvider`. */
function gravarERedesenhar(arvore: Arvore) {
  mockTema.previa = mockTema.escolher.mock.calls.at(-1)[0].previaNoEditor;
  Renderer.act(() => arvore.update(<EditorSeries series={SERIES} config={null} cardio={false} aoMudar={() => undefined} />));
}

beforeEach(() => {
  mockTema.escolher.mockReset();
});

describe('EditorSeries: a prévia do aluno na série aberta', () => {
  it('Automática sem medida começa minimizada: o "Prévia" abre e grava Sempre aberta; o "Minimizar" grava Sempre minimizada', () => {
    mockTema.previa = 'AUTOMATICA';
    const arvore = montar();
    expect(temPrevia(arvore)).toBe(false);
    expect(botoes(arvore, 'Minimizar prévia')).toHaveLength(0);
    const mostrar = botoes(arvore, 'Mostrar prévia para o aluno')[0];
    expect(mostrar.props['aria-expanded']).toBe(false);

    tocar(arvore, 'Mostrar prévia para o aluno');
    expect(mockTema.escolher).toHaveBeenLastCalledWith({ previaNoEditor: 'SEMPRE_ABERTA' });
    gravarERedesenhar(arvore);
    expect(temPrevia(arvore)).toBe(true);
    expect(botoes(arvore, 'Mostrar prévia para o aluno')).toHaveLength(0);
    expect(botoes(arvore, 'Minimizar prévia')[0].props['aria-expanded']).toBe(true);

    tocar(arvore, 'Minimizar prévia');
    expect(mockTema.escolher).toHaveBeenLastCalledWith({ previaNoEditor: 'SEMPRE_MINIMIZADA' });
    gravarERedesenhar(arvore);
    expect(temPrevia(arvore)).toBe(false);
    expect(botoes(arvore, 'Mostrar prévia para o aluno')).toHaveLength(1);
  });

  it('a escolha vale para a outra série aberta: Sempre aberta mostra a prévia nela também', () => {
    mockTema.previa = 'SEMPRE_ABERTA';
    const arvore = montar();
    expect(temPrevia(arvore)).toBe(true);
    tocar(arvore, 'Série 2 · WS');
    expect(temPrevia(arvore)).toBe(true);
    expect(botoes(arvore, 'Minimizar prévia')).toHaveLength(1);
  });

  it('Sempre minimizada: nenhuma série abre com a prévia, e nada é gravado sem clique', () => {
    mockTema.previa = 'SEMPRE_MINIMIZADA';
    const arvore = montar();
    expect(temPrevia(arvore)).toBe(false);
    tocar(arvore, 'Série 2 · WS');
    expect(temPrevia(arvore)).toBe(false);
    expect(mockTema.escolher).not.toHaveBeenCalled();
  });
});
