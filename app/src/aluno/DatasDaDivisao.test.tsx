/* eslint-disable @typescript-eslint/no-require-imports */
import { StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import type { Sessao } from '../api/tipos';
import { contraste, ESCURO } from '../tema/tokens';
import { DatasDaDivisao } from './DatasDaDivisao';

/** Limpeza de 04/12: as "Outras datas" numa fileira de chips, "Hoje · dd/mm", a aberta em destaque e o ✓ só do registro. */
jest.mock('lucide-react-native', () =>
  new Proxy({}, { get: (_alvo, nome) => (nome === '__esModule' ? true : (props: object) => require('react').createElement('Icone', { nome, ...props })) }));
jest.mock('../ui/Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../tema/tokens').ESCURO }) }));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

const SESSAO = { uid: 'sa', nome: 'Pernas', diaSemana: 1, exercicios: [] } as unknown as Sessao;
const HOJE = '2026-10-19';
const DATAS = ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09'];

function montar(atual: string, aoAbrir = jest.fn(), datas = DATAS) {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<DatasDaDivisao sessao={SESSAO} datas={datas} hoje={HOJE} atual={atual} situacaoEm={(d) => (d === '2026-10-12' ? 'TUDO' : d === '2026-10-05' ? 'PARTE' : null)} aoAbrir={aoAbrir} />);
  });
  return r;
}
const chips = (r: ReactTestRenderer) => r.root.findAll((n) => typeof n.type !== 'string' && n.props.accessibilityRole === 'button' && !!n.props.onPress);
const chip = (r: ReactTestRenderer, data: string) => {
  const achado = chips(r).find((n) => (n.props.accessibilityLabel as string).startsWith(`Segunda · Pernas, ${data}`));
  if (!achado) throw new Error(`sem o chip ${data}`);
  return achado;
};
const estilo = (n: ReactTestInstance) => StyleSheet.flatten(typeof n.props.style === 'function' ? n.props.style({ pressed: false, hovered: false }) : n.props.style) as Record<string, unknown>;
const texto = (n: ReactTestInstance) => n.findAllByType(Text).map((t) => t.props.children).join('');
const icones = (n: ReactTestInstance) => n.findAll((x) => (x.type as unknown) === 'Icone');

it('uma fileira: um chip por data, sem calendário; hoje diz "Hoje · dd/mm" e as outras só a data', () => {
  const r = montar(HOJE);
  expect(chips(r)).toHaveLength(7); // as 6 datas e o "Escolher data"
  expect(texto(chip(r, '19/10'))).toBe('Hoje · 19/10');
  expect(texto(chip(r, '26/10'))).toBe('seg. 26/10');
  for (const c of chips(r)) expect(icones(c).every((i) => ['Check', 'CalendarDays'].includes(i.props.nome as string))).toBe(true);
});

it('o ✓ só na data com registro, e o nome acessível diz ", com registro"', () => {
  const r = montar(HOJE);
  expect(icones(chip(r, '12/10'))).toHaveLength(1);
  expect(chip(r, '12/10').props.accessibilityLabel).toMatch(/, com registro/);
  expect(icones(chip(r, '26/10'))).toHaveLength(0);
});

it('a aberta tem o destaque da cor de ação, é a selecionada e não toca; as outras ficam neutras', () => {
  const r = montar('2026-10-12');
  const aberta = chip(r, '12/10');
  expect(estilo(aberta).backgroundColor).toBe(ESCURO.acaoSuave);
  expect(estilo(aberta).borderColor).toBe(ESCURO.acao);
  expect(estilo(aberta).opacity).toBeUndefined();
  expect(aberta.props.accessibilityState).toEqual({ disabled: true, selected: true });
  expect(aberta.props['aria-current']).toBe('date');
  expect(aberta.props.accessibilityLabel).toMatch(/, aberta agora$/);
  expect(contraste(ESCURO.acao, ESCURO.acaoSuave)).toBeGreaterThanOrEqual(4.5);
  const hoje = chip(r, '19/10');
  expect(estilo(hoje).backgroundColor).toBe(ESCURO.superficie2);
  expect(hoje.props.accessibilityState).toEqual({ disabled: false, selected: false });
  expect(hoje.props['aria-current']).toBeUndefined();
});

it('tocar noutra data a abre; a data fora dos 60 dias fica apagada e desabilitada com o motivo no nome', () => {
  const aoAbrir = jest.fn();
  const r = montar(HOJE, aoAbrir, ['2026-07-06', HOJE]);
  const longe = chip(r, '06/07');
  expect(longe.props.accessibilityLabel).toMatch(/, fora do período aceito$/);
  expect(longe.props.disabled).toBe(true);
  expect(estilo(longe).opacity).toBe(0.45);
  const vinteESeis = chip(montar(HOJE, aoAbrir), '26/10');
  act(() => vinteESeis.props.onPress());
  expect(aoAbrir).toHaveBeenCalledWith('2026-10-26');
});

it('em parte: ◐ âmbar e "· em parte" no chip e no nome acessível; "Escolher data" é o último chip', () => {
  const r = montar(HOJE);
  expect(texto(chip(r, '05/10'))).toBe('◐seg. 05/10 · em parte');
  expect(chip(r, '05/10').props.accessibilityLabel).toMatch(/, em parte/);
  expect(icones(chip(r, '05/10'))).toHaveLength(0);
  const todos = chips(r);
  expect(todos[todos.length - 1].props.accessibilityLabel).toBe('Segunda · Pernas, escolher outra data');
});
