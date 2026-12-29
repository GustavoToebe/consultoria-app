import type { Serie } from '../../api/tipos';
import { serie } from '../../dominio/exemplosDeTreino.apoioTeste';
import type { PreviaNoEditor } from '../../dominio/preferencias';
import { EditorSeries } from './EditorSeries';

/**
 * A prévia do aluno saiu de dentro da série aberta (01/12, D7): o "Ver como o aluno" do cabeçalho mostra as séries como o
 * aluno as vê. Em qualquer valor da preferência `previaNoEditor` (que a mobilidade ainda usa), a série aberta não tem
 * "Prévia", "Minimizar prévia" nem os cartões do aluno, e nada grava a preferência. As peças com primitivos nativos viram
 * falsas, como em `EditorSeries.abas.test.tsx`.
 */
const mockTema = { previa: 'AUTOMATICA' as PreviaNoEditor, escolher: jest.fn() };
jest.mock('./PerfilDeResistencia', () => ({ LinhaDoPerfilDaSerie: () => null }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@rn-primitives/label', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/switch', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/alert-dialog', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../../ui/PainelConfirmacao', () => ({ PainelConfirmacao: () => null }));
jest.mock('@rn-primitives/tabs', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/slot', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/portal', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/toggle', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/toggle-group', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cores: require('../../tema/tokens').ESCURO, variante: 'escuro', identificacao: require('../../tema/tokens').coresDeIdentificacao(require('../../tema/tokens').ESCURO, 'escuro'), bordas: { bloco: 2, item: 2 }, marca: '#E11D48', sobreMarca: '#FFFFFF', fatorTexto: 1,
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
const temPrevia = (arvore: Arvore) => arvore.root.findAll((n) => n.props['aria-label'] === 'Prévia para o aluno' || n.props.accessibilityLabel === 'Prévia para o aluno').length > 0;
function tocar(arvore: Arvore, rotulo: string) {
  const alvo = botoes(arvore, rotulo)[0];
  if (!alvo) throw new Error(`sem "${rotulo}"`);
  Renderer.act(() => alvo.props.onPress());
}

beforeEach(() => {
  mockTema.escolher.mockReset();
});

describe('EditorSeries: sem prévia dentro da série aberta', () => {
  it.each(['AUTOMATICA', 'SEMPRE_ABERTA', 'SEMPRE_MINIMIZADA'] as const)('%s: nenhuma série aberta tem a prévia nem os botões dela', (previa) => {
    mockTema.previa = previa;
    const arvore = montar();
    // Nada nasce aberto (11/12): abre a série 1 e depois a 2.
    for (const serieAberta of ['Série 1 · FS', 'Série 2 · WS']) {
      tocar(arvore, serieAberta);
      expect(temPrevia(arvore)).toBe(false);
      expect(botoes(arvore, 'Minimizar prévia')).toHaveLength(0);
      expect(botoes(arvore, 'Mostrar prévia para o aluno')).toHaveLength(0);
      // O formulário continua: o rodapé da série aberta.
      expect(botoes(arvore, 'Fechar edição da série 1').length + botoes(arvore, 'Fechar edição da série 2').length).toBe(1);
    }
    expect(mockTema.escolher).not.toHaveBeenCalled();
  });
});
