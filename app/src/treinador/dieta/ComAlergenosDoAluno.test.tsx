import { useAlergenosDaDieta } from '../../ui/AlertaDeAlergeno';
import { ComAlergenosDoAluno } from './ComAlergenosDoAluno';

const mockBusca = jest.fn<Promise<unknown>, [string]>();
jest.mock('../../api/rotas', () => ({ alergenosDoAluno: (id: string) => mockBusca(id) }));

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../tema/TemaProvider', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, bordas: { bloco: 2, item: 2 }, fatorTexto: 1, preferencias: { animacoes: false } }),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

const vistos: unknown[] = [];
const guardar = (valor: unknown) => {
  vistos.push(valor);
};
function Sonda({ aoRender }: { aoRender: typeof guardar }) {
  aoRender(useAlergenosDaDieta());
  return null;
}
const tela = (alunoId: string | null) => (
  <ComAlergenosDoAluno alunoId={alunoId}>
    <Sonda aoRender={guardar} />
  </ComAlergenosDoAluno>
);

it('os alertas de um aluno não aparecem na dieta de outro nem num modelo', async () => {
  const doPrimeiro = { restrito: false, alergias: ['Leite'], semAlerta: [], alimentos: [] };
  // O segundo nunca responde: é o intervalo em que os dados do primeiro sobravam.
  mockBusca.mockImplementation((id) => (id === 'a' ? Promise.resolve(doPrimeiro) : new Promise(() => undefined)));
  let montado!: import('react-test-renderer').ReactTestRenderer;
  await Renderer.act(async () => {
    montado = Renderer.create(tela('a'));
  });
  expect(vistos.at(-1)).toBe(doPrimeiro);

  await Renderer.act(async () => montado.update(tela('b')));
  expect(vistos.at(-1)).toBeNull();

  await Renderer.act(async () => montado.update(tela(null)));
  expect(vistos.at(-1)).toBeNull();
  await Renderer.act(async () => montado.unmount());
});
