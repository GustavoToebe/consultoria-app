import { definirUsuarioDaSessao, guardarSessao } from '../../api/cliente';
import { gravarDiaDeCiclo } from '../../api/rotas';
import type { LoginResponse } from '../../api/tipos';
import { useFilaDoDia } from './useFilaDoDia';

jest.mock('../../api/rotas', () => ({ gravarDiaDeCiclo: jest.fn(() => Promise.reject(new Error('sem rede'))), apagarDiaDeCiclo: jest.fn() }));

jest.mock('../../ui/GuardaDeSaida', () => ({ useGuardaDeSaida: jest.fn() }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

let fila!: ReturnType<typeof useFilaDoDia>;
const guardar = (valor: typeof fila) => { fila = valor; };
function Sonda({ aoRender }: { aoRender: typeof guardar }) {
  aoRender(useFilaDoDia([], () => {}));
  return null;
}

const tentar = () => Renderer.act(async () => fila.tentarDeNovo('2027-01-03'));

it('o que não salvou só é reenviado na sessão em que a tela abriu; renovar a mesma não conta como troca', async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  definirUsuarioDaSessao('aluna-a');
  await Renderer.act(async () => { Renderer.create(<Sonda aoRender={guardar} />); });
  await Renderer.act(async () => fila.mudar('2027-01-03', (dia) => ({ ...dia, fluxo: 'LEVE' })));
  expect(gravarDiaDeCiclo).toHaveBeenCalledTimes(1);

  await Renderer.act(async () => guardarSessao({ accessToken: 'ficticio', usuario: { id: 'aluna-a' } } as LoginResponse));
  await tentar();
  expect(gravarDiaDeCiclo).toHaveBeenCalledTimes(2);

  definirUsuarioDaSessao('aluna-b');
  await tentar();
  expect(gravarDiaDeCiclo).toHaveBeenCalledTimes(2);
  expect(fila.marcados).toEqual({});
});
