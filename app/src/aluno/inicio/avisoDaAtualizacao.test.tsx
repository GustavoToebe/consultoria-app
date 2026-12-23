/* eslint-disable @typescript-eslint/no-require-imports */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import type { Atualizacao } from '../../api/tipos';
import { proximaAtualizacao } from '../../dominio/proximaAtualizacao';
import { ESCURO } from '../../tema/tokens';
import { avisoDaAtualizacao } from './avisoDaAtualizacao';
import { CartaoDeAviso } from './CartaoDeAviso';

const mockNavegar = jest.fn();
jest.mock('expo-router', () => ({ router: { navigate: (...a: unknown[]) => mockNavegar(...a) } }));
jest.mock('../../ui/propsDeLink', () => ({ propsDeLink: (_href: string, onPress: () => void) => ({ onPress }) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_alvo, nome) => (nome === '__esModule' ? true : (props: object) => require('react').createElement('Icone', { nome, ...props })) }));
jest.mock('../../ui/Botao', () => ({ Botao: (props: object) => require('react').createElement('Botao', props) }));
jest.mock('../../ui/IconeBotao', () => ({ IconeBotao: () => null }));
jest.mock('../../ui/Selo', () => ({ Selo: (props: object) => require('react').createElement('Selo', props) }));
jest.mock('../../ui/Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../../tema/tokens').ESCURO, bordas: { bloco: 1 }, preferencias: { contraste: 'PADRAO' } }) }));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => mockNavegar.mockClear());

const HOJE = '2026-10-19';
function montar(dataAtualizacao: string) {
  const proxima = proximaAtualizacao({ dataAtualizacao, fase: 'NENHUMA', atrasoAte: null } as Atualizacao, HOJE)!;
  let r!: ReactTestRenderer;
  act(() => { r = create(<CartaoDeAviso {...avisoDaAtualizacao(proxima)} />); });
  return r;
}
const pecas = (r: ReactTestRenderer, tipo: string) => r.root.findAll((n) => (n.type as unknown) === tipo);
const icones = (r: ReactTestRenderer) => pecas(r, 'Icone').map((i) => i.props.nome);
const textos = (r: ReactTestRenderer) => pecas(r, 'Text').map((t) => t.props.children);

it('futura: o cartão inteiro é o link para a atualização, com a seta e sem botão', () => {
  const r = montar('2026-10-26');
  const link = r.root.find((n) => n.props.accessibilityRole === 'link' && typeof n.props.onPress === 'function');
  expect(link.props.accessibilityLabel).toBe('Próxima atualização: 26/10, em 7 dias. Ver a atualização');
  expect(textos(r)).toEqual(['Próxima atualização', '26/10, em 7 dias']);
  expect(icones(r)).toEqual(['CalendarDays', 'ChevronRight']);
  expect(pecas(r, 'Botao')).toHaveLength(0);
  act(() => link.props.onPress());
  expect(mockNavegar).toHaveBeenCalledWith('/aluno/atualizacao');
});

it('hoje: "Enviar atualização" com o selo "Hoje" e o botão "Enviar", na largura do cartão', () => {
  const r = montar('2026-10-19');
  expect(pecas(r, 'Botao')[0].props).toMatchObject({ rotulo: 'Enviar', tipo: 'acao', cheio: true });
  expect(textos(r)).toEqual(['Enviar atualização']);
  expect(pecas(r, 'Selo').map((s) => s.props.texto)).toEqual(['Hoje']);
  expect(pecas(r, 'Icone')[0].props.color).toBe(ESCURO.acao);
  act(() => pecas(r, 'Botao')[0].props.aoTocar());
  expect(mockNavegar).toHaveBeenCalledWith('/aluno/atualizacao');
});

it('passou sem envio: selo vermelho "Atrasada", "Era para dd/mm", ícone vermelho e "Enviar"', () => {
  const r = montar('2026-10-17');
  expect(textos(r)).toEqual(['Enviar atualização', 'Era para 17/10']);
  expect(pecas(r, 'Icone')[0].props.color).toBe(ESCURO.perigo);
  expect(pecas(r, 'Selo')[0].props).toMatchObject({ texto: 'Atrasada', tipo: 'perigo' });
  expect(pecas(r, 'Botao')).toHaveLength(1);
});
