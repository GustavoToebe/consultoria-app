/* eslint-disable @typescript-eslint/no-require-imports */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { PreferenciasDaAgua } from './PreferenciasDaAgua';

/**
 * Um recipiente só (19/12): o aluno vê e edita UM recipiente (nome + ml); dado antigo com vários vale pelo primeiro e
 * salvar grava só ele. Sem adicionar, remover nem reordenar.
 */
jest.mock('lucide-react-native', () =>
  new Proxy({}, { get: (_alvo, nome) => (nome === '__esModule' ? true : (props: object) => require('react').createElement('Icone', { nome, ...props })) }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('../primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../../ui/useMovimentoReduzido', () => ({ useMovimentoReduzido: () => true }));
jest.mock('../../ui/Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));
jest.mock('../../ui/Cartao', () => ({ Cartao: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').View, null, children) }));
jest.mock('../../ui/ListaComIcones', () => ({ ListaComIcones: () => null, comIcones: () => [] }));
jest.mock('../../ui/Campo', () => ({
  Campo: ({ rotulo, valor, erro, aoMudar }: { rotulo: string; valor: string; erro?: string; aoMudar: (t: string) => void }) => require('react').createElement('Campo', { rotulo, valor, erro, aoMudar }),
}));
let mockDieta: { conteudo: { aguaLitros: number | null } } | null = null;
jest.mock('../../ui/useCarregar', () => ({ useCarregar: () => ({ dados: mockDieta, erro: null }) }));
jest.mock('../../tema/TemaProvider', () => {
  const t = require('../../tema/tokens');
  return { useTema: () => ({ cores: t.ESCURO, identificacao: { AGUA: t.corDaAgua(t.ESCURO, 'escuro') }, fatorTexto: 1 }) };
});
let mockPreferencia = { recipientes: [{ id: 'a', nome: 'Copo', ml: 250 }, { id: 'b', nome: 'Garrafa', ml: 500 }], metaMl: null as number | null, metaDoTreinadorMl: null as number | null };
const mockDefinir = jest.fn();
jest.mock('../../offline/AlunoProvider', () => ({
  useAluno: () => ({ preferenciaDeAgua: mockPreferencia, definirPreferenciaDeAgua: mockDefinir, repositorio: { lerDieta: () => Promise.resolve(null) } }),
}));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => { mockDefinir.mockClear(); });

function montar() {
  let r!: ReactTestRenderer;
  act(() => { r = create(<PreferenciasDaAgua />); });
  return r;
}
const textos = (r: ReactTestRenderer) => r.root.findAll((n) => (n.type as unknown) === 'Text').map((n) => [n.props.children].flat().join(''));
const rotulosDosBotoes = (r: ReactTestRenderer) =>
  r.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'button').map((n) => String(n.props.accessibilityLabel ?? ''));
const botao = (r: ReactTestRenderer, rotulo: string) =>
  r.root.find((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'button' && n.props.accessibilityLabel === rotulo);
const tocar = async (r: ReactTestRenderer, rotulo: string) => {
  const b = botao(r, rotulo);
  await act(async () => { (b.props.onClick ?? b.props.onPress)(); });
};
const campo = (r: ReactTestRenderer, rotulo: string) => r.root.find((n) => (n.type as unknown) === 'Campo' && n.props.rotulo === rotulo);

it('mostra um recipiente só (o primeiro) e não oferece adicionar, remover nem reordenar', () => {
  const r = montar();
  expect(textos(r)).toContain('Copo · 250 ml');
  expect(textos(r)).not.toContain('Garrafa · 500 ml');
  const botoes = rotulosDosBotoes(r).join('|');
  expect(botoes).toContain('Editar Copo · 250 ml');
  expect(botoes).not.toMatch(/Adicionar|Remover|Subir|Descer/);
});

it('trocar o recipiente grava só ele (nome e ml), com o mesmo id, e a meta fica como estava', async () => {
  mockPreferencia = { ...mockPreferencia, metaMl: 2000 };
  const r = montar();
  await tocar(r, 'Editar Copo · 250 ml');
  await act(async () => { campo(r, 'Nome').props.aoMudar('Squeeze'); });
  await act(async () => { campo(r, 'Tamanho em ml').props.aoMudar('0,75 L'); });
  await tocar(r, 'Salvar');
  expect(mockDefinir).toHaveBeenCalledWith({ recipientes: [{ id: 'a', nome: 'Squeeze', ml: 750 }], metaMl: 2000 });
  expect(textos(r)).not.toContain('Dê um nome, como Copo ou Garrafa.');
  mockPreferencia = { ...mockPreferencia, metaMl: null };
});

it('nome vazio ou tamanho fora do limite não grava e mostra o erro junto do campo', async () => {
  const r = montar();
  await tocar(r, 'Editar Copo · 250 ml');
  await act(async () => { campo(r, 'Nome').props.aoMudar('  '); });
  await act(async () => { campo(r, 'Tamanho em ml').props.aoMudar('6000'); });
  await tocar(r, 'Salvar');
  expect(mockDefinir).not.toHaveBeenCalled();
  expect(campo(r, 'Nome').props.erro).toBe('Dê um nome, como Copo ou Garrafa.');
  expect(campo(r, 'Tamanho em ml').props.erro).toBe('Vai até 5.000 ml (5 L).');
});

it('cancelar volta à linha sem gravar', async () => {
  const r = montar();
  await tocar(r, 'Editar Copo · 250 ml');
  await tocar(r, 'Cancelar');
  expect(mockDefinir).not.toHaveBeenCalled();
  expect(textos(r)).toContain('Copo · 250 ml');
});

// 21/12 (docs/planos/agua-meta-do-treinador-21-12.md): com meta do treinador (dieta ou cadastro), sem campo e "Definida pelo
// seu treinador"; a do aluno fica guardada e volta quando o treinador tira a dele.
const temCampoDaMeta = (r: ReactTestRenderer) => r.root.findAll((n) => (n.type as unknown) === 'Campo' && n.props.rotulo === 'Minha meta por dia').length > 0;

it('meta do treinador no cadastro: mostra o valor, "Definida pelo seu treinador" e não deixa editar', () => {
  mockPreferencia = { ...mockPreferencia, metaMl: 2000, metaDoTreinadorMl: 2500 };
  const r = montar();
  expect(temCampoDaMeta(r)).toBe(false);
  expect(textos(r)).toEqual(expect.arrayContaining(['2,50 L por dia', 'Definida pelo seu treinador. A sua, de 2,00 L, volta a valer se ele tirar a dele.']));
  expect(rotulosDosBotoes(r).join('|')).not.toMatch(/Salvar meta|Tirar minha meta/);
  mockPreferencia = { ...mockPreferencia, metaMl: null, metaDoTreinadorMl: null };
});

it('a "Água por dia" da dieta ganha da meta do cadastro', () => {
  mockPreferencia = { ...mockPreferencia, metaDoTreinadorMl: 2500 };
  mockDieta = { conteudo: { aguaLitros: 3 } };
  const r = montar();
  expect(textos(r)).toEqual(expect.arrayContaining(['3,00 L por dia', 'Definida pelo seu treinador.']));
  mockDieta = null;
  mockPreferencia = { ...mockPreferencia, metaDoTreinadorMl: null };
});

it('sem meta do treinador o campo volta, com a meta do aluno', () => {
  mockPreferencia = { ...mockPreferencia, metaMl: 2000, metaDoTreinadorMl: null };
  const r = montar();
  expect(temCampoDaMeta(r)).toBe(true);
  expect(campo(r, 'Minha meta por dia').props.valor).toBe('2');
  mockPreferencia = { ...mockPreferencia, metaMl: null };
});
