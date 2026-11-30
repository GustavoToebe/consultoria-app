import type { Suplemento } from '../../api/tipos';
import { SuplementacaoDaDieta } from './SuplementacaoDaDieta';

/**
 * Link do produto (30/11): na tabela ele sai do campo do nome e vira "Abrir produto" no ⋯ da linha (só com link); no
 * cartão do celular o ícone continua ao lado do ⋯. As peças com primitivos nativos viram falsas que só repassam rótulo e toque.
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/label', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/portal', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../../tema/TemaProvider', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, bordas: { bloco: 2, item: 2 }, fatorTexto: 1, preferencias: { animacoes: false } }),
}));
const mockAbrirLink = jest.fn((_url: string) => Promise.resolve(true));
jest.mock('../../ui/abrirLinkExterno', () => ({ abrirLinkExterno: (url: string) => mockAbrirLink(url) }));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: () => undefined }) }));
jest.mock('../../ui/ArrasteDaLista', () => ({
  LARGURA_DA_ALCA: 24,
  useArrasteDaLista: () => ({}),
  ItemArrastavel: ({ children }: { children: unknown }) => children,
  AlcaDeArraste: () => null,
}));
const pressionavel = ({ rotulo, aoTocar }: { rotulo: string; aoTocar: () => void }) =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotulo, onPress: aoTocar });
jest.mock('../../ui/Botao', () => ({ Botao: pressionavel }));
jest.mock('../../ui/IconeBotao', () => ({ IconeBotao: pressionavel }));
// O campo falso guarda se recebeu ação embutida (o ícone no fim do campo).
const campoFalso = ({ rotuloAcessivel, acao }: { rotuloAcessivel: string; acao?: unknown }) =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('react').createElement(require('react-native').View, { accessibilityLabel: rotuloAcessivel, testID: acao ? 'com-acao' : 'sem-acao' });
jest.mock('../../ui/Campo', () => ({ Campo: campoFalso }));
jest.mock('./CampoDaTabela', () => ({ CampoDaTabela: campoFalso }));
jest.mock('../../ui/Selo', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Selo: ({ texto }: { texto: string }) => require('react').createElement(require('react-native').Text, null, texto),
}));
jest.mock('../FolhaDeAcoes', () => {
  const { Pressable } = jest.requireActual('react-native');
  return { FolhaDeAcoes: ({ acoes }: { acoes: { rotulo: string; aoTocar: () => void }[] }) =>
    acoes.map((a) => <Pressable key={a.rotulo} accessibilityLabel={`acao ${a.rotulo}`} onPress={a.aoTocar} />) };
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Arvore = import('react-test-renderer').ReactTestRenderer;

const CREATINA: Suplemento = { uid: 's1', nome: 'Creatina fictícia', dose: '', horario: '', observacao: '', link: 'https://exemplo.com/creatina', cupom: null };
const WHEY: Suplemento = { uid: 's2', nome: 'Whey fictício', dose: '30 g', horario: '', observacao: '', link: null, cupom: null };

function montar(largura: number): Arvore {
  let arvore: Arvore | undefined;
  Renderer.act(() => {
    arvore = Renderer.create(
      <SuplementacaoDaDieta itens={[CREATINA, WHEY]} porcoes={{}} veBiblioteca={false} aoMudar={() => undefined} aoMover={() => undefined}
        aoRemover={() => undefined} aoAdicionarManual={() => 's3'} aoEscolherDaBiblioteca={() => undefined} />,
    );
  });
  const a = arvore!;
  const raiz = a.root.findAll((n) => typeof n.props.onLayout === 'function')[0]!;
  Renderer.act(() => { raiz.props.onLayout({ nativeEvent: { layout: { width: largura } } }); });
  return a;
}
const porRotulo = (a: Arvore, rotulo: string) => a.root.findAll((n) => n.props.accessibilityLabel === rotulo && typeof n.props.onPress === 'function');
const tocar = (a: Arvore, rotulo: string) => Renderer.act(() => { porRotulo(a, rotulo)[0]!.props.onPress(); });

describe('SuplementacaoDaDieta: link do produto', () => {
  it('na tabela, o nome não tem ícone embutido e o link é "Abrir produto" no ⋯, só na linha com link', async () => {
    const a = montar(1280);
    expect(a.root.findAll((n) => n.props.accessibilityLabel === 'Nome do suplemento 1' && n.props.testID === 'sem-acao').length).toBeGreaterThan(0);
    expect(a.root.findAll((n) => n.props.testID === 'com-acao')).toHaveLength(0);
    expect(porRotulo(a, 'Abrir produto Creatina fictícia (fora do app)')).toHaveLength(0);
    // O chip da dose que falta continua (embaixo da dose).
    expect(a.root.findAll((n) => n.props.children === 'Falta a dose').length).toBeGreaterThan(0);

    // Os menus falsos ficam abertos: primeiro o da linha sem link.
    tocar(a, 'Mais ações de Whey fictício');
    expect(porRotulo(a, 'acao Abrir produto')).toHaveLength(0);
    tocar(a, 'Mais ações de Creatina fictícia');
    expect(porRotulo(a, 'acao Abrir produto')).toHaveLength(1);
    tocar(a, 'acao Abrir produto');
    await Renderer.act(async () => { await Promise.resolve(); });
    expect(mockAbrirLink).toHaveBeenCalledWith('https://exemplo.com/creatina');
  });

  it('no cartão do celular, o ícone continua ao lado do ⋯ e não se repete no menu', () => {
    const a = montar(390);
    expect(porRotulo(a, 'Abrir produto Creatina fictícia (fora do app)')).toHaveLength(1);
    tocar(a, 'Mais ações de Creatina fictícia');
    expect(porRotulo(a, 'acao Abrir produto')).toHaveLength(0);
  });
});
