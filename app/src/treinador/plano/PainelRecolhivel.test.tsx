/* eslint-disable @typescript-eslint/no-require-imports */
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { PainelRecolhivel, usePainelRecolhivel } from './PainelRecolhivel';

const mockPrefs: { paineisRecolhidos: string[] } = { paineisRecolhidos: [] };
const mockEscolher = jest.fn((p: { paineisRecolhidos: string[] }) => { mockPrefs.paineisRecolhidos = p.paineisRecolhidos; });
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, preferencias: mockPrefs, escolherPreferencia: mockEscolher }),
}));

function Painel({ ativo }: { ativo: boolean }) {
  const painel = usePainelRecolhivel('editor:lista-de-exercicios', ativo);
  return (
    <PainelRecolhivel painel={painel} nome="lista de exercícios" lado="esquerda" cabecalho={<Text>Exercícios</Text>}
      trilho={(botao) => <>{botao}<Text>trilho</Text></>}>
      <Text>conteúdo</Text>
    </PainelRecolhivel>
  );
}

const textos = (r: renderer.ReactTestRenderer) => r.root.findAllByType(Text).map((t) => t.props.children);
const botao = (r: renderer.ReactTestRenderer) => r.root.findAll((n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function')[0];

beforeEach(() => { mockPrefs.paineisRecolhidos = []; mockEscolher.mockClear(); });

test('nasce expandido, recolhe guardando a chave e volta a expandir tirando a chave', () => {
  let r!: renderer.ReactTestRenderer;
  act(() => { r = renderer.create(<Painel ativo />); });
  expect(textos(r)).toEqual(['Exercícios', 'conteúdo']);
  expect(botao(r).props.accessibilityLabel).toBe('Recolher lista de exercícios');
  expect(botao(r).props['aria-expanded']).toBe(true);
  expect(botao(r).props['aria-controls']).toBeTruthy();

  act(() => { botao(r).props.onPress(); });
  expect(mockEscolher).toHaveBeenLastCalledWith({ paineisRecolhidos: ['editor:lista-de-exercicios'] });
  act(() => { r.update(<Painel ativo />); });
  expect(textos(r)).toEqual(['trilho']);
  expect(botao(r).props.accessibilityLabel).toBe('Expandir lista de exercícios');
  expect(botao(r).props['aria-expanded']).toBe(false);
  expect(botao(r).props['aria-controls']).toBeUndefined();

  act(() => { botao(r).props.onPress(); });
  expect(mockEscolher).toHaveBeenLastCalledWith({ paineisRecolhidos: [] });
});

test('fora do ativo (tela estreita) ignora o guardado e não tem botão', () => {
  mockPrefs.paineisRecolhidos = ['editor:lista-de-exercicios'];
  let r!: renderer.ReactTestRenderer;
  act(() => { r = renderer.create(<Painel ativo={false} />); });
  expect(textos(r)).toEqual(['Exercícios', 'conteúdo']);
  expect(botao(r)).toBeUndefined();
});
