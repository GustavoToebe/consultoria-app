/* eslint-disable @typescript-eslint/no-require-imports */
import { listarPastas, listarPlanos } from '../api/rotas';
import { EscolhaDeAlunoEPasta, useEscolhaDeAlunoEPasta } from './EscolhaDeAlunoEPasta';

/** "Onde a cópia entra": a única pasta aberta sem o tipo vem marcada, e "Criar nova pasta" nesse caso avisa sem travar. */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../api/rotas', () => ({ listarAlunos: jest.fn(() => Promise.resolve({ itens: [], total: 0 })), listarPastas: jest.fn(), listarPlanos: jest.fn() }));
jest.mock('../sessao/SessaoProvider', () => ({ useSessao: () => ({ pode: () => true }) }));
jest.mock('../ui/Botao', () => ({
  Botao: ({ rotulo, rotuloAcessivel, aoTocar }: { rotulo: string; rotuloAcessivel?: string; aoTocar: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotuloAcessivel ?? rotulo, onPress: aoTocar }),
}));
jest.mock('../ui/Escolha', () => ({
  Escolha: ({ opcoes, valor, aoMudar }: { opcoes: { valor: string; rotulo: string }[]; valor: string | null; aoMudar: (v: string) => void }) =>
    opcoes.map((o) => require('react').createElement(require('react-native').Pressable, {
      key: o.valor, accessibilityLabel: o.rotulo.split(' · ')[0], accessibilityState: { checked: o.valor === valor }, onPress: () => aoMudar(o.valor),
    })),
}));
jest.mock('../ui/Estados', () => ({
  Alerta: ({ texto, children }: { texto: string; children?: unknown }) =>
    require('react').createElement(require('react-native').View, null, require('react').createElement(require('react-native').Text, null, texto), children),
  MensagemErro: () => null,
}));
jest.mock('../ui/EscolhaEmFolha', () => ({ EscolhaEmFolha: () => null }));
jest.mock('../ui/Esqueleto', () => ({ Esqueleto: () => null }));
jest.mock('../ui/LinhaDeAcoes', () => ({ LinhaDeAcoes: () => null }));
jest.mock('../ui/Texto', () => ({ Texto: () => null }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Raiz = import('react-test-renderer').ReactTestRenderer;

const AVISO = 'Este aluno já tem a pasta Plano 17. A pasta nova fica separada.';

function Tela() {
  return <EscolhaDeAlunoEPasta escolha={useEscolhaDeAlunoEPasta({ alunoInicial: 'a1', tipos: ['treino'] })} />;
}

async function abrir() {
  (listarPastas as jest.Mock).mockResolvedValue([{ id: 'p1', titulo: 'Plano 17', inicio: null, fim: null, concluidaEm: null }]);
  let raiz!: Raiz;
  await Renderer.act(async () => { raiz = Renderer.create(<Tela />); });
  return raiz;
}
const opcao = (raiz: Raiz, rotulo: string) => raiz.root.findAll((n) => n.props.accessibilityLabel === rotulo && typeof n.props.onPress === 'function')[0];
const marcada = (raiz: Raiz, rotulo: string) => opcao(raiz, rotulo).props.accessibilityState.checked as boolean;
const tocar = (raiz: Raiz, rotulo: string) => Renderer.act(async () => { (opcao(raiz, rotulo).props.onPress as () => void)(); });
const temAviso = (raiz: Raiz) => JSON.stringify(raiz.toJSON()).includes(AVISO);

let mockLargura = 1366;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: mockLargura, height: 900, scale: 1, fontScale: 1 }) }));

test.each([[1366, 'Usar a pasta Plano 17'], [390, 'Usar esta pasta: Plano 17']])('%ipx: a pasta sem o tipo vem marcada; trocar para a nova avisa e o botão volta para ela', async (largura, botao) => {
  mockLargura = largura;
  (listarPlanos as jest.Mock).mockResolvedValue([]);
  const raiz = await abrir();
  expect(listarPlanos).toHaveBeenCalledWith('treino', 'a1');
  expect(marcada(raiz, 'Plano 17')).toBe(true);
  expect(temAviso(raiz)).toBe(false);
  await tocar(raiz, 'Criar nova pasta');
  expect(marcada(raiz, 'Criar nova pasta')).toBe(true);
  expect(temAviso(raiz)).toBe(true);
  await tocar(raiz, botao);
  expect(marcada(raiz, 'Plano 17')).toBe(true);
  expect(temAviso(raiz)).toBe(false);
});

test.each([
  ['a pasta já tem o tipo', () => Promise.resolve([{ pastaId: 'p1' }])],
  ['os planos não carregaram', () => Promise.reject(new Error('fora do ar'))],
])('%s: nada marcado e sem aviso', async (_caso, planos) => {
  (listarPlanos as jest.Mock).mockImplementation(planos);
  const raiz = await abrir();
  expect(marcada(raiz, 'Plano 17')).toBe(false);
  await tocar(raiz, 'Criar nova pasta');
  expect(temAviso(raiz)).toBe(false);
});
