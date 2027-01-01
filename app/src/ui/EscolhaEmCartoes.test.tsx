/* eslint-disable @typescript-eslint/no-require-imports */
import { Text } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { EscolhaEmCartoes } from './EscolhaEmCartoes';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('./Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../tema/tokens').ESCURO, fatorTexto: 1 }) }));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

type Valor = 'livre' | 'prazo';
const OPCOES = [
  { valor: 'livre' as const, titulo: 'Não travar', descricao: 'Fica como pendência.' },
  { valor: 'prazo' as const, titulo: 'Travar', conteudo: <Text>campo dos dias</Text> },
];

function montar(valor: Valor | null) {
  const aoMudar = jest.fn();
  let r!: ReactTestRenderer;
  act(() => { r = create(<EscolhaEmCartoes rotulo="Quando" opcoes={OPCOES} valor={valor} aoMudar={aoMudar} />); });
  const radios = () => r.root.findAll((n) => n.props.accessibilityRole === 'radio' && typeof n.props.onPress === 'function');
  const radio = (titulo: string) => radios().find((n) => n.props.accessibilityLabel === titulo) as ReactTestInstance;
  const tecla = (titulo: string, key: string) => {
    const evento = { key, preventDefault: jest.fn() };
    act(() => { radio(titulo).props.onKeyDown(evento); });
    return evento;
  };
  const texto = () => r.root.findAllByType(Text).map((t) => t.props.children).join(' | ');
  return { aoMudar, radio, radios, tecla, texto, r };
}

it('grupo de rádio: nome do grupo, nome do rádio é só o título, um só no Tab (o escolhido)', () => {
  const { r, radio } = montar('prazo');
  expect(r.root.find((n) => n.props.role === 'radiogroup').props.accessibilityLabel).toBe('Quando');
  expect(radio('Travar').props['aria-checked']).toBe(true);
  expect(radio('Não travar').props['aria-checked']).toBe(false);
  expect(radio('Travar').props.tabIndex).toBe(0);
  expect(radio('Não travar').props.tabIndex).toBe(-1);
});

it('neutra: rótulo só para o leitor de tela, descrição e nota descrevem o rádio, e as setas seguem', () => {
  const aoMudar = jest.fn();
  let r!: ReactTestRenderer;
  act(() => { r = create(<EscolhaEmCartoes neutra rotulo="Força" valor="a" aoMudar={aoMudar} opcoes={[{ valor: 'a', titulo: 'Rápido', descricao: 'Dúvidas', nota: { texto: 'Gasta menos' } }, { valor: 'b', titulo: 'Forte' }]} />); });
  expect(r.root.find((n) => n.props.role === 'radiogroup').props.accessibilityLabel).toBe('Força');
  expect(r.root.findAllByType(Text).map((t) => t.props.children)).toEqual(['Rápido', 'Dúvidas', 'Gasta menos', 'Forte']);
  const radio = (titulo: string) => r.root.findAll((n) => n.props.accessibilityLabel === titulo && typeof n.props.onPress === 'function')[0];
  expect(radio('Rápido').props['aria-checked']).toBe(true);
  act(() => { radio('Rápido').props.onKeyDown({ key: 'ArrowDown', preventDefault: jest.fn() }); });
  expect(aoMudar).toHaveBeenCalledWith('b');
});

it('sem escolha, o primeiro recebe o Tab', () => {
  const { radio } = montar(null);
  expect(radio('Não travar').props.tabIndex).toBe(0);
  expect(radio('Travar').props.tabIndex).toBe(-1);
});

it('o conteúdo só aparece com a opção escolhida, fora do rádio', () => {
  expect(montar('livre').texto()).not.toContain('campo dos dias');
  const escolhido = montar('prazo');
  expect(escolhido.texto()).toContain('campo dos dias');
  expect(escolhido.radio('Travar').findAllByType(Text).some((t) => t.props.children === 'campo dos dias')).toBe(false);
});

it('tocar escolhe; tocar no escolhido não chama de novo', () => {
  const { aoMudar, radio } = montar('livre');
  act(() => { radio('Travar').props.onPress(); });
  expect(aoMudar).toHaveBeenCalledWith('prazo');
  aoMudar.mockClear();
  act(() => { radio('Não travar').props.onPress(); });
  expect(aoMudar).not.toHaveBeenCalled();
});

it('setas movem a escolha em volta; Espaço escolhe; outras teclas passam', () => {
  const { aoMudar, tecla } = montar('livre');
  expect(tecla('Não travar', 'ArrowDown').preventDefault).toHaveBeenCalled();
  expect(aoMudar).toHaveBeenLastCalledWith('prazo');
  tecla('Não travar', 'ArrowUp');
  expect(aoMudar).toHaveBeenLastCalledWith('prazo');
  tecla('Travar', ' ');
  expect(aoMudar).toHaveBeenLastCalledWith('prazo');
  expect(tecla('Travar', 'Tab').preventDefault).not.toHaveBeenCalled();
  // Do último, a seta para a frente volta ao primeiro.
  const noFim = montar('prazo');
  noFim.tecla('Travar', 'ArrowRight');
  expect(noFim.aoMudar).toHaveBeenCalledWith('livre');
});
