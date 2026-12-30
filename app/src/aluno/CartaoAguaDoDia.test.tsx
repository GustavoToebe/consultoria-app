/* eslint-disable @typescript-eslint/no-require-imports */
import { StyleSheet } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { contraste, corDaAgua, ESCURO } from '../tema/tokens';
import { CartaoAguaDoDia } from './CartaoAguaDoDia';

/**
 * Pedido 20 (27/11): o ícone do "+" segue a cor da água (como a gota e a barra); desabilitado, o cinza do botão. Desde 18/12
 * (`docs/planos/agua-recipientes-18-12.md`) o "−" saiu (remover é tocar no registro). Desde 19/12 o botão é um só, o do recipiente
 * do aluno, em largura inteira; "Outro valor" é um link discreto e "Registros de hoje" vem recolhido.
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
jest.mock('../tema/TemaProvider', () => {
  const t = require('../tema/tokens');
  return { useTema: () => ({ cores: t.ESCURO, identificacao: { AGUA: t.corDaAgua(t.ESCURO, 'escuro') }, fatorTexto: 1 }) };
});
type Registro = { id: string; hora: string; ml: number };
let mockAgua = new Map<string, { aguaMl: number; registros: Registro[] }>();
let mockPreferencia = { recipientes: [{ id: 'padrao-copo', nome: 'Copo', ml: 250 }], metaMl: null as number | null, metaDoTreinadorMl: null as number | null };
const mockMarcar = jest.fn(() => Promise.resolve());
jest.mock('../offline/AlunoProvider', () => ({ useAluno: () => ({ aguaPorDia: mockAgua, marcarAgua: mockMarcar, preferenciaDeAgua: mockPreferencia }) }));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

const agua = corDaAgua(ESCURO, 'escuro').cor;

function montar(ml?: number, metaLitros: number | null = 3, registros: Registro[] = [], compacto = true) {
  const { hojeDoCiclo } = require('../dominio/cicloMenstrual') as typeof import('../dominio/cicloMenstrual');
  mockAgua = ml === undefined ? new Map() : new Map([[hojeDoCiclo(), { aguaMl: ml, registros }]]);
  let r!: ReactTestRenderer;
  act(() => { r = create(<CartaoAguaDoDia metaLitros={metaLitros} compacto={compacto} />); });
  return r;
}
const textos = (r: ReactTestRenderer) => r.root.findAll((n) => (n.type as unknown) === 'Text').map((n) => [n.props.children].flat().join(''));
const botao = (r: ReactTestRenderer, rotulo: string) =>
  r.root.find((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'button' && n.props.accessibilityLabel === rotulo);
const corDoIcone = (b: ReactTestInstance) => b.find((n) => (n.type as unknown) === 'Icone').props.color as string;

it('o "+" do recipiente: o ícone é a cor da água e passa 4,5:1 sobre o fundo do botão', () => {
  const r = montar(500);
  for (const rotulo of ['Somar Copo, 250 ml']) {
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
  const b = botao(r, 'Somar Copo, 250 ml');
  await act(async () => { (b.props.onClick ?? b.props.onPress)(); });
  expect(mockMarcar).toHaveBeenCalledWith(expect.objectContaining({ aguaMl: 750, registros: [expect.objectContaining({ ml: 500 }), expect.objectContaining({ ml: 250 })] }));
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

// 21/12 (docs/planos/agua-meta-do-treinador-21-12.md): dieta > meta do treinador no cadastro > meta do aluno.
it('a meta do treinador no cadastro vale sem dieta, perde para a da dieta e ganha da do aluno', () => {
  mockPreferencia = { ...mockPreferencia, metaMl: 2000, metaDoTreinadorMl: 2500 };
  expect(textos(montar(750, 3))).toEqual(expect.arrayContaining(['750 ml de 3,00 L', 'Meta definida pelo seu treinador']));
  const sem = montar(750, null);
  expect(textos(sem)).toEqual(expect.arrayContaining(['750 ml de 2,50 L', 'Meta definida pelo seu treinador']));
  expect(sem.root.findAll((n) => (n.type as unknown) === 'Barra')).toHaveLength(1);
  // O treinador tirou a dele: volta a do aluno.
  mockPreferencia = { ...mockPreferencia, metaDoTreinadorMl: null };
  expect(textos(montar(750, null))).toEqual(expect.arrayContaining(['750 ml de 2,00 L', 'Sua meta']));
  mockPreferencia = { ...mockPreferencia, metaMl: null };
});

const botoesDeSomar = (r: ReactTestRenderer) =>
  r.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'button' && String(n.props.accessibilityLabel).startsWith('Somar '));

it('um botão só, de largura inteira (cheio), com o rótulo do recipiente escolhido; dado antigo com vários vale pelo primeiro', () => {
  mockPreferencia = { ...mockPreferencia, recipientes: [{ id: 'a', nome: 'Squeeze', ml: 750 }, { id: 'b', nome: 'Garrafa', ml: 500 }] };
  const r = montar(0);
  expect(botoesDeSomar(r)).toHaveLength(1);
  expect(botao(r, 'Somar Squeeze, 750 ml')).toBeTruthy();
  expect(textos(r)).toContain('Squeeze 750 ml');
  // O Botao recebe cheio (alignSelf stretch no contêiner): ocupa a largura do cartão em qualquer largura de tela.
  expect(r.root.findAll((n) => n.props.rotulo === 'Squeeze 750 ml' && n.props.cheio === true).length).toBeGreaterThan(0);
  mockPreferencia = { ...mockPreferencia, recipientes: [{ id: 'padrao-copo', nome: 'Copo', ml: 250 }] };
});

it('trocar o recipiente muda o botão e o que ele soma', async () => {
  mockMarcar.mockClear();
  mockPreferencia = { ...mockPreferencia, recipientes: [{ id: 'padrao-copo', nome: 'Garrafa', ml: 500 }] };
  const r = montar(0);
  expect(textos(r)).toContain('Garrafa 500 ml');
  const b = botao(r, 'Somar Garrafa, 500 ml');
  await act(async () => { (b.props.onClick ?? b.props.onPress)(); });
  expect(mockMarcar).toHaveBeenCalledWith(expect.objectContaining({ aguaMl: 500 }));
  mockPreferencia = { ...mockPreferencia, recipientes: [{ id: 'padrao-copo', nome: 'Copo', ml: 250 }] };
});

it('lista de recipientes vazia usa o Copo de 250 ml', () => {
  mockPreferencia = { ...mockPreferencia, recipientes: [] };
  expect(botao(montar(0), 'Somar Copo, 250 ml')).toBeTruthy();
  mockPreferencia = { ...mockPreferencia, recipientes: [{ id: 'padrao-copo', nome: 'Copo', ml: 250 }] };
});

it('"Outro valor" é um link discreto abaixo do botão, não um segundo botão; no compacto nem aparece', () => {
  const r = montar(0, 3, [], false);
  expect(r.root.findAll((n) => n.props.rotulo === 'Outro valor')).toHaveLength(0); // não é um Botao
  const outro = botao(r, 'Outro valor');
  const nos = r.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'button').map((n) => n.props.accessibilityLabel);
  expect(nos.indexOf('Somar Copo, 250 ml')).toBeLessThan(nos.indexOf('Outro valor'));
  expect(outro).toBeTruthy();
  expect(() => botao(montar(0), 'Outro valor')).toThrow();
});

const REGISTROS: Registro[] = ['10:00', '12:30', '18:54', '14:00', '09:00'].map((h, i) => ({ id: `m${i}`, hora: `2026-12-18T${h}:00.000Z`, ml: 250 }));
const resumoRecolhido = '5 registros · último às 15:54';
const cabecalho = (r: ReactTestRenderer) => botao(r, `Registros de hoje: ${resumoRecolhido}`);
const expandido = (r: ReactTestRenderer) => (cabecalho(r).props.accessibilityState as { expanded: boolean }).expanded;

it('"Registros de hoje" vem recolhido com o resumo; abrir mostra a lista com remover e fechar a esconde', async () => {
  const r = montar(1250, 3, REGISTROS, false);
  expect(textos(r)).toContain(resumoRecolhido);
  expect(expandido(r)).toBe(false);
  expect(r.root.findAll((n) => typeof n.type === 'string' && String(n.props.accessibilityLabel).endsWith('Remover'))).toHaveLength(0);

  await act(async () => { (cabecalho(r).props.onClick ?? cabecalho(r).props.onPress)(); });
  expect(expandido(r)).toBe(true);
  expect(botao(r, '15:54, 250 ml. Remover')).toBeTruthy();
  expect(r.root.findAll((n) => typeof n.type === 'string' && String(n.props.accessibilityLabel).endsWith('Remover'))).toHaveLength(5);

  await act(async () => { (cabecalho(r).props.onClick ?? cabecalho(r).props.onPress)(); });
  expect(expandido(r)).toBe(false);
  expect(r.root.findAll((n) => typeof n.type === 'string' && String(n.props.accessibilityLabel).endsWith('Remover'))).toHaveLength(0);
});

it('registros: singular, e dia sem registro diz que não há nenhum (sem botão de abrir)', () => {
  expect(textos(montar(250, 3, [REGISTROS[0]], false))).toContain('1 registro · último às 07:00');
  const vazio = montar(0, 3, [], false);
  expect(textos(vazio)).toContain('Nenhum registro neste dia.');
  expect(vazio.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityState?.expanded !== undefined)).toHaveLength(0);
});

it('dia passado (`data`): o título diz o dia, o resumo traz só a contagem e somar grava nele', async () => {
  mockMarcar.mockClear();
  mockAgua = new Map([['2026-10-18', { aguaMl: 1250, registros: REGISTROS }]]);
  let r!: ReactTestRenderer;
  act(() => { r = create(<CartaoAguaDoDia metaLitros={3} data="2026-10-18" />); });
  expect(botao(r, 'Registros do dia: 5 registros')).toBeTruthy();
  expect(textos(r).join(' ')).not.toMatch(/último às/);
  const b = botao(r, 'Somar Copo, 250 ml');
  await act(async () => { (b.props.onClick ?? b.props.onPress)(); });
  expect(mockMarcar).toHaveBeenCalledWith(expect.objectContaining({ data: '2026-10-18' }));
});
