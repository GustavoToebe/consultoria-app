import { ErroApi } from '@plataforma/web';

import { useDietaDoAluno } from './useDietaDoAluno';

const mockDieta = jest.fn<Promise<unknown>, [unknown]>();
jest.mock('../api/rotas', () => ({ dietaAluno: (opcoes: unknown) => mockDieta(opcoes) }));
const mockRepositorio = { lerDieta: jest.fn(), salvarDieta: jest.fn(() => Promise.resolve()) };
jest.mock('../offline/AlunoProvider', () => ({ useAluno: () => ({ repositorio: mockRepositorio }) }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

let tela!: ReturnType<typeof useDietaDoAluno>;
const guardar = (valor: typeof tela) => {
  tela = valor;
};
function Sonda({ aoRender }: { aoRender: typeof guardar }) {
  aoRender(useDietaDoAluno());
  return null;
}

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

async function abrirComErro(status: number) {
  mockDieta.mockRejectedValue(new ErroApi(status, 'X', 'x'));
  mockRepositorio.lerDieta.mockResolvedValue({ id: 'd1' });
  let montado!: import('react-test-renderer').ReactTestRenderer;
  await Renderer.act(async () => {
    montado = Renderer.create(<Sonda aoRender={guardar} />);
  });
  await Renderer.act(async () => montado.unmount());
}

describe('useDietaDoAluno: quando usa a dieta salva', () => {
  it.each([[0, 'semConexao'], [500, 'servidorFora'], [503, 'servidorFora']])('erro %i mostra a salva (%s)', async (status, motivo) => {
    await abrirComErro(status);
    expect(tela.dados).toEqual({ dieta: { id: 'd1' }, salva: motivo });
    expect(tela.erro).toBeUndefined();
    // Com a salva no aparelho o cliente não fica repetindo por 2 min antes de mostrá-la.
    expect(mockDieta).toHaveBeenLastCalledWith({ semRepetir: true });
  });

  it.each([401, 403, 404])('recusa %i não usa a salva', async (status) => {
    await abrirComErro(status);
    expect(tela.dados).toBeUndefined();
    expect(tela.erro).toBeInstanceOf(ErroApi);
  });
});

describe('useDietaDoAluno: os alertas de alérgeno ficam no aparelho', () => {
  const alergenos = { restrito: false, alergias: ['Leite'], semAlerta: [], alimentos: [] };

  it('guarda os alertas junto da dieta, e sem conexão a salva continua com eles', async () => {
    mockDieta.mockResolvedValue({ dieta: { id: 'd1' }, pastaConcluidaEm: null, pastaAtual: true, alergenos });
    mockRepositorio.lerDieta.mockResolvedValue(null);
    let montado!: import('react-test-renderer').ReactTestRenderer;
    await Renderer.act(async () => {
      montado = Renderer.create(<Sonda aoRender={guardar} />);
    });
    await Renderer.act(async () => montado.unmount());
    const guardada = { id: 'd1', pastaConcluidaEm: null, pastaAtual: true, alergenos };
    expect(mockRepositorio.salvarDieta).toHaveBeenLastCalledWith(guardada);

    mockDieta.mockRejectedValue(new ErroApi(0, 'X', 'x'));
    mockRepositorio.lerDieta.mockResolvedValue(guardada);
    await Renderer.act(async () => {
      montado = Renderer.create(<Sonda aoRender={guardar} />);
    });
    await Renderer.act(async () => montado.unmount());
    expect(tela.dados).toEqual({ dieta: guardada, salva: 'semConexao' });
  });
});
