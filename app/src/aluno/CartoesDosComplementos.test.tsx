import type { AlergenosDaDieta } from '../api/tipos';
import { ProvedorDeAlergenos } from '../ui/AlertaDeAlergeno';
import { CartoesDosComplementos } from './CartoesDosComplementos';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../tema/TemaProvider', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useTema: () => ({ cores: require('../tema/tokens').ESCURO, bordas: { bloco: 2, item: 2 }, fatorTexto: 1, preferencias: { animacoes: false } }),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

const dados: AlergenosDaDieta = { restrito: false, alergias: ['Leite'], semAlerta: [], alimentos: [] };
const medicacao = { uid: 'm1', nome: 'Item fictício', principioAtivo: '', concentracao: '', dose: '1', horario: '', observacao: '', prescricao: '' };

it('medicação e ergogênicos também avisam que não foram conferidos', async () => {
  let montado!: import('react-test-renderer').ReactTestRenderer;
  await Renderer.act(async () => {
    montado = Renderer.create(
      <ProvedorDeAlergenos dados={dados}>
        <CartoesDosComplementos ergogenicos={[medicacao]} suplementacao={[]} />
      </ProvedorDeAlergenos>,
    );
  });
  expect(JSON.stringify(montado.toJSON())).toContain('Não conferido para leite, veja o rótulo');
  await Renderer.act(async () => montado.unmount());
});
