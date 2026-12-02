/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { ajustarPesoDaPlacaDoAluno } from '../api/rotas';
import { FolhaPesoDaPlaca } from './FolhaPesoDaPlaca';

/**
 * Folha "Ajustar peso da placa" (D6): o Salvar desabilitado diz o motivo, salvar manda o peso em kg e o 422 do campo aparece
 * no campo. Dados fictícios; a casca da folha e os campos viram nós mínimos.
 */
jest.mock('../api/cliente', () => ({ ErroApi: require('@plataforma/web').ErroApi }));
jest.mock('../api/rotas', () => ({ ajustarPesoDaPlacaDoAluno: jest.fn() }));
jest.mock('../ui/Aviso', () => ({ useAviso: () => ({ avisar: jest.fn() }) }));
jest.mock('../comunidade/useFecharComAviso', () => ({ useFecharComAviso: (_v: boolean, _a: boolean, descartar: () => void) => ({ fechar: descartar, aviso: null }) }));
const h = (...a: unknown[]) => (require('react').createElement as (...x: unknown[]) => unknown)(...a);
jest.mock('../ui/Folha', () => ({ Folha: ({ children, rodape }: { children?: ReactNode; rodape?: ReactNode }) => h(require('react-native').View, null, children, rodape) }));
jest.mock('../ui/Texto', () => ({ Texto: ({ children }: { children?: ReactNode }) => h(require('react-native').Text, null, children) }));
jest.mock('../ui/Estados', () => ({ MensagemErro: ({ texto }: { texto: string }) => h(require('react-native').Text, null, `geral: ${texto}`) }));
jest.mock('../ui/Botao', () => ({
  Botao: ({ rotulo, aoTocar, desabilitado, motivo }: { rotulo: string; aoTocar: () => void; desabilitado?: boolean; motivo?: string }) =>
    h(require('react-native').Pressable, { accessibilityLabel: rotulo, accessibilityHint: motivo, accessibilityState: { disabled: !!desabilitado }, onPress: aoTocar }),
}));
jest.mock('../ui/Campos', () => ({
  CampoNumerico: ({ rotulo, aoMudar, erro }: { rotulo: string; aoMudar: (n: number | null) => void; erro?: string | null }) =>
    h(require('react-native').View, null,
      h(require('react-native').TextInput, { accessibilityLabel: rotulo, onChangeText: (t: string) => aoMudar(t ? Number(t.replace(',', '.')) : null) }),
      erro ? h(require('react-native').Text, null, `campo: ${erro}`) : null),
}));

const { ErroApi } = require('@plataforma/web') as typeof import('@plataforma/web');
const salvarApi = ajustarPesoDaPlacaDoAluno as jest.Mock;
const ATUAL = { exercicioId: 'leg', emPlacas: true, pesoDaPlacaKg: 5, alteradoEm: '2026-12-01T10:00:00Z' };

function montar(aoSalvar = jest.fn()): ReactTestRenderer {
  let raiz!: ReactTestRenderer;
  act(() => { raiz = create(<FolhaPesoDaPlaca alunoId="a1" exercicioId="leg" nome="Leg press" atual={ATUAL} aoFechar={jest.fn()} aoSalvar={aoSalvar} />); });
  return raiz;
}
const salvar = (raiz: ReactTestRenderer) => raiz.root.find((n) => n.props.accessibilityLabel === 'Salvar' && typeof n.props.onPress === 'function');
const digitar = (raiz: ReactTestRenderer, t: string) =>
  act(() => { (raiz.root.find((n) => n.props.accessibilityLabel === 'Peso de cada placa' && n.props.onChangeText).props.onChangeText as (t: string) => void)(t); });
const textos = (raiz: ReactTestRenderer) => raiz.root.findAllByType(require('react-native').Text).map((t) => String(t.props.children));

beforeEach(() => salvarApi.mockReset());

it('abre com o peso de agora: Salvar desabilitado, com o motivo; a explicação de que vale daqui para frente', () => {
  const raiz = montar();
  expect(salvar(raiz).props.accessibilityState.disabled).toBe(true);
  expect(salvar(raiz).props.accessibilityHint).toBe('O peso é o mesmo de agora.');
  expect(textos(raiz)).toContain('Vale daqui para frente; os registros antigos mantêm o peso que tinham.');
});

it('fora da faixa: erro no campo e Salvar travado; 7,5 salva em kg', async () => {
  const aoSalvar = jest.fn();
  salvarApi.mockResolvedValueOnce({ ...ATUAL, pesoDaPlacaKg: 7.5 });
  const raiz = montar(aoSalvar);
  digitar(raiz, '60');
  expect(textos(raiz)).toContain('campo: Use de 0,5 a 50 kg por placa.');
  expect(salvar(raiz).props.accessibilityState.disabled).toBe(true);
  digitar(raiz, '7,5');
  await act(async () => { (salvar(raiz).props.onPress as () => void)(); });
  expect(salvarApi).toHaveBeenCalledWith('a1', 'leg', 7.5);
  expect(aoSalvar).toHaveBeenCalledWith({ ...ATUAL, pesoDaPlacaKg: 7.5 });
});

it('o 422 do campo aparece no campo; outro erro da API, na mensagem geral', async () => {
  salvarApi.mockRejectedValueOnce(new ErroApi(422, 'PLACAS_INVALIDAS', 'Dados inválidos.', [{ field: 'pesoDaPlacaKg', message: 'Use de 0,5 a 50 kg por placa.' }]));
  const raiz = montar();
  digitar(raiz, '8');
  await act(async () => { (salvar(raiz).props.onPress as () => void)(); });
  expect(textos(raiz)).toContain('campo: Use de 0,5 a 50 kg por placa.');
  salvarApi.mockRejectedValueOnce(new ErroApi(409, 'ALUNO_ANONIMIZADO', 'Aluno anonimizado.'));
  digitar(raiz, '9');
  await act(async () => { (salvar(raiz).props.onPress as () => void)(); });
  expect(textos(raiz)).toContain('geral: Aluno anonimizado.');
});
