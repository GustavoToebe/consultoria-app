import { act, create } from 'react-test-renderer';

import { Tela, useFaixaDaTela, useFaixaMedidaDaTela } from './Tela';

jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ preferencias: { larguraConteudo: 'AUTOMATICA' } }) }));
jest.mock('./fundoDaArea', () => ({ useFundoDaArea: () => 'transparent' }));
jest.mock('./painelDoTreinador', () => ({ useNoPainelDoTreinador: () => false }));
jest.mock('./RolagemComTopo', () => ({ RolagemComTopo: () => null }));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

it('a faixa medida é nula até a primeira medida da Tela e guarda a última real quando a tela escondida mede 0', () => {
  let lido: unknown[] = [];
  const Sonda = () => { lido = [useFaixaDaTela(), useFaixaMedidaDaTela()]; return null; };
  let r!: ReturnType<typeof create>;
  act(() => { r = create(<Tela rolar={false}><Sonda /></Tela>); });
  const medir = (width: number) => act(() => {
    r.root.find((n) => typeof n.type === 'string' && n.props.edges).props.onLayout({ nativeEvent: { layout: { width } } });
  });
  expect(lido).toEqual(['compacta', null]);
  medir(0);
  expect(lido).toEqual(['compacta', null]);
  medir(1200);
  expect(lido).toEqual(['normal', 'normal']);
  medir(0);
  expect(lido).toEqual(['compacta', 'normal']);
});
