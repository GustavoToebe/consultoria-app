import { View } from 'react-native';

import type { CicloCompartilhado } from '../../api/tipos';
import { FolhaDoCiclo } from './FolhaDoCiclo';

const mockNasceu = jest.fn();
jest.mock('../../ui/ResumoDoCiclo', () => {
  const { useEffect } = jest.requireActual('react') as typeof import('react');
  return { ciclosDoResumo: () => null, ResumoDoCiclo: () => { useEffect(() => { mockNasceu(); }, []); return null; } };
});
jest.mock('../../aluno/useDiaDeHoje', () => ({ useHojeEmBrasilia: () => '2027-01-03' }));
jest.mock('lucide-react-native', () => ({}));
jest.mock('../../ui/Folha', () => ({ Folha: ({ children }: { children: unknown }) => children }));
jest.mock('../../ui/Botao', () => ({ Botao: () => null }));
jest.mock('../../ui/IconeBotao', () => ({ IconeBotao: () => null }));
jest.mock('../../ui/CalendarioDoCiclo', () => ({ CalendarioDoCiclo: () => null, mesSeguinte: (mes: string) => mes, rotuloDoMes: (mes: string) => mes }));
jest.mock('../../ui/Texto', () => ({ Texto: () => null }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

const dados: CicloCompartilhado = {
  situacao: 'COMPARTILHA', momento: null, duracaoHabitual: 28, mostrarFases: true, registros: [], dias: [], momentos: [],
};

// Desenhado antes da medida, o resumo nascia numa coluna e era refeito nas duas: o que se ia tocar saía da página.
it.each([390, 766])('o resumo nasce uma vez só, já no arranjo da largura medida (%i px)', async (largura) => {
  mockNasceu.mockClear();
  let montado!: import('react-test-renderer').ReactTestRenderer;
  await Renderer.act(async () => {
    montado = Renderer.create(<FolhaDoCiclo dados={dados} aoFechar={() => undefined} />);
  });
  const corpo = montado.root.findAllByType(View).find((v) => v.props.onLayout)!;
  await Renderer.act(async () => corpo.props.onLayout({ nativeEvent: { layout: { width: largura } } }));
  expect(mockNasceu).toHaveBeenCalledTimes(1);
  await Renderer.act(async () => montado.unmount());
});
