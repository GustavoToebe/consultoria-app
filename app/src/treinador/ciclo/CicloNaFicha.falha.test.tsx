import { ErroApi } from '@plataforma/web';

import { LinhaDoCicloNaFicha } from './CicloNaFicha';

const mockCiclo = jest.fn<Promise<unknown>, []>();
jest.mock('../../api/rotas', () => ({ cicloDoAluno: () => mockCiclo() }));
jest.mock('../../sessao/SessaoProvider', () => ({ useSessao: () => ({ cicloHabilitado: true, pode: () => true }) }));
// A folha e os ícones ficam fora: a linha com falha não os desenha, e o Jest não lê o ESM do lucide.
jest.mock('lucide-react-native', () => ({}));
jest.mock('./FolhaDoCiclo', () => ({}));
jest.mock('../../ui/ListaDeDados', () => ({ LinhaDeDado: ({ valor }: { valor: string }) => valor }));
// Estes puxam o `uniwind`, que o Jest não lê, e a linha com falha não os desenha.
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: {} }) }));
jest.mock('../../ui/Botao', () => ({ Botao: () => null }));
jest.mock('../../ui/CalendarioDoCiclo', () => ({}));
jest.mock('../../ui/Cartao', () => ({}));
jest.mock('../../ui/FaixaDoCiclo', () => ({}));
jest.mock('../../ui/Folha', () => ({}));
jest.mock('../../ui/Selo', () => ({}));
jest.mock('../../ui/Texto', () => ({}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

async function linha(erro: ErroApi): Promise<string> {
  mockCiclo.mockRejectedValue(erro);
  let montado!: import('react-test-renderer').ReactTestRenderer;
  await Renderer.act(async () => {
    montado = Renderer.create(<LinhaDoCicloNaFicha alunoId="a1" sexo="FEMININO" />);
  });
  const texto = JSON.stringify(montado.toJSON());
  await Renderer.act(async () => montado.unmount());
  return texto;
}

describe('ciclo na ficha quando a busca falha', () => {
  it('falha passageira diz que não carregou', async () => {
    expect(await linha(new ErroApi(503, 'X', 'x'))).toContain('Não foi possível carregar');
  });

  it('módulo desligado e permissão negada continuam sem a linha', async () => {
    expect(await linha(new ErroApi(503, 'CICLO_INDISPONIVEL_NO_APP', 'x'))).toBe('null');
    expect(await linha(new ErroApi(403, 'SEM_PERMISSAO', 'x'))).toBe('null');
  });
});
