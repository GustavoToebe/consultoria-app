/* eslint-disable @typescript-eslint/no-require-imports */
import { StyleSheet } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { contraste, corDaAgua, ESCURO } from '../tema/tokens';
import { CartaoAguaDoDia } from './CartaoAguaDoDia';

/**
 * Pedido 20 (27/11): o ícone do "+" segue a cor da água (como a gota e a barra); desabilitado, o cinza do botão. Desde 18/12
 * (`docs/planos/agua-recipientes-18-12.md`) o "+" é um por recipiente do aluno e o "−" saiu (remover é tocar no registro).
 */
jest.mock('lucide-react-native', () =>
  new Proxy({}, { get: (_alvo, nome) => (nome === '__esModule' ? true : (props: object) => require('react').createElement('Icone', { nome, ...props })) }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../ui/useMovimentoReduzido', () => ({ useMovimentoReduzido: () => true }));
jest.mock('../ui/Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));
jest.mock('../ui/Cartao', () => ({ Cartao: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').View, null, children) }));
jest.mock('../ui/BarraProgresso', () => ({ BarraProgresso: () => require('react').createElement('Barra') }));
jest.mock('../ui/Campo', () => ({ Campo: () => null }));
jest.mock('../ui/Escolha', () => ({ Escolha: () => null }));
jest.mock('../ui/ListaComIcones', () => ({ ListaComIcones: () => null, comIcones: () => [] }));
jest.mock('../ui/LinkTexto', () => ({ LinkTexto: ({ texto }: { texto: string }) => require('react').createElement('Link', { texto }) }));
jest.mock('./DatasDaMobilidade', () => ({ DatasDaMobilidade: () => null }));
jest.mock('../tema/TemaProvider', () => {
  const t = require('../tema/tokens');
  return { useTema: () => ({ cores: t.ESCURO, identificacao: { AGUA: t.corDaAgua(t.ESCURO, 'escuro') }, fatorTexto: 1 }) };
});
let mockAgua = new Map<string, { aguaMl: number; registros: [] }>();
let mockPreferencia = { recipientes: [{ id: 'padrao-copo', nome: 'Copo', ml: 250 }, { id: 'padrao-garrafa', nome: 'Garrafa', ml: 500 }], metaMl: null as number | null };
const mockMarcar = jest.fn(() => Promise.resolve());
jest.mock('../offline/AlunoProvider', () => ({ useAluno: () => ({ aguaPorDia: mockAgua, marcarAgua: mockMarcar, preferenciaDeAgua: mockPreferencia }) }));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

const agua = corDaAgua(ESCURO, 'escuro').cor;

function montar(ml?: number, metaLitros: number | null = 3) {
  const { hojeDoCiclo } = require('../dominio/cicloMenstrual') as typeof import('../dominio/cicloMenstrual');
  mockAgua = ml === undefined ? new Map() : new Map([[hojeDoCiclo(), { aguaMl: ml, registros: [] }]]);
  let r!: ReactTestRenderer;
  act(() => { r = create(<CartaoAguaDoDia metaLitros={metaLitros} compacto />); });
  return r;
}
const textos = (r: ReactTestRenderer) => r.root.findAll((n) => (n.type as unknown) === 'Text').map((n) => [n.props.children].flat().join(''));
const botao = (r: ReactTestRenderer, rotulo: string) =>
  r.root.find((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'button' && n.props.accessibilityLabel === rotulo);
const corDoIcone = (b: ReactTestInstance) => b.find((n) => (n.type as unknown) === 'Icone').props.color as string;

it('um "+" por recipiente: o ícone é a cor da água e passa 4,5:1 sobre o fundo do botão', () => {
  const r = montar(500);
  for (const rotulo of ['Somar Copo, 250 ml', 'Somar Garrafa, 500 ml']) {
    const b = botao(r, rotulo);
    expect(corDoIcone(b)).toBe(agua);
    const fundo = (StyleSheet.flatten(b.props.style) as { backgroundColor: string }).backgroundColor;
    expect(contraste(agua, fundo)).toBeGreaterThanOrEqual(4.5);
  }
});

it('perto do teto de 20 L o "+" desabilitado volta ao ícone cinza do botão e diz o motivo', () => {
  const r = montar(19_900);
  expect(corDoIcone(botao(r, 'Somar Copo, 250 ml'))).not.toBe(agua);
  expect(textos(r)).toContain('Com isso o dia passaria de 20 L, o máximo.');
});

it('somar grava a lista inteira do dia com a marcação nova e o total', async () => {
  mockMarcar.mockClear();
  const r = montar(500);
  const b = botao(r, 'Somar Garrafa, 500 ml');
  await act(async () => { (b.props.onClick ?? b.props.onPress)(); });
  expect(mockMarcar).toHaveBeenCalledWith(expect.objectContaining({ aguaMl: 1000, registros: [expect.objectContaining({ ml: 500 }), expect.objectContaining({ ml: 500 })] }));
});

it('meta do treinador × meta do aluno × sem meta', () => {
  mockPreferencia = { ...mockPreferencia, metaMl: 2000 };
  expect(textos(montar(750, 3))).toEqual(expect.arrayContaining(['750 ml de 3,00 L', 'Meta definida pelo seu treinador']));
  expect(textos(montar(750, null))).toEqual(expect.arrayContaining(['750 ml de 2,00 L', 'Sua meta']));
  mockPreferencia = { ...mockPreferencia, metaMl: null };
  const sem = montar(1750, null);
  expect(textos(sem)).toEqual(expect.arrayContaining(['1,75 L', 'Sem meta de água']));
  // Sem meta, sem barra.
  expect(sem.root.findAll((n) => (n.type as unknown) === 'Barra')).toHaveLength(0);
});
